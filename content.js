(function () {
  "use strict";

  // ---- Guards -------------------------------------------------------------
  var isConcertUrl = /\/concert_-_.*\.html/.test(location.pathname + location.search);
  var eventEl = document.querySelector('[itemtype*="MusicEvent"]');
  if (!isConcertUrl && !eventEl) return;
  if (!eventEl) eventEl = document;
  if (document.getElementById("cmcal-btn")) return;

  var TZ = "Europe/Zurich";

  // ---- Helpers ------------------------------------------------------------
  function propVal(el) {
    if (!el) return "";
    var c = el.getAttribute ? el.getAttribute("content") : null;
    var v = (c !== null && c !== "") ? c : el.textContent;
    return (v || "").replace(/\s+/g, " ").trim();
  }

  function attr(el, name) {
    return el ? (el.getAttribute(name) || "") : "";
  }

  function scoped(root, sel) {
    return root ? root.querySelector(sel) : null;
  }

  function joinNonEmpty(arr, sep) {
    return arr.filter(function (x) { return x && String(x).trim() !== ""; }).join(sep);
  }

  function deburr(s) {
    return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }

  function norm(s) {
    return deburr(s).toLowerCase().replace(/[^a-z0-9]+/g, "");
  }

  function acronym(name) {
    var words = deburr(name).split(/\s+/).filter(function (w) { return /[a-z0-9]/i.test(w); });
    if (words.length < 2) return "";
    return words.map(function (w) { return w.charAt(0); }).join("").toUpperCase();
  }

  // ---- Bands & genres -----------------------------------------------------
  var groups = Array.prototype.slice.call(document.querySelectorAll('[itemtype*="MusicGroup"]'));
  var bandOrder = [];
  var genreByBand = {};
  groups.forEach(function (g) {
    var name = propVal(g.querySelector('[itemprop="name"]'));
    if (!name) return;
    if (bandOrder.indexOf(name) === -1) bandOrder.push(name);
    var sib = g.nextSibling;
    while (sib && sib.nodeType === 3 && sib.textContent.trim() === "") sib = sib.nextSibling;
    if (sib && sib.nodeType === 3) {
      var m = sib.textContent.trim().match(/^[-–—]\s*(.+)$/);
      if (m) {
        var genre = m[1].replace(/\s+/g, " ").trim();
        if (genre && !genreByBand[name]) genreByBand[name] = genre;
      }
    }
  });

  // ---- Event name ---------------------------------------------------------
  var eventName = propVal(document.querySelector("h1 [itemprop=\"name\"]")) ||
    propVal(document.querySelector("h1"));
  if (!eventName) {
    var ogt = propVal(document.querySelector('meta[property="og:title"]')) || (document.title || "");
    eventName = ogt.split(" - ")[0].trim();
  }

  var eventNorm = norm(eventName);
  var eventTokens = deburr(eventName).toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
  function representedInEvent(band) {
    if (!eventName) return false;
    var bn = norm(band);
    if (bn.length >= 3 && eventNorm.indexOf(bn) !== -1) return true;
    var ac = acronym(band);
    if (ac.length >= 3 && eventTokens.indexOf(ac) !== -1) return true;
    return false;
  }

  // ---- Dates, venue, address ----------------------------------------------
  var startDate = propVal(scoped(eventEl, '[itemprop="startDate"]'));
  var endDate = propVal(scoped(eventEl, '[itemprop="endDate"]')) || startDate;

  var locEl = scoped(eventEl, '[itemprop="location"]');
  var venue = locEl ? propVal(locEl.querySelector('[itemprop="name"]')) : "";
  var addrEl = scoped(eventEl, '[itemprop="address"]') || scoped(eventEl, '[itemtype*="PostalAddress"]');
  function addrPart(p) { return addrEl ? propVal(addrEl.querySelector('[itemprop="' + p + '"]')) : ""; }
  var street = addrPart("streetAddress");
  var postal = addrPart("postalCode");
  var city = addrPart("addressLocality");
  var country = addrPart("addressCountry");

  // ---- Price --------------------------------------------------------------
  var offersEl = scoped(eventEl, '[itemprop="offers"]');
  var priceRaw = offersEl ? propVal(offersEl.querySelector('[itemprop="price"]')) : "";
  var currency = offersEl ? propVal(offersEl.querySelector('[itemprop="priceCurrency"]')) : "";
  var prevente = "";
  (function () {
    var w = document.createTreeWalker(eventEl.nodeType ? eventEl : document.body, NodeFilter.SHOW_TEXT, null, false);
    var n;
    while ((n = w.nextNode())) {
      var m = n.textContent.match(/Pr[eé]vente\s*:\s*([^\n\r]+)/i);
      if (m) { prevente = m[1].trim(); break; }
    }
  })();

  function fmtPrice(p) {
    var num = parseFloat(p);
    if (p && !isNaN(num) && /\./.test(p)) return num.toFixed(2);
    return p || "";
  }
  var priceStr = priceRaw ? (fmtPrice(priceRaw) + (currency ? " " + currency : "")) : (prevente || "");

  // ---- Links --------------------------------------------------------------
  var ticket = offersEl ? attr(offersEl.querySelector('a[itemprop="url"]'), "href") : "";

  var eventSite = "";
  (function () {
    var root = eventEl.nodeType === 1 ? eventEl : document.body;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null, false);
    var labelNode = null, n;
    while ((n = w.nextNode())) {
      if (/Site de l['’]?[ée]v[eè]nement/i.test(n.textContent)) { labelNode = n; break; }
    }
    if (labelNode) {
      var anchors = root.querySelectorAll("a[href]");
      for (var i = 0; i < anchors.length; i++) {
        if (labelNode.compareDocumentPosition(anchors[i]) & Node.DOCUMENT_POSITION_FOLLOWING) {
          eventSite = attr(anchors[i], "href");
          break;
        }
      }
    }
    if (!eventSite) {
      var ugc = root.querySelector('a[rel~="ugc"]');
      if (ugc) eventSite = attr(ugc, "href");
    }
  })();

  var source = attr(document.querySelector('link[rel="canonical"]'), "href") ||
    propVal(document.querySelector('meta[property="og:url"]')) || location.href;

  // ---- Title --------------------------------------------------------------
  var titleBands, relevantBands;
  var named = [], extras = [];
  bandOrder.forEach(function (b) {
    (representedInEvent(b) ? named : extras).push(b);
  });

  if (eventName && named.length >= 1) {
    var shownExtras = extras.slice(0, Math.max(0, 3 - named.length));
    titleBands = eventName + (shownExtras.length ? " / " + shownExtras.join(" / ") : "");
    relevantBands = named.concat(shownExtras);
  } else if (eventName && bandOrder.length) {
    var first3 = bandOrder.slice(0, 3);
    titleBands = eventName + " : " + first3.join(" / ");
    relevantBands = first3;
  } else if (eventName) {
    titleBands = eventName;
    relevantBands = [];
  } else {
    var firstFew = bandOrder.slice(0, 3);
    titleBands = firstFew.join(" / ");
    relevantBands = firstFew;
  }

  var titleGenres = [];
  relevantBands.forEach(function (b) {
    var gg = genreByBand[b];
    if (gg && titleGenres.indexOf(gg) === -1) titleGenres.push(gg);
  });

  var defaultTitle = joinNonEmpty([titleBands, titleGenres.slice(0, 3).join(" / "), city], ", ");

  var defaultLocation = joinNonEmpty([
    venue,
    street,
    joinNonEmpty([postal, city], " "),
    country
  ], ", ");

  // ---- Description --------------------------------------------------------
  function buildDescription() {
    var lines = [];
    if (bandOrder.length) {
      lines.push("Line-up :");
      bandOrder.forEach(function (b) {
        lines.push(genreByBand[b] ? (b + " – " + genreByBand[b]) : b);
      });
    }
    if (priceStr) lines.push("Prix : " + priceStr);
    if (ticket) lines.push("Billetterie : " + ticket);
    if (eventSite) lines.push("Site de l'évènement : " + eventSite);
    if (source) lines.push("Source : " + source);
    return lines.join("\n");
  }
  var defaultDescription = buildDescription();

  // ---- Date / time --------------------------------------------------------
  function p2(n) { return String(n).padStart(2, "0"); }
  function ymd(dateStr) { return (dateStr || "").replace(/-/g, ""); }

  function addDaysStr(dateStr, days) {
    var parts = (dateStr || "").split("-").map(Number);
    var dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    dt.setUTCDate(dt.getUTCDate() + days);
    return "" + dt.getUTCFullYear() + p2(dt.getUTCMonth() + 1) + p2(dt.getUTCDate());
  }

  function addHours(dateStr, timeStr, hours) {
    var d = (dateStr || "").split("-").map(Number);
    var t = (timeStr || "0:0").split(":").map(Number);
    var dt = new Date(Date.UTC(d[0], d[1] - 1, d[2], t[0] || 0, t[1] || 0));
    dt.setUTCHours(dt.getUTCHours() + hours);
    return {
      date: "" + dt.getUTCFullYear() + p2(dt.getUTCMonth() + 1) + p2(dt.getUTCDate()),
      time: p2(dt.getUTCHours()) + p2(dt.getUTCMinutes()) + "00"
    };
  }

  function computeTimes(f) {
    var sDate = f.startDate || startDate;
    var eDate = f.endDate || sDate;
    var sTime = (f.startTime || "").trim();
    var eTime = (f.endTime || "").trim();

    if (!sTime) {
      var startYmd = ymd(sDate);
      var endExclusive = addDaysStr(eDate || sDate, 1);
      return {
        allDay: true,
        gStart: startYmd,
        gEnd: endExclusive,
        dtStart: { date: startYmd },
        dtEnd: { date: endExclusive }
      };
    }

    var sh = sTime.split(":");
    var startTimeStr = p2(sh[0] || 0) + p2(sh[1] || 0) + "00";
    var endObj;
    if (eTime) {
      var eh = eTime.split(":");
      endObj = { date: ymd(eDate || sDate), time: p2(eh[0] || 0) + p2(eh[1] || 0) + "00" };
    } else {
      endObj = addHours(sDate, sTime, 3);
    }
    return {
      allDay: false,
      gStart: ymd(sDate) + "T" + startTimeStr,
      gEnd: endObj.date + "T" + endObj.time,
      dtStart: { date: ymd(sDate), time: startTimeStr },
      dtEnd: endObj
    };
  }

  // ---- Google Agenda ------------------------------------------------------
  function openGoogle(f) {
    var t = computeTimes(f);
    var params = new URLSearchParams();
    params.set("action", "TEMPLATE");
    params.set("text", f.title || "");
    params.set("dates", t.gStart + "/" + t.gEnd);
    if (f.description) params.set("details", f.description);
    if (f.location) params.set("location", f.location);
    params.set("ctz", TZ);
    window.open("https://calendar.google.com/calendar/render?" + params.toString(), "_blank", "noopener");
  }

  // ---- .ics ---------------------------------------------------------------
  function escICS(s) {
    return String(s == null ? "" : s)
      .replace(/\\/g, "\\\\")
      .replace(/;/g, "\\;")
      .replace(/,/g, "\\,")
      .replace(/\r?\n/g, "\\n");
  }

  function foldLine(line) {
    var enc = new TextEncoder();
    if (enc.encode(line).length <= 75) return line;
    var chars = Array.from(line);
    var out = [];
    var cur = "";
    var bytes = 0;
    for (var i = 0; i < chars.length; i++) {
      var b = enc.encode(chars[i]).length;
      if (bytes + b > 75) {
        out.push(cur);
        cur = " " + chars[i];
        bytes = 1 + b;
      } else {
        cur += chars[i];
        bytes += b;
      }
    }
    out.push(cur);
    return out.join("\r\n");
  }

  function icsStamp() {
    var d = new Date();
    return "" + d.getUTCFullYear() + p2(d.getUTCMonth() + 1) + p2(d.getUTCDate()) +
      "T" + p2(d.getUTCHours()) + p2(d.getUTCMinutes()) + p2(d.getUTCSeconds()) + "Z";
  }

  function buildICS(f) {
    var t = computeTimes(f);
    var dtStart, dtEnd;
    if (t.allDay) {
      dtStart = "DTSTART;VALUE=DATE:" + t.dtStart.date;
      dtEnd = "DTEND;VALUE=DATE:" + t.dtEnd.date;
    } else {
      dtStart = "DTSTART;TZID=" + TZ + ":" + t.dtStart.date + "T" + t.dtStart.time;
      dtEnd = "DTEND;TZID=" + TZ + ":" + t.dtEnd.date + "T" + t.dtEnd.time;
    }
    var uid = (source || location.href) + "#" + ymd(f.startDate || startDate);

    var lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Pradervand//Concerts-Metal Calendrier//FR",
      "CALSCALE:GREGORIAN",
      "BEGIN:VEVENT",
      "UID:" + escICS(uid),
      "DTSTAMP:" + icsStamp(),
      "SUMMARY:" + escICS(f.title),
      dtStart,
      dtEnd
    ];
    if (f.location) lines.push("LOCATION:" + escICS(f.location));
    if (f.description) lines.push("DESCRIPTION:" + escICS(f.description));
    if (source) lines.push("URL:" + escICS(source));
    lines.push("END:VEVENT", "END:VCALENDAR");

    return lines.map(foldLine).join("\r\n") + "\r\n";
  }

  function sanitizeFilename(s) {
    var name = (s || "evenement").replace(/[\/\\:*?"<>|\r\n\t]+/g, "_").replace(/\s+/g, " ").trim();
    name = name.replace(/^_+|_+$/g, "");
    if (name.length > 120) name = name.slice(0, 120);
    return (name || "evenement") + ".ics";
  }

  function downloadICS(f) {
    var ics = buildICS(f);
    var blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = sanitizeFilename(f.title);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  // ---- UI -----------------------------------------------------------------
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function field(labelText, inputEl) {
    var wrap = el("label", "cmcal-field");
    wrap.appendChild(el("span", "cmcal-label", labelText));
    wrap.appendChild(inputEl);
    return wrap;
  }

  var panel = null;

  function readFields(refs) {
    return {
      title: refs.title.value,
      startDate: refs.startDate.value,
      endDate: refs.endDate.value,
      startTime: refs.startTime.value,
      endTime: refs.endTime.value,
      location: refs.location.value,
      description: refs.description.value
    };
  }

  function buildPanel() {
    var p = el("div", "cmcal-panel");
    p.id = "cmcal-panel";

    var head = el("div", "cmcal-head");
    head.appendChild(el("strong", null, "📅 Ajouter au calendrier"));
    var close = el("button", "cmcal-close", "×");
    close.type = "button";
    close.title = "Fermer";
    close.addEventListener("click", function () { p.remove(); panel = null; });
    head.appendChild(close);
    p.appendChild(head);

    var body = el("div", "cmcal-body");

    var titleI = el("input", "cmcal-input");
    titleI.type = "text";
    titleI.value = defaultTitle;
    body.appendChild(field("Titre", titleI));

    var dateRow = el("div", "cmcal-row");
    var startDateI = el("input", "cmcal-input");
    startDateI.type = "date"; startDateI.value = startDate;
    var endDateI = el("input", "cmcal-input");
    endDateI.type = "date"; endDateI.value = endDate;
    dateRow.appendChild(field("Date de début", startDateI));
    dateRow.appendChild(field("Date de fin", endDateI));
    body.appendChild(dateRow);

    var timeRow = el("div", "cmcal-row");
    var startTimeI = el("input", "cmcal-input");
    startTimeI.type = "time"; startTimeI.value = "";
    var endTimeI = el("input", "cmcal-input");
    endTimeI.type = "time"; endTimeI.value = "";
    timeRow.appendChild(field("Heure de début", startTimeI));
    timeRow.appendChild(field("Heure de fin", endTimeI));
    body.appendChild(timeRow);

    var hint = el("div", "cmcal-hint",
      "Laissez les heures vides pour un évènement sur toute la journée. " +
      "Si seule l'heure de début est saisie, la fin est fixée à +3 h.");
    body.appendChild(hint);

    var locationI = el("input", "cmcal-input");
    locationI.type = "text"; locationI.value = defaultLocation;
    body.appendChild(field("Lieu / adresse", locationI));

    var descI = el("textarea", "cmcal-input cmcal-textarea");
    descI.rows = 8; descI.value = defaultDescription;
    body.appendChild(field("Description", descI));

    var refs = {
      title: titleI, startDate: startDateI, endDate: endDateI,
      startTime: startTimeI, endTime: endTimeI,
      location: locationI, description: descI
    };

    var actions = el("div", "cmcal-actions");
    var gBtn = el("button", "cmcal-action cmcal-google", "Google Agenda");
    gBtn.type = "button";
    gBtn.addEventListener("click", function () { openGoogle(readFields(refs)); });
    var icsBtn = el("button", "cmcal-action cmcal-ics", "Télécharger .ics");
    icsBtn.type = "button";
    icsBtn.addEventListener("click", function () { downloadICS(readFields(refs)); });
    actions.appendChild(gBtn);
    actions.appendChild(icsBtn);
    body.appendChild(actions);

    p.appendChild(body);
    return p;
  }

  function togglePanel(anchorEl) {
    if (panel) { panel.remove(); panel = null; return; }
    panel = buildPanel();
    if (anchorEl && anchorEl.parentNode) {
      anchorEl.parentNode.insertBefore(panel, anchorEl.nextSibling);
    } else {
      panel.classList.add("cmcal-panel-fixed");
      document.body.appendChild(panel);
    }
  }

  // ---- Button -------------------------------------------------------------
  var btnWrap = el("div", "cmcal-btn-wrap");
  var btn = el("button", "cmcal-btn", "📅 Ajouter au calendrier");
  btn.id = "cmcal-btn";
  btn.type = "button";
  btn.addEventListener("click", function () { togglePanel(btnWrap); });
  btnWrap.appendChild(btn);

  var h1 = document.querySelector("h1");
  if (h1 && h1.parentNode) {
    h1.parentNode.insertBefore(btnWrap, h1.nextSibling);
  } else {
    btnWrap.classList.add("cmcal-fixed");
    document.body.appendChild(btnWrap);
  }
})();

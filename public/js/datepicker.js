/* ==========================================================================
   Date range picker. Progressive enhancement: the native date inputs stay in
   the form (they are what gets submitted); this adds an animated calendar.
   Markup: [data-range] containing input[data-range-in], input[data-range-out]
   and buttons [data-range-trigger="in" | "out"] with a [data-range-display].
   ========================================================================== */
(function () {
  "use strict";
  var MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  var SHORT = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  var DOW = ["Su","Mo","Tu","We","Th","Fr","Sa"];
  var DAY = 86400000;

  function pad(n) { return String(n).padStart(2, "0"); }
  function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function parse(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s || "")) return null;
    var p = s.split("-").map(Number); return new Date(p[0], p[1] - 1, p[2]);
  }
  function label(d) { return d.getDate() + " " + SHORT[d.getMonth()]; }
  function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }

  function init(root) {
    var inI = root.querySelector("[data-range-in]"), outI = root.querySelector("[data-range-out]");
    var trig = {}; root.querySelectorAll("[data-range-trigger]").forEach(function (b) { trig[b.dataset.rangeTrigger] = b; });
    if (!inI || !outI || !trig["in"] || !trig.out) return;
    inI.removeAttribute("required"); outI.removeAttribute("required"); // validated by the page script

    var today = startOfDay(new Date());
    var start = parse(inI.value), end = parse(outI.value), hover = null, mode = "in";
    if (start && start < today) { start = null; end = null; }
    var view = new Date((start || today).getFullYear(), (start || today).getMonth(), 1);

    var pop = document.createElement("div");
    pop.className = "dp-pop" + (root.dataset.popAlign === "right" ? " dp-right" : "");
    pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", "Choose dates");
    root.appendChild(pop);

    function monthHtml(m, idx) {
      var first = new Date(m.getFullYear(), m.getMonth(), 1), days = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
      var h = '<div class="dp-month"><div class="dp-head">';
      h += idx === 0 ? '<button type="button" class="dp-nav" data-nav="-1" aria-label="Previous month"><i class="fa-solid fa-chevron-left"></i></button>' : '<span class="dp-nav-gap"></span>';
      h += '<span class="dp-title">' + MONTHS[m.getMonth()] + " " + m.getFullYear() + "</span>";
      h += '<button type="button" class="dp-nav ' + (idx === 0 ? "dp-next-m" : "dp-next-d") + '" data-nav="1" aria-label="Next month"><i class="fa-solid fa-chevron-right"></i></button></div><div class="dp-grid">';
      DOW.forEach(function (d) { h += '<div class="dp-dow">' + d + "</div>"; });
      for (var i = 0; i < first.getDay(); i++) h += "<span></span>";
      for (var d = 1; d <= days; d++) {
        var date = new Date(m.getFullYear(), m.getMonth(), d);
        h += '<button type="button" class="dp-day" data-date="' + iso(date) + '"' + (date < today ? " disabled" : "") + ">" + d + "</button>";
      }
      return h + "</div></div>";
    }

    function render(dir) {
      var m2 = new Date(view.getFullYear(), view.getMonth() + 1, 1);
      pop.innerHTML = '<div class="dp-months">' + monthHtml(view, 0) + monthHtml(m2, 1) + "</div>" +
        '<div class="dp-foot"><span data-dp-info></span><button type="button" class="dp-clear" data-clear>Clear dates</button></div>';
      var prev = pop.querySelector('[data-nav="-1"]');
      if (prev && view <= new Date(today.getFullYear(), today.getMonth(), 1)) prev.classList.add("is-hidden");
      if (dir) pop.querySelectorAll(".dp-month").forEach(function (el) { el.classList.add(dir > 0 ? "slide-next" : "slide-prev"); });
      paint();
    }

    function paint() {
      var lo = start, hi = end || (mode === "out" && hover && start && hover > start ? hover : null);
      pop.querySelectorAll(".dp-day").forEach(function (b) {
        var d = parse(b.dataset.date), t = d.getTime();
        var isS = lo && t === lo.getTime(), isE = hi && t === hi.getTime();
        b.classList.toggle("is-start", !!isS); b.classList.toggle("is-end", !!isE);
        b.classList.toggle("has-range", !!(lo && hi));
        b.classList.toggle("in-range", !!(lo && hi && t > lo.getTime() && t < hi.getTime()));
        b.classList.toggle("is-today", t === today.getTime());
      });
      var info = pop.querySelector("[data-dp-info]");
      if (info) info.textContent = start && end ? Math.round((end - start) / DAY) + " night" + (Math.round((end - start) / DAY) === 1 ? "" : "s")
        : start ? "Now choose check out" : "Choose check in";
    }

    function sync(fire) {
      inI.value = start ? iso(start) : ""; outI.value = end ? iso(end) : "";
      [["in", start, "Add date"], ["out", end, "Add date"]].forEach(function (x) {
        var el = trig[x[0]].querySelector("[data-range-display]"); if (!el) return;
        el.textContent = x[1] ? label(x[1]) : x[2]; el.classList.toggle("is-placeholder", !x[1]);
      });
      if (fire) { inI.dispatchEvent(new Event("change", { bubbles: true })); }
    }

    function open(which) {
      mode = which;
      if (which === "out" && !start) mode = "in";
      if (start) view = new Date(start.getFullYear(), start.getMonth(), 1);
      render(0);
      pop.classList.add("is-open");
      trig["in"].classList.toggle("is-active", mode === "in"); trig.out.classList.toggle("is-active", mode === "out");
    }
    function close() { pop.classList.remove("is-open"); trig["in"].classList.remove("is-active"); trig.out.classList.remove("is-active"); }

    pop.addEventListener("click", function (e) {
      var nav = e.target.closest("[data-nav]");
      if (nav) { var dir = Number(nav.dataset.nav); view = new Date(view.getFullYear(), view.getMonth() + dir, 1); render(dir); return; }
      if (e.target.closest("[data-clear]")) { start = end = null; mode = "in"; sync(true); render(0); trig["in"].classList.add("is-active"); return; }
      var btn = e.target.closest(".dp-day"); if (!btn || btn.disabled) return;
      var d = parse(btn.dataset.date);
      if (mode === "out" && start && d > start) { end = d; sync(true); paint(); setTimeout(close, 220); }
      else { start = d; end = null; mode = "out"; sync(true); paint(); trig["in"].classList.remove("is-active"); trig.out.classList.add("is-active"); }
    });
    pop.addEventListener("mouseover", function (e) {
      var btn = e.target.closest(".dp-day"); if (!btn || btn.disabled || mode !== "out") return;
      hover = parse(btn.dataset.date); paint();
    });

    trig["in"].addEventListener("click", function (e) { e.preventDefault(); open("in"); });
    trig.out.addEventListener("click", function (e) { e.preventDefault(); open("out"); });
    document.addEventListener("click", function (e) { if (!root.contains(e.target)) close(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });

    sync(false);
    root.dataset.rangeReady = "1";
  }

  function boot() { document.querySelectorAll("[data-range]").forEach(init); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();

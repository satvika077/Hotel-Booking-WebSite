/* ==========================================================================
   Booking card on the property page: live availability and price.
   The server still validates everything again when the form is submitted.
   ========================================================================== */
(function () {
  "use strict";

  function money(n) { return "\u20B9" + Number(n).toLocaleString("en-IN"); }

  document.querySelectorAll("[data-booking]").forEach(function (box) {
    var form = box.querySelector("form");
    var fields = box.querySelector(".booking-fields");
    var inI = box.querySelector("[data-range-in]"), outI = box.querySelector("[data-range-out]");
    var guests = box.querySelector('input[name="booking[guests]"]');
    var status = box.querySelector("[data-avail]"), details = box.querySelector("[data-breakdown]");
    var submit = form.querySelector('[type="submit"]');
    var url = box.dataset.availUrl, timer, ctrl, state = "idle";

    function hint(text) { status.innerHTML = '<div class="avail-msg hint"><i class="fa-regular fa-calendar"></i>' + text + "</div>"; details.hidden = true; }
    function loading() {
      status.innerHTML = '<div class="skeleton" style="height:1.2rem;width:70%"></div>';
      details.hidden = true;
    }
    function msg(ok, text) {
      status.innerHTML = '<div class="avail-msg ' + (ok ? "ok" : "no") + '"><i class="fa-solid ' + (ok ? "fa-circle-check" : "fa-circle-xmark") + '"></i><span></span></div>';
      status.querySelector("span").textContent = text;
    }

    function refresh() {
      clearTimeout(timer); if (ctrl) ctrl.abort();
      if (!inI.value || !outI.value) { state = "idle"; hint("Choose your dates to see the total price."); return; }
      state = "loading"; loading();
      timer = setTimeout(function () {
        ctrl = window.AbortController ? new AbortController() : null;
        var q = "?checkIn=" + inI.value + "&checkOut=" + outI.value + "&guests=" + guests.value;
        fetch(url + q, { headers: { Accept: "application/json" }, signal: ctrl ? ctrl.signal : undefined })
          .then(function (r) { return r.json(); })
          .then(function (d) {
            if (!d.ok) { state = "bad"; msg(false, d.message); details.hidden = true; return; }
            state = d.available ? "ok" : "bad";
            msg(d.available, d.message);
            if (!d.available) { details.hidden = true; return; }
            details.hidden = false;
            details.querySelector("[data-nights-label]").textContent = money(d.pricePerNight) + " x " + d.nights + (d.nights === 1 ? " night" : " nights");
            details.querySelector("[data-gst-label]").textContent = "GST (" + Math.round(d.gstRate * 100) + "%)";
            window.WL.countTo(details.querySelector("[data-subtotal]"), d.subtotal, 700);
            window.WL.countTo(details.querySelector("[data-tax]"), d.tax, 700);
            window.WL.countTo(details.querySelector("[data-total]"), d.total, 900);
          })
          .catch(function (err) {
            if (err && err.name === "AbortError") return;
            state = "idle"; hint("Could not check availability right now. You can still continue.");
          });
      }, 200);
    }

    [inI, outI, guests].forEach(function (el) { el.addEventListener("change", refresh); });

    form.addEventListener("submit", function (e) {
      var missing = !inI.value || !outI.value;
      if (missing || state === "bad") {
        e.preventDefault(); e.stopImmediatePropagation();
        if (missing) hint("Please choose check in and check out dates.");
        fields.classList.remove("shake"); void fields.offsetWidth; fields.classList.add("shake");
        if (submit) { submit.disabled = false; }
      }
    }, true);

    refresh();
  });
})();

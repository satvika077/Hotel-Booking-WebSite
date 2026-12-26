(function () {
  "use strict";

  function getSubmitButton(form) {
    return form.querySelector('[type="submit"], button:not([type])');
  }

  function setButtonBusy(btn) {
    if (!btn || btn.disabled) return;
    btn.disabled = true;
    btn.dataset.originalText = btn.innerHTML;
    btn.innerHTML =
      '<span class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>Processing...';
  }

  // Bring buttons back if the browser restores the page from its back/forward cache.
  window.addEventListener("pageshow", function (e) {
    if (!e.persisted) return;
    document.querySelectorAll("button[data-original-text]").forEach(function (btn) {
      btn.disabled = false; btn.innerHTML = btn.dataset.originalText; delete btn.dataset.originalText;
    });
  });

  /* Animated confirmation dialog (replaces the plain browser confirm box).
     Falls back to window.confirm when Bootstrap's modal is not available. */
  function askConfirm(message, onYes) {
    if (!window.bootstrap || !window.bootstrap.Modal) { if (window.confirm(message)) onYes(); return; }
    var el = document.createElement("div");
    el.className = "modal fade"; el.tabIndex = -1; el.setAttribute("aria-hidden", "true");
    el.innerHTML =
      '<div class="modal-dialog modal-dialog-centered modal-sm"><div class="modal-content text-center">' +
      '<div class="modal-icon"><i class="fa-solid fa-triangle-exclamation"></i></div>' +
      '<div class="modal-body"><h5 class="mb-2">Please confirm</h5><p class="text-muted mb-0" data-msg></p></div>' +
      '<div class="modal-footer border-0 justify-content-center pt-0 pb-3 gap-2">' +
      '<button type="button" class="btn btn-outline-dark" data-bs-dismiss="modal">Keep it</button>' +
      '<button type="button" class="btn btn-brand" data-yes>Yes, continue</button></div></div></div>';
    el.querySelector("[data-msg]").textContent = message;
    document.body.appendChild(el);
    var modal = new bootstrap.Modal(el), confirmed = false;
    el.querySelector("[data-yes]").addEventListener("click", function () { confirmed = true; modal.hide(); });
    el.addEventListener("hidden.bs.modal", function () { modal.dispose(); el.remove(); if (confirmed) onYes(); });
    modal.show();
  }

  // Unified submit handling: validation and confirmation run BEFORE the button
  // is disabled, so an invalid or declined submit never leaves a stuck spinner.
  document
    .querySelectorAll(".needs-validation, form[data-disable-on-submit], form[data-confirm]")
    .forEach(function (form) {
      form.addEventListener("submit", function (event) {
        var submitBtn = getSubmitButton(form);

        if (form.classList.contains("needs-validation")) {
          if (!form.checkValidity()) {
            event.preventDefault();
            event.stopPropagation();
            form.classList.add("was-validated");
            var bad = form.querySelector(":invalid");
            if (bad && bad.focus) bad.focus({ preventScroll: false });
            return;
          }
          form.classList.add("was-validated");
        }

        if (form.hasAttribute("data-confirm") && !form.dataset.confirmed) {
          event.preventDefault();
          askConfirm(form.dataset.confirm || "Are you sure you want to do this?", function () {
            form.dataset.confirmed = "1";
            if (form.hasAttribute("data-disable-on-submit")) setButtonBusy(submitBtn);
            form.submit();
          });
          return;
        }

        if (form.hasAttribute("data-disable-on-submit")) {
          setButtonBusy(submitBtn);
        }
      });
    });

  // Live card number and expiry formatting
  document.querySelectorAll('input[data-format="card"]').forEach(function (input) {
    input.addEventListener("input", function () {
      var digits = input.value.replace(/\D/g, "").slice(0, 19);
      var formatted = digits.replace(/(\d{4})(?=\d)/g, "$1 ");
      if (input.value !== formatted) input.value = formatted;
      var preview = document.querySelector("[data-card-preview]");
      if (preview) preview.textContent = formatted || "#### #### #### ####";
    });
  });

  document.querySelectorAll('input[data-format="expiry"]').forEach(function (input) {
    input.addEventListener("input", function () {
      var digits = input.value.replace(/\D/g, "").slice(0, 4);
      var formatted = digits;
      if (digits.length > 2) formatted = digits.slice(0, 2) + "/" + digits.slice(2);
      if (input.value !== formatted) input.value = formatted;
    });
  });

  /* Two step payment wizard: guest details, then payment (animated) */
  document.querySelectorAll("[data-wizard]").forEach(function (wiz) {
    var panes = Array.prototype.slice.call(wiz.querySelectorAll("[data-pane]"));
    var stepper = document.querySelector(".stepper");
    wiz.classList.add("is-enhanced");
    function go(n, init) {
      var cur = panes.filter(function (p) { return !p.hidden; })[0];
      var next = panes[n];
      var swap = function () {
        panes.forEach(function (p, i) { p.hidden = i !== n; });
        next.style.animation = "none"; void next.offsetWidth; next.style.animation = "";
        if (stepper && !init) {
          var cur2 = 2 + n; // steps: 1 select, 2 guest details, 3 payment, 4 confirmation
          stepper.style.setProperty("--progress", (cur2 - 1) / 3);
          stepper.querySelectorAll(".step").forEach(function (s, i) {
            s.classList.toggle("is-done", i + 1 < cur2); s.classList.toggle("is-current", i + 1 === cur2);
            var dot = s.querySelector(".dot");
            dot.innerHTML = i + 1 < cur2 ? '<i class="fa-solid fa-check"></i>' : String(i + 1);
          });
        }
        if (!init) window.scrollTo({ top: wiz.getBoundingClientRect().top + window.scrollY - 110, behavior: "smooth" });
      };
      if (cur && cur !== next && !(window.WL && window.WL.reduceMotion)) { cur.classList.add("leaving"); setTimeout(function () { cur.classList.remove("leaving"); swap(); }, 200); } else swap();
    }
    wiz.querySelectorAll("[data-go]").forEach(function (b) { b.addEventListener("click", function () { go(Number(b.dataset.go)); }); });
    go(0, true);
  });

  window.WanderLustUI = {
    showLoading: function (el, message) {
      if (!el) return;
      var box = document.createElement("div");
      box.className = "loading-state";
      box.innerHTML = '<div class="spinner-border text-brand" role="status"></div><p></p>';
      box.querySelector("p").textContent = message || "Loading...";
      el.innerHTML = ""; el.appendChild(box);
    },
    confirm: askConfirm,
  };
})();

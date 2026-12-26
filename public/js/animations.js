/* ==========================================================================
   WanderLust UI interactions (vanilla JS, lightweight, Airbnb-style UX)
   ========================================================================== */
(function () {
  "use strict";

  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var $ = function (sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); };

  /* ---------- Sticky navbar & category bar hairline ---------- */
  var nav = document.querySelector(".site-nav");
  var catBar = document.getElementById("catBar");
  function onScroll() {
    var y = window.scrollY;
    if (nav) nav.classList.toggle("is-scrolled", y > 8);
    if (catBar) catBar.classList.toggle("is-stuck", y > 4);
  }
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  /* ---------- Category strip horizontal scroll arrows ---------- */
  var catChips = document.getElementById("catChips");
  var catPrev = document.getElementById("catPrev");
  var catNext = document.getElementById("catNext");
  function updateCatArrows() {
    if (!catChips || !catPrev || !catNext) return;
    var maxScroll = catChips.scrollWidth - catChips.clientWidth - 2;
    catPrev.classList.toggle("is-hidden", catChips.scrollLeft <= 2);
    catNext.classList.toggle("is-hidden", catChips.scrollLeft >= maxScroll || maxScroll <= 0);
  }
  if (catChips && catPrev && catNext) {
    catPrev.addEventListener("click", function () { catChips.scrollBy({ left: -320, behavior: "smooth" }); });
    catNext.addEventListener("click", function () { catChips.scrollBy({ left: 320, behavior: "smooth" }); });
    catChips.addEventListener("scroll", updateCatArrows, { passive: true });
    window.addEventListener("resize", updateCatArrows);
    window.addEventListener("load", updateCatArrows);
    updateCatArrows();
  }

  /* ---------- Client-side Wishlist / Heart favourites (localStorage) ---------- */
  var FAV_KEY = "wl_favourites_v1";
  function readFavs() {
    try { return JSON.parse(localStorage.getItem(FAV_KEY) || "[]"); }
    catch (e) { return []; }
  }
  function writeFavs(list) {
    try { localStorage.setItem(FAV_KEY, JSON.stringify(list)); } catch (e) {}
  }
  function paintFavButton(btn, saved) {
    btn.classList.toggle("is-saved", saved);
    btn.setAttribute("aria-pressed", String(saved));
    var icon = btn.querySelector("i.fa-heart");
    if (icon) {
      icon.classList.toggle("fa-solid", saved);
      icon.classList.toggle("fa-regular", !saved);
    }
    var txt = btn.querySelector("[data-save-label]");
    if (txt) txt.textContent = saved ? "Saved" : "Save";
  }
  var initialFavs = readFavs();
  $("[data-fav-id]").forEach(function (btn) {
    var id = btn.dataset.favId;
    paintFavButton(btn, initialFavs.indexOf(id) !== -1);
    btn.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      var list = readFavs();
      var idx = list.indexOf(id);
      var saved;
      if (idx === -1) { list.push(id); saved = true; }
      else { list.splice(idx, 1); saved = false; }
      writeFavs(list);
      $('[data-fav-id="' + id + '"]').forEach(function (b) { paintFavButton(b, saved); });
    });
  });

  /* ---------- Share button on listing detail page ---------- */
  $("[data-share-btn]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var label = btn.querySelector("[data-share-label]");
      var url = window.location.href;
      function done() {
        if (label) {
          var prev = label.textContent;
          label.textContent = "Link copied";
          setTimeout(function () { label.textContent = prev; }, 2000);
        }
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done).catch(done);
      } else {
        done();
      }
    });
  });

  /* ---------- Live image preview on listing forms ---------- */
  $("[data-preview-input]").forEach(function (input) {
    var preview = document.getElementById(input.dataset.previewInput);
    if (!preview) return;
    input.addEventListener("change", function () {
      var file = input.files && input.files[0];
      if (!file) { preview.hidden = true; return; }
      var reader = new FileReader();
      reader.onload = function (ev) { preview.src = ev.target.result; preview.hidden = false; };
      reader.readAsDataURL(file);
    });
  });

  /* ---------- Count up numbers ---------- */
  function fmt(n, el) {
    var decimals = parseInt(el.dataset.decimals || "0", 10);
    var text = decimals ? n.toFixed(decimals) : Math.round(n).toLocaleString("en-IN");
    return (el.dataset.prefix || "") + text + (el.dataset.suffix || "");
  }
  function countTo(el, target, duration) {
    target = Number(target) || 0;
    if (reduce) { el.textContent = fmt(target, el); return; }
    var from = Number(el.dataset.current || 0), start = null;
    duration = duration || 700;
    el.dataset.current = target;
    function tick(ts) {
      if (start === null) start = ts;
      var p = Math.min((ts - start) / duration, 1), eased = 1 - Math.pow(1 - p, 4);
      el.textContent = fmt(from + (target - from) * eased, el);
      if (p < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }
  window.WL = { countTo: countTo, reduceMotion: reduce };

  /* ---------- Gentle scroll reveal ---------- */
  $("[data-stagger]").forEach(function (group) {
    $(".reveal", group).forEach(function (child, i) { child.style.setProperty("--i", Math.min(i, 6)); });
  });
  var targets = $(".reveal, [data-count], .stars");
  function show(el) {
    el.classList.add("is-visible");
    if (el.hasAttribute("data-count")) countTo(el, el.dataset.count);
  }
  if ("IntersectionObserver" in window && !reduce) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { show(en.target); io.unobserve(en.target); } });
    }, { threshold: 0.05, rootMargin: "0px 0px -2% 0px" });
    targets.forEach(function (el) { io.observe(el); });
  } else {
    targets.forEach(show);
  }

  // Animated progress bar on booking stepper
  $(".stepper[data-progress]").forEach(function (st) {
    setTimeout(function () { st.style.setProperty("--progress", st.dataset.progress); }, reduce ? 0 : 220);
  });

  /* ---------- Image skeletons: fade images in once loaded ---------- */
  $(".img-frame img").forEach(function (img) {
    var frame = img.closest(".img-frame");
    var done = function () { frame.classList.add("is-loaded"); };
    if (img.complete) done();
    else {
      img.addEventListener("load", done);
      img.addEventListener("error", function () {
        var fb = img.dataset.fallback;
        if (fb && img.getAttribute("src") !== fb) img.src = fb;
        else done();
      });
    }
  });

  /* ---------- Guest stepper ---------- */
  $("[data-guests]").forEach(function (box) {
    var input = box.querySelector("input"), out = box.querySelector("output");
    var dec = box.querySelector("[data-dec]"), inc = box.querySelector("[data-inc]");
    var min = parseInt(box.dataset.min || "1", 10), max = parseInt(box.dataset.max || "16", 10);
    function render(fireChange) {
      var n = parseInt(input.value, 10) || min;
      n = Math.min(Math.max(n, min), max);
      input.value = n;
      out.textContent = n + (n === 1 ? " guest" : " guests");
      dec.disabled = n <= min;
      inc.disabled = n >= max;
      if (fireChange) input.dispatchEvent(new Event("change", { bubbles: true }));
    }
    dec.addEventListener("click", function (e) { e.preventDefault(); input.value = (parseInt(input.value, 10) || min) - 1; render(true); });
    inc.addEventListener("click", function (e) { e.preventDefault(); input.value = (parseInt(input.value, 10) || min) + 1; render(true); });
    render(false);
  });

  /* ---------- Tax toggle on listings page (persisted across filter changes) ---------- */
  var TAX_KEY = "wl_show_taxes_v1";
  var savedTax = false;
  try { savedTax = sessionStorage.getItem(TAX_KEY) === "1"; } catch (e) {}
  $("[data-tax-toggle]").forEach(function (sw) {
    sw.checked = savedTax;
    document.body.classList.toggle("show-taxes", savedTax);
    $(".tax-info").forEach(function (el) { el.classList.toggle("visible", savedTax); });
    sw.addEventListener("change", function () {
      try { sessionStorage.setItem(TAX_KEY, sw.checked ? "1" : "0"); } catch (e) {}
      document.body.classList.toggle("show-taxes", sw.checked);
      $(".tax-info").forEach(function (el) { el.classList.toggle("visible", sw.checked); });
    });
  });

  /* ---------- Show or hide password ---------- */
  $("[data-pw-toggle]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var input = document.getElementById(btn.dataset.pwToggle);
      if (!input) return;
      var show = input.type === "password";
      input.type = show ? "text" : "password";
      btn.innerHTML = show ? '<i class="fa-regular fa-eye-slash"></i>' : '<i class="fa-regular fa-eye"></i>';
      btn.setAttribute("aria-label", show ? "Hide password" : "Show password");
    });
  });

  /* ---------- Auto-dismiss success flash alerts ---------- */
  $(".alert[data-autohide]").forEach(function (al) {
    setTimeout(function () { al.classList.remove("show"); setTimeout(function () { al.remove(); }, 350); }, 5500);
  });
})();

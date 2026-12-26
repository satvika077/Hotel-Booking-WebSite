(function () {
  "use strict";

  function escapeHtml(text) {
    if (!text) return "";
    const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" };
    return String(text).replace(/[&<>"']/g, (m) => map[m]);
  }

  function showMapError(message) {
    const mapContainer = document.getElementById("search-map");
    if (!mapContainer) return;
    mapContainer.innerHTML =
      '<div class="map-error" role="alert">' +
      '<i class="fa-solid fa-map-location-dot fa-2x mb-2"></i>' +
      "<p class=\"mb-0\">" + escapeHtml(message) + "</p>" +
      "</div>";
  }

  function setStatus(html, isWarning) {
    const bar = document.getElementById("map-status-bar");
    if (!bar) return;
    bar.hidden = false;
    bar.className = "map-status-note mt-3" + (isWarning ? " is-warning" : "");
    bar.innerHTML = html;
  }

  function popupHtml(item, isApprox) {
    const ratingHtml = item.rating
      ? `<p class="popup-rating"><i class="fa-solid fa-star"></i> ${item.rating.toFixed(1)}</p>`
      : "";
    return `
      <div class="map-popup">
        ${item.image ? `<img src="${escapeHtml(item.image)}" alt="" class="popup-image">` : ""}
        <h3 class="popup-title">${escapeHtml(item.title)}</h3>
        <p class="popup-location">${escapeHtml(item.location)}, ${escapeHtml(item.country)}</p>
        ${isApprox ? '<p class="small text-muted mb-1">Approximate area from address</p>' : ""}
        ${ratingHtml}
        <p class="popup-price">&#8377;${Number(item.price || 0).toLocaleString("en-IN")} night</p>
        <a href="/listings/${item._id}${window.location.search}" class="btn btn-sm btn-brand w-100 mt-2">View stay</a>
      </div>`;
  }

  function addPriceMarker(map, item, lat, lng, isApprox) {
    const priceLabel = "&#8377;" + Number(item.price || 0).toLocaleString("en-IN");
    const icon = L.divIcon({
      className: "price-pin" + (isApprox ? " is-approx" : ""),
      html: "<span>" + priceLabel + "</span>",
      iconSize: null,
      iconAnchor: [28, 14],
      popupAnchor: [0, -14],
    });
    return L.marker([lat, lng], { icon, title: item.title })
      .addTo(map)
      .bindPopup(popupHtml(item, isApprox), { maxWidth: 250 });
  }

  function initLeafletMap(container) {
    const exactItems = listingsForMap.filter(
      (l) => !l.isPlaceholderLocation && l.geometry && Array.isArray(l.geometry.coordinates) && l.geometry.coordinates.length === 2
    );
    const placeholderItems = listingsForMap.filter((l) => l.isPlaceholderLocation);

    const map = L.map(container, { scrollWheelZoom: true });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);

    const points = [];
    const markerMap = new Map();

    exactItems.forEach((item) => {
      const [lng, lat] = item.geometry.coordinates;
      points.push([lat, lng]);
      markerMap.set(item._id, addPriceMarker(map, item, lat, lng, false));
    });

    if (points.length === 1) map.setView(points[0], 12);
    else if (points.length > 1) map.fitBounds(points, { padding: [48, 48] });
    else map.setView([20, 0], 2);

    if (placeholderItems.length) {
      setStatus(
        '<i class="fa-solid fa-circle-info me-2" aria-hidden="true"></i>' +
          "<strong>" + placeholderItems.length + "</strong> " +
          (placeholderItems.length === 1 ? "stay has" : "stays have") +
          " placeholder coordinates in the database instead of exact GPS pins. Click <strong>Locate</strong> below to resolve any stay by address.",
        true
      );
      renderUnmappedList(map, placeholderItems, markerMap);
    } else if (exactItems.length) {
      setStatus(
        '<i class="fa-solid fa-circle-check me-2" aria-hidden="true"></i>' +
          "Showing " + exactItems.length + " mapped " + (exactItems.length === 1 ? "stay." : "stays."),
        false
      );
    }
  }

  function renderUnmappedList(map, items, markerMap) {
    const host = document.getElementById("unmapped-list");
    if (!host) return;
    host.hidden = false;

    const cards = items
      .map(
        (item) => `
      <div class="unmapped-item" data-unmapped-id="${escapeHtml(item._id)}">
        <div class="unmapped-meta">
          <div class="fw-semibold">${escapeHtml(item.title)}</div>
          <div class="small text-muted">${escapeHtml(item.location)}, ${escapeHtml(item.country)} &middot; &#8377;${Number(item.price || 0).toLocaleString("en-IN")} / night</div>
        </div>
        <div class="d-flex gap-2 flex-shrink-0">
          <button type="button" class="btn btn-outline-dark btn-sm" data-locate-id="${escapeHtml(item._id)}">
            <i class="fa-solid fa-location-crosshairs me-1"></i>Locate
          </button>
          <a href="/listings/${escapeHtml(item._id)}${window.location.search}" class="btn btn-brand btn-sm">View</a>
        </div>
      </div>`
      )
      .join("");

    host.innerHTML =
      '<div class="d-flex align-items-center justify-content-between mb-2">' +
      '<h3 class="h6 mb-0 fw-semibold">Stays with approximate locations</h3>' +
      '<span class="small text-muted">Resolved on demand from address</span>' +
      "</div>" +
      '<div class="unmapped-grid">' + cards + "</div>";

    host.querySelectorAll("[data-locate-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.locateId;
        const item = items.find((x) => x._id === id);
        if (!item) return;

        if (markerMap.has(id)) {
          const existing = markerMap.get(id);
          map.setView(existing.getLatLng(), 11, { animate: true });
          existing.openPopup();
          return;
        }

        const origHtml = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Finding...';

        const cacheKey = "wl_geo_" + id;
        const showResolved = (lat, lng) => {
          const marker = addPriceMarker(map, item, lat, lng, true);
          markerMap.set(id, marker);
          map.setView([lat, lng], 11, { animate: true });
          marker.openPopup();
          btn.disabled = false;
          btn.innerHTML = '<i class="fa-solid fa-map-pin me-1"></i>Show pin';
          const mapEl = document.getElementById("search-map");
          if (mapEl) mapEl.scrollIntoView({ behavior: "smooth", block: "center" });
        };

        try {
          const cached = sessionStorage.getItem(cacheKey);
          if (cached) {
            const parsed = JSON.parse(cached);
            if (parsed && Array.isArray(parsed.coordinates)) {
              const [lng, lat] = parsed.coordinates.map(Number);
              if (Number.isFinite(lat) && Number.isFinite(lng)) {
                showResolved(lat, lng);
                return;
              }
            }
          }
        } catch (e) {}

        fetch("/listings/" + encodeURIComponent(id) + "/location", {
          headers: { Accept: "application/json" },
        })
          .then((r) => r.json())
          .then((data) => {
            if (data && data.ok && Array.isArray(data.coordinates)) {
              const [lng, lat] = data.coordinates.map(Number);
              if (Number.isFinite(lat) && Number.isFinite(lng)) {
                try {
                  sessionStorage.setItem(cacheKey, JSON.stringify({ coordinates: [lng, lat] }));
                } catch (e) {}
                showResolved(lat, lng);
                return;
              }
            }
            btn.disabled = false;
            btn.innerHTML = '<i class="fa-solid fa-circle-exclamation me-1"></i>Not found';
            setTimeout(() => { btn.innerHTML = origHtml; }, 2200);
          })
          .catch(() => {
            btn.disabled = false;
            btn.innerHTML = origHtml;
          });
      });
    });
  }

  function initSearchMap() {
    const mapContainer = document.getElementById("search-map");
    if (!mapContainer || typeof listingsForMap === "undefined") return;

    if (!listingsForMap.length) {
      showMapError("No properties match your current filters.");
      return;
    }

    if (typeof L !== "undefined") {
      initLeafletMap(mapContainer);
      return;
    }

    showMapError("Map library failed to load. Please use the list view.");
  }

  if (document.getElementById("search-map")) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", initSearchMap);
    } else {
      initSearchMap();
    }
  }
})();

// Leaflet Map Integration for Property Detail Page
// Honestly detects placeholder coordinates (e.g., [80, 16] shared by legacy sample records)
// and resolves the real city/area via /listings/:id/location without mutating MongoDB.
(function () {
  "use strict";

  function isValidCoordinates(lat, lng) {
    return (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180
    );
  }

  function escapeHtml(text) {
    const htmlMap = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" };
    return String(text || "").replace(/[&<>"']/g, (m) => htmlMap[m]);
  }

  function createHotelMarker() {
    return L.divIcon({
      className: "pin",
      html: '<span><i class="fa-solid fa-house"></i></span>',
      iconSize: [44, 44],
      iconAnchor: [22, 22],
      popupAnchor: [0, -24],
    });
  }

  function setCaption(message, isWarning) {
    const el = document.getElementById("map-caption");
    if (!el) return;
    el.hidden = false;
    el.className = "map-status-note mb-3" + (isWarning ? " is-warning" : "");
    el.innerHTML =
      '<i class="fa-solid ' +
      (isWarning ? "fa-circle-info" : "fa-circle-check") +
      ' me-2" aria-hidden="true"></i>' +
      escapeHtml(message);
  }

  function showError(message, address) {
    const mapContainer = document.getElementById("map");
    if (!mapContainer) return;
    const searchUrl =
      "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(address || "");
    mapContainer.innerHTML =
      '<div class="map-error" role="alert">' +
      '<i class="fa-solid fa-map-location-dot fa-2x mb-2"></i>' +
      '<p class="fw-semibold mb-1">Interactive map unavailable</p>' +
      '<p class="small mb-3">' + escapeHtml(message) + "</p>" +
      (address
        ? '<a class="btn btn-outline-dark btn-sm" target="_blank" rel="noopener noreferrer" href="' +
          searchUrl +
          '"><i class="fa-solid fa-diamond-turn-right me-1"></i>Search on Google Maps</a>'
        : "") +
      "</div>";
  }

  function renderMapAt(latitude, longitude, isApproximate) {
    const mapContainer = document.getElementById("map");
    if (!mapContainer) return;
    mapContainer.innerHTML = "";

    const map = L.map("map", { scrollWheelZoom: false }).setView(
      [latitude, longitude],
      isApproximate ? 12 : 14
    );

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    L.circle([latitude, longitude], {
      color: "#ff385c",
      fillColor: "#ff385c",
      fillOpacity: 0.12,
      radius: isApproximate ? 3500 : 1800,
      weight: 1.5,
    }).addTo(map);

    const marker = L.marker([latitude, longitude], {
      icon: createHotelMarker(),
      title: hotelData.title,
    }).addTo(map);

    const popupContent =
      '<div class="map-popup">' +
      '<h3 class="popup-title">' + escapeHtml(hotelData.title) + "</h3>" +
      '<p class="popup-location">' +
      escapeHtml(hotelData.location) +
      (hotelData.country ? ", " + escapeHtml(hotelData.country) : "") +
      "</p>" +
      (isApproximate
        ? '<p class="small text-muted mb-1">Approximate area from address</p>'
        : "") +
      '<p class="popup-price">&#8377;' +
      Number(hotelData.price || 0).toLocaleString("en-IN") +
      " / night</p>" +
      "</div>";

    marker.bindPopup(popupContent, { maxWidth: 260 });
    L.control.scale().addTo(map);

    // Update directions button to use the resolved location
    const dirLink = document.getElementById("directions-link");
    if (dirLink) {
      dirLink.href =
        "https://www.google.com/maps/dir/?api=1&destination=" +
        encodeURIComponent(latitude + "," + longitude);
    }
  }

  function resolveAndRender(address) {
    const mapContainer = document.getElementById("map");
    if (mapContainer) {
      mapContainer.innerHTML =
        '<div class="map-error"><div class="spinner-border spinner-border-sm mb-2" role="status"></div>' +
        '<p class="small mb-0">Looking up approximate map location for ' +
        escapeHtml(address) +
        "...</p></div>";
    }

    const cacheKey = "wl_geo_" + (hotelData.id || address);
    try {
      const cached = sessionStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && Array.isArray(parsed.coordinates)) {
          const [lng, lat] = parsed.coordinates.map(Number);
          if (isValidCoordinates(lat, lng)) {
            setCaption(
              "Showing approximate area resolved from address (stored database coordinates are placeholder values).",
              true
            );
            renderMapAt(lat, lng, true);
            return;
          }
        }
      }
    } catch (e) {}

    if (!hotelData.resolveUrl) {
      showError("Stored coordinates are placeholders and cannot be resolved automatically.", address);
      return;
    }

    fetch(hotelData.resolveUrl, { headers: { Accept: "application/json" } })
      .then((r) => r.json())
      .then((data) => {
        if (data && data.ok && Array.isArray(data.coordinates)) {
          const [lng, lat] = data.coordinates.map(Number);
          if (isValidCoordinates(lat, lng)) {
            try {
              sessionStorage.setItem(cacheKey, JSON.stringify({ coordinates: [lng, lat] }));
            } catch (e) {}
            setCaption(
              data.source === "geocoded"
                ? "Showing approximate area resolved from address (" +
                  (hotelData.location || "") +
                  (hotelData.country ? ", " + hotelData.country : "") +
                  "). Stored database coordinates are placeholder values."
                : "Showing saved property location.",
              data.source === "geocoded"
            );
            renderMapAt(lat, lng, data.source === "geocoded");
            return;
          }
        }
        showError(
          (data && data.message) || "Exact coordinates are not available for this property yet.",
          address
        );
      })
      .catch(() => {
        showError("Could not reach the location service right now.", address);
      });
  }

  function initializeMap() {
    if (typeof hotelData === "undefined") return;
    const address = [hotelData.location, hotelData.country].filter(Boolean).join(", ");

    if (typeof L === "undefined") {
      showError("Map library failed to load.", address);
      return;
    }

    const coords = hotelLocation && Array.isArray(hotelLocation.coordinates)
      ? hotelLocation.coordinates.map(Number)
      : null;
    const hasValidStored = coords && coords.length === 2 && isValidCoordinates(coords[1], coords[0]);

    if (hasValidStored && !hotelData.isPlaceholderLocation) {
      renderMapAt(coords[1], coords[0], false);
      return;
    }

    // Stored coordinates are missing or placeholder (e.g. [80, 16]). Resolve honestly by address.
    resolveAndRender(address);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initializeMap);
  } else {
    initializeMap();
  }
})();

const { Client } = require("@googlemaps/google-maps-services-js");

const geocodingClient = new Client({});
const geocodeCache = new Map();
let lastNominatimCall = 0;
let googleDisabledUntil = 0;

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

// Known placeholder/fallback coordinate pairs that do NOT represent actual property addresses.
// In the existing sample DB, all 29 listings share [80, 16] (Andhra Pradesh, India).
function isPlaceholderCoords(coords) {
  if (!Array.isArray(coords) || coords.length !== 2) return true;
  const lng = Number(coords[0]);
  const lat = Number(coords[1]);
  if (!isValidCoordinates(lat, lng)) return true;
  if (lng === 0 && lat === 0) return true;
  if (lng === 80 && lat === 16) return true;
  if (Math.abs(lng - 77.209) < 0.0001 && Math.abs(lat - 28.6139) < 0.0001) return true;
  return false;
}

async function geocodeAddress(location, country) {
  const mapToken = process.env.MAP_TOKEN;
  if (!mapToken || Date.now() < googleDisabledUntil) {
    return null;
  }

  const address = country ? `${location}, ${country}` : location;

  try {
    const response = await geocodingClient.geocode({
      params: { address, key: mapToken },
    });

    if (response.data.status !== "OK" || !response.data.results.length) {
      console.warn(`Google geocode failed for "${address}": ${response.data.status}`);
      return null;
    }

    const { lat, lng } = response.data.results[0].geometry.location;
    if (!isValidCoordinates(lat, lng)) return null;
    return {
      type: "Point",
      coordinates: [lng, lat],
      label: response.data.results[0].formatted_address || address,
      provider: "google",
    };
  } catch (err) {
    const status = err.response && err.response.data ? err.response.data.status : err.message;
    if (status === "REQUEST_DENIED") {
      // Avoid repeating denied billing/auth calls on every request for 15 minutes.
      googleDisabledUntil = Date.now() + 15 * 60 * 1000;
    }
    console.warn(`Google geocoding unavailable for "${address}": ${status}`);
    return null;
  }
}

// Rate-limited, cached OpenStreetMap Nominatim lookup (no API key required).
async function geocodeWithNominatim(location, country) {
  const address = [location, country].filter(Boolean).join(", ").trim();
  if (!address) return null;

  const cacheKey = address.toLowerCase();
  if (geocodeCache.has(cacheKey)) {
    return geocodeCache.get(cacheKey);
  }

  // Respect Nominatim's 1 req/sec usage policy
  const waitMs = Math.max(0, 1050 - (Date.now() - lastNominatimCall));
  if (waitMs > 0) {
    await new Promise((r) => setTimeout(r, waitMs));
  }
  lastNominatimCall = Date.now();

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(address)}`;
    const response = await fetch(url, {
      headers: { "User-Agent": "WanderLustHotelBookingApp/1.0" },
    });
    if (!response.ok) {
      console.warn(`Nominatim HTTP ${response.status} for "${address}"`);
      return null;
    }
    const data = await response.json();
    if (!Array.isArray(data) || !data.length) {
      geocodeCache.set(cacheKey, null);
      return null;
    }
    const lat = parseFloat(data[0].lat);
    const lng = parseFloat(data[0].lon);
    if (!isValidCoordinates(lat, lng)) return null;

    const result = {
      type: "Point",
      coordinates: [lng, lat],
      label: data[0].display_name || address,
      provider: "nominatim",
    };
    geocodeCache.set(cacheKey, result);
    return result;
  } catch (err) {
    console.warn(`Nominatim geocoding failed for "${address}": ${err.message}`);
    return null;
  }
}

// Try Google (if MAP_TOKEN works with billing enabled), then fall back to Nominatim.
async function resolveAddressCoordinates(location, country) {
  const address = [location, country].filter(Boolean).join(", ").trim();
  const cacheKey = address.toLowerCase();
  if (cacheKey && geocodeCache.has(cacheKey)) {
    return geocodeCache.get(cacheKey);
  }
  const google = await geocodeAddress(location, country);
  if (google) {
    if (cacheKey) geocodeCache.set(cacheKey, google);
    return google;
  }
  return geocodeWithNominatim(location, country);
}

module.exports = {
  isValidCoordinates,
  isPlaceholderCoords,
  geocodeAddress,
  geocodeWithNominatim,
  resolveAddressCoordinates,
};

const Booking = require("../models/booking");

const GST_RATE = 0.18;

// Keyword rules used ONLY when a legacy MongoDB record still has the schema default
// category ("rooms"), so every category filter returns relevant real DB listings
// without mutating or deleting any database documents.
const CATEGORY_PATTERNS = {
  beach: /\b(beach|beachfront|coast|coastal|ocean|island|malibu|cancun|bali|phuket|mykonos|maldives|fiji)\b/i,
  mountains: /\b(mountain|alps|aspen|banff|montana|chalet|ski|lake tahoe|verbier|highlands)\b/i,
  cities: /\b(city|downtown|tokyo|miami|amsterdam|boston|charleston|new york|los angeles|dubai|apartment|loft|brownstone|penthouse)\b/i,
  castles: /\b(castle|villa|historic|brownstone|canal house)\b/i,
  pools: /\b(pool|penthouse|luxury|tropical|resort|oasis|maldives|phuket|dubai)\b/i,
  camping: /\b(camp|cabin|log cabin|treehouse|lakefront|rustic)\b/i,
  forest: /\b(forest|treehouse|nature|treetops|costa rica|cotswolds|montana)\b/i,
  snowy: /\b(snow|ski|ski-in|verbier|aspen|chalet)\b/i,
  birds: /\b(bird|safari|serengeti|wildlife|nature)\b/i,
  igloo: /\b(igloo)\b/i,
  domes: /\b(dome|domes)\b/i,
  rooms: /\b(room|rooms|apartment|loft|cottage|brownstone|house|bungalow|villa|cabin|penthouse)\b/i,
};

function getAverageRating(reviews = []) {
  if (!reviews.length) return 0;
  const sum = reviews.reduce((acc, r) => acc + (r.rating || 0), 0);
  return sum / reviews.length;
}

function calculateNights(checkIn, checkOut) {
  const start = new Date(checkIn);
  const end = new Date(checkOut);
  const msPerDay = 1000 * 60 * 60 * 24;
  return Math.ceil((end - start) / msPerDay);
}

function calculateTotals(pricePerNight, nights) {
  const subtotal = pricePerNight * nights;
  const tax = Math.round(subtotal * GST_RATE);
  const total = subtotal + tax;
  return { subtotal, tax, total, nights };
}

async function isListingAvailable(listingId, checkIn, checkOut, excludeBookingId) {
  const query = {
    listing: listingId,
    status: { $in: ["pending", "confirmed"] },
    paymentStatus: { $ne: "failed" },
    checkIn: { $lt: new Date(checkOut) },
    checkOut: { $gt: new Date(checkIn) },
  };

  if (excludeBookingId) {
    query._id = { $ne: excludeBookingId };
  }

  const conflict = await Booking.findOne(query);
  return !conflict;
}

function parseNonNegativeNumber(raw) {
  if (raw === undefined || raw === null || String(raw).trim() === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function parseSearchFilters(query) {
  let minPrice = parseNonNegativeNumber(query.minPrice);
  let maxPrice = parseNonNegativeNumber(query.maxPrice);
  let minRating = parseNonNegativeNumber(query.minRating);
  if (minRating != null && minRating > 5) minRating = 5;

  const rawCategory = typeof query.category === "string" ? query.category.trim().toLowerCase() : "";
  const category = rawCategory === "trending" ? "" : rawCategory;

  const guestsParsed = parseInt(query.guests, 10);
  const guests = Number.isFinite(guestsParsed) && guestsParsed >= 1 ? Math.min(guestsParsed, 50) : 1;

  return {
    search: (typeof query.search === "string" ? query.search : "").trim(),
    category,
    minPrice,
    maxPrice,
    minRating,
    view: query.view === "map" ? "map" : "list",
    checkIn: typeof query.checkIn === "string" ? query.checkIn.trim() : "",
    checkOut: typeof query.checkOut === "string" ? query.checkOut.trim() : "",
    guests,
  };
}

function buildFilterQuery(filters) {
  const andConditions = [];

  if (filters.search) {
    const escaped = filters.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");
    andConditions.push({
      $or: [
        { location: regex },
        { country: regex },
        { title: regex },
        { description: regex },
      ],
    });
  }

  if (filters.category && filters.category !== "trending") {
    const pattern = CATEGORY_PATTERNS[filters.category];
    if (filters.category === "rooms") {
      // MongoDB matches missing fields against null; schema default "rooms" may not be persisted.
      andConditions.push({ category: { $in: ["rooms", null, ""] } });
    } else if (pattern) {
      // Match explicit category OR legacy records still carrying default "rooms" whose text matches.
      andConditions.push({
        $or: [
          { category: filters.category },
          {
            category: { $in: ["rooms", null, ""] },
            $or: [
              { title: pattern },
              { description: pattern },
              { location: pattern },
              { country: pattern },
            ],
          },
        ],
      });
    } else {
      andConditions.push({ category: filters.category });
    }
  }

  if (filters.minPrice != null || filters.maxPrice != null) {
    const priceQuery = {};
    if (filters.minPrice != null) priceQuery.$gte = filters.minPrice;
    if (filters.maxPrice != null) priceQuery.$lte = filters.maxPrice;
    andConditions.push({ price: priceQuery });
  }

  if (!andConditions.length) return {};
  if (andConditions.length === 1) return andConditions[0];
  return { $and: andConditions };
}

function buildQueryString(filters, overrides = {}) {
  const merged = { ...filters, ...overrides };
  const params = new URLSearchParams();
  Object.entries(merged).forEach(([key, value]) => {
    if (value !== null && value !== undefined && value !== "") {
      params.set(key, String(value));
    }
  });
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

module.exports = {
  GST_RATE,
  CATEGORY_PATTERNS,
  getAverageRating,
  calculateNights,
  calculateTotals,
  isListingAvailable,
  parseSearchFilters,
  buildFilterQuery,
  buildQueryString,
};

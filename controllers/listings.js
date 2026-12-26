const mongoose = require("mongoose");
const Listing = require("../models/listing");
const Booking = require("../models/booking");
const Review = require("../models/review");
const ExpressError = require("../utils/ExpressError.js");
const {
  GST_RATE,
  getAverageRating,
  calculateNights,
  calculateTotals,
  isListingAvailable,
  parseSearchFilters,
  buildFilterQuery,
  buildQueryString,
} = require("../utils/bookingHelpers.js");
const {
  isValidCoordinates,
  isPlaceholderCoords,
  resolveAddressCoordinates,
} = require("../utils/geocode.js");

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function cleanAmenities(value) {
  return [].concat(value || []).filter((item) => typeof item === "string" && item.trim());
}

function cleanListingBody(body) {
  const data = { ...body };
  delete data.image;
  delete data.latitude;
  delete data.longitude;
  if (!data.category) delete data.category;
  if (!data.maxGuests) delete data.maxGuests;
  if (data.amenities !== undefined) data.amenities = cleanAmenities(data.amenities);
  return data;
}

module.exports.index = async (req, res) => {
  const filters = parseSearchFilters(req.query);
  const priceRangeError =
    filters.minPrice != null &&
    filters.maxPrice != null &&
    filters.minPrice > filters.maxPrice;

  let allListings = [];
  const hasDates =
    DATE_RE.test(filters.checkIn) &&
    DATE_RE.test(filters.checkOut) &&
    calculateNights(filters.checkIn, filters.checkOut) >= 1;

  if (!priceRangeError) {
    const query = buildFilterQuery(filters);

    if (filters.guests > 1) {
      const guestClause = {
        $or: [
          { maxGuests: { $gte: filters.guests } },
          { maxGuests: { $exists: false } },
        ],
      };
      if (query.$and) query.$and.push(guestClause);
      else if (Object.keys(query).length) {
        const existing = { ...query };
        Object.keys(query).forEach((k) => delete query[k]);
        query.$and = [existing, guestClause];
      } else {
        Object.assign(query, guestClause);
      }
    }

    if (hasDates) {
      const busyIds = await Booking.find({
        status: { $in: ["pending", "confirmed"] },
        paymentStatus: { $ne: "failed" },
        checkIn: { $lt: new Date(filters.checkOut) },
        checkOut: { $gt: new Date(filters.checkIn) },
      }).distinct("listing");
      if (busyIds.length) query._id = { $nin: busyIds };
    }

    const found = await Listing.find(query).populate("reviews");

    allListings = found.map((doc) => {
      const listing = doc.toObject();
      listing.avgRating = getAverageRating(doc.reviews);
      listing.reviewCount = doc.reviews ? doc.reviews.length : 0;
      listing.isPlaceholderLocation = isPlaceholderCoords(
        listing.geometry && listing.geometry.coordinates
      );
      return listing;
    });

    if (filters.minRating != null) {
      allListings = allListings.filter((l) => l.avgRating >= filters.minRating);
    }
  }

  const listingsForMap = allListings.map((l) => ({
    _id: String(l._id),
    title: l.title,
    location: l.location,
    country: l.country,
    price: l.price,
    image: l.image && l.image.url ? l.image.url : "",
    rating: l.avgRating,
    isPlaceholderLocation: Boolean(l.isPlaceholderLocation),
    geometry: l.geometry || null,
  }));

  const isFiltered = Boolean(
    filters.search ||
      filters.category ||
      filters.minPrice != null ||
      filters.maxPrice != null ||
      filters.minRating != null ||
      hasDates ||
      filters.guests > 1
  );

  let stats = null;
  if (!isFiltered) {
    const [stays, countries, reviews] = await Promise.all([
      Listing.countDocuments({}),
      Listing.distinct("country"),
      Review.countDocuments({}),
    ]);
    stats = { stays, countries: countries.filter(Boolean).length, reviews };
  }

  res.render("listings/index.ejs", {
    allListings,
    filters,
    isFiltered,
    hasDates,
    priceRangeError,
    listingsForMap,
    stats,
    gstRate: GST_RATE,
    buildQueryString,
    mapApiKey: process.env.GOOGLE_MAPS_API_KEY || "",
  });
};

module.exports.renderNewForm = (req, res) => {
  res.render("listings/new.ejs");
};

module.exports.showListing = async (req, res) => {
  const { id } = req.params;
  const listing = mongoose.isValidObjectId(id)
    ? await Listing.findById(id)
        .populate({ path: "reviews", populate: { path: "author" } })
        .populate("owner")
    : null;

  if (!listing) {
    req.flash("error", "listing you requested for, does not exist");
    return res.redirect("/listings");
  }

  const today = new Date().toISOString().slice(0, 10);
  let checkIn = DATE_RE.test(req.query.checkIn || "") ? req.query.checkIn : "";
  let checkOut = DATE_RE.test(req.query.checkOut || "") ? req.query.checkOut : "";
  if (!checkIn || !checkOut || checkIn < today || calculateNights(checkIn, checkOut) < 1) {
    checkIn = "";
    checkOut = "";
  }
  const maxGuests = listing.maxGuests || 4;
  const guests = Math.min(Math.max(parseInt(req.query.guests, 10) || 1, 1), maxGuests);

  const coords = listing.geometry && listing.geometry.coordinates;
  const isPlaceholderLocation = isPlaceholderCoords(coords);

  res.render("listings/show.ejs", {
    listing,
    avgRating: getAverageRating(listing.reviews),
    reviewCount: listing.reviews ? listing.reviews.length : 0,
    maxGuests,
    gstRate: GST_RATE,
    isPlaceholderLocation,
    bookingDefaults: { checkIn, checkOut, guests },
  });
};

// Read-only JSON endpoint to resolve real map coordinates when a listing has placeholder coords.
// Does NOT modify the MongoDB document.
module.exports.resolveLocation = async (req, res) => {
  const { id } = req.params;
  const listing = mongoose.isValidObjectId(id) ? await Listing.findById(id) : null;
  if (!listing) {
    return res.status(404).json({ ok: false, message: "Listing not found." });
  }

  const stored = listing.geometry && listing.geometry.coordinates;
  if (!isPlaceholderCoords(stored)) {
    return res.json({
      ok: true,
      source: "stored",
      coordinates: stored,
      label: [listing.location, listing.country].filter(Boolean).join(", "),
    });
  }

  const resolved = await resolveAddressCoordinates(listing.location, listing.country);
  if (resolved) {
    return res.json({
      ok: true,
      source: "geocoded",
      provider: resolved.provider,
      coordinates: resolved.coordinates,
      label: resolved.label,
    });
  }

  return res.json({
    ok: false,
    source: "unavailable",
    coordinates: null,
    label: [listing.location, listing.country].filter(Boolean).join(", "),
    message: "Could not resolve coordinates from the listing address right now.",
  });
};

module.exports.createListing = async (req, res) => {
  try {
    const newListing = new Listing(cleanListingBody(req.body.listing));
    newListing.owner = req.user._id;

    if (req.file) {
      newListing.image = { url: req.file.path, filename: req.file.filename };
    }

    const lat = parseFloat(req.body.listing.latitude);
    const lng = parseFloat(req.body.listing.longitude);

    if (isValidCoordinates(lat, lng)) {
      newListing.geometry = { type: "Point", coordinates: [lng, lat] };
    } else {
      const resolved = await resolveAddressCoordinates(
        req.body.listing.location,
        req.body.listing.country
      );
      if (resolved) {
        newListing.geometry = { type: "Point", coordinates: resolved.coordinates };
      } else {
        // Explicit fallback marker [0, 0] flagged as placeholder by isPlaceholderCoords
        newListing.geometry = { type: "Point", coordinates: [0, 0] };
      }
    }

    await newListing.save();
    req.flash("success", "New Listing Created!");
    res.redirect(`/listings/${newListing._id}`);
  } catch (err) {
    console.error("Create listing failed:", err.message);
    req.flash("error", "Failed to create listing.");
    res.redirect("/listings/new");
  }
};

module.exports.renderEditForm = async (req, res) => {
  const { id } = req.params;
  const listing = mongoose.isValidObjectId(id) ? await Listing.findById(id) : null;
  if (!listing) {
    req.flash("error", "listing does not exist");
    return res.redirect("/listings");
  }

  let originalImageUrl = listing.image && listing.image.url ? listing.image.url : res.locals.placeholderImage;
  if (/res\.cloudinary\.com/.test(originalImageUrl)) {
    originalImageUrl = originalImageUrl.replace("/upload", "/upload/w_400,h_240,c_fill");
  }
  res.render("listings/edit.ejs", { listing, originalImageUrl });
};

module.exports.updateListing = async (req, res) => {
  const { id } = req.params;
  const existing = await Listing.findById(id);
  if (!existing) {
    req.flash("error", "listing does not exist");
    return res.redirect("/listings");
  }

  const updates = cleanListingBody(req.body.listing);
  const locationChanged =
    updates.location !== existing.location || updates.country !== existing.country;

  if (locationChanged && updates.location) {
    const resolved = await resolveAddressCoordinates(updates.location, updates.country);
    if (resolved) {
      updates.geometry = { type: "Point", coordinates: resolved.coordinates };
    }
  }

  const listing = await Listing.findByIdAndUpdate(id, updates, { new: true });
  if (typeof req.file !== "undefined") {
    listing.image = { url: req.file.path, filename: req.file.filename };
    await listing.save();
  }
  req.flash("success", "listing updated");
  res.redirect(`/listings/${id}`);
};

module.exports.destroyListing = async (req, res) => {
  const { id } = req.params;
  const deletedListing = await Listing.findByIdAndDelete(id);
  if (!deletedListing) {
    throw new ExpressError(404, "Listing not found");
  }
  req.flash("success", "Listing Deleted");
  res.redirect("/listings");
};

module.exports.checkAvailability = async (req, res) => {
  const { id } = req.params;
  const source = { ...req.query, ...(req.body || {}) };
  const { checkIn, checkOut } = source;

  const listing = mongoose.isValidObjectId(id) ? await Listing.findById(id) : null;
  if (!listing) {
    return res.status(404).json({ ok: false, available: false, message: "Listing not found." });
  }

  if (!DATE_RE.test(checkIn || "") || !DATE_RE.test(checkOut || "")) {
    return res.json({ ok: false, available: false, message: "Please choose your dates." });
  }

  const nights = calculateNights(checkIn, checkOut);
  if (nights < 1) {
    return res.json({ ok: false, available: false, message: "Check-out must be after check-in." });
  }

  const maxGuests = listing.maxGuests || 4;
  if (Number(source.guests) > maxGuests) {
    return res.json({
      ok: false,
      available: false,
      message: `This property accommodates up to ${maxGuests} guests.`,
    });
  }

  const available = await isListingAvailable(id, checkIn, checkOut);
  const totals = calculateTotals(listing.price, nights);

  res.json({
    ok: true,
    available,
    nights,
    pricePerNight: listing.price,
    gstRate: GST_RATE,
    ...totals,
    message: available ? "These dates are available." : "Sorry, these dates are already booked.",
  });
};

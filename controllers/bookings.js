const Booking = require("../models/booking");
const Listing = require("../models/listing");
const ExpressError = require("../utils/ExpressError.js");
const {
  calculateNights,
  calculateTotals,
  isListingAvailable,
  parseSearchFilters,
  buildQueryString,
} = require("../utils/bookingHelpers.js");

module.exports.createBooking = async (req, res) => {
  const { id } = req.params;
  const { checkIn, checkOut, guests } = req.body.booking;

  const listing = await Listing.findById(id);
  if (!listing) {
    req.flash("error", "Hotel not found.");
    return res.redirect("/listings");
  }

  const nights = calculateNights(checkIn, checkOut);
  if (nights < 1) {
    req.flash("error", "Check-out must be after check-in.");
    return res.redirect(`/listings/${id}`);
  }

  if (Number(guests) > listing.maxGuests) {
    req.flash(
      "error",
      `This property accommodates up to ${listing.maxGuests} guests.`
    );
    return res.redirect(`/listings/${id}`);
  }

  const available = await isListingAvailable(id, checkIn, checkOut);
  if (!available) {
    req.flash("error", "These dates are no longer available. Please choose different dates.");
    return res.redirect(`/listings/${id}`);
  }

  const { subtotal, tax, total } = calculateTotals(listing.price, nights);

  const booking = new Booking({
    listing: id,
    guest: req.user._id,
    checkIn: new Date(checkIn),
    checkOut: new Date(checkOut),
    guests: Number(guests),
    nights,
    subtotal,
    tax,
    total,
    status: "pending",
    paymentStatus: "unpaid",
  });

  await booking.save();
  res.redirect(`/bookings/${booking._id}/payment`);
};

module.exports.renderPayment = async (req, res) => {
  const booking = await Booking.findById(req.params.id)
    .populate("listing")
    .populate("guest");

  if (!booking) {
    req.flash("error", "Booking not found.");
    return res.redirect("/bookings");
  }

  if (!booking.guest._id.equals(req.user._id)) {
    req.flash("error", "You do not have access to this booking.");
    return res.redirect("/bookings");
  }

  if (booking.paymentStatus === "paid") {
    return res.redirect(`/bookings/${booking._id}/confirmation`);
  }

  res.render("bookings/payment.ejs", { booking });
};

module.exports.processPayment = async (req, res) => {
  const booking = await Booking.findById(req.params.id).populate("listing");

  if (!booking) {
    req.flash("error", "Booking not found.");
    return res.redirect("/bookings");
  }

  if (!booking.guest.equals(req.user._id)) {
    req.flash("error", "You do not have access to this booking.");
    return res.redirect("/bookings");
  }

  const cardNumber = req.body.cardNumber.replace(/\s/g, "");

  // Simulate payment failure for test card ending in 0002
  if (cardNumber.endsWith("0002")) {
    booking.paymentStatus = "failed";
    booking.status = "cancelled";
    await booking.save();
    req.flash(
      "error",
      "Payment was declined. Please try a different card or contact your bank."
    );
    return res.redirect(`/bookings/${booking._id}/payment`);
  }

  const stillAvailable = await isListingAvailable(
    booking.listing._id,
    booking.checkIn,
    booking.checkOut,
    booking._id
  );

  if (!stillAvailable) {
    booking.status = "cancelled";
    booking.paymentStatus = "failed";
    await booking.save();
    req.flash(
      "error",
      "These dates were booked by someone else. Your payment was not processed."
    );
    return res.redirect(`/listings/${booking.listing._id}`);
  }

  booking.paymentStatus = "paid";
  booking.status = "confirmed";
  await booking.save();

  req.flash("success", "Payment successful! Your booking is confirmed.");
  res.redirect(`/bookings/${booking._id}/confirmation`);
};

module.exports.renderConfirmation = async (req, res) => {
  const booking = await Booking.findById(req.params.id)
    .populate("listing")
    .populate("guest");

  if (!booking) {
    req.flash("error", "Booking not found.");
    return res.redirect("/bookings");
  }

  if (!booking.guest._id.equals(req.user._id)) {
    req.flash("error", "You do not have access to this booking.");
    return res.redirect("/bookings");
  }

  res.render("bookings/confirmation.ejs", { booking });
};

module.exports.index = async (req, res) => {
  const bookings = await Booking.find({ guest: req.user._id })
    .populate("listing")
    .sort({ createdAt: -1 });

  res.render("bookings/index.ejs", { bookings });
};

module.exports.cancelBooking = async (req, res) => {
  const booking = await Booking.findById(req.params.id);

  if (!booking) {
    req.flash("error", "Booking not found.");
    return res.redirect("/bookings");
  }

  if (!booking.guest.equals(req.user._id)) {
    req.flash("error", "You do not have access to this booking.");
    return res.redirect("/bookings");
  }

  if (booking.status === "cancelled") {
    req.flash("error", "This booking is already cancelled.");
    return res.redirect("/bookings");
  }

  booking.status = "cancelled";
  if (booking.paymentStatus === "paid") {
    booking.paymentStatus = "refunded";
  }
  await booking.save();

  req.flash("success", "Your booking has been cancelled.");
  res.redirect("/bookings");
};

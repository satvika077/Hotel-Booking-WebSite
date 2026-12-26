const express = require("express");
const router = express.Router({ mergeParams: true });
const wrapAsync = require("../utils/wrapAsync.js");
const { isLoggedIn, validateBooking } = require("../middleware.js");
const bookingController = require("../controllers/bookings.js");

// After logging in, people are sent back to this URL with GET.
// Return them to the property page instead of a dead end.
router.get("/", (req, res) => res.redirect(`/listings/${req.params.id}`));

router.post(
  "/",
  isLoggedIn,
  validateBooking,
  wrapAsync(bookingController.createBooking)
);

module.exports = router;

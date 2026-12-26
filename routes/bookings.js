const express = require("express");
const router = express.Router();
const wrapAsync = require("../utils/wrapAsync.js");
const { isLoggedIn, validatePayment } = require("../middleware.js");
const bookingController = require("../controllers/bookings.js");

router.get("/", isLoggedIn, wrapAsync(bookingController.index));

router.get(
  "/:id/payment",
  isLoggedIn,
  wrapAsync(bookingController.renderPayment)
);

router.post(
  "/:id/payment",
  isLoggedIn,
  validatePayment,
  wrapAsync(bookingController.processPayment)
);

router.get(
  "/:id/confirmation",
  isLoggedIn,
  wrapAsync(bookingController.renderConfirmation)
);

router.post(
  "/:id/cancel",
  isLoggedIn,
  wrapAsync(bookingController.cancelBooking)
);

module.exports = router;

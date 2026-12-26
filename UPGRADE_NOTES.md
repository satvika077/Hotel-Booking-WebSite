# WanderLust upgrade notes

## Run it
    npm install
    node app.js          # then open http://localhost:8080

Your `.env` file is included unchanged. The original project is in `MyPro1_ORIGINAL_BACKUP.zip`.

## Where to change the look
Everything visual is controlled from `public/css/theme.css`:
colours, fonts, radius, shadows, spacing and all animation speeds.
Components live in `public/css/style.css`. To use your own hero photo, change `--hero-image`.

## New or changed files
- Design: `public/css/theme.css` (new), `public/css/style.css` (rewritten)
- Animation: `public/js/animations.js`, `datepicker.js`, `booking.js` (new), `ui.js` (rewritten)
- Maps: `public/js/map.js`, `searchMap.js` (restyled pins, search map falls back to Leaflet without a Google key)
- Views: every page under `views/` plus new `views/includes/{stars,stepper,hotel-card}.ejs`, `views/pages/{privacy,terms}.ejs`
- Backend repairs (see below): `controllers/listings.js`, `app.js`, `schema.js`, `middleware.js`,
  `routes/booking.js`, `controllers/users.js`, new `routes/pages.js`, `utils/amenities.js`, `utils/categories.js`

## Backend repairs (needed to make the app run at all)
1. `controllers/listings.js` only exported `createListing`. The listing routes call index, showListing,
   renderNewForm, renderEditForm, updateListing, destroyListing and checkAvailability, so the original crashed
   at startup ("argument handler must be a function"). These were restored, using your existing helpers
   in `utils/bookingHelpers.js` (search filters, availability, GST totals).
2. `app.js` never mounted `routes/bookings.js`, so every /bookings page was missing. It is now mounted.
   Also added: `/` redirects to `/listings`, a friendly 404 page, `/privacy` and `/terms`.
3. `schema.js`: the edit form sends amenities, but the validator rejected them. Amenities, category and
   maxGuests are now allowed, and empty latitude and longitude are accepted.
4. `createListing`: coordinates typed in the form are now used when valid; otherwise the address is looked up.
   A failed address lookup no longer fails the whole listing, it falls back to the default coordinates.
5. `routes/booking.js`: GET /listings/:id/bookings redirects to the property (after login the app returned
   people to that URL and it was a dead end).
6. `controllers/users.js`: `next` was used but not defined in signup.
7. Login required message said "to create listing" for every protected action. Now generic.

No database models or fields were changed.

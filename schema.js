const Joi=require('joi');
module.exports.listingSchema=Joi.object({
    listing: Joi.object({
        title:Joi.string().required(),
        description:Joi.string().required(),
        location: Joi.string().required(),
        country:Joi.string().required(),
        price:Joi.number().required().min(0),
        image:Joi.string().allow("",null),
       latitude:Joi.number().min(-90).max(90).allow("",null),
       longitude:Joi.number().min(-180).max(180).allow("",null),
       category:Joi.string().allow("",null),
       maxGuests:Joi.number().integer().min(1).max(50).allow("",null),
       amenities:Joi.array().items(Joi.string().allow("")).single()
    }).required()
});
module.exports.reviewSchema= Joi.object({
    review: Joi.object({
        rating:Joi.number().required().min(1).max(5),
        comment:Joi.string().required(),
      }).required(),
});

module.exports.reviewSchema = Joi.object({
  review: Joi.object({
    rating: Joi.number().required().min(1).max(5),
    comment: Joi.string().required(),
  }).required(),
});

module.exports.bookingSchema = Joi.object({
  booking: Joi.object({
    checkIn: Joi.date().required(),
    checkOut: Joi.date().required().greater(Joi.ref("checkIn")),
    guests: Joi.number().integer().min(1).required(),
  }).required(),
});

module.exports.paymentSchema = Joi.object({
  cardName: Joi.string().required(),
  cardNumber: Joi.string()
    .pattern(/^\d{13,19}$/)
    .required()
    .messages({ "string.pattern.base": "Card number must be 13 to 19 digits" }),
  expiry: Joi.string()
    .pattern(/^(0[1-9]|1[0-2])\/\d{2}$/)
    .required()
    .messages({ "string.pattern.base": "Expiry must be MM/YY" }),
  cvv: Joi.string()
    .pattern(/^\d{3,4}$/)
    .required(),
});

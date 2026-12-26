if (process.env.NODE_ENV !== "production") {
  require("dotenv").config();
}

const mongoose = require("mongoose");
const initData = require("./data.js");
const Listing = require("../models/listing.js");
const { geocodeAddress } = require("../utils/geocode.js");

const dbUrl = process.env.ATLASDB_URL;

const categoryRules = [
  { match: /castle|villa|historic/i, category: "castles" },
  { match: /mountain|alps|aspen|banff|montana|chalet|ski/i, category: "mountains" },
  { match: /beach|coast|ocean|malibu|cancun|bali|phuket|mykonos|maldives/i, category: "beach" },
  { match: /pool|penthouse|luxury|tropical/i, category: "pools" },
  { match: /camp|cabin|log|treehouse|forest|lakefront/i, category: "camping" },
  { match: /city|downtown|tokyo|miami|amsterdam|boston|charleston|apartment|loft/i, category: "cities" },
  { match: /snow|ski-in|verbier/i, category: "snowy" },
];

function inferCategory(listing) {
  const text = `${listing.title} ${listing.description}`;
  for (const rule of categoryRules) {
    if (rule.match.test(text)) return rule.category;
  }
  return "rooms";
}

async function main() {
  await mongoose.connect(dbUrl);
  console.log("Connected to DB");

  await Listing.deleteMany({});

  const ownerId = "689f09c255e55194c301ada5";
  let geocoded = 0;

  for (const item of initData.data) {
    const listing = {
      ...item,
      owner: ownerId,
      category: inferCategory(item),
      maxGuests: 4,
    };

    const geometry = await geocodeAddress(item.location, item.country);
    if (geometry) {
      listing.geometry = geometry;
      geocoded++;
    }

    await Listing.create(listing);
  }

  console.log(`Database initialized with ${initData.data.length} listings (${geocoded} geocoded).`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

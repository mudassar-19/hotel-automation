const { scrapeVenues } = require('./venue-base');

async function scrapeWeddingVenues(hotelContext, options) {
  return scrapeVenues(hotelContext, 'wedding', options);
}

module.exports = { scrapeWeddingVenues };

const { scrapeVenues } = require('./venue-base');

async function scrapeMeetingVenues(hotelContext, options) {
  return scrapeVenues(hotelContext, 'meeting', options);
}

module.exports = { scrapeMeetingVenues };

const { buildHotelContext } = require('../scraper/hotel-context');

async function scrape(sourceUrl, options) {
  return buildHotelContext(sourceUrl, options);
}

module.exports = { scrape };

const path = require('node:path');
const { validateOrThrow } = require('../services/validator');

const schema = path.resolve(__dirname, '../data/scraped-hotel.schema.json');

function validateHotel(record) {
  return validateOrThrow(record, schema);
}

module.exports = { validateHotel };

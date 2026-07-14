const path = require('node:path');
const { validateOrThrow } = require('../services/validator');

const contextSchema = path.resolve(__dirname, '../data/hotel-context.schema.json');

function validateHotelContext(context) {
  return validateOrThrow(context, contextSchema);
}

module.exports = { validateHotelContext };

const { enrichEntities } = require('../generator-factory'); module.exports = { generateRestaurants: (record, options) => enrichEntities(record, 'restaurants', 'restaurants/content', options) };

const { enrichEntities } = require('../generator-factory'); module.exports = { generateWeddings: (record, options) => enrichEntities(record, 'weddingVenues', 'weddings/content', options) };

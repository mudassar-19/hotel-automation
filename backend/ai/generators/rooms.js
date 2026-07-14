const { enrichEntities } = require('../generator-factory'); module.exports = { generateRooms: (record, options) => enrichEntities(record, 'rooms', 'rooms/content', options) };

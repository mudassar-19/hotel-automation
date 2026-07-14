const { enrichEntities } = require('../generator-factory'); module.exports = { generateMeetings: (record, options) => enrichEntities(record, 'meetingVenues', 'meetings/content', options) };

const { publishEntities } = require('./entity-publisher');
function meetingMeta(item) { return { venue_name: item.name, venue_capacity: item.capacity || '', venue_description: item.aiContent?.businessOverview || item.description || '' }; }
module.exports = { publishMeetings: (client, entities, options) => publishEntities(client, options.restBase, entities, meetingMeta, options), meetingMeta };

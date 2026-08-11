const { publishEntities } = require('./entity-publisher');
function meetingMeta(item, options = {}) { return { venue_name: item.name, venue_capacity: item.capacity || '', venue_description: item.aiContent?.businessOverview || item.description || '', ...(options.mediaId ? { venue_mainpic: options.mediaId } : {}) }; }
module.exports = { publishMeetings: (client, entities, options) => publishEntities(client, options.restBase, entities, meetingMeta, options), meetingMeta };

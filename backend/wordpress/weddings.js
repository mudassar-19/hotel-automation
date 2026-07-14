const { publishEntities } = require('./entity-publisher');
function weddingMeta(item) { return { venue_name: item.name, venue_capacity: item.capacity || '', venue_description: item.aiContent?.venueOverview || item.description || '' }; }
module.exports = { publishWeddings: (client, entities, options) => publishEntities(client, options.restBase, entities, weddingMeta, options), weddingMeta };

const { publishEntities } = require('./entity-publisher');
function restaurantMeta(item) { return { restaurant_name: item.name, restaurant_type: item.venueType || item.cuisine || '', restaurant_bar_info: item.aiContent?.seoDescription || item.description || '', hours: item.hours || '', serves: item.serves || '' }; }
module.exports = { publishRestaurants: (client, entities, options) => publishEntities(client, options.restBase, entities, restaurantMeta, options), restaurantMeta };

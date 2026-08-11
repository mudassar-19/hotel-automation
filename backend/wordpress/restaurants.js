const { publishEntities } = require('./entity-publisher');
function restaurantMeta(item, options = {}) { return { restaurant_name: item.name, restaurant_type: item.venueType || item.cuisine || '', restaurant_bar_info: item.aiContent?.seoDescription || item.description || '', ...(options.mediaId ? { restaurant_bar_mainpic: options.mediaId } : {}), hours: item.hours || '', serves: item.serves || '' }; }
module.exports = { publishRestaurants: (client, entities, options) => publishEntities(client, options.restBase, entities, restaurantMeta, options), restaurantMeta };

const { entityHtml } = require('./render');
function imageMediaId(image, options) { return image?.wordpressMediaId || image?.wordpress?.mediaId || options.mediaIdFor?.(image) || 0; }
async function publishEntities(client, restBase, entities, mapMeta, options = {}) {
  const results = [];
  for (const entity of entities || []) {
    const mediaId = imageMediaId(entity.images?.[0], options);
    const meta = mapMeta(entity, { ...options, mediaId });
    const body = { title: entity.name, status: options.status, meta, ...(options.preserveTemplate ? {} : { content: entityHtml(entity) }), ...(mediaId ? { featured_media: mediaId } : {}) };
    const result = await client.upsertPost(restBase, entity.slug, body); entity.wordpress = { ...(entity.wordpress || {}), id: result.post.id, restBase, slug: result.post.slug, link: result.post.link, action: result.action, metaKeys: Object.keys(body.meta || {}), expectedFeaturedMedia: mediaId || 0 }; results.push(entity.wordpress);
  }
  return results;
}
module.exports = { publishEntities };

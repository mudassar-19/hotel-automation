const { entityHtml } = require('./render');
async function publishEntities(client, restBase, entities, mapMeta, options = {}) {
  const results = [];
  for (const entity of entities || []) {
    const mediaId = options.mediaIdFor?.(entity.images?.[0]) || 0;
    const body = { title: entity.name, content: entityHtml(entity), status: options.status, meta: mapMeta(entity), ...(mediaId ? { featured_media: mediaId } : {}) };
    const result = await client.upsertPost(restBase, entity.slug, body); entity.wordpress = { ...(entity.wordpress || {}), id: result.post.id, restBase, slug: result.post.slug, link: result.post.link, action: result.action, metaKeys: Object.keys(body.meta || {}), expectedFeaturedMedia: mediaId || 0 }; results.push(entity.wordpress);
  }
  return results;
}
module.exports = { publishEntities };

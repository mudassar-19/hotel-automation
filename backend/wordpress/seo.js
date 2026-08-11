function rankMathMeta(seo, canonical) { return { rank_math_title: seo.metaTitle || seo.title, rank_math_description: seo.metaDescription || seo.description, rank_math_focus_keyword: seo.focusKeyword, rank_math_canonical_url: canonical || '', rank_math_facebook_title: seo.openGraphTitle || seo.title, rank_math_facebook_description: seo.openGraphDescription || seo.description }; }
async function publishSeo(client, restBase, post, seo) {
  if (!seo || !post?.id) return null; const meta = rankMathMeta(seo, post.link);
  try { await client.request('rank-math/v1/updateMeta', { method: 'POST', body: { objectID: post.id, objectType: 'post', meta } }); return { id: post.id, method: 'rank-math', meta }; }
  catch (error) { if (![404, 405].includes(error.status)) throw error; await client.updatePost(restBase, post.id, { meta }); return { id: post.id, method: 'post-meta', meta }; }
}
module.exports = { publishSeo, rankMathMeta };

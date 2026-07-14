const { paragraphs, faqHtml } = require('./render');
async function updatePageBySlug(client, slug, body) { const existing = await client.findBySlug('pages', slug); if (!existing) throw new Error(`Required WordPress page not found: ${slug}`); return client.updatePost('pages', existing.id, body); }
async function publishHomepage(client, record, options = {}) {
  const home = record.homepage; const content = `${paragraphs(home.heroTitle, home.heroSubtitle, home.overview, home.whyChoose, home.about, home.amenitiesSummary, home.nearbyAttractions)}${faqHtml(record.faqs)}`;
  const meta = { gold_subtitle: home.heroSubtitle, sentence_title: home.heroTitle, description: home.overview, home_whats_included_1: home.highlights?.slice(0, Math.ceil(home.highlights.length / 2)) || [], home_whats_included_2: home.highlights?.slice(Math.ceil(home.highlights.length / 2)) || [] };
  const page = await updatePageBySlug(client, options.slug || 'home', { content, meta, status: options.status }); record.wordpress ||= {}; record.wordpress.homepageId = page.id; return page;
}
module.exports = { publishHomepage, updatePageBySlug };

function escape(value) { return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function paragraphs(...values) { return values.filter(Boolean).map((value) => `<p>${escape(value)}</p>`).join('\n'); }
function faqHtml(faqs = []) { return faqs.map((item) => `<h3>${escape(item.question)}</h3>\n<p>${escape(item.answer)}</p>`).join('\n'); }
function entityHtml(entity) { const content = entity.aiContent || {}; const text = content.seoDescription || content.venueOverview || content.businessOverview || entity.description; const highlights = content.highlights?.length ? `<ul>${content.highlights.map((item) => `<li>${escape(item)}</li>`).join('')}</ul>` : ''; return `${paragraphs(text, content.shortDescription, content.diningExperience, content.weddingSuitability, content.eventSuitability)}${highlights}${faqHtml(content.faqs)}`; }
module.exports = { escape, paragraphs, faqHtml, entityHtml };

function validateEnrichedHotel(record) {
  const errors = [];
  for (const key of ['homepage', 'faqs', 'blogs', 'comparisons', 'seo', 'ai']) if (record[key] === undefined) errors.push(`Missing enriched field: ${key}`);
  for (const key of ['rooms', 'restaurants', 'weddingVenues', 'meetingVenues']) for (const entity of record[key] || []) {
    if (!entity.aiContent) errors.push(`Missing aiContent for ${key}:${entity.slug}`);
    else if (entity.aiContent.slug !== entity.slug) errors.push(`AI slug mismatch for ${key}:${entity.slug}`);
  }
  const requiredContent = {
    rooms: ['seoDescription', 'shortDescription', 'highlights', 'perfectFor', 'includedAmenities', 'faqs', 'metaTitle', 'metaDescription'],
    restaurants: ['seoDescription', 'diningExperience', 'highlights', 'dressCodeSummary', 'bestFor', 'faqs'],
    weddingVenues: ['venueOverview', 'weddingSuitability', 'ceremonyDescription', 'receptionDescription', 'faqs'],
    meetingVenues: ['businessOverview', 'capacitySummary', 'eventSuitability', 'faqs'],
  };
  for (const [key, fields] of Object.entries(requiredContent)) for (const entity of record[key] || []) for (const field of fields) if (entity.aiContent?.[field] === undefined) errors.push(`Missing ${field} for ${key}:${entity.slug}`);
  if (!Array.isArray(record.faqs) || record.faqs.length < 5) errors.push('At least five hotel FAQs are required.');
  if (!Array.isArray(record.blogs) || record.blogs.length < 1) errors.push('At least one blog is required.');
  if (record.comparisonHotels?.length && record.comparisons.length < record.comparisonHotels.length) errors.push('Comparison content is missing for one or more supplied comparison hotels.');
  if (!record.seo?.metaTitle || record.seo.metaTitle.length > 65) errors.push('SEO meta title is missing or too long.');
  if (!record.seo?.metaDescription || record.seo.metaDescription.length > 170) errors.push('SEO meta description is missing or too long.');
  if (!record.ai?.model || !record.ai?.enrichedAt) errors.push('Missing AI generation metadata.');
  if (errors.length) { const error = new Error(`AI enrichment validation failed: ${errors.join('; ')}`); error.validationErrors = errors; throw error; }
  return true;
}
module.exports = { validateEnrichedHotel };

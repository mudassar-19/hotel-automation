const { compactMeta } = require('./exact-template');
async function updatePageBySlug(client, slug, body) { const existing = await client.findBySlug('pages', slug); if (!existing) throw new Error(`Required WordPress page not found: ${slug}`); return client.updatePost('pages', existing.id, body); }
function imageId(value, mediaIdFor) { return value?.wordpressMediaId || value?.wordpress?.mediaId || mediaIdFor?.(value) || 0; }
async function publishHomepage(client, record, options = {}) {
  const home = record.homepage || {}; const highlights = home.highlights || record.hotel?.inclusions || []; const midpoint = Math.ceil(highlights.length / 2);
  const galleryIds = (record.imageAssets || record.images || []).map((item) => imageId(item, options.mediaIdFor)).filter(Boolean).slice(0, 24);
  const meta = compactMeta({
    gold_subtitle: home.heroSubtitle || record.hotel?.brand || '',
    sentence_title: home.heroTitle || record.hotel?.name || '',
    description: home.overview || record.hotel?.description || '',
    home_whats_included_1: highlights.slice(0, midpoint),
    home_whats_included_2: highlights.slice(midpoint),
    ...(galleryIds.length ? { home_gallery_photos: galleryIds } : {}),
  });
  const body = compactMeta({ meta, status: options.status });
  const page = await updatePageBySlug(client, options.slug || 'home', body); record.wordpress ||= {}; record.wordpress.homepageId = page.id; return page;
}
function textFrom(...values) { return values.find((value) => typeof value === 'string' && value.trim()) || ''; }
function pageSource(record, ...keys) { for (const key of keys) if (record[key] && typeof record[key] === 'object' && !Array.isArray(record[key])) return record[key]; return {}; }
async function publishLandingPages(client, record, options = {}) {
  const results = [];
  async function update(slug, meta) {
    const clean = compactMeta(meta);
    if (!Object.keys(clean).length) return;
    const page = await updatePageBySlug(client, slug, compactMeta({ meta: clean, status: options.status }));
    results.push({ id: page.id, link: page.link, slug, metaKeys: Object.keys(clean) });
  }
  const rooms = pageSource(record, 'roomsPage', 'roomsContent');
  await update('rooms-and-suites', {
    gold_subtitle: textFrom(rooms.goldSubtitle, rooms.subtitle),
    sentence_title: textFrom(rooms.sentenceTitle, rooms.title),
    description: textFrom(rooms.description, rooms.overview),
    check_in_time: record.hotel?.checkIn,
    check_out_time: record.hotel?.checkOut,
  });
  const dining = pageSource(record, 'diningPage', 'dinePage', 'restaurantsPage');
  await update('dine-and-drink', {
    dine_gold_subtitle: textFrom(dining.goldSubtitle, dining.subtitle),
    dine_sentence_title: textFrom(dining.sentenceTitle, dining.title),
    dine_description: textFrom(dining.description, dining.overview),
  });
  const genericPages = [
    ['spa-and-wellness', pageSource(record, 'spaPage', 'spaContent', 'spa')],
    ['activities', pageSource(record, 'activitiesPage', 'activitiesContent', 'activities')],
    ['weddings', pageSource(record, 'weddingsPage', 'weddingPage')],
    ['meetings-and-events', pageSource(record, 'meetingsPage', 'eventsPage', 'meetingPage')],
  ];
  for (const [slug, source] of genericPages) await update(slug, {
    gold_subtitle: textFrom(source.goldSubtitle, source.subtitle),
    sentence_title: textFrom(source.sentenceTitle, source.title),
    description: textFrom(source.description, source.overview),
  });
  return results;
}
module.exports = { publishHomepage, publishLandingPages, updatePageBySlug };

const { discoverImages } = require('../media/discover');
const { isEntityCard } = require('../scraper/official/generic');
const { slugify } = require('../utils/extractor');

const SECTION_CONFIGS = [
  { key: 'roomSections', recordKey: 'rooms', kind: 'rooms', label: 'Rooms & Suites', itemKey: 'rooms' },
  { key: 'diningSections', recordKey: 'restaurants', kind: 'dining', label: 'Dine & Drink', itemKey: 'items' },
  { key: 'weddingSections', recordKey: 'weddingVenues', kind: 'weddings', label: 'Weddings', itemKey: 'items' },
  { key: 'meetingSections', recordKey: 'meetingVenues', kind: 'meetings', label: 'Meetings & Events', itemKey: 'items' },
];

const REVIEW_TABS = [
  { id: 'hero', label: 'Hero Images', kind: 'hero' },
  { id: 'home', label: 'Home', kind: 'home' },
  { id: 'expedia-rooms', label: 'Expedia Rooms', kind: 'rooms' },
  { id: 'official-rooms', label: 'Official Rooms', kind: 'rooms' },
  { id: 'expedia-dining', label: 'Expedia Dining', kind: 'dining' },
  { id: 'official-dining', label: 'Official Dining', kind: 'dining' },
  { id: 'expedia-activities', label: 'Expedia Activities', kind: 'activities' },
  { id: 'official-activities', label: 'Official Activities', kind: 'activities' },
  { id: 'expedia-spa', label: 'Expedia Spa', kind: 'spa' },
  { id: 'official-spa', label: 'Official Spa', kind: 'spa' },
  { id: 'expedia-weddings', label: 'Expedia Weddings', kind: 'weddings' },
  { id: 'official-weddings', label: 'Official Weddings', kind: 'weddings' },
  { id: 'destify-weddings', label: 'Destify Weddings', kind: 'weddings' },
  { id: 'expedia-meetings', label: 'Expedia Meetings', kind: 'meetings' },
  { id: 'official-meetings', label: 'Official Meetings & Events', kind: 'meetings' },
  { id: 'destify-meetings', label: 'Destify Meetings & Events', kind: 'meetings' },
  { id: 'nearby', label: 'Nearby', kind: 'nearby' },
];

function idOf(item) {
  return item.id || item.slug || slugify(item.name || 'card');
}

function imageList(item) {
  return [...new Set([...(item.images || []), item.image, item.url].filter((url) => typeof url === 'string' && /^https?:\/\//i.test(url)))];
}

function cardFromEntity(entity) {
  return {
    id: idOf(entity),
    name: entity.name,
    description: entity.description || null,
    images: imageList(entity),
    imageCount: imageList(entity).length,
    sizeSqFt: entity.sizeSqFt ?? null,
    guests: entity.guests ?? null,
    beds: entity.beds || [],
    cuisine: entity.cuisine ?? null,
    hours: entity.hours ?? null,
    serves: entity.serves ?? null,
    capacity: entity.capacity ?? null,
    setting: entity.setting ?? null,
    layout: entity.layout ?? null,
  };
}

function section(sourceType, sourceUrl, itemKey, values) {
  return { sourceType, sourceUrl, [itemKey]: values.map(cardFromEntity) };
}

function heroSections(record) {
  const discovered = discoverImages(record).map((item) => item.url);
  const homeImages = [...new Set([...(record.hotel?.heroImages || []), ...discovered])].slice(0, 40);
  const sectionFor = (id, name, images) => ({ sourceType: 'scraped', sourceUrl: record.sourceUrl, items: [{ id, name, images: [...new Set(images)].slice(0, 40) }] });
  return [
    sectionFor('home', 'Home hero image', homeImages),
    sectionFor('rooms', 'Rooms hero image', (record.rooms || []).flatMap((item) => item.images || [])),
    sectionFor('dining', 'Dining hero image', (record.restaurants || []).flatMap((item) => item.images || [])),
    sectionFor('weddings', 'Weddings hero image', (record.weddingVenues || []).flatMap((item) => item.images || [])),
    sectionFor('meetings', 'Meetings hero image', (record.meetingVenues || []).flatMap((item) => item.images || [])),
  ].filter((value) => value.items[0].images.length);
}

function createDefaultSelections(job) {
  const items = [];
  const reviewSections = job.reviewSections || [];
  if (reviewSections.length) {
    for (const section of reviewSections) {
      for (const card of section.cards || []) items.push({ kind: card.kind || section.kind, id: card.id, selected: true, images: card.images?.[0] ? [card.images[0]] : [] });
    }
    return { approvedAt: null, items };
  }
  for (const config of SECTION_CONFIGS) {
    for (const group of job[config.key] || []) {
      for (const item of group[config.itemKey] || []) items.push({ kind: config.kind, id: item.id, selected: true, images: item.images?.[0] ? [item.images[0]] : [] });
    }
  }
  for (const group of job.heroSections || []) {
    const hero = group.items?.[0];
    if (hero?.images?.[0]) items.push({ kind: 'hero', id: hero.id, selected: true, images: [hero.images[0]] });
  }
  return { approvedAt: null, items };
}

function jobCardsFromRecord(record, discovered = null) {
  const sourceType = discovered?.expedia ? 'expedia' : discovered?.official ? 'official' : 'scraped';
  const sourceUrl = discovered?.expedia || discovered?.official || record.sourceUrl;
  const job = {};
  for (const config of SECTION_CONFIGS) job[config.key] = section(sourceType, sourceUrl, config.itemKey, record[config.recordKey] || []) ? [section(sourceType, sourceUrl, config.itemKey, record[config.recordKey] || [])] : [];
  job.activitySections = [];
  job.spaSections = [];
  job.homeSections = [];
  job.nearbySections = [];
  job.heroSections = heroSections(record);
  job.rooms = job.roomSections.flatMap((group) => group.rooms || []);
  job.reviewSections = buildReviewSections(record);
  return job;
}

function selectionMap(selections) {
  const map = new Map();
  for (const item of selections?.items || []) map.set(`${item.kind}:${item.id}`, item);
  return map;
}

function cleanText(value, fallback = '') {
  return String(value || fallback).replace(/\s+/g, ' ').trim();
}

function imageUrl(value) {
  return typeof value === 'string' ? value : value?.url;
}

function galleryCards(values, kind, prefix) {
  return (values || []).map((item, index) => {
    const url = imageUrl(item);
    const category = cleanText(item?.category);
    const description = cleanText(item?.description, category || `${prefix} image ${index + 1}`);
    return {
      id: item?.id || item?.slug || `${prefix.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${index + 1}`,
      kind,
      name: cleanText(item?.name || item?.title || category || description, `${prefix} ${index + 1}`),
      title: cleanText(item?.title || item?.name || category || description, `${prefix} ${index + 1}`),
      description,
      sourceType: item?.sourceType || 'scraped',
      images: url ? [url] : [],
      imageCount: url ? 1 : 0,
    };
  });
}

function withSource(cards, kind, sourceType, sourceUrl = null) {
  const category = kind === 'dining' ? 'restaurants' : kind === 'weddings' ? 'weddingVenues' : kind === 'meetings' ? 'meetingVenues' : kind;
  return (cards || []).filter((item) => !['rooms', 'restaurants', 'weddingVenues', 'meetingVenues'].includes(category) || isEntityCard(category, item)).map((item) => ({
    ...cardFromEntity(item),
    id: idOf(item),
    kind,
    title: item.name || item.title,
    sourceType: item.sourceType || sourceType,
    sourceUrl: item.sourceUrl || sourceUrl,
  }));
}

function inventoryCards(record, inventoryKey, recordKey, kind, sourceType) {
  const inventories = (record[inventoryKey] || []).filter((inventory) => inventory.sourceType === sourceType);
  const cards = inventories.flatMap((inventory) => withSource(inventory[recordKey] || [], kind, sourceType, inventory.sourceUrl));
  if (cards.length) return cards;
  if (sourceType === 'expedia') return withSource((record[recordKey] || []).filter((item) => !item.sourceType || item.sourceType === sourceType), kind, sourceType);
  return withSource((record[recordKey] || []).filter((item) => item.sourceType === sourceType), kind, sourceType);
}

function splitBySource(cards, sourceType) {
  return (cards || []).filter((item) => (item.sourceType || 'expedia') === sourceType);
}

function pageHeroCards(record) {
  const labels = {
    home: 'Home hero',
    rooms: 'Rooms & suites hero',
    dining: 'Dine & drink hero',
    activities: 'Activities hero',
    spa: 'Spa hero',
    weddings: 'Weddings hero',
    meetings: 'Meetings & events hero',
  };
  const heroImages = record.pageHeroImages || {};
  const pools = {
    home: [...(record.hotel?.heroImages || []), ...(record.homeGallery || []).map(imageUrl)],
    rooms: (record.rooms || []).flatMap((item) => item.images || []),
    dining: [...(record.diningGallery || []).map(imageUrl), ...(record.restaurants || []).flatMap((item) => item.images || [])],
    activities: (record.activityGallery || []).map(imageUrl),
    spa: (record.spaGallery || []).map(imageUrl),
    weddings: [...(record.weddingGallery || []).map(imageUrl), ...(record.weddingVenues || []).flatMap((item) => item.images || [])],
    meetings: [...(record.eventGallery || []).map(imageUrl), ...(record.meetingVenues || []).flatMap((item) => item.images || [])],
  };
  return Object.entries(labels).map(([id, name]) => {
    const images = [...new Set([heroImages[id], ...(pools[id] || [])].filter(Boolean))];
    return { id, kind: 'hero', name, title: name, description: `Select the ${name.toLowerCase()} image for the template.`, images, imageCount: images.length, sourceType: 'scraped' };
  }).filter((item) => item.images.length);
}

function homeCards(record) {
  const cards = [];
  const expedia = record.sources?.find((source) => source.type === 'expedia')?.url || record.sourceUrl;
  const official = record.sources?.find((source) => source.type === 'official')?.url || record.sourceUrl;
  const heroImages = record.hotel?.heroImages || [];
  cards.push({
    id: 'expedia-home-1',
    kind: 'home',
    name: 'Expedia home overview',
    title: 'Expedia home overview',
    description: cleanText(record.hotel?.description, 'Use Expedia/OTA overview content for the home page.'),
    sourceType: 'expedia',
    sourceUrl: expedia,
    images: heroImages.slice(0, 8),
    imageCount: heroImages.length,
  });
  cards.push({
    id: 'expedia-home-2',
    kind: 'home',
    name: 'Expedia property details',
    title: 'Expedia property details',
    description: cleanText((record.hotel?.amenities || []).slice(0, 12).join(', '), 'Use structured Expedia property details.'),
    sourceType: 'expedia',
    sourceUrl: expedia,
    images: heroImages.slice(0, 8),
    imageCount: heroImages.length,
  });
  cards.push({
    id: 'official-home-1',
    kind: 'home',
    name: 'Official site home hero',
    title: 'Official site home hero',
    description: cleanText(record.hotel?.description, 'Use official site imagery and hotel positioning for the home page.'),
    sourceType: 'official',
    sourceUrl: official,
    images: heroImages.slice(0, 12),
    imageCount: heroImages.length,
  });
  return cards;
}

function nearbyCards(record) {
  return (record.hotel?.nearby || []).map((item, index) => ({
    id: item.id || item.slug || `nearby-${index + 1}`,
    kind: 'nearby',
    name: item.name || `Nearby location ${index + 1}`,
    title: item.name || `Nearby location ${index + 1}`,
    description: [item.distance, item.travelTime && `${item.travelTime} ${item.mode || ''}`].filter(Boolean).join(' · '),
    sourceType: item.sourceType || 'expedia',
    sourceUrl: item.sourceUrl || record.sources?.find((source) => source.type === 'expedia')?.url || record.sourceUrl,
    images: imageList(item),
    imageCount: imageList(item).length,
    distance: item.distance || null,
    travelTime: item.travelTime || null,
    mode: item.mode || null,
  }));
}

function byId(values) {
  const map = new Map();
  for (const item of values || []) map.set(idOf(item), item);
  return map;
}

function cardsByKind(record) {
  const expediaDiningGallery = splitBySource(galleryCards(record.diningGallery, 'dining', 'Dining'), 'expedia');
  const officialDiningGallery = splitBySource(galleryCards(record.diningGallery, 'dining', 'Dining'), 'official');
  const expediaActivities = splitBySource(galleryCards(record.activityGallery, 'activities', 'Activity'), 'expedia');
  const officialActivities = splitBySource(galleryCards(record.activityGallery, 'activities', 'Activity'), 'official');
  const expediaSpa = splitBySource(galleryCards(record.spaGallery, 'spa', 'Spa'), 'expedia');
  const officialSpa = splitBySource(galleryCards(record.spaGallery, 'spa', 'Spa'), 'official');
  const expediaWeddings = splitBySource(galleryCards(record.weddingGallery, 'weddings', 'Wedding'), 'expedia');
  const expediaWeddingVenues = withSource((record.weddingInventories || []).filter((inventory) => inventory.sourceType === 'expedia').flatMap((inventory) => inventory.weddingVenues || []), 'weddings', 'expedia');
  const destifyWeddings = [
    ...withSource((record.weddingInventories || []).filter((inventory) => inventory.sourceType === 'destify').flatMap((inventory) => inventory.weddingVenues || []), 'weddings', 'destify'),
    ...splitBySource(galleryCards(record.weddingGallery, 'weddings', 'Wedding'), 'destify'),
    ...withSource((record.weddingInformation || []).filter((item) => (item.sourceType || 'destify') === 'destify'), 'weddings', 'destify'),
  ];
  const officialWeddings = [
    ...withSource((record.weddingInventories || []).filter((inventory) => inventory.sourceType === 'official').flatMap((inventory) => inventory.weddingVenues || []), 'weddings', 'official'),
    ...splitBySource(galleryCards(record.weddingGallery, 'weddings', 'Wedding'), 'official'),
    ...withSource((record.weddingInformation || []).filter((item) => (item.sourceType || 'official') === 'official'), 'weddings', 'official'),
  ];
  const expediaMeetings = splitBySource(galleryCards(record.eventGallery, 'meetings', 'Meeting'), 'expedia');
  const expediaMeetingVenues = withSource((record.meetingInventories || []).filter((inventory) => inventory.sourceType === 'expedia').flatMap((inventory) => inventory.meetingVenues || []), 'meetings', 'expedia');
  const destifyMeetings = [
    ...withSource((record.meetingInventories || []).filter((inventory) => inventory.sourceType === 'destify').flatMap((inventory) => inventory.meetingVenues || []), 'meetings', 'destify'),
    ...splitBySource(galleryCards(record.eventGallery, 'meetings', 'Meeting'), 'destify'),
    ...withSource((record.events || []).filter((item) => (item.sourceType || 'destify') === 'destify'), 'meetings', 'destify'),
  ];
  const officialMeetings = [
    ...withSource((record.meetingInventories || []).filter((inventory) => inventory.sourceType === 'official').flatMap((inventory) => inventory.meetingVenues || []), 'meetings', 'official'),
    ...splitBySource(galleryCards(record.eventGallery, 'meetings', 'Meeting'), 'official'),
    ...withSource((record.events || []).filter((item) => (item.sourceType || 'official') === 'official'), 'meetings', 'official'),
  ];

  return {
    hero: pageHeroCards(record),
    home: homeCards(record),
    'expedia-rooms': inventoryCards(record, 'roomInventories', 'rooms', 'rooms', 'expedia'),
    'official-rooms': inventoryCards(record, 'roomInventories', 'rooms', 'rooms', 'official'),
    'expedia-dining': [...inventoryCards(record, 'restaurantInventories', 'restaurants', 'dining', 'expedia'), ...expediaDiningGallery],
    'official-dining': [...inventoryCards(record, 'restaurantInventories', 'restaurants', 'dining', 'official'), ...officialDiningGallery],
    'expedia-activities': expediaActivities,
    'official-activities': officialActivities,
    'expedia-spa': expediaSpa,
    'official-spa': officialSpa,
    'expedia-weddings': [...expediaWeddingVenues, ...expediaWeddings],
    'official-weddings': officialWeddings,
    'destify-weddings': destifyWeddings,
    'expedia-meetings': [...expediaMeetingVenues, ...expediaMeetings],
    'official-meetings': officialMeetings,
    'destify-meetings': destifyMeetings,
    nearby: nearbyCards(record),
  };
}

function cardFromSelection(selection, fallback, index) {
  const selectedImages = imageList(selection);
  const fallbackImages = imageList(fallback || {});
  const images = [...new Set([...selectedImages, ...fallbackImages])];
  return {
    ...(fallback || {}),
    id: selection.id,
    kind: selection.kind,
    selected: selection.selected !== false,
    name: fallback?.name || fallback?.title || cleanText(selection.title || selection.name, `${selection.kind} ${index + 1}`),
    title: fallback?.title || fallback?.name || cleanText(selection.title || selection.name, `${selection.kind} ${index + 1}`),
    description: fallback?.description || cleanText(selection.description, ''),
    sourceType: fallback?.sourceType || selection.sourceType || null,
    sourceUrl: fallback?.sourceUrl || selection.sourceUrl || null,
    images,
    imageCount: images.length,
  };
}

function buildReviewSections(record, selections = null) {
  const grouped = cardsByKind(record);
  const selectedItems = selections?.items || record.publicationSelections?.items || [];
  const selectionByKindAndId = selectionMap({ items: selectedItems });
  const sections = [];
  for (const tab of REVIEW_TABS) {
    const fallbacks = grouped[tab.id] || [];
    const cards = fallbacks.map((item, index) => {
      const selection = selectionByKindAndId.get(`${tab.kind}:${item.id}`);
      return selection ? cardFromSelection(selection, item, index) : { ...item, selected: true };
    });
    if (!cards.length && ['hero', 'home', 'nearby'].includes(tab.id)) {
      const selectedForKind = selectedItems.filter((item) => item.kind === tab.kind);
      cards.push(...selectedForKind.map((item, index) => cardFromSelection(item, null, index)));
    }
    sections.push({ ...tab, cards });
  }
  return sections;
}

function applySelections(record, selections) {
  const next = structuredClone(record);
  const map = selectionMap(selections);
  const filterAndMap = (recordKey, kind) => {
    next[recordKey] = (next[recordKey] || []).filter((entity) => {
      const id = idOf(entity);
      const selection = map.get(`${kind}:${id}`);
      return selection ? selection.selected !== false : true;
    }).map((entity) => {
      const id = idOf(entity);
      const selected = map.get(`${kind}:${id}`)?.images?.filter(Boolean) || [];
      if (!selected.length) return entity;
      return { ...entity, images: [...selected, ...(entity.images || []).filter((url) => !selected.includes(url))] };
    });
  };
  filterAndMap('rooms', 'rooms');
  filterAndMap('restaurants', 'dining');
  filterAndMap('weddingVenues', 'weddings');
  filterAndMap('meetingVenues', 'meetings');
  for (const [recordKey, kind] of [['activityGallery', 'activities'], ['spaGallery', 'spa'], ['weddingGallery', 'weddings'], ['eventGallery', 'meetings']]) {
    next[recordKey] = (next[recordKey] || []).filter((item) => {
      const selection = map.get(`${kind}:${idOf(item)}`);
      return selection ? selection.selected !== false : true;
    }).map((item) => {
      const selection = map.get(`${kind}:${idOf(item)}`);
      const selected = selection?.images?.filter(Boolean) || [];
      return selected.length ? { ...item, url: selected[0], images: selected } : item;
    });
  }
  next.hotel.nearby = (next.hotel?.nearby || []).filter((item) => {
    const selection = map.get(`nearby:${idOf(item)}`);
    return selection ? selection.selected !== false : true;
  }).map((item) => {
    const selection = map.get(`nearby:${idOf(item)}`);
    const selected = selection?.images?.filter(Boolean) || [];
    return selected.length ? { ...item, images: selected } : item;
  });
  next.pageHeroImages = { ...(next.pageHeroImages || {}) };
  for (const item of selections?.items || []) if (item.kind === 'hero' && item.images?.[0]) next.pageHeroImages[item.id] = item.images[0];
  const homeHero = map.get('hero:home')?.images?.[0];
  if (homeHero) next.hotel.heroImages = [homeHero, ...(next.hotel.heroImages || []).filter((url) => url !== homeHero)];
  next.publicationSelections = { approvedAt: selections?.approvedAt || new Date().toISOString(), items: selections?.items || [] };
  return next;
}

module.exports = { SECTION_CONFIGS, applySelections, buildReviewSections, createDefaultSelections, jobCardsFromRecord };

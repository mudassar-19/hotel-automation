const assert = require('node:assert/strict');
const test = require('node:test');
const { detectSource, createScraper } = require('../backend/scraper');
const { mergeSources } = require('../backend/pipeline/merge-sources');
const { validateHotel } = require('../backend/validator/hotel-validator');
const { extractExpedia, extractDestify } = require('../backend/scraper/provider-extractor');
const { assertExpediaPropertyUrl, inferExpediaHotelName } = require('../backend/scraper/expedia');
const { shouldUseRenderedFallback } = require('../backend/pipeline/scrape');
const { buildReviewSections, createDefaultSelections, applySelections } = require('../backend/jobs/selections');
const { discoverCategoryUrls, isEntityName, isEntityCard, cleanEntityName } = require('../backend/scraper/official/generic');

function record(type, hotel, additions = {}) {
  return { schemaVersion: '2.0.0', generatedAt: new Date().toISOString(), sourceUrl: `https://${type}.example/hotel`, hotel,
    rooms: [], restaurants: [], weddingVenues: [], meetingVenues: [], imageAssets: [], reviews: [], pricing: [], weddingInformation: [],
    sources: [{ type, url: `https://${type}.example/hotel`, retrievedAt: new Date().toISOString() }],
    validation: { valid: true, validatedAt: new Date().toISOString(), warnings: [] }, ...additions };
}

test('source detector uses parsed hostnames and rejects lookalike domains', () => {
  assert.equal(detectSource('https://www.expedia.com/hotel'), 'expedia');
  assert.equal(detectSource('https://destify.com/resorts/example'), 'destify');
  assert.equal(detectSource('https://expedia.com.attacker.example/hotel'), 'official');
  assert.equal(createScraper('https://hotel.example').source, 'official');
});

test('generic entity classifier removes promotional cards', () => {
  assert.equal(isEntityName('rooms', 'Browse Other Accommodations'), false);
  assert.equal(isEntityName('restaurants', 'Gondola'), true);
  assert.equal(isEntityName('weddingVenues', 'Luxe Package'), false);
  assert.equal(isEntityName('weddingVenues', 'Lake Terrace'), true);
  assert.equal(isEntityCard('rooms', { name: 'Choose dates to view prices', description: 'Where to? Dates Travelers 2 travelers, 1 room Search' }), false);
  assert.equal(isEntityCard('rooms', { name: 'Room options', description: 'Available filters for rooms Showing 21 of 21 rooms View prices' }), false);
  assert.equal(isEntityCard('restaurants', { name: 'Reviews', description: '8.4 out of 10 Very good See all 1,372 reviews' }), false);
  assert.equal(isEntityCard('restaurants', { name: 'Room options', description: 'Suite, Oceanfront Sleeps 4 View prices' }), false);
  assert.equal(cleanEntityName('View all photos for Room, 2 Queen Beds, Oceanfront'), 'Room, 2 Queen Beds, Oceanfront');
  assert.equal(isEntityCard('rooms', { name: 'View all photos for Room, 2 Queen Beds, Oceanfront', description: 'Ocean view 463 sq ft Sleeps 4 2 Queen Beds Free WiFi', images: ['https://img.example/room.jpg'] }), true);
});

test('generic official crawler classifies room, dining, wedding, and meeting links', () => {
  const html = '<a href="/accommodations/suites">Rooms</a><a href="/dining/restaurants">Dining</a><a href="/weddings">Weddings</a><a href="/groups/meetings-events">Events</a>';
  const found = discoverCategoryUrls(html, 'https://hotel.example/');
  assert.match(found.rooms[0], /accommodations/);
  assert.match(found.restaurants[0], /dining/);
  assert.match(found.weddingVenues[0], /weddings/);
  assert.match(found.meetingVenues[0], /meetings-events/);
});

test('Expedia search-session URLs are rejected as ambiguous hotel input', () => {
  assert.throws(() => assertExpediaPropertyUrl('https://www.expedia.com/Hotel-Search?selected=428588', '282 Properties in Cancun'), { code: 'EXPEDIA_PROPERTY_URL_REQUIRED' });
  assert.doesNotThrow(() => assertExpediaPropertyUrl('https://www.expedia.com/Cancun-Hotels-Example.h123.Hotel-Information', 'Example Hotel'));
  assert.equal(inferExpediaHotelName('https://www.expedia.com/Cancun-Hotels-AVA-Resort-Cancun.h102572365.Hotel-Information'), 'AVA Resort Cancun');
  assert.equal(shouldUseRenderedFallback(new Error('No hotel name could be extracted.')), true);
});

test('provider extractors normalize Expedia and Destify specialties', () => {
  const expedia = extractExpedia('<title>Hotel</title><div>9.6 out of 10 Exceptional (1,007 reviews)</div><div>$472</div><img src="https://images.example/hotel.webp">', 'https://www.expedia.com/hotel');
  assert.equal(expedia.reviews[0].rating, 9.6);
  assert.equal(expedia.reviews[0].reviewCount, 1007);
  assert.equal(expedia.pricing[0].amount, 472);
  const destify = extractDestify('<h2>Wedding Packages</h2><h3>Beach Ceremony Venue</h3><img src="https://destify.example/wedding.jpg">', 'https://destify.com/hotel');
  assert.equal(destify.weddingInformation.length, 1);
  assert.equal(destify.weddingVenues.length, 1);
  assert.equal(destify.imageAssets.length, 1);
});

test('multi-source merger applies source priority and preserves provider specialties', () => {
  const emptyHotel = { name: 'Hotel', brand: null, destination: null, city: null, country: null, address: null, phone: null, email: null, checkIn: null, checkOut: null, coordinates: { latitude: null, longitude: null }, description: null, amenities: [], heroImages: [] };
  const official = record('official', { ...emptyHotel, name: 'Official Hotel', address: 'Official address' });
  const expedia = record('expedia', { ...emptyHotel, name: 'Expedia title', address: 'Backup address', amenities: ['Pool'] }, { reviews: [{ rating: 5, text: 'Great', sourceUrl: 'https://expedia.example/hotel' }] });
  const destify = record('destify', { ...emptyHotel }, { weddingInformation: [{ name: 'Wedding package', slug: 'wedding-package' }] });
  const merged = mergeSources([expedia, destify, official]);
  assert.equal(merged.hotel.name, 'Official Hotel');
  assert.equal(merged.hotel.address, 'Official address');
  assert.deepEqual(merged.hotel.amenities, ['Pool']);
  assert.equal(merged.reviews.length, 1);
  assert.equal(merged.weddingInformation.length, 1);
  validateHotel(merged);
});

test('low-quality official domain titles do not replace a provider hotel name', () => {
  const hotel = { name: 'moonpalacecancun.com', brand: null, destination: null, city: null, country: null, address: null, phone: null, email: null, checkIn: null, checkOut: null, coordinates: { latitude: null, longitude: null }, description: null, amenities: [], heroImages: [] };
  const official = record('official', hotel);
  const expedia = record('expedia', { ...hotel, name: 'Moon Palace Cancun - All-Inclusive' });
  assert.equal(mergeSources([official, expedia]).hotel.name, 'Moon Palace Cancun - All-Inclusive');
});

test('merged hotel name falls back to Expedia property URL when scraped names are domains', () => {
  const hotel = { name: 'www.avacancun.com', brand: null, destination: null, city: null, country: null, address: null, phone: null, email: null, checkIn: null, checkOut: null, coordinates: { latitude: null, longitude: null }, description: null, amenities: [], heroImages: [] };
  const expedia = record('expedia', hotel);
  expedia.sourceUrl = 'https://www.expedia.com/Cancun-Hotels-AVA-Resort-Cancun.h102572365.Hotel-Information';
  const official = record('official', hotel);
  assert.equal(mergeSources([expedia, official]).hotel.name, 'AVA Resort Cancun');
});

test('review builder exposes full source/category tabs and applies selected images', () => {
  const hotel = { name: 'Hotel', brand: null, destination: null, city: null, country: null, address: null, phone: null, email: null, checkIn: null, checkOut: null, coordinates: { latitude: null, longitude: null }, description: 'Overview', amenities: [], heroImages: ['https://img.example/home.jpg'], nearby: [{ name: 'Beach', slug: 'beach', travelTime: '5 min', mode: 'walk', images: ['https://img.example/near.jpg'], sourceType: 'expedia' }] };
  const expedia = record('expedia', hotel, { rooms: [{ name: 'Oceanfront Room', slug: 'oceanfront-room', description: 'Ocean view 400 sq ft Sleeps 2', images: ['https://img.example/room.jpg'], sourceUrl: 'https://expedia.example/hotel', guests: 2, beds: ['1 King Bed'], sizeSqFt: 400, view: 'Ocean view', amenities: [] }] });
  const official = record('official', hotel, { restaurants: [{ name: 'Azure Restaurant', slug: 'azure', description: 'Dinner restaurant', images: ['https://img.example/dine.jpg'], sourceUrl: 'https://hotel.example/dine', cuisine: 'Seafood', dressCode: null, reservationRequired: null, hours: null, serves: 'Dinner' }] });
  const destify = record('destify', hotel, { weddingVenues: [{ name: 'Beach Venue', slug: 'beach-venue', description: 'Beach ceremony venue', images: ['https://img.example/wed.jpg'], sourceUrl: 'https://destify.example/hotel', capacity: 80, setting: 'Outdoor' }] });
  const merged = mergeSources([expedia, official, destify]);
  merged.activityGallery = [{ id: 'kayak', name: 'Kayaking', description: 'Water sports', url: 'https://img.example/activity.jpg', sourceType: 'official' }];
  merged.spaGallery = [{ id: 'spa-room', name: 'Spa treatment room', description: 'Spa treatment', url: 'https://img.example/spa.jpg', sourceType: 'official' }];
  const sections = buildReviewSections(merged);
  assert.deepEqual(sections.map((section) => section.id), ['hero', 'home', 'expedia-rooms', 'official-rooms', 'expedia-dining', 'official-dining', 'expedia-activities', 'official-activities', 'expedia-spa', 'official-spa', 'expedia-weddings', 'official-weddings', 'destify-weddings', 'expedia-meetings', 'official-meetings', 'destify-meetings', 'nearby']);
  assert.equal(sections.find((section) => section.id === 'expedia-rooms').cards[0].name, 'Oceanfront Room');
  assert.equal(sections.find((section) => section.id === 'official-dining').cards[0].name, 'Azure Restaurant');
  assert.equal(sections.find((section) => section.id === 'destify-weddings').cards[0].name, 'Beach Venue');
  assert.equal(sections.find((section) => section.id === 'nearby').cards[0].name, 'Beach');
  const selections = createDefaultSelections({ reviewSections: sections });
  const next = applySelections(merged, { items: selections.items.map((item) => item.kind === 'hero' && item.id === 'rooms' ? { ...item, images: ['https://img.example/room-hero.jpg'] } : item) });
  assert.equal(next.pageHeroImages.rooms, 'https://img.example/room-hero.jpg');
});

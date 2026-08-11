// Content-completeness scoring that runs AFTER JSON-schema (shape) validation.
//
// Shape validation only proves a record is well-formed. A record with a hotel
// name but zero rooms/restaurants/venues is structurally valid yet unpublishable.
// This module grades how complete a scrape actually is so an empty result cannot
// be mistaken for a successful one.
//
// Thresholds calibrated from historical output/ runs:
//   good runs     -> rooms 9-13, restaurants 6-20, venues 3-24, images 37-97
//   blocked/empty -> Hyatt Ziva 0/0/0 images=1, Expedia-only 0/0/0 images=40|7
// A 12-image floor cleanly separates blocked scrapes (1, 7 images) from real
// ones (>= 37 images) without flagging entity-rich runs.

const IMAGE_MIN = 12;
const TARGETS = Object.freeze({ rooms: 8, restaurants: 8, venues: 8, images: 30 });
const WEIGHTS = Object.freeze({ rooms: 35, restaurants: 20, venues: 20, images: 25 });

function count(value) {
  return Array.isArray(value) ? value.length : 0;
}

function scoreCompleteness(record = {}) {
  const rooms = count(record.rooms);
  const restaurants = count(record.restaurants);
  const venues = count(record.weddingVenues) + count(record.meetingVenues);
  const images = count(record.imageAssets);

  const ratio = (value, target) => Math.min(value / target, 1);
  const score = Math.round(
    WEIGHTS.rooms * ratio(rooms, TARGETS.rooms)
    + WEIGHTS.restaurants * ratio(restaurants, TARGETS.restaurants)
    + WEIGHTS.venues * ratio(venues, TARGETS.venues)
    + WEIGHTS.images * ratio(images, TARGETS.images),
  );

  const noEntities = rooms === 0 && restaurants === 0 && venues === 0;
  const noImages = images < IMAGE_MIN;
  const blocked = record.blocked === true;
  const blockReasons = Array.isArray(record.blockReasons) ? record.blockReasons.filter(Boolean) : [];
  const reasons = [];

  // Surface anti-bot / block detection first so an empty result is never a bare
  // "no content" — the operator sees the source was actually blocked.
  if (blocked) {
    if (blockReasons.length) reasons.push(...blockReasons.map((reason) => `Source blocked: ${reason}`));
    else reasons.push('The official source appears to be blocking automated access.');
  }

  if (noEntities) {
    reasons.push('No rooms, restaurants, or venues were extracted — the scrape found a hotel name but no sellable content.');
    reasons.push('Re-scrape with additional sources (a stable official URL and/or an Expedia ".Hotel-Information" URL).');
  } else {
    if (rooms === 0) reasons.push('No rooms were extracted.');
    if (restaurants === 0 && venues === 0) reasons.push('Both restaurants and venues were empty.');
  }
  if (noImages) reasons.push(`Only ${images} image(s) were found (expected at least ${IMAGE_MIN}).`);

  let status = noEntities ? 'empty'
    : (rooms === 0 || (restaurants === 0 && venues === 0) || noImages) ? 'partial'
      : 'complete';
  // A blocked source can never be reported as a clean, complete scrape.
  if (blocked && status === 'complete') status = 'partial';

  return { score, status, reasons, counts: { rooms, restaurants, venues, images }, blocked };
}

// Mutates and returns the record with a `completeness` field attached.
function annotateCompleteness(record) {
  if (record && typeof record === 'object') record.completeness = scoreCompleteness(record);
  return record;
}

module.exports = { scoreCompleteness, annotateCompleteness, IMAGE_MIN };

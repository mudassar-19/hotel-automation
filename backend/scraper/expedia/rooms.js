function normalizeExpediaRoom(room, sourceUrl) {
  return { name: room.name || room.roomTitle, slug: room.slug, guests: room.guests ?? null, beds: room.beds || [], sizeSqFt: room.sizeSqFt ?? null, view: room.view || null, description: room.description || null, amenities: room.amenities || [], images: room.images || [], sourceUrl };
}
module.exports = { normalizeExpediaRoom };

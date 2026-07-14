function normalizeDestifyWedding(item, sourceUrl) { return { name: item.name || item.title, slug: item.slug, description: item.description || null, capacity: item.capacity ?? null, setting: item.setting || null, images: item.images || [], sourceUrl }; }
module.exports = { normalizeDestifyWedding };

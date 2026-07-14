function normalizeDestifyGallery(images = []) { return [...new Set(images.filter((url) => /^https?:\/\//.test(url)))]; }
module.exports = { normalizeDestifyGallery };

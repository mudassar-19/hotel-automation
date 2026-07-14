function normalizeExpediaReview(review, sourceUrl) { return { rating: Number(review.rating) || null, title: review.title || null, text: review.text || null, author: review.author || null, date: review.date || null, sourceUrl }; }
module.exports = { normalizeExpediaReview };

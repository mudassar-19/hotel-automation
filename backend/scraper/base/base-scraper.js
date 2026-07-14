class BaseScraper {
  constructor(source, options = {}) { this.source = source; this.options = options; }
  emptyRecord(sourceUrl, hotel) {
    return {
      schemaVersion: '2.0.0', generatedAt: new Date().toISOString(), sourceUrl, hotel,
      rooms: [], restaurants: [], weddingVenues: [], meetingVenues: [], imageAssets: [],
      reviews: [], pricing: [], weddingInformation: [], events: [],
      sources: [{ type: this.source, url: sourceUrl, retrievedAt: new Date().toISOString() }],
      validation: { valid: true, validatedAt: new Date().toISOString(), warnings: [] },
    };
  }
  async scrape() { throw new Error(`${this.constructor.name}.scrape() is not implemented.`); }
}

module.exports = { BaseScraper };

const { scrapeProviderContext } = require('../provider-context');
module.exports = { scrapeExpediaContext: (url, options) => scrapeProviderContext(url, 'expedia', options) };

const { scrapeProviderContext } = require('../provider-context');
module.exports = { scrapeDestifyContext: (url, options) => scrapeProviderContext(url, 'destify', options) };

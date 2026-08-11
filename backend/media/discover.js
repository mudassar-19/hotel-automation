const { uniqueBy } = require('../utils/extractor');

function discoverImages(record) {
  const found = [];
  function visit(value, path = '$') {
    if (Array.isArray(value)) return value.forEach((item, index) => visit(item, `${path}[${index}]`));
    if (!value || typeof value !== 'object') return;
    for (const [key, child] of Object.entries(value)) {
      const childPath = `${path}.${key}`;
      if ((key === 'images' || key === 'heroImages') && Array.isArray(child)) {
        child.forEach((url) => { if (typeof url === 'string' && /^https?:\/\//.test(url)) found.push({ url, referencedBy: childPath }); });
      } else visit(child, childPath);
    }
  }
  visit(record);
  return uniqueBy(found, (item) => item.url);
}

module.exports = { discoverImages };

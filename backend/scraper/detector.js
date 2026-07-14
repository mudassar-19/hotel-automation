function detectSource(value) {
  const hostname = new URL(value).hostname.toLowerCase().replace(/^www\./, '');
  if (hostname === 'expedia.com' || hostname.endsWith('.expedia.com')) return 'expedia';
  if (hostname === 'destify.com' || hostname.endsWith('.destify.com')) return 'destify';
  return 'official';
}

module.exports = { detectSource };

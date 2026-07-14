const BASE_URL = 'https://secretsakumalresort.com';

function cleanHtml(value = '') {
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#038;/g, '&')
    .replace(/&#8211;/g, '–')
    .replace(/&#8217;/g, '’')
    .replace(/\s+/g, ' ')
    .trim();
}

async function main() {
  if (process.argv.includes('--entities')) {
    const endpoints = ['restaurant_bar', 'meetings_events', 'wedding_venues'];
    const entities = {};
    for (const endpoint of endpoints) {
      const items = await fetch(`${BASE_URL}/wp-json/wp/v2/${endpoint}?per_page=100&_fields=id,slug,title,link`)
        .then((response) => response.json());
      entities[endpoint] = [];
      for (const item of items) {
        const html = await fetch(item.link).then((response) => response.text());
        const imageMatch = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)/i)
          || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image/i);
        const text = cleanHtml(html);
        const title = cleanHtml(item.title.rendered);
        const position = text.indexOf(title);
        entities[endpoint].push({
          id: item.id,
          slug: item.slug,
          title,
          image: imageMatch ? imageMatch[1] : null,
          excerpt: text.slice(position, position + 900),
          sourceUrl: item.link,
        });
      }
    }
    process.stdout.write(JSON.stringify(entities, null, 2));
    return;
  }

  const sitemap = await fetch(`${BASE_URL}/loftocean_room-sitemap.xml`).then((response) => response.text());
  const urls = [...sitemap.matchAll(/<loc>(https:\/\/secretsakumalresort\.com\/rooms-and-suites\/[^<]+)<\/loc>/g)]
    .map((match) => match[1]);

  const rooms = [];
  for (const url of urls) {
    const html = await fetch(url).then((response) => response.text());
    const title = cleanHtml((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1]);
    const text = cleanHtml(html);
    const position = text.indexOf(title);
    const imageMatch = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)/i)
      || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image/i);

    rooms.push({
      id: Number((html.match(/postid-(\d+)/) || [])[1]) || null,
      slug: new URL(url).pathname.split('/').filter(Boolean).pop(),
      title,
      image: imageMatch ? imageMatch[1] : null,
      excerpt: text.slice(position, position + 1400),
      sourceUrl: url,
    });
  }

  process.stdout.write(JSON.stringify(rooms, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

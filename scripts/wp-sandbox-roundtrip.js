const fs = require('node:fs');

function loadEnv(file) {
  return Object.fromEntries(
    fs.readFileSync(file, 'utf8').split(/\r?\n/)
      .filter((line) => line && !line.trim().startsWith('#') && line.includes('='))
      .map((line) => {
        const separator = line.indexOf('=');
        return [line.slice(0, separator).trim(), line.slice(separator + 1).trim()];
      }),
  );
}

async function request(url, options, expected = [200, 201]) {
  const response = await fetch(url, options);
  const body = await response.text();
  let data;
  try { data = JSON.parse(body); } catch { data = { body: body.slice(0, 500) }; }
  if (!expected.includes(response.status)) {
    throw new Error(`${options.method || 'GET'} ${url} returned ${response.status}: ${JSON.stringify(data)}`);
  }
  return data;
}

async function main() {
  const env = loadEnv(process.argv[2] || 'C:/Users/AHMAD/Desktop/wordpress project/.env');
  const baseUrl = new URL(env.WPE_REUSABLE_SANDBOX_URL || env.WP_BASE_URL);
  if (env.ALLOW_SANDBOX_WRITE !== 'true') throw new Error('ALLOW_SANDBOX_WRITE must be true.');
  if (!baseUrl.hostname.endsWith('.wpenginepowered.com')) throw new Error('Refusing to mutate a non-WP-Engine sandbox host.');
  if (baseUrl.hostname === 'secretsakumalresort.com') throw new Error('Refusing to mutate production.');

  const auth = `Basic ${Buffer.from(`${env.WP_USERNAME}:${env.WP_APPLICATION_PASSWORD}`).toString('base64')}`;
  const headers = { Authorization: auth, 'User-Agent': 'HotelAutomationSandboxAudit/1.0' };
  const api = `${baseUrl.origin}/wp-json/wp/v2`;
  let mediaId;
  let entityId;

  try {
    const imageResponse = await fetch('https://secretsakumalresort.com/wp-content/uploads/2026/01/junior-suite-king-bed-resort-view-secrets-akumal-riviera-maya-1024x683.webp');
    if (!imageResponse.ok) throw new Error(`Fixture image returned ${imageResponse.status}.`);
    const media = await request(`${api}/media`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'image/webp', 'Content-Disposition': 'attachment; filename="hotel-automation-audit.webp"' },
      body: await imageResponse.arrayBuffer(),
    });
    mediaId = media.id;

    const entity = await request(`${api}/restaurant_bar`, {
      method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Hotel Automation Disposable Audit', status: 'draft', content: '<p>Disposable API round-trip test.</p>' }),
    });
    entityId = entity.id;
    const readBack = await request(`${api}/restaurant_bar/${entityId}?context=edit`, { headers });
    if (readBack.status !== 'draft') throw new Error('Disposable entity was not created as a draft.');
    console.log(JSON.stringify({ sandbox: baseUrl.hostname, mediaCreated: mediaId, entityCreated: entityId, readBack: true }));
  } finally {
    if (entityId) await request(`${api}/restaurant_bar/${entityId}?force=true`, { method: 'DELETE', headers });
    if (mediaId) await request(`${api}/media/${mediaId}?force=true`, { method: 'DELETE', headers });
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

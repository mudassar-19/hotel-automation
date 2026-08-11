const { WordPressClient } = require('./client');
async function smokeTest(client = new WordPressClient()) {
  const slug = `hotel-automation-api-test-${Date.now()}`; let created;
  try { created = await client.createPost('pages', { title: 'Hello Test', slug, content: '<p>Disposable WordPress REST API publishing test.</p>', status: 'draft' }); const read = await client.getPost('pages', created.id); if (read.id !== created.id) throw new Error('Created test page could not be read back.'); return { createdId: created.id, slug, verified: true }; }
  finally { if (created?.id) await client.deletePost('pages', created.id, true); }
}
if (require.main === module) smokeTest().then((result) => console.log(JSON.stringify(result))).catch((error) => { console.error(error.message); process.exitCode = 1; });
module.exports = { smokeTest };

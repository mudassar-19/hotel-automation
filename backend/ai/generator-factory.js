const { loadPrompt } = require('./prompt-manager');
const { generateStructured } = require('./openai');
const { entityBatch } = require('./schemas');
const { compactEntity } = require('./context');

async function enrichEntities(record, key, promptName, options = {}, schema = entityBatch) {
  const entities = record[key] || []; if (!entities.length) return record;
  const bySlug = new Map(); const size = options.entityBatchSize || 8;
  async function generateBatch(batch) {
    const prompt = await loadPrompt(promptName, { hotel: record.hotel, items: batch.map(compactEntity) });
    const generated = await generateStructured({ prompt, schema, schemaName: `${key}_content`, ...options });
    for (const item of generated.items) bySlug.set(item.slug, item);
  }
  for (let index = 0; index < entities.length; index += size) await generateBatch(entities.slice(index, index + size));
  const missing = entities.filter((entity) => !bySlug.has(entity.slug)); if (missing.length) await generateBatch(missing);
  const stillMissing = entities.filter((entity) => !bySlug.has(entity.slug)); if (stillMissing.length) throw new Error(`AI omitted ${key} slugs: ${stillMissing.map((item) => item.slug).join(', ')}`);
  record[key] = entities.map((entity) => ({ ...entity, aiContent: bySlug.get(entity.slug) || null }));
  return record;
}
module.exports = { enrichEntities };

const OpenAI = require('openai');
const { readConfig } = require('../config/env');
const { logger } = require('../utils/logger');

async function generateStructured({ prompt, schema, schemaName, client, model, attempts = 3 }) {
  const config = readConfig(); const apiKey = config.openai.apiKey;
  if (!client && !apiKey) throw new Error('OPENAI_API_KEY is required for AI enrichment.');
  const openai = client || new OpenAI({ apiKey }); let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await openai.responses.create({ model: model || config.openai.model || 'gpt-5.5', input: prompt, reasoning: { effort: 'low' }, text: { format: { type: 'json_schema', name: schemaName, strict: true, schema } } });
      if (!response.output_text) throw new Error('OpenAI returned no structured output.');
      logger.info('AI generation completed', { schemaName, model: response.model, inputTokens: response.usage?.input_tokens, outputTokens: response.usage?.output_tokens, totalTokens: response.usage?.total_tokens });
      return JSON.parse(response.output_text);
    } catch (error) { lastError = error; if (attempt === attempts || (error.status && error.status < 500 && error.status !== 429)) throw error; await new Promise((resolve) => setTimeout(resolve, attempt * 1000)); }
  }
  throw lastError;
}
module.exports = { generateStructured };

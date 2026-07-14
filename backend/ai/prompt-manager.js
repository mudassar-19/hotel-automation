const fs = require('node:fs/promises');
const path = require('node:path');

async function loadPrompt(name, variables = {}) {
  if (!/^[a-z0-9/_-]+$/i.test(name)) throw new Error('Invalid prompt name.');
  const root = path.resolve('prompts'); const target = path.resolve(root, `${name}.md`);
  if (!target.startsWith(`${root}${path.sep}`)) throw new Error('Prompt path escaped prompts/.');
  let template = await fs.readFile(target, 'utf8');
  for (const [key, value] of Object.entries(variables)) template = template.replaceAll(`{{${key}}}`, typeof value === 'string' ? value : JSON.stringify(value, null, 2));
  return template;
}
module.exports = { loadPrompt };

const fs = require('node:fs');
const path = require('node:path');
const Ajv2020 = require('ajv/dist/2020');

const ajv = new Ajv2020({ allErrors: true, strict: false });
const cache = new Map();

function loadValidator(schemaFile) {
  const absolute = path.resolve(schemaFile);
  if (!cache.has(absolute)) {
    const schema = JSON.parse(fs.readFileSync(absolute, 'utf8'));
    cache.set(absolute, ajv.compile(schema));
  }
  return cache.get(absolute);
}

function validateOrThrow(value, schemaFile) {
  const validate = loadValidator(schemaFile);
  if (!validate(value)) {
    const error = new Error(`Schema validation failed: ${JSON.stringify(validate.errors)}`);
    error.validationErrors = validate.errors;
    throw error;
  }
  return value;
}

module.exports = { validateOrThrow };

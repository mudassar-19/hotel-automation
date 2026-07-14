function emit(level, message, context = {}) {
  const entry = { timestamp: new Date().toISOString(), level, message, ...context };
  const output = JSON.stringify(entry);
  if (level === 'error') console.error(output);
  else if (level === 'warn') console.warn(output);
  else console.log(output);
}

const logger = Object.freeze({
  info: (message, context) => emit('info', message, context),
  warn: (message, context) => emit('warn', message, context),
  error: (message, context) => emit('error', message, context),
});

module.exports = { logger };

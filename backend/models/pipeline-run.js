const crypto = require('node:crypto');

function createPipelineRun(sourceUrl, now = new Date()) {
  const timestamp = now.toISOString();
  return {
    id: crypto.randomUUID(), sourceUrl, status: 'pending', currentStage: null,
    createdAt: timestamp, updatedAt: timestamp, completedAt: null, stages: {}, error: null,
  };
}

function updateRun(run, stage, status, error = null, now = new Date()) {
  const timestamp = now.toISOString();
  return {
    ...run, status, currentStage: stage, updatedAt: timestamp,
    completedAt: ['verified', 'failed'].includes(status) ? timestamp : null,
    stages: { ...run.stages, [stage]: { status, updatedAt: timestamp } },
    error: error ? { message: error.message } : null,
  };
}

module.exports = { createPipelineRun, updateRun };

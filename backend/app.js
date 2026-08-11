const express = require('express');
const path = require('node:path');
const { approve, cancel, createJob, getJob, listJobs, loadJobs, saveSelections, startScrape } = require('./jobs/manager');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '5mb' }));
app.use(express.static(path.resolve(__dirname, '../public')));

app.get('/health', (_request, response) => response.json({ status: 'ok' }));
loadJobs().catch(() => {});

app.get('/api/jobs', (_request, response) => response.json({ jobs: listJobs() }));
app.get('/api/runs', (_request, response) => response.json({ runs: listJobs() }));

app.post('/api/jobs', async (request, response, next) => {
  try {
    const { url, sourceUrl = url, mode = 'auto' } = request.body || {};
    const downloadImages = request.body?.downloadImages ?? !/expedia\.com/i.test(sourceUrl || '');
    if (!sourceUrl || !/^https?:\/\//i.test(sourceUrl)) return response.status(400).json({ status: 'error', message: 'A valid http(s) hotel URL is required.' });
    const job = await createJob({ sourceUrl, mode, downloadImages });
    startScrape(job.id);
    return response.status(202).json(job);
  } catch (error) { return next(error); }
});
app.post('/api/runs', async (request, response, next) => {
  try {
    const { url, sourceUrl = url, mode = 'auto' } = request.body || {};
    const downloadImages = request.body?.downloadImages ?? !/expedia\.com/i.test(sourceUrl || '');
    if (!sourceUrl || !/^https?:\/\//i.test(sourceUrl)) return response.status(400).json({ status: 'error', message: 'A valid http(s) hotel URL is required.' });
    const job = await createJob({ sourceUrl, mode, downloadImages });
    startScrape(job.id);
    return response.status(202).json(job);
  } catch (error) { return next(error); }
});

app.get('/api/jobs/:id', async (request, response, next) => {
  try {
  const job = await getJob(request.params.id);
  if (!job) return response.status(404).json({ status: 'error', message: 'Job not found.' });
  return response.json(job);
  } catch (error) { return next(error); }
});
app.get('/api/runs/:id', async (request, response, next) => {
  try {
  const job = await getJob(request.params.id);
  if (!job) return response.status(404).json({ status: 'error', message: 'Run not found.' });
  return response.json(job);
  } catch (error) { return next(error); }
});

app.put('/api/jobs/:id/selections', async (request, response, next) => {
  try {
    const job = await saveSelections(request.params.id, request.body || {});
    if (!job) return response.status(404).json({ status: 'error', message: 'Job not found.' });
    return response.json(job);
  } catch (error) { return next(error); }
});

app.post('/api/jobs/:id/approve', async (request, response, next) => {
  try {
    const job = await approve(request.params.id, request.body?.selections || request.body || null);
    if (!job) return response.status(404).json({ status: 'error', message: 'Job not found.' });
    return response.status(202).json(job);
  } catch (error) { return next(error); }
});

app.post('/api/jobs/:id/cancel', async (request, response, next) => {
  try {
    const job = await cancel(request.params.id);
    if (!job) return response.status(404).json({ status: 'error', message: 'Job not found.' });
    return response.json(job);
  } catch (error) { return next(error); }
});
app.post('/api/runs/:id/cancel', async (request, response, next) => {
  try {
    const job = await cancel(request.params.id);
    if (!job) return response.status(404).json({ status: 'error', message: 'Run not found.' });
    return response.json(job);
  } catch (error) { return next(error); }
});

app.use((error, _request, response, _next) => response.status(error.statusCode || 500).json({ status: 'error', message: error.message }));

app.use((_request, response) => response.status(404).json({ status: 'error', message: 'Route not found.' }));

module.exports = app;

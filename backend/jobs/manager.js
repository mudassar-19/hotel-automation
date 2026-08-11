const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { run: enrichHotelFile } = require('../ai');
const { publishHotel } = require('../pipeline/publish-hotel');
const { scrapeAutoSource } = require('../pipeline/scrape-auto-source');
const { scrapeHotel, writeHotel } = require('../pipeline/scrape-hotel');
const { applySelections, buildReviewSections, createDefaultSelections, jobCardsFromRecord } = require('./selections');
const { scoreCompleteness } = require('../validator/completeness');

const outputRoot = path.resolve('output/runs');
const jobs = new Map();
const STALE_RUNNING_MS = Number.parseInt(process.env.JOB_STALE_RUNNING_MS || '600000', 10);
const SCRAPE_JOB_TIMEOUT_MS = Number.parseInt(process.env.SCRAPE_JOB_TIMEOUT_MS || '600000', 10);

function now() { return new Date().toISOString(); }
function jobFile(job) { return path.join(job.directory, 'job.json'); }
function fileSet(directory) {
  return {
    scraped: path.join(directory, 'hotel.json'),
    selected: path.join(directory, 'hotel.selected.json'),
    enriched: path.join(directory, 'hotel.enriched.json'),
    report: path.join(directory, 'publish-report.json'),
    published: path.join(directory, 'hotel.published.json'),
  };
}

function publicJob(job) {
  const copy = { ...job };
  delete copy.files;
  delete copy.directory;
  return copy;
}

async function readJsonIfExists(file) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch {
    return null;
  }
}

async function publicJobWithReview(job) {
  const copy = publicJob(job);
  const selected = await readJsonIfExists(job.files?.selected);
  const scraped = await readJsonIfExists(job.files?.scraped);
  const reviewRecord = scraped ? {
    ...scraped,
    publicationSelections: selected?.publicationSelections || scraped.publicationSelections,
    pageHeroImages: selected?.pageHeroImages || scraped.pageHeroImages,
    hotel: { ...(scraped.hotel || {}), heroImages: selected?.hotel?.heroImages || scraped.hotel?.heroImages || [] },
  } : selected;
  if (reviewRecord) {
    const effectiveSelections = copy.selections || selected?.publicationSelections || reviewRecord.publicationSelections || null;
    copy.selections = effectiveSelections || copy.selections;
    copy.reviewSections = buildReviewSections(reviewRecord, effectiveSelections);
    copy.hotelName = reviewRecord.hotel?.name || copy.hotelName || null;
  }
  return copy;
}

async function persist(job) {
  await fs.mkdir(job.directory, { recursive: true });
  await fs.writeFile(jobFile(job), `${JSON.stringify(publicJob(job), null, 2)}\n`, 'utf8');
}

async function update(job, updates) {
  Object.assign(job, updates, { updatedAt: now() });
  jobs.set(job.id, job);
  await persist(job);
  return job;
}

async function log(job, message) {
  job.logs.push({ at: now(), message });
  await update(job, {});
}

async function loadJobs() {
  await fs.mkdir(outputRoot, { recursive: true });
  const entries = await fs.readdir(outputRoot, { withFileTypes: true });
  for (const entry of entries.filter((item) => item.isDirectory())) {
    const directory = path.join(outputRoot, entry.name);
    try {
      const data = JSON.parse(await fs.readFile(path.join(directory, 'job.json'), 'utf8'));
      const restored = { ...data, directory, files: fileSet(directory), logs: data.logs || [] };
      const updatedAt = new Date(restored.updatedAt || restored.createdAt || 0).getTime();
      if (['queued', 'running'].includes(restored.status) && (!Number.isFinite(updatedAt) || Date.now() - updatedAt > STALE_RUNNING_MS)) {
        restored.status = 'failed';
        restored.stageLabel = 'Scrape interrupted';
        restored.error = 'This scrape was interrupted or became stale. Start a new scrape run.';
        restored.completedAt = restored.completedAt || now();
        restored.logs.push({ at: now(), message: restored.error });
        await fs.writeFile(path.join(directory, 'job.json'), `${JSON.stringify(publicJob(restored), null, 2)}\n`, 'utf8');
      }
      jobs.set(data.id, restored);
    } catch { /* ignore incomplete historical runs */ }
  }
}

async function getJob(id) {
  const job = jobs.get(id);
  return job ? publicJobWithReview(job) : null;
}

function listJobs() {
  return [...jobs.values()].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).map(publicJob);
}

async function createJob({ sourceUrl, mode = 'auto', downloadImages = true }) {
  const id = crypto.randomUUID();
  const directory = path.join(outputRoot, id);
  const timestamp = now();
  const job = {
    id,
    sourceUrl,
    mode,
    downloadImages,
    status: 'queued',
    stage: 'queued',
    stageLabel: 'Queued',
    progress: 0,
    createdAt: timestamp,
    updatedAt: timestamp,
    completedAt: null,
    siteUrl: null,
    error: null,
    completeness: null,
    rooms: [],
    roomSections: [],
    diningSections: [],
    activitySections: [],
    spaSections: [],
    weddingSections: [],
    meetingSections: [],
    homeSections: [],
    nearbySections: [],
    heroSections: [],
    selections: null,
    logs: [],
    directory,
    cancelRequested: false,
    files: fileSet(directory),
  };
  jobs.set(id, job);
  await persist(job);
  return publicJob(job);
}

function startTask(id, task) {
  const job = jobs.get(id);
  if (!job || ['running'].includes(job.status)) return;
  setImmediate(async () => {
    try {
      await task(job);
    } catch (error) {
      await update(job, { status: 'failed', stageLabel: 'Run failed', error: error.message, completedAt: now() });
      await log(job, error.message);
    }
  });
}

function withTimeout(promise, milliseconds, message) {
  let timeout;
  const timer = new Promise((_, reject) => {
    timeout = setTimeout(() => reject(new Error(message)), milliseconds);
  });
  return Promise.race([promise, timer]).finally(() => clearTimeout(timeout));
}

function startScrape(id) {
  startTask(id, async (job) => {
    await update(job, { status: 'running', stage: 'scrape', stageLabel: 'Scraping and validating hotel data', progress: 5, error: null });
    await log(job, 'Scraping and validating hotel data');
    const options = { downloadImages: job.downloadImages !== false };
    if (job.downloadImages === false) await log(job, 'Image downloading is disabled for this scrape; remote image candidates will still be available for review.');
    const result = await withTimeout(
      job.mode === 'official' ? scrapeHotel(job.sourceUrl, options).then((record) => ({ record, discovered: null })) : scrapeAutoSource(job.sourceUrl, options),
      SCRAPE_JOB_TIMEOUT_MS,
      `Scrape timed out after ${Math.round(SCRAPE_JOB_TIMEOUT_MS / 1000)} seconds. Try again or use official mode.`
    );
    if (job.cancelRequested) throw new Error('Scrape was cancelled.');
    await writeHotel(result.record, job.files.scraped);
    Object.assign(job, jobCardsFromRecord(result.record, result.discovered));
    job.selections = createDefaultSelections(job);
    const completeness = result.record.completeness || scoreCompleteness(result.record);
    await update(job, { status: 'review', stage: 'review', stageLabel: 'Scraping complete. Review and approve cards and images before publishing.', progress: 17, discovered: result.discovered || null, completeness });
    await log(job, `Scrape completeness: ${completeness.status.toUpperCase()} (score ${completeness.score}/100 — rooms ${completeness.counts.rooms}, restaurants ${completeness.counts.restaurants}, venues ${completeness.counts.venues}, images ${completeness.counts.images}).`);
    for (const reason of completeness.reasons) await log(job, `Completeness note: ${reason}`);
    if (completeness.status === 'empty') await log(job, 'This scrape is EMPTY and will be blocked at publishing. Re-scrape with different sources before approving.');
    await log(job, 'Scraping complete. Review and approve cards and images before publishing.');
  });
}

async function saveSelections(id, selections) {
  const job = jobs.get(id);
  if (!job) return null;
  const normalized = { approvedAt: selections.approvedAt || null, items: selections.items || [] };
  await update(job, { selections: normalized });
  return publicJob(job);
}

async function approve(id, selections = null) {
  const job = jobs.get(id);
  if (!job) return null;
  if (selections) await saveSelections(id, selections);
  startTask(id, async (active) => {
    const approved = { ...(active.selections || { items: [] }), approvedAt: now() };
    await update(active, { status: 'running', stage: 'enrich', stageLabel: 'Approved content saved. Starting website generation.', progress: 20, selections: approved, error: null });
    await log(active, 'Approved content saved. Starting website generation.');
    const record = JSON.parse(await fs.readFile(active.files.scraped, 'utf8'));
    const selected = applySelections(record, approved);
    await fs.writeFile(active.files.selected, `${JSON.stringify(selected, null, 2)}\n`, 'utf8');
    await log(active, 'Generating hotel-specific content');
    await enrichHotelFile(active.files.selected, { output: active.files.enriched });
    await update(active, { stage: 'publish', stageLabel: 'Publishing website content', progress: 70 });
    await log(active, 'Publishing website content');
    const report = await publishHotel(active.files.enriched, { reportFile: active.files.report, outputFile: active.files.published });
    const siteUrl = report.actions?.homepage?.[0]?.link || active.siteUrl;
    await update(active, { status: 'completed', stage: 'completed', stageLabel: 'Site published', progress: 100, completedAt: now(), siteUrl });
    await log(active, 'Site published');
  });
  return publicJob(job);
}

async function cancel(id) {
  const job = jobs.get(id);
  if (!job) return null;
  await update(job, { status: 'cancelled', stageLabel: 'Cancelled', completedAt: now(), cancelRequested: true });
  await log(job, 'Cancelled');
  return publicJob(job);
}

module.exports = { approve, cancel, createJob, getJob, listJobs, loadJobs, saveSelections, startScrape };

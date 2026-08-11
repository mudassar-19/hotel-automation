const params = new URLSearchParams(window.location.search);
const jobId = params.get('id');
const titleEl = document.querySelector('#job-title');
const stageEl = document.querySelector('#stage-label');
const completenessEl = document.querySelector('#completeness');
const progressBar = document.querySelector('#progress-bar');
const progressCopy = document.querySelector('#progress-copy');
const logsEl = document.querySelector('#logs');
const tabsEl = document.querySelector('#tabs');
const cardsEl = document.querySelector('#cards');
const emptyEl = document.querySelector('#empty');
const approveButton = document.querySelector('#approve');
const cancelButton = document.querySelector('#cancel');
const siteLink = document.querySelector('#site-link');

let job = null;
let activeTab = 'hero';
let selections = { approvedAt: null, items: [] };
let pollTimer = null;

const fallbackTabs = [
  { id: 'hero', label: 'Hero Images', section: 'heroSections', itemKey: 'items', kind: 'hero' },
  { id: 'home', label: 'Home', section: 'homeSections', itemKey: 'items', kind: 'home' },
  { id: 'rooms', label: 'Expedia Rooms', section: 'roomSections', itemKey: 'rooms', kind: 'rooms' },
  { id: 'dining', label: 'Dine & Drink', section: 'diningSections', itemKey: 'items', kind: 'dining' },
  { id: 'activities', label: 'Activities', section: 'activitySections', itemKey: 'items', kind: 'activities' },
  { id: 'spa', label: 'Spa', section: 'spaSections', itemKey: 'items', kind: 'spa' },
  { id: 'weddings', label: 'Weddings', section: 'weddingSections', itemKey: 'items', kind: 'weddings' },
  { id: 'meetings', label: 'Meetings & Events', section: 'meetingSections', itemKey: 'items', kind: 'meetings' },
  { id: 'nearby', label: 'Nearby', section: 'nearbySections', itemKey: 'items', kind: 'nearby' },
];

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: { 'content-type': 'application/json', ...(options.headers || {}) },
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.message || `Request failed with ${response.status}`);
  return body;
}

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function selectionFor(kind, id, card = null) {
  let item = selections.items.find((value) => value.kind === kind && value.id === id);
  if (!item) {
    item = { kind, id, selected: card?.selected !== false, images: card?.images?.[0] ? [card.images[0]] : [] };
    selections.items.push(item);
  }
  if (!item.images?.length && card?.images?.[0]) item.images = [card.images[0]];
  return item;
}

function text(value, fallback = '', limit = 190) {
  const clean = String(value || fallback).replace(/\s+/g, ' ').trim();
  return clean.length > limit ? `${clean.slice(0, limit - 3)}...` : clean;
}

function fallbackSection(tab) {
  return {
    id: tab.id,
    label: tab.label,
    cards: (job?.[tab.section] || []).flatMap((section) => section[tab.itemKey] || []).map((card) => ({ ...card, kind: tab.kind })),
  };
}

function reviewSections() {
  const sections = Array.isArray(job?.reviewSections) && job.reviewSections.length
    ? job.reviewSections
    : fallbackTabs.map(fallbackSection);
  return sections;
}

function currentSection() {
  const sections = reviewSections();
  return sections.find((section) => section.id === activeTab) || sections[0] || { id: activeTab, label: activeTab, cards: [] };
}

function sourceLabel(card) {
  if (card.sourceType) return card.sourceType;
  if (/^expedia-/i.test(card.id || '')) return 'expedia';
  if (/^official-/i.test(card.id || '')) return 'official';
  return null;
}

function facts(card) {
  return [
    card.sizeSqFt ? `${card.sizeSqFt} sq ft` : '',
    card.guests ? `${card.guests} guests` : '',
    card.capacity ? `${card.capacity} capacity` : '',
    card.cuisine || '',
    card.hours || '',
    card.distance || '',
    card.travelTime ? `${card.travelTime} ${card.mode || ''}`.trim() : '',
  ].filter(Boolean);
}

function renderTabs() {
  const sections = reviewSections();
  tabsEl.innerHTML = '';
  for (const section of sections) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = section.id === activeTab ? 'active' : '';
    button.textContent = `${section.label || section.id} ${section.cards?.length ? `(${section.cards.length})` : ''}`;
    button.addEventListener('click', () => {
      activeTab = section.id;
      renderCards();
      renderTabs();
    });
    tabsEl.append(button);
  }
}

function renderCards() {
  const section = currentSection();
  const cards = section.cards || [];
  cardsEl.innerHTML = '';
  emptyEl.hidden = Boolean(cards.length);
  emptyEl.textContent = ['queued', 'running'].includes(job?.status)
    ? 'Scraping is running. Cards will appear here for review.'
    : 'No cards found for this section.';
  if (!cards.length) return;

  for (const cardData of cards) {
    const kind = cardData.kind || section.id;
    const selection = selectionFor(kind, cardData.id, cardData);
    const image = selection.images?.[0] || cardData.images?.[0] || '';
    const source = sourceLabel(cardData);
    const factList = facts(cardData);
    const card = document.createElement('article');
    card.className = `review-card ${selection.selected === false ? 'is-off' : ''}`;
    card.innerHTML = `
      <div class="image-wrap">${image ? `<img src="${esc(image)}" alt="">` : '<div class="no-image">No image selected</div>'}</div>
      <div class="card-copy">
        <div class="card-meta">
          ${source ? `<span class="source-badge">${esc(source)}</span>` : ''}
          <span>${esc(section.label || kind)}</span>
        </div>
        <label class="select-row">
          <input type="checkbox" ${selection.selected !== false ? 'checked' : ''}>
          <span>${esc(cardData.title || cardData.name || cardData.id)}</span>
        </label>
        <p>${esc(text(cardData.description || cardData.setting || cardData.layout, 'Review and select the image/content for this template card.'))}</p>
        ${factList.length ? `<div class="facts">${factList.map((item) => `<span>${esc(item)}</span>`).join('')}</div>` : ''}
        <div class="thumbs"></div>
      </div>
    `;
    card.querySelector('input').addEventListener('change', (event) => {
      selection.selected = event.target.checked;
      card.classList.toggle('is-off', !event.target.checked);
    });
    const thumbs = card.querySelector('.thumbs');
    const images = [...new Set(cardData.images || [])];
    for (const url of images) {
      const thumb = document.createElement('button');
      thumb.type = 'button';
      thumb.className = selection.images?.[0] === url ? 'selected' : '';
      thumb.innerHTML = `<img src="${esc(url)}" alt="">`;
      thumb.addEventListener('click', () => {
        selection.images = [url];
        renderCards();
      });
      thumbs.append(thumb);
    }
    if (!images.length) thumbs.innerHTML = '<span class="thumb-note">No image candidates found yet</span>';
    cardsEl.append(card);
  }
}

function renderLogs() {
  logsEl.innerHTML = '';
  for (const entry of (job.logs || []).slice(-20).reverse()) {
    const row = document.createElement('div');
    row.className = 'log-row';
    row.innerHTML = `<time>${new Date(entry.at).toLocaleTimeString()}</time><span>${esc(text(entry.message, '', 220))}</span>`;
    logsEl.append(row);
  }
}

function renderCompleteness() {
  if (!completenessEl) return;
  const c = job.completeness;
  if (!c || !c.status) {
    completenessEl.hidden = true;
    completenessEl.innerHTML = '';
    return;
  }
  completenessEl.hidden = false;
  completenessEl.className = `completeness ${c.status}`;
  const counts = c.counts || {};
  const heading = c.status === 'complete' ? 'Scrape looks complete'
    : c.status === 'partial' ? 'Scrape is partial — review carefully before publishing'
    : 'Scrape is empty — publishing will be blocked. Re-scrape with different sources.';
  const reasons = (c.reasons || []).map((reason) => `<li>${esc(reason)}</li>`).join('');
  completenessEl.innerHTML = `
    <div class="completeness-head">
      <span class="completeness-badge">${esc(c.status)}</span>
      <strong>${esc(heading)}</strong>
      <span class="completeness-score">Score ${esc(String(c.score ?? ''))}/100</span>
    </div>
    <div class="completeness-counts">Rooms ${esc(String(counts.rooms ?? 0))} · Restaurants ${esc(String(counts.restaurants ?? 0))} · Venues ${esc(String(counts.venues ?? 0))} · Images ${esc(String(counts.images ?? 0))}</div>
    ${reasons ? `<ul class="completeness-reasons">${reasons}</ul>` : ''}
  `;
}

function renderJob() {
  titleEl.textContent = job.hotelName || (job.sourceUrl ? new URL(job.sourceUrl).hostname : job.id);
  stageEl.textContent = job.stageLabel || job.status;
  renderCompleteness();
  progressBar.style.width = `${job.progress || 0}%`;
  if (progressCopy) progressCopy.textContent = `${job.progress || 0}%`;
  approveButton.disabled = !['review', 'failed'].includes(job.status);
  approveButton.textContent = job.status === 'failed' ? 'Approve from recovered cards' : 'Approve and publish';
  siteLink.hidden = !job.siteUrl;
  if (job.siteUrl) siteLink.href = job.siteUrl;
  selections = job.selections || selections;
  if (!reviewSections().some((section) => section.id === activeTab)) activeTab = reviewSections()[0]?.id || 'hero';
  renderLogs();
  renderTabs();
  renderCards();
}

async function saveSelections() {
  return api(`/api/jobs/${jobId}/selections`, { method: 'PUT', body: JSON.stringify(selections) });
}

async function poll() {
  job = await api(`/api/jobs/${jobId}`);
  renderJob();
  if (['queued', 'running', 'review'].includes(job.status)) pollTimer = setTimeout(() => poll().catch(showError), 2500);
}

function showError(error) {
  stageEl.textContent = /fetch failed|failed to fetch|network/i.test(error.message)
    ? 'Local API is not reachable. Make sure npm run dev is still running, then refresh.'
    : error.message;
}

approveButton.addEventListener('click', async () => {
  approveButton.disabled = true;
  selections.approvedAt = new Date().toISOString();
  await saveSelections();
  job = await api(`/api/jobs/${jobId}/approve`, { method: 'POST', body: JSON.stringify({ selections }) });
  renderJob();
  clearTimeout(pollTimer);
  await poll();
});

cancelButton.addEventListener('click', async () => {
  job = await api(`/api/jobs/${jobId}/cancel`, { method: 'POST', body: '{}' });
  renderJob();
});

if (!jobId) showError(new Error('Missing run id.'));
else poll().catch(showError);

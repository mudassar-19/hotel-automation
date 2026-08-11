const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const pLimit = require('p-limit');
const { logger } = require('../utils/logger');

function safeTarget(root, filename) {
  const absoluteRoot = path.resolve(root);
  const target = path.resolve(absoluteRoot, filename);
  if (!target.startsWith(`${absoluteRoot}${path.sep}`)) throw new Error('Asset target escaped its root directory.');
  return target;
}

function filenameFor(url, contentType) {
  const hash = crypto.createHash('sha256').update(url).digest('hex').slice(0, 12);
  const sourceExtension = path.extname(new URL(url).pathname).toLowerCase().replace(/[^.a-z0-9]/g, '');
  const extension = sourceExtension || ({ 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' }[contentType] || '.img');
  return `${hash}${extension}`;
}

async function downloadImages(images, options = {}) {
  const root = options.root || path.resolve('assets/originals');
  await fs.mkdir(root, { recursive: true });
  const limit = pLimit(options.concurrency || 4);
  const results = await Promise.allSettled(images.map((image) => limit(async () => {
    const response = await fetch(image.url, { signal: AbortSignal.timeout(options.timeout || 30_000) });
    if (!response.ok) throw new Error(`Image returned HTTP ${response.status}: ${image.url}`);
    const contentType = response.headers.get('content-type')?.split(';')[0] || null;
    if (!contentType?.startsWith('image/')) throw new Error(`URL did not return an image: ${image.url}`);
    const buffer = Buffer.from(await response.arrayBuffer());
    const filename = filenameFor(image.url, contentType);
    const localPath = safeTarget(root, filename);
    await fs.writeFile(localPath, buffer);
    return { ...image, contentType, bytes: buffer.length, filename, localPath };
  })));
  const failed = results.filter((result) => result.status === 'rejected');
  if (failed.length) logger.warn('Some discovered images could not be downloaded', { failed: failed.length, total: images.length, examples: failed.slice(0, 3).map((result) => result.reason.message) });
  return results.flatMap((result) => result.status === 'fulfilled' ? [result.value] : []);
}

module.exports = { downloadImages, filenameFor, safeTarget };

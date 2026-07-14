const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');

async function optimizeImages(images, options = {}) {
  const root = path.resolve(options.root || 'assets/webp');
  await fs.mkdir(root, { recursive: true });
  return Promise.all(images.map(async (image) => {
    const filename = `${path.parse(image.filename).name}.webp`;
    const outputPath = path.resolve(root, filename);
    if (!outputPath.startsWith(`${root}${path.sep}`)) throw new Error('Optimized asset escaped its root directory.');
    const pipeline = sharp(image.localPath).rotate().resize({ width: options.maxWidth || 1920, height: options.maxHeight || 1920, fit: 'inside', withoutEnlargement: true });
    await pipeline.webp({ quality: options.quality || 82 }).toFile(outputPath);
    const metadata = await sharp(outputPath).metadata();
    const stats = await fs.stat(outputPath);
    return { ...image, optimizedPath: outputPath, optimizedFilename: filename, optimizedBytes: stats.size, width: metadata.width, height: metadata.height, format: metadata.format };
  }));
}

module.exports = { optimizeImages };

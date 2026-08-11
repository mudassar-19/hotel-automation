const fs = require('node:fs/promises'); const path = require('node:path'); const mime = require('mime-types'); const { slugify } = require('../utils/extractor');
class MediaPublisher {
  constructor(client) { this.client = client; }
  async findMedia(filename) { const slug = slugify(path.parse(filename).name); return (await this.client.request(`wp/v2/media?slug=${encodeURIComponent(slug)}&context=edit&per_page=1`)).data[0] || null; }
  async uploadImage(asset) {
    const local = asset.optimizedPath || asset.localPath; if (!local) throw new Error(`No local file for image ${asset.url}.`);
    const filename = asset.optimizedFilename || asset.filename || path.basename(local); const existing = await this.findMedia(filename); if (existing) return { ...asset, wordpress: { mediaId: existing.id, sourceUrl: existing.source_url }, action: 'reused' };
    const buffer = await fs.readFile(path.resolve(local)); const uploaded = await this.client.uploadMedia(buffer, filename, mime.lookup(filename) || 'application/octet-stream');
    return { ...asset, wordpress: { mediaId: uploaded.id, sourceUrl: uploaded.source_url }, action: 'uploaded' };
  }
  async uploadGallery(assets) { const results = []; for (const asset of assets) { try { results.push(await this.uploadImage(asset)); } catch (error) { results.push({ ...asset, wordpressError: error.message }); } } return results; }
  async deleteUnusedImages(ids, usedIds) { const unused = ids.filter((id) => !usedIds.has(id)); for (const id of unused) await this.client.deletePost('media', id, true); return unused; }
  async setFeaturedImage(restBase, postId, mediaId) { return this.client.updatePost(restBase, postId, { featured_media: mediaId }); }
}
module.exports = { MediaPublisher };

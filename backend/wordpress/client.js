const { readConfig } = require('../config/env'); const { basicAuth } = require('./auth');
class WordPressClient {
  constructor(options = {}) { const config = readConfig().wordpress; this.baseUrl = (options.baseUrl || config.baseUrl || '').replace(/\/$/, ''); this.allowWrite = options.allowWrite ?? config.allowWrite; this.auth = basicAuth(options.username || config.username, options.applicationPassword || config.applicationPassword); this.fetch = options.fetch || fetch; if (!this.baseUrl) throw new Error('WORDPRESS_BASE_URL is required.'); }
  async request(path, options = {}) {
    const method = options.method || 'GET'; if (!['GET', 'HEAD'].includes(method) && !this.allowWrite) throw new Error('WordPress writes are disabled. Set ALLOW_WRITE=true only for the intended staging/clone target.');
    let lastError;
    for (let attempt = 1; attempt <= (options.attempts || 3); attempt += 1) {
      try {
        const response = await this.fetch(`${this.baseUrl}/wp-json/${path.replace(/^\//, '')}`, { ...options, method, headers: { Authorization: this.auth, Accept: 'application/json', ...(options.body && !(options.body instanceof Buffer) ? { 'Content-Type': 'application/json' } : {}), ...options.headers }, body: options.body && !(options.body instanceof Buffer) ? JSON.stringify(options.body) : options.body });
        const text = method === 'HEAD' ? '' : await response.text(); const data = text ? (() => { try { return JSON.parse(text); } catch { return text; } })() : null;
        if (!response.ok) { const error = new Error(`WordPress ${method} ${path} returned HTTP ${response.status}.`); error.status = response.status; error.data = data; throw error; }
        return { data, headers: response.headers, status: response.status };
      } catch (error) { lastError = error; if (attempt === (options.attempts || 3) || (error.status && error.status < 500 && error.status !== 429)) throw error; await new Promise((resolve) => setTimeout(resolve, attempt * 500)); }
    } throw lastError;
  }
  async login() { return (await this.request('wp/v2/users/me?context=edit')).data; }
  async getPost(restBase, id) { return (await this.request(`wp/v2/${restBase}/${id}?context=edit`)).data; }
  async findBySlug(restBase, slug) { return (await this.request(`wp/v2/${restBase}?slug=${encodeURIComponent(slug)}&context=edit&per_page=1`)).data[0] || null; }
  async createPost(restBase, body) { return (await this.request(`wp/v2/${restBase}`, { method: 'POST', body })).data; }
  async updatePost(restBase, id, body) { return (await this.request(`wp/v2/${restBase}/${id}`, { method: 'POST', body })).data; }
  async deletePost(restBase, id, force = false) { return (await this.request(`wp/v2/${restBase}/${id}?force=${force}`, { method: 'DELETE' })).data; }
  async uploadMedia(buffer, filename, contentType) { return (await this.request('wp/v2/media', { method: 'POST', body: buffer, headers: { 'Content-Type': contentType, 'Content-Disposition': `attachment; filename="${filename.replace(/["\r\n]/g, '')}"` } })).data; }
  async upsertPost(restBase, slug, body) { const existing = await this.findBySlug(restBase, slug); const result = existing ? await this.updatePost(restBase, existing.id, body) : await this.createPost(restBase, { ...body, slug }); return { action: existing ? 'updated' : 'created', post: result }; }
}
module.exports = { WordPressClient };

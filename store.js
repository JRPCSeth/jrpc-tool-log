// File-based storage for the tool log.
// Layout inside the chosen data folder:
//   tools/<id>.json   one file per tool (edited in place)
//   log/<id>.json     one file per check-out / return (never edited: append-only)
//   photos/<name>     tool photos
// One file per record means two PCs sharing the folder (network drive, OneDrive,
// Dropbox) only clash if they edit the very same tool at the same moment.
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');

const ID = /^[A-Za-z0-9_-]{1,80}$/;
const PHOTO = /^[A-Za-z0-9_-]{1,80}\.(jpg|png|webp)$/;
const newId = (p) => p + Date.now().toString(36) + crypto.randomBytes(3).toString('hex');

class Store {
  constructor(dir) {
    this.dir = dir;
    this.toolCache = new Map();
    this.logCache = new Map();
  }

  p(...a) { return path.join(this.dir, ...a); }

  async ensure() {
    for (const s of ['tools', 'log', 'photos']) await fsp.mkdir(this.p(s), { recursive: true });
  }

  async reachable() {
    try { await fsp.access(this.p('tools')); return true; } catch { return false; }
  }

  async writeJson(file, obj) {
    const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
    await fsp.writeFile(tmp, JSON.stringify(obj, null, 1));
    await fsp.rename(tmp, file);
  }

  async listJson(sub) {
    return (await fsp.readdir(this.p(sub))).filter((n) => n.endsWith('.json') && ID.test(n.slice(0, -5)));
  }

  async load() {
    if (!(await this.reachable())) throw new Error('The data folder can’t be reached: ' + this.dir);

    const tools = [];
    const tn = await this.listJson('tools');
    const seen = new Set(tn);
    for (const n of tn) {
      const f = this.p('tools', n);
      try {
        const s = await fsp.stat(f);
        const c = this.toolCache.get(n);
        if (c && c.m === s.mtimeMs && c.z === s.size) { tools.push(c.o); continue; }
        const o = JSON.parse(await fsp.readFile(f, 'utf8'));
        o.id = n.slice(0, -5);
        this.toolCache.set(n, { m: s.mtimeMs, z: s.size, o });
        tools.push(o);
      } catch { /* half-synced file: try again next time */ }
    }
    for (const k of [...this.toolCache.keys()]) if (!seen.has(k)) this.toolCache.delete(k);

    const ln = await this.listJson('log');
    const ls = new Set(ln);
    for (const n of ln) {
      if (this.logCache.has(n)) continue;
      try {
        const o = JSON.parse(await fsp.readFile(this.p('log', n), 'utf8'));
        o.id = n.slice(0, -5);
        this.logCache.set(n, o);
      } catch { /* try again next time */ }
    }
    for (const k of [...this.logCache.keys()]) if (!ls.has(k)) this.logCache.delete(k);

    const log = [...this.logCache.values()].sort((a, b) => (b.at || 0) - (a.at || 0));
    const sig = tools.map((t) => t.id + ':' + (t.updated || 0)).sort().join(',') + '|' + log.length + '|' + (log[0]?.id || '');
    return { tools, log, sig };
  }

  async saveTool(id, obj) {
    if (id == null) id = newId('t');
    if (!ID.test(id)) throw new Error('Bad tool id');
    const o = { ...obj };
    delete o.id;
    await this.writeJson(this.p('tools', id + '.json'), o);
    return id;
  }

  async deleteTool(id) {
    if (!ID.test(id)) throw new Error('Bad tool id');
    await fsp.rm(this.p('tools', id + '.json'), { force: true });
  }

  async addLog(obj) {
    const id = newId('l');
    const o = { ...obj };
    delete o.id;
    await this.writeJson(this.p('log', id + '.json'), o);
    return id;
  }

  async savePhoto(buf, mime) {
    const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[mime];
    if (!ext) throw new Error('Use a JPEG, PNG or WebP photo');
    const name = newId('p') + '.' + ext;
    await fsp.writeFile(this.p('photos', name), Buffer.from(buf));
    return name;
  }

  photoPath(name) {
    return PHOTO.test(name) ? this.p('photos', name) : null;
  }
}

module.exports = { Store, newId };

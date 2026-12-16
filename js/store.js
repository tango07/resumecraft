/* ResumeCraft — persistence + undo/redo history */
(function () {
  const RB = window.RB;
  const { clone, uid } = RB;
  const KEY = 'resumecraft.v1';

  const Store = {
    data: { resumes: [], letters: [], jobs: [], ai: { key: '', model: 'claude-sonnet-4-5', baseUrl: 'https://api.anthropic.com' }, account: { name: '' } },
    load() {
      try {
        const s = typeof localStorage !== 'undefined' && localStorage.getItem(KEY);
        if (s) { const p = JSON.parse(s); Object.assign(this.data, p, { ai: Object.assign(this.data.ai, p.ai || {}) }); }
      } catch (e) { /* corrupted storage → start fresh */ }
      this.data.resumes.forEach((r) => (r.settings = RB.normalizeSettings(r.settings)));
      if (!this.data.resumes.length) { this.data.resumes.push(RB.seedResume()); this.save(); }
    },
    save() {
      try { localStorage.setItem(KEY, JSON.stringify(this.data)); }
      catch (e) { RB.toast('Could not save — browser storage is full or blocked.'); }
    },
    get: (id) => Store.data.resumes.find((r) => r.id === id),
    add(r) { this.data.resumes.unshift(r); this.save(); return r; },
    duplicate(id) {
      const src = this.get(id); if (!src) return null;
      const c = clone(src); c.id = uid(); c.name = src.name + ' (copy)'; c.createdAt = c.updatedAt = Date.now();
      return this.add(c);
    },
    remove(id) { this.data.resumes = this.data.resumes.filter((r) => r.id !== id); this.save(); },
    touch(r) { r.updatedAt = Date.now(); this.save(); },
    exportAll: () => JSON.stringify({ app: 'resumecraft', version: 1, ...Store.data, ai: { ...Store.data.ai, key: '' } }, null, 2),
    importAll(text, { replace = false } = {}) {
      const p = JSON.parse(text);
      if (p.app !== 'resumecraft') throw new Error('Not a ResumeCraft export');
      const list = (p.resumes || []).map((r) => ({ ...r, id: uid(), settings: RB.normalizeSettings(r.settings) }));
      if (replace) { this.data.resumes = []; this.data.letters = []; this.data.jobs = []; }
      this.data.resumes.push(...list);
      this.data.letters.push(...(p.letters || []).map((l) => ({ ...l, id: uid() })));
      this.data.jobs.push(...(p.jobs || []).map((j) => ({ ...j, id: uid() })));
      this.save();
      return list.length;
    },
    importResume(text) {
      const p = JSON.parse(text);
      if (p.app === 'resumecraft' && Array.isArray(p.resumes)) return this.importAll(text);
      if (!p.data || !p.settings) throw new Error('Unrecognised resume file');
      const r = { ...p, id: uid(), settings: RB.normalizeSettings(p.settings), updatedAt: Date.now() };
      this.add(r); return 1;
    },
  };

  /* Snapshot-based history over a resume's data + settings. Typing is coalesced by `key`. */
  class History {
    constructor(resume, limit = 200) { this.r = resume; this.limit = limit; this.stack = [this.snap()]; this.i = 0; this.lastKey = null; this.lastT = 0; }
    snap() { return JSON.stringify({ data: this.r.data, settings: this.r.settings }); }
    commit(key) {
      const s = this.snap();
      if (s === this.stack[this.i]) return false;
      const now = Date.now();
      if (key && key === this.lastKey && now - this.lastT < 1200 && this.i > 0) this.stack[this.i] = s;
      else {
        this.stack.length = this.i + 1; this.stack.push(s); this.i++;
        if (this.stack.length > this.limit) { this.stack.shift(); this.i--; }
      }
      this.lastKey = key || null; this.lastT = now;
      return true;
    }
    get canUndo() { return this.i > 0; }
    get canRedo() { return this.i < this.stack.length - 1; }
    _apply() { const p = JSON.parse(this.stack[this.i]); this.r.data = p.data; this.r.settings = RB.normalizeSettings(p.settings); this.lastKey = null; return true; }
    undo() { if (!this.canUndo) return false; this.i--; return this._apply(); }
    redo() { if (!this.canRedo) return false; this.i++; return this._apply(); }
  }

  Object.assign(RB, { Store, History });
})();

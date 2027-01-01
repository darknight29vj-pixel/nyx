/* Data layer: LocalStorage persistence, validation and generic CRUD. */
const Store = (() => {
  const KEY = 'nyx.v1';
  const CATEGORIES = ['Career', 'Financial Freedom', 'Health & Fitness', 'Personal Growth', 'Lifestyle', 'Travel', 'Relationships'];
  const blank = () => ({ version: 1, sleep: [], activeSleep: null, goals: [], visions: [], reflections: {},
    settings: { name: '', quote: 'We are what we repeatedly do.', author: 'Will Durant' } });
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  /* Every loaded or imported record passes through these, so bad input cannot break the UI. */
  const str = (v, max = 2000) => (typeof v === 'string' ? v.slice(0, max) : '');
  const id = v => (/^[\w-]{1,40}$/.test(v) ? v : uid());
  const date = v => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
  const time = v => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : '');
  const num = v => (Number.isFinite(v) ? v : 0);
  const arr = v => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []);
  const image = v => (typeof v === 'string' && /^(https?:\/\/|data:image\/(png|jpe?g|webp|gif);base64,)/i.test(v) ? v : '');

  function normalize(raw) {
    const d = blank();
    if (!raw || typeof raw !== 'object') return d;
    d.sleep = arr(raw.sleep).map(r => ({ id: id(r.id), date: date(r.date), bedtime: time(r.bedtime), wake: time(r.wake),
      minutes: Math.min(1440, Math.max(0, Math.round(num(r.minutes)))), quality: [1, 2, 3, 4, 5].includes(r.quality) ? r.quality : null,
      notes: str(r.notes) })).filter(r => r.date && r.minutes > 0);
    d.activeSleep = raw.activeSleep && num(raw.activeSleep.start) > 0 ? { start: raw.activeSleep.start } : null;
    d.goals = arr(raw.goals).map(g => ({ id: id(g.id), year: num(g.year), quarter: num(g.quarter), title: str(g.title, 140),
      description: str(g.description), why: str(g.why), targetDate: date(g.targetDate), completed: g.completed === true,
      completedAt: num(g.completedAt),
      milestones: arr(g.milestones).slice(0, 3).map(m => ({ id: id(m.id), title: str(m.title, 200), done: m.done === true, doneAt: num(m.doneAt) })),
      actions: arr(g.actions).map(a => ({ id: id(a.id), title: str(a.title, 200), type: ['task', 'daily', 'weekly'].includes(a.type) ? a.type : 'task',
        done: a.done === true, doneAt: num(a.doneAt), log: (Array.isArray(a.log) ? a.log : []).filter(date) }))
    })).filter(g => g.title && g.year > 1999 && [1, 2, 3, 4].includes(g.quarter));
    d.visions = arr(raw.visions).map(v => ({ id: id(v.id), title: str(v.title, 140), description: str(v.description, 600),
      category: CATEGORIES.includes(v.category) ? v.category : CATEGORIES[0], image: image(v.image), createdAt: num(v.createdAt) })).filter(v => v.title);
    Object.entries(raw.reflections || {}).forEach(([k, r]) => {
      if (date(k) && r) d.reflections[k] = { well: str(r.well), improve: str(r.improve), priority: str(r.priority) };
    });
    if (raw.settings) d.settings = { name: str(raw.settings.name, 60), quote: str(raw.settings.quote, 400), author: str(raw.settings.author, 80) };
    return d;
  }

  let data = blank();
  let onError = () => {};
  function load() {
    let text = null;
    try { text = localStorage.getItem(KEY) || localStorage.getItem('meridian.v1'); data = normalize(text ? JSON.parse(text) : null); }
    catch (e) {
      data = blank();
      if (text) { try { localStorage.setItem(KEY + '.corrupt', text); } catch (_) { /* storage unavailable */ } }
    }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); return true; }
    catch (e) { onError('Could not save. Browser storage is full or blocked.'); return false; }
  }

  return {
    KEY, CATEGORIES, uid, load, save, image,
    get data() { return data; },
    set onError(fn) { onError = fn; },
    get: (col, itemId) => data[col].find(x => x.id === itemId),
    add(col, item) { const rec = { ...item, id: uid() }; data[col].push(rec); save(); return rec; },
    update(col, itemId, patch) { const rec = this.get(col, itemId); if (rec) { Object.assign(rec, patch); save(); } return rec; },
    remove(col, itemId) { data[col] = data[col].filter(x => x.id !== itemId); save(); },
    replace(raw) { data = normalize(raw); return save(); },
    export: () => JSON.stringify(data, null, 2),
    import(text) {
      const raw = JSON.parse(text);
      if (!raw || !Array.isArray(raw.sleep) || !Array.isArray(raw.goals) || !Array.isArray(raw.visions)) throw new Error('This is not a Nyx backup file.');
      return this.replace(raw);
    }
  };
})();

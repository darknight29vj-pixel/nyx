/* App shell: helpers, routing, modals, overview, settings. */
const App = (() => {
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const iso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const daysAgo = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return iso(d); };
  const fmtDate = (s, opts = { day: 'numeric', month: 'short' }) => parse(s).toLocaleDateString('en-GB', opts);
  const bar = (pct, label) => `<div class="bar" role="progressbar" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></div>`;
  const empty = (text, button = '') => `<div class="empty"><p>${text}</p>${button}</div>`;
  const stat = (label, value, sub = '') => `<div class="card stat"><p class="eyebrow">${label}</p><p class="value">${value}</p><p class="small muted">${sub}</p></div>`;

  const views = {};   // route name -> render(param)
  const actions = {}; // data-action name -> handler(element, event)
  const register = (v, a) => { Object.assign(views, v); Object.assign(actions, a); };

  /* ---- modal, confirm, toast ---- */
  const modal = () => $('#modal');
  function open(title, html) {
    $('#modalTitle').textContent = title;
    $('#modalBody').innerHTML = html;
    if (!modal().open) modal().showModal();
    const first = $('#modalBody input:not([type=hidden]), #modalBody select, #modalBody textarea, #modalBody button');
    if (first) first.focus();
  }
  const close = () => modal().close();
  /* onSubmit returns an error message to keep the dialog open, or nothing on success. */
  function form(title, fields, onSubmit, label = 'Save') {
    open(title, `<form novalidate>${fields}<p class="error" role="alert"></p><div class="actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">${label}</button></div></form>`);
    $('#modalBody form').addEventListener('submit', e => {
      e.preventDefault();
      const error = onSubmit(Object.fromEntries(new FormData(e.target)), e.target);
      if (error) $('.error', e.target).textContent = error; else { close(); render(); toast('Saved'); }
    });
  }
  function confirmBox(message, onYes, label = 'Delete') {
    open('Please confirm', `<p class="muted" style="margin-bottom:18px">${esc(message)}</p><div class="actions"><button class="btn" data-close>Cancel</button><button class="btn primary" id="yes">${label}</button></div>`);
    $('#yes').onclick = () => { close(); onYes(); render(); };
  }
  let toastTimer;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
  }

  /* ---- routing ---- */
  const NAV = [
    ['overview', 'Overview', '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>'],
    ['sleep', 'Sleep Tracker', '<path d="M18 14.5A7.5 7.5 0 0 1 9.5 6 7.5 7.5 0 1 0 18 14.5z"/><path d="M17.5 3.5l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z"/>'],
    ['planner', '3-3-3 Planner', '<path d="M13 3.5A8.5 8.5 0 1 0 20.5 13M13 7A5 5 0 1 0 17 13"/><circle cx="12" cy="12" r="2.2"/><path d="M13.6 10.4L15.5 8.5M16.5 4h4M16.5 7h4M16.5 10h4"/>'],
    ['vision', 'Vision Board', '<path d="M2.5 12.5C5.3 7.8 8.6 6 12.5 6c.7 0 1.4.1 2 .2M21 13c-2.5 4.2-5.6 6-9 6-3.7 0-7-1.8-9.5-6.5"/><circle cx="12" cy="12.5" r="3.6"/><circle cx="12" cy="12.5" r="1.4" fill="currentColor"/><path d="M18.5 3.5l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z"/>'],
    ['preferences', 'Settings', '<path d="M3 6h10M17 6h4M3 12h4M11 12h10M3 18h10M17 18h4"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="15" cy="18" r="2"/>']
  ];
  function route() {
    const [name, param] = location.hash.slice(1).split('-');
    return views[name] ? [name, param] : ['overview'];
  }
  function render() {
    const [name, param] = route();
    const active = document.activeElement && document.activeElement.id;
    header();
    $$('#nav a').forEach(a => a.toggleAttribute('aria-current', false));
    const link = $(`#nav a[href="#${name}"]`); if (link) link.setAttribute('aria-current', 'page');
    const main = $('#main');
    Sleep.destroyCharts();
    main.innerHTML = '<div class="view"></div>';
    views[name](main.firstChild, param);
    if (active) { const el = document.getElementById(active); if (el) el.focus({ preventScroll: true }); }
  }
  /* Re-draw after an in-page change without replaying the fade or losing scroll position. */
  function refresh() {
    const y = scrollY; render(); const v = $('.view'); if (v) v.style.animation = 'none'; scrollTo(0, y);
  }

  const MOTTOS = ['Small steps, taken daily, move mountains.', 'Protect your sleep and the rest follows.', 'Focus on three things. Finish them.',
    'Discipline is choosing what you want most.', 'Progress, not perfection.', 'The future is built in ordinary days.', 'Begin before you feel ready.'];
  let shownDay = iso();
  function header() {
    const now = new Date(), h = now.getHours(), name = Store.data.settings.name.trim();
    const part = h >= 5 && h < 12 ? 'morning' : h >= 12 && h < 17 ? 'afternoon' : 'evening';
    $('#greeting').textContent = `Good ${part}${name ? ', ' + name : ''}`;
    $('#today').textContent = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    $('#motto').textContent = MOTTOS[Math.floor(parse(iso()) / 864e5) % MOTTOS.length];
    $('#avatar').textContent = name ? name.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase() : '◦';
  }

  /* ---- overview ---- */
  function overview(root) {
    const s = Sleep.stats(), now = new Date(), year = now.getFullYear(), q = Math.floor(now.getMonth() / 3) + 1;
    const goals = Store.data.goals, current = goals.filter(g => g.year === year && g.quarter === q);
    const active = current.filter(g => !Planner.isDone(g)).length;
    const deadlines = goals.filter(g => g.targetDate && !Planner.isDone(g)).sort((a, b) => a.targetDate.localeCompare(b.targetDate)).slice(0, 4);
    const wins = Planner.achievements().slice(0, 5);
    const visions = [...Store.data.visions].sort((a, b) => b.createdAt - a.createdAt).slice(0, 4);
    const today = iso(), r = Store.data.reflections[today] || {};
    const yesterday = Store.data.reflections[daysAgo(1)];
    root.innerHTML = `
      <div class="grid g4">
        ${stat('Sleep today', Sleep.fmt(s.today), s.today ? Sleep.badge(s.today) : 'Not logged yet')}
        ${stat('Weekly average', Sleep.fmt(s.week), s.week ? Sleep.badge(s.week) : 'Last 7 days')}
        ${stat('Active goals', active, `Q${q} ${year}`)}
        ${stat('Year progress', Planner.yearProgress(year) + '%', bar(Planner.yearProgress(year), 'Yearly progress'))}
      </div>
      <div class="grid split">
        <section class="card">${Sleep.chartPanel('Sleep performance')}</section>
        <section class="card"><div class="head"><h2>Q${q} goals</h2><a class="btn ghost" href="#planner-${q}" data-action="thisYear">Open</a></div>
          ${current.length ? `<ul class="list">${current.map(g => `<li><div class="grow"><p>${esc(g.title)}</p>${bar(Planner.goalProgress(g), g.title)}</div><span class="small muted">${Planner.goalProgress(g)}%</span></li>`).join('')}</ul>`
            : empty('No goals for this quarter yet.', `<button class="btn" data-action="addGoal" data-year="${year}" data-q="${q}">Add a goal</button>`)}
        </section>
      </div>
      <div class="grid g2">
        <section class="card"><div class="head"><h2>Upcoming deadlines</h2></div>
          ${deadlines.length ? `<ul class="list">${deadlines.map(g => `<li><span class="grow">${esc(g.title)}</span><span class="small muted">${fmtDate(g.targetDate, { day: 'numeric', month: 'short', year: 'numeric' })}</span>${g.targetDate < today ? '<span class="tag done">Overdue</span>' : ''}</li>`).join('')}</ul>` : empty('No open deadlines.')}
        </section>
        <section class="card"><div class="head"><h2>Recent achievements</h2></div>
          ${wins.length ? `<ul class="list">${wins.map(w => `<li><span class="grow">✓ ${esc(w.title)}</span><span class="small muted">${w.kind} · ${fmtDate(iso(new Date(w.at)))}</span></li>`).join('')}</ul>` : empty('Completed goals, milestones and tasks will appear here.')}
        </section>
      </div>
      <section class="card" style="margin-bottom:16px"><div class="head"><h2>Vision board</h2><a class="btn ghost" href="#vision">View all</a></div>
        ${visions.length ? `<div class="thumbs">${visions.map(v => `<figure>${Vision.picture(v)}<figcaption>${esc(v.title)}</figcaption></figure>`).join('')}</div>`
          : empty('Picture what you are working toward.', '<button class="btn" data-action="addVision">Add a vision</button>')}
      </section>
      <section class="card"><div class="head"><h2>Daily reflection</h2><span class="small muted" id="saved">Saves as you type</span></div>
        ${yesterday && yesterday.priority ? `<p class="small muted" style="margin-bottom:12px">Priority you set yesterday: <strong style="color:#fff">${esc(yesterday.priority)}</strong></p>` : ''}
        <div class="grid g3" style="margin:0">
          ${[['well', 'What went well today?'], ['improve', 'What could be improved?'], ['priority', "What is tomorrow's priority?"]]
            .map(([k, l]) => `<div><label for="r-${k}">${l}</label><textarea id="r-${k}" data-reflect="${k}" data-date="${today}">${esc(r[k])}</textarea></div>`).join('')}
        </div>
      </section>`;
    Sleep.drawChart(root);
  }

  /* ---- settings & backup ---- */
  function preferences(root) {
    const s = Store.data.settings;
    root.innerHTML = `<div class="grid g2">
      <section class="card"><div class="head"><h2>Profile & quote</h2></div>
        <form id="profile">
          <div class="field"><label for="p-name">Your name</label><input id="p-name" name="name" maxlength="60" value="${esc(s.name)}"></div>
          <div class="field"><label for="p-quote">Vision board quote</label><textarea id="p-quote" name="quote" maxlength="400">${esc(s.quote)}</textarea></div>
          <div class="field"><label for="p-author">Quote author</label><input id="p-author" name="author" maxlength="80" value="${esc(s.author)}"></div>
          <div class="actions"><button class="btn primary">Save</button></div>
        </form></section>
      <section class="card"><div class="head"><h2>Your data</h2></div>
        <p class="muted small" style="margin-bottom:16px">Everything is stored only in this browser. Export a backup regularly, and before clearing browsing data.</p>
        <div class="row" style="margin-bottom:18px"><button class="btn" data-action="export">Export JSON</button><button class="btn" data-action="import">Import JSON</button></div>
        <ul class="list">
          <li><span class="grow small muted">Fill the app with example entries to explore it.</span><button class="btn" data-action="sample">Load sample</button></li>
          <li><span class="grow small muted">Permanently remove all data.</span><button class="btn" data-action="erase">Erase all</button></li>
        </ul></section></div>`;
    $('#profile', root).addEventListener('submit', e => {
      e.preventDefault();
      Object.assign(Store.data.settings, Object.fromEntries(new FormData(e.target)));
      Store.save(); header(); toast('Saved');
    });
  }

  function exportData() {
    const json = Store.export();
    open('Export data', `<div class="field"><label for="json">Backup (JSON)</label><textarea id="json" rows="9" readonly>${esc(json)}</textarea></div>
      <p class="small muted" style="margin-bottom:14px">If the download does not start (some hosted previews block it), use Copy and paste into a .json file.</p>
      <div class="actions"><button class="btn" id="copy">Copy</button><button class="btn primary" id="download">Download file</button></div>`);
    $('#copy').onclick = () => navigator.clipboard.writeText(json).then(() => toast('Copied'), () => { $('#json').select(); toast('Press Ctrl or Cmd + C to copy'); });
    $('#download').onclick = () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      a.download = `nyx-backup-${iso()}.json`;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
  }
  function importData() {
    open('Import data', `<div class="field"><label for="file">Backup file</label><input type="file" id="file" accept=".json,application/json"></div>
      <div class="field"><label for="paste">Or paste JSON</label><textarea id="paste" rows="6"></textarea></div>
      <p class="small muted">Importing replaces all current data.</p><p class="error" role="alert"></p>
      <div class="actions"><button class="btn" data-close>Cancel</button><button class="btn primary" id="doImport">Replace data</button></div>`);
    $('#doImport').onclick = async () => {
      try {
        const file = $('#file').files[0], text = file ? await file.text() : $('#paste').value;
        if (!text.trim()) throw new Error('Choose a file or paste JSON first.');
        Store.import(text); close(); render(); toast('Data imported');
      } catch (e) { $('#modalBody .error').textContent = e instanceof SyntaxError ? 'That is not valid JSON.' : e.message; }
    };
  }
  function sampleData() {
    const t = Date.now(), now = new Date(), year = now.getFullYear(), q = Math.floor(now.getMonth() / 3) + 1;
    const sleep = [465, 390, 280, 495, 430, 350, 450, 510, 445, 290, 470, 400, 480, 455].map((minutes, i) => {
      const bed = (7 * 60 - minutes + 1440) % 1440;
      return { date: daysAgo(i), minutes, bedtime: `${String(Math.floor(bed / 60)).padStart(2, '0')}:${String(bed % 60).padStart(2, '0')}`, wake: '07:00', quality: minutes < 300 ? 2 : minutes < 420 ? 3 : 4, notes: '' };
    });
    const end = iso(new Date(year, q * 3, 0));
    const goal = (title, ms, done) => ({ year, quarter: q, title, description: '', why: 'It compounds.', targetDate: end,
      milestones: ms.map((m, i) => ({ title: m, done: i < done, doneAt: i < done ? t - i * 864e5 : 0 })), actions: [{ title: 'Focused hour', type: 'daily', log: [] }] });
    Store.replace({ sleep, settings: Store.data.settings,
      goals: [goal('Improve programming skills', ['Complete 100 DSA problems', 'Build two practical projects', 'Participate in coding contests'], 2),
        goal('Get stronger', ['Train 36 sessions', 'Run 5 km without stopping', 'Sleep 7+ hours on most nights'], 1),
        goal('Build an emergency fund', ['Set a monthly budget', 'Automate savings', 'Save three months of expenses'], 1)],
      visions: [['A studio of my own', 'Career'], ['Mornings in Kyoto', 'Travel'], ['Run a half marathon', 'Health & Fitness']].map(([title, category], i) => ({ title, category, description: 'Example vision. Edit it to add your own image.', createdAt: t - i })) });
  }

  register({ overview, preferences }, {
    export: exportData, import: importData,
    sample: () => confirmBox('Replace all current data with sample entries?', sampleData, 'Load sample'),
    erase: () => confirmBox('Erase every record? This cannot be undone.', () => Store.replace(null), 'Erase all'),
    thisYear: () => Planner.showYear(new Date().getFullYear()),
    quick: () => open('Quick add', `<div class="choices">${[['addSleep', 'Sleep entry'], ['addGoal', 'Quarterly goal'], ['addVision', 'Vision'], ['reflect', 'Daily reflection']]
      .map(([a, l]) => `<button class="btn" data-action="${a}">${l}</button>`).join('')}</div>`),
    reflect: () => { close(); if (route()[0] !== 'overview') { location.hash = 'overview'; render(); } $('#r-well').focus(); }
  });

  function start() {
    Store.onError = toast;
    Store.load();
    const shell = $('.shell');
    $('#nav').innerHTML = NAV.map(([h, l, p]) => `<a href="#${h}" title="${l}" aria-label="${l}"><svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg><span class="label">${l}</span></a>`).join('');
    const drawer = isOpen => { shell.classList.toggle('open', isOpen); $('#menu').setAttribute('aria-expanded', isOpen); };
    $('#menu').onclick = () => { drawer(true); setTimeout(() => $('#nav a').focus(), 220); };
    $('#scrim').onclick = () => drawer(false);
    $('#nav').addEventListener('click', () => drawer(false));
    shell.classList.toggle('collapsed', innerWidth < 1024);
    $('#collapse').onclick = () => {
      const c = shell.classList.toggle('collapsed');
      $('#collapse').setAttribute('aria-label', c ? 'Expand sidebar' : 'Collapse sidebar');
      $('#collapse span').textContent = c ? '⟩' : '⟨';
    };
    if (innerWidth < 1024) $('#collapse span').textContent = '⟩';
    $('#quickAdd').onclick = () => actions.quick();
    $('.skip').onclick = e => { e.preventDefault(); $('#main').focus(); };
    document.addEventListener('keydown', e => { if (e.key === 'Escape') drawer(false); });
    document.addEventListener('click', e => {
      if (e.target.closest('[data-close]')) return close();
      const el = e.target.closest('[data-action]');
      if (el && actions[el.dataset.action]) actions[el.dataset.action](el, e);
    });
    document.addEventListener('input', e => {
      const { reflect, date } = e.target.dataset;
      if (!reflect) return;
      const all = Store.data.reflections;
      all[date] = { well: '', improve: '', priority: '', ...all[date], [reflect]: e.target.value };
      if (Store.save()) $('#saved').textContent = 'Saved';
    });
    addEventListener('hashchange', () => { if (location.hash === '#main') return; render(); scrollTo(0, 0); });
    addEventListener('storage', e => { if (e.key === Store.KEY) { Store.load(); refresh(); } });
    setInterval(() => { header(); if (iso() !== shownDay && !modal().open) { shownDay = iso(); refresh(); } }, 30000);
    render();
  }

  return { $, $$, esc, iso, parse, daysAgo, fmtDate, bar, empty, stat, register, open, close, form, confirm: confirmBox, toast, render, refresh, start };
})();

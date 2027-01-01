/* 3-3-3 planner: four quarters, three goals each, three milestones per goal. */
const Planner = (() => {
  const { $, esc, iso, bar, empty, stat, fmtDate } = App;
  const MONTHS = ['January – March', 'April – June', 'July – September', 'October – December'];
  let year = new Date().getFullYear();
  const deadline = (y, q) => iso(new Date(y, q * 3, 0));
  const inQuarter = (y, q) => Store.data.goals.filter(g => g.year === y && g.quarter === q);
  /* Milestones and one-off tasks count toward progress; daily/weekly habits do not. */
  const units = g => [...g.milestones, ...g.actions.filter(a => a.type === 'task')];
  function goalProgress(g) {
    if (g.completed) return 100;
    const u = units(g);
    return u.length ? Math.round(u.filter(x => x.done).length / u.length * 100) : 0;
  }
  const isDone = g => goalProgress(g) === 100;
  /* Every quarter has three slots, so an empty slot counts as 0%. */
  const slots = (goals, n) => Math.floor(goals.reduce((s, g) => s + goalProgress(g), 0) / Math.max(n, goals.length));
  const quarterProgress = (y, q) => slots(inQuarter(y, q), 3);
  const yearProgress = y => slots(Store.data.goals.filter(g => g.year === y), 12);
  const counts = goals => { const u = goals.flatMap(units); return { done: u.filter(x => x.done).length, total: u.length }; };

  const weekStart = () => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return iso(d); };
  const habitDone = a => a.log.some(d => (a.type === 'daily' ? d === iso() : d >= weekStart()));

  function achievements() {
    const out = [];
    Store.data.goals.forEach(g => {
      if (isDone(g) && g.completedAt) out.push({ title: g.title, kind: 'Goal', at: g.completedAt });
      g.milestones.filter(m => m.done && m.doneAt).forEach(m => out.push({ title: m.title, kind: 'Milestone', at: m.doneAt }));
      g.actions.filter(a => a.type === 'task' && a.done && a.doneAt).forEach(a => out.push({ title: a.title, kind: 'Task', at: a.doneAt }));
    });
    return out.sort((a, b) => b.at - a.at);
  }
  /* Stamp or clear the goal's completion time after any change. */
  function touch(g) {
    g.completedAt = isDone(g) ? g.completedAt || Date.now() : 0;
    Store.save();
  }

  function goalEditor(id, y, q) {
    const g = id ? Store.get('goals', id) : null;
    y = g ? g.year : y || year; q = g ? g.quarter : q || Math.floor(new Date().getMonth() / 3) + 1;
    App.form(g ? 'Edit goal' : 'New goal', `
      <div class="field"><label for="g-title">Goal title</label><input id="g-title" name="title" maxlength="140" value="${esc(g && g.title)}" required></div>
      <div class="two"><div class="field"><label for="g-year">Year</label><input type="number" id="g-year" name="year" min="2000" max="2100" value="${y}"></div>
      <div class="field"><label for="g-q">Quarter</label><select id="g-q" name="quarter">${MONTHS.map((m, i) => `<option value="${i + 1}" ${q === i + 1 ? 'selected' : ''}>Q${i + 1} · ${m}</option>`).join('')}</select></div></div>
      <div class="field"><label for="g-desc">Description</label><textarea id="g-desc" name="description">${esc(g && g.description)}</textarea></div>
      <div class="field"><label for="g-why">Why this goal matters</label><textarea id="g-why" name="why">${esc(g && g.why)}</textarea></div>
      <div class="field"><label for="g-date">Target completion date (blank = end of quarter)</label><input type="date" id="g-date" name="targetDate" value="${g ? g.targetDate : ''}"></div>
      ${g ? '' : [1, 2, 3].map(n => `<div class="field"><label for="g-m${n}">Milestone ${n} (optional)</label><input id="g-m${n}" name="m${n}" maxlength="200"></div>`).join('')}`,
    f => {
      const fy = Number(f.year), fq = Number(f.quarter);
      if (!f.title.trim()) return 'Give the goal a title.';
      if (!Number.isInteger(fy) || fy < 2000 || fy > 2100) return 'Enter a year between 2000 and 2100.';
      if (inQuarter(fy, fq).filter(x => x.id !== id).length >= 3) return `Q${fq} ${fy} already has three goals. That is the 3-3-3 limit.`;
      const rec = { title: f.title.trim(), year: fy, quarter: fq, description: f.description.trim(), why: f.why.trim(), targetDate: f.targetDate || deadline(fy, fq) };
      year = fy;
      if (g) Store.update('goals', id, rec);
      else Store.add('goals', { ...rec, completed: false, completedAt: 0, actions: [],
        milestones: [f.m1, f.m2, f.m3].filter(t => t.trim()).map(t => ({ id: Store.uid(), title: t.trim(), done: false, doneAt: 0 })) });
    });
  }

  const item = (g, x, list) => {
    const habit = x.type && x.type !== 'task', checked = habit ? habitDone(x) : x.done, cid = `c-${x.id}`;
    return `<div class="check"><input type="checkbox" id="${cid}" data-action="toggle" data-goal="${g.id}" data-list="${list}" data-id="${x.id}" ${checked ? 'checked' : ''}>
      <label for="${cid}">${esc(x.title)}${habit ? ` <span class="tag">${x.type}</span> <span class="small muted">${x.log.length}×</span>` : ''}</label>
      <button class="btn ghost" data-action="editItem" data-goal="${g.id}" data-list="${list}" data-id="${x.id}" aria-label="Edit ${esc(x.title)}">Edit</button>
      <button class="btn ghost" data-action="deleteItem" data-goal="${g.id}" data-list="${list}" data-id="${x.id}" aria-label="Delete ${esc(x.title)}">✕</button></div>`;
  };
  const addLine = (g, list, label, extra = '') => `<form class="addline" data-goal="${g.id}" data-list="${list}">
    <input id="add-${list}-${g.id}" name="title" maxlength="200" placeholder="${label}" aria-label="${label}">${extra}<button class="btn">Add</button></form>`;

  const goalCard = (g, n) => {
    const p = goalProgress(g), c = counts([g]);
    return `<article class="card goal">
      <div class="row"><span class="eyebrow grow">Goal ${n}</span>${isDone(g) ? '<span class="tag done">Complete</span>' : ''}
        <button class="btn ghost" data-action="editGoal" data-id="${g.id}">Edit</button><button class="btn ghost" data-action="deleteGoal" data-id="${g.id}">Delete</button></div>
      <h3>${esc(g.title)}</h3>
      ${g.description ? `<p class="muted small">${esc(g.description)}</p>` : ''}
      ${g.why ? `<p class="small"><span class="eyebrow">Why it matters</span><br>${esc(g.why)}</p>` : ''}
      <div>${bar(p, g.title)}<p class="small muted">${p}% · ${c.done}/${c.total} done · Due ${g.targetDate ? fmtDate(g.targetDate, { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}</p></div>
      <section><h4 class="eyebrow">Milestones</h4>${g.milestones.map(m => item(g, m, 'milestones')).join('')}
        ${g.milestones.length < 3 ? addLine(g, 'milestones', 'Add a measurable milestone') : ''}</section>
      <section><h4 class="eyebrow">Action items</h4>${g.actions.map(a => item(g, a, 'actions')).join('')}
        ${addLine(g, 'actions', 'Add an action', '<select name="type" aria-label="Frequency"><option value="task">Once</option><option value="daily">Daily</option><option value="weekly">Weekly</option></select>')}</section>
      <section class="check"><input type="checkbox" id="done-${g.id}" data-action="completeGoal" data-id="${g.id}" ${g.completed ? 'checked' : ''}><label for="done-${g.id}">Mark goal complete</label></section>
    </article>`;
  };

  const yearPicker = () => `<div class="row"><button class="btn icon" data-action="year" data-d="-1" id="prevYear" aria-label="Previous year">‹</button><h2>${year}</h2><button class="btn icon" data-action="year" data-d="1" id="nextYear" aria-label="Next year">›</button></div>`;

  function overviewPage(root) {
    const all = Store.data.goals.filter(g => g.year === year), c = counts(all), p = yearProgress(year), today = iso();
    root.innerHTML = `<div class="head">${yearPicker()}<p class="muted small">3 goals · 3 months · 3 milestones</p></div>
      <div class="grid g3">
        ${stat('Overall year', p + '%', bar(p, 'Yearly progress'))}
        ${stat('Tasks completed', c.done, `${c.total - c.done} pending`)}
        ${stat('Goals completed', `${all.filter(isDone).length}/${all.length}`, all.length ? Math.round(all.filter(isDone).length / all.length * 100) + '% of goals' : 'No goals yet')}
      </div>
      <div class="grid g2">${[1, 2, 3, 4].map(q => {
        const goals = inQuarter(year, q), qp = quarterProgress(year, q), qc = counts(goals), end = deadline(year, q);
        const status = goals.length === 3 && goals.every(isDone) ? 'Completed' : !goals.length ? 'Not planned' : today > end ? 'Overdue' : today < iso(new Date(year, q * 3 - 3, 1)) ? 'Upcoming' : 'In progress';
        return `<a class="card" href="#planner-${q}"><div class="head"><div><p class="eyebrow">${MONTHS[q - 1]}</p><h2>Quarter ${q}</h2></div><span class="tag ${status === 'Completed' ? 'done' : ''}">${status}</span></div>
          <ul class="list">${[0, 1, 2].map(i => goals[i] ? `<li><span class="grow">${esc(goals[i].title)}</span><span class="small muted">${goalProgress(goals[i])}%</span></li>` : '<li><span class="muted">Open slot</span></li>').join('')}</ul>
          ${bar(qp, `Quarter ${q} progress`)}<p class="small muted">${qp}% · ${qc.done}/${qc.total} tasks · Deadline ${fmtDate(end)}</p></a>`;
      }).join('')}</div>`;
  }

  function quarterPage(root, q) {
    const goals = inQuarter(year, q), c = counts(goals), p = quarterProgress(year, q);
    root.innerHTML = `<div class="head"><a class="btn" href="#planner">← All quarters</a>${yearPicker()}</div>
      <section class="card" style="margin-bottom:16px"><div class="head"><div><p class="eyebrow">${MONTHS[q - 1]} · Deadline ${fmtDate(deadline(year, q))}</p><h2>Quarter ${q}</h2></div>
        <p class="muted small">${goals.filter(isDone).length}/3 goals · ${c.done} completed · ${c.total - c.done} pending</p></div>${bar(p, 'Quarter progress')}<p class="small muted">${p}% complete</p></section>
      <div class="grid g3">${[0, 1, 2].map(i => goals[i] ? goalCard(goals[i], i + 1)
        : `<div class="empty slot"><p>Goal ${i + 1} is open.</p><button class="btn" data-action="addGoal" data-year="${year}" data-q="${q}">Add goal</button></div>`).join('')}
        ${goals.slice(3).map((g, i) => goalCard(g, i + 4)).join('')}</div>`;
  }

  document.addEventListener('submit', e => {
    const f = e.target.closest('.addline');
    if (!f) return;
    e.preventDefault();
    const g = Store.get('goals', f.dataset.goal), title = f.elements.namedItem('title').value.trim();
    if (!title) return App.toast('Type something first');
    const list = f.dataset.list;
    if (list === 'milestones' && g.milestones.length >= 3) return;
    g[list].push(list === 'milestones' ? { id: Store.uid(), title, done: false, doneAt: 0 }
      : { id: Store.uid(), title, type: f.elements.namedItem('type').value, done: false, doneAt: 0, log: [] });
    const focus = f.elements.namedItem('title').id;
    touch(g); App.refresh();
    const next = document.getElementById(focus); if (next) next.focus({ preventScroll: true });
  });

  const find = el => { const g = Store.get('goals', el.dataset.goal); return [g, g[el.dataset.list].find(x => x.id === el.dataset.id)]; };
  App.register({ planner: (root, q) => ([1, 2, 3, 4].includes(+q) ? quarterPage(root, +q) : overviewPage(root)) }, {
    addGoal: el => goalEditor(null, +el.dataset.year || undefined, +el.dataset.q || undefined),
    editGoal: el => goalEditor(el.dataset.id),
    deleteGoal: el => App.confirm('Delete this goal with its milestones and actions?', () => Store.remove('goals', el.dataset.id)),
    completeGoal: el => { const g = Store.get('goals', el.dataset.id); g.completed = el.checked; touch(g); App.refresh(); },
    toggle: el => {
      const [g, x] = find(el);
      if (x.type && x.type !== 'task') {
        const since = x.type === 'daily' ? iso() : weekStart();
        x.log = x.log.filter(d => d < since); if (el.checked) x.log.push(iso());
      } else {
        x.done = el.checked; x.doneAt = el.checked ? Date.now() : 0;
        if (!el.checked) g.completed = false;
      }
      touch(g); App.refresh();
    },
    editItem: el => {
      const [g, x] = find(el);
      App.form('Edit item', `<div class="field"><label for="i-title">Title</label><input id="i-title" name="title" maxlength="200" value="${esc(x.title)}"></div>`,
        f => { if (!f.title.trim()) return 'Enter a title.'; x.title = f.title.trim(); touch(g); });
    },
    deleteItem: el => {
      const [g, x] = find(el);
      App.confirm(`Delete “${x.title}”?`, () => { g[el.dataset.list] = g[el.dataset.list].filter(i => i !== x); touch(g); });
    },
    year: el => { year += Number(el.dataset.d); App.refresh(); }
  });
  return { goalProgress, quarterProgress, yearProgress, isDone, achievements, showYear: y => { year = y; } };
})();

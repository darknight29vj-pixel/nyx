/* Sleep tracker: timer, manual entry, analytics, chart. */
const Sleep = (() => {
  const { $, $$, esc, iso, daysAgo, fmtDate, empty, stat } = App;
  const COLORS = { poor: '#ef4444', moderate: '#eab308', good: '#22c55e' };
  let range = 7, charts = [], ticker;

  /* <5h or >=12h poor, 5h–<7h or >8.5h–<12h moderate, 7h–8.5h good */
  const classify = min => (min < 300 || min >= 720 ? ['poor', 'Poor'] : min < 420 || min > 510 ? ['moderate', 'Moderate'] : ['good', 'Good']);
  const fmt = min => (min ? `${Math.floor(Math.round(min) / 60)}h ${String(Math.round(min) % 60).padStart(2, '0')}m` : '—');
  const badge = min => { const [c, l] = classify(min); return `<span class="dot ${c}"></span>${l}`; };
  const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  /* Minutes between two clock times; a wake time earlier than bedtime means the next day. */
  const duration = (bed, wake) => (toMin(wake) - toMin(bed) + 1440) % 1440;
  const hhmm = d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

  /* One entry per wake-up date; naps on the same date are added together. */
  function byDay() {
    const days = {};
    Store.data.sleep.forEach(r => {
      const d = days[r.date] || (days[r.date] = { minutes: 0, q: [] });
      d.minutes += r.minutes; if (r.quality) d.q.push(r.quality);
    });
    return days;
  }
  const average = list => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);
  function stats() {
    const days = byDay(), today = iso(), month = today.slice(0, 7);
    const all = Object.entries(days);
    const week = all.filter(([d]) => d >= daysAgo(6) && d <= today).map(([, v]) => v.minutes);
    const best = all.reduce((b, [d, v]) => (!b || v.minutes > b.minutes ? { date: d, minutes: v.minutes } : b), null);
    return { today: days[today] ? days[today].minutes : 0, average: average(all.map(([, v]) => v.minutes)), week: average(week), best,
      month: all.filter(([d]) => d.startsWith(month)).reduce((a, [, v]) => a + v.minutes, 0) };
  }

  const chartPanel = title => `<div class="head"><h2>${title}</h2><div class="seg" role="group" aria-label="Chart range">
    ${[7, 30].map(n => `<button type="button" id="range${n}" data-action="range" data-n="${n}" aria-pressed="${range === n}">${n} days</button>`).join('')}</div></div>
    ${Store.data.sleep.length ? '<div class="chart"><canvas role="img" aria-label="Bar chart of hours slept per day. The same records are listed in the sleep history."></canvas></div>' : empty('No sleep logged yet.', '<button class="btn" data-action="addSleep">Log sleep</button>')}
    <div class="legend"><span><i class="dot poor"></i>Under 5h / 12h+</span><span><i class="dot moderate"></i>5h–7h / 8.5h–12h</span><span><i class="dot good"></i>7h–8.5h</span></div>`;

  function drawChart(root) {
    const canvas = $('canvas', root);
    if (!canvas) return;
    if (!window.Chart) { canvas.parentElement.innerHTML = empty('The chart library could not load. Check your connection and refresh.'); return; }
    const days = byDay(), dates = Array.from({ length: range }, (_, i) => daysAgo(range - 1 - i));
    charts.push(new Chart(canvas, {
      type: 'bar',
      data: { labels: dates.map(d => fmtDate(d)), datasets: [{
        data: dates.map(d => (days[d] ? +(days[d].minutes / 60).toFixed(2) : null)),
        backgroundColor: dates.map(d => (days[d] ? COLORS[classify(days[d].minutes)[0]] : 'transparent')),
        borderRadius: 8, borderSkipped: false, maxBarThickness: 34 }] },
      options: { responsive: true, maintainAspectRatio: false, animation: { duration: 250 },
        interaction: { intersect: false, mode: 'index' },
        plugins: { legend: { display: false }, tooltip: { backgroundColor: '#111111', borderColor: '#292929', borderWidth: 1, padding: 10, displayColors: false,
          filter: item => item.raw !== null,
          callbacks: { title: items => (items.length ? fmtDate(dates[items[0].dataIndex], { weekday: 'short', day: 'numeric', month: 'short' }) : ''),
            label: item => { const d = days[dates[item.dataIndex]]; return [`Duration: ${fmt(d.minutes)} (${classify(d.minutes)[1]})`, `Quality: ${d.q.length ? +average(d.q).toFixed(1) + ' / 5' : 'not rated'}`]; } } } },
        scales: {
          x: { grid: { display: false }, ticks: { color: '#C4C4BC', maxRotation: 0, autoSkipPadding: 12 }, border: { color: '#292929' } },
          y: { beginAtZero: true, suggestedMax: 10, grid: { color: 'rgba(41,41,41,.6)' }, border: { display: false }, ticks: { color: '#C4C4BC', callback: v => v + 'h' } } } }
    }));
  }
  const destroyCharts = () => { charts.forEach(c => c.destroy()); charts = []; clearInterval(ticker); };

  function editor(id) {
    const r = id ? Store.get('sleep', id) : { date: iso(), bedtime: '23:00', wake: '07:00', quality: null, notes: '' };
    App.form(id ? 'Edit sleep' : 'Log sleep', `
      <div class="field"><label for="s-date">Wake-up date</label><input type="date" id="s-date" name="date" max="${iso()}" value="${r.date}" required></div>
      <div class="two"><div class="field"><label for="s-bed">Bedtime</label><input type="time" id="s-bed" name="bedtime" value="${r.bedtime}" required></div>
      <div class="field"><label for="s-wake">Wake-up time</label><input type="time" id="s-wake" name="wake" value="${r.wake}" required></div></div>
      <div class="field"><label for="s-q">Sleep quality (optional)</label><select id="s-q" name="quality"><option value="">Not rated</option>
        ${[1, 2, 3, 4, 5].map(n => `<option value="${n}" ${r.quality === n ? 'selected' : ''}>${n} — ${['Very poor', 'Poor', 'Fair', 'Good', 'Excellent'][n - 1]}</option>`).join('')}</select></div>
      <div class="field"><label for="s-notes">Notes (optional)</label><textarea id="s-notes" name="notes" maxlength="2000">${esc(r.notes)}</textarea></div>`,
    f => {
      if (!f.date || !f.bedtime || !f.wake) return 'Date, bedtime and wake-up time are required.';
      if (f.date > iso()) return 'The wake-up date cannot be in the future.';
      /* Keep a timer's exact length unless the times were edited. */
      const same = id && f.bedtime === r.bedtime && f.wake === r.wake;
      const minutes = same ? r.minutes : duration(f.bedtime, f.wake);
      if (!minutes) return 'Bedtime and wake-up time cannot be the same.';
      const rec = { date: f.date, bedtime: f.bedtime, wake: f.wake, minutes, quality: f.quality ? Number(f.quality) : null, notes: f.notes.trim() };
      if (id) Store.update('sleep', id, rec); else Store.add('sleep', rec);
    });
  }

  function wakeUp() {
    const active = Store.data.activeSleep;
    if (!active) return;
    const start = new Date(active.start), end = new Date(), minutes = Math.round((end - start) / 60000);
    const stop = () => { Store.data.activeSleep = null; Store.save(); };
    if (minutes < 1) { stop(); App.refresh(); return App.toast('Under a minute, so nothing was saved'); }
    if (minutes > 1440) return App.confirm('This timer has run for more than 24 hours. Discard it, then add the night manually.', stop, 'Discard timer');
    const rec = Store.add('sleep', { date: iso(end), bedtime: hhmm(start), wake: hhmm(end), minutes, quality: null, notes: '' });
    stop(); App.refresh(); editor(rec.id);
  }

  /* Circular mean of HH:MM clock times so midnight wrap-around averages accurately. */
  function avgTime(times) {
    if (!times.length) return '—';
    let sin = 0, cos = 0;
    times.forEach(t => {
      const a = (toMin(t) / 1440) * Math.PI * 2;
      sin += Math.sin(a); cos += Math.cos(a);
    });
    const mins = Math.round(((Math.atan2(sin, cos) / (Math.PI * 2)) * 1440 + 1440) % 1440) % 1440;
    return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
  }

  function scheduleData() {
    const recent = [...Store.data.sleep].sort((a, b) => b.date.localeCompare(a.date) || b.bedtime.localeCompare(a.bedtime)).slice(0, 7);
    const avgBed = avgTime(recent.map(r => r.bedtime).filter(Boolean));
    const avgWake = avgTime(recent.map(r => r.wake).filter(Boolean));
    const weekAvg = stats().week || stats().average;
    const name = Store.data.settings.name.trim();
    const lines = recent.map(r => `• ${fmtDate(r.date, { weekday: 'short', day: 'numeric', month: 'short' })}: ${r.bedtime} – ${r.wake} (${fmt(r.minutes)})`);
    const text = [
      `${name ? name + "'s " : 'My '}Sleep Schedule · Nyx`,
      `Avg bedtime: ${avgBed} | Avg wake-up: ${avgWake} | Weekly avg: ${fmt(weekAvg)}`,
      '',
      ...lines
    ].join('\n');
    return { recent, avgBed, avgWake, weekAvg, name, text };
  }

  function renderShareCard(data) {
    const w = 880, h = 270 + data.recent.length * 42;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    const rr = (x, y, rw, rh, rad) => { ctx.beginPath(); ctx.roundRect(x, y, rw, rh, rad); };

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);

    rr(24, 24, w - 48, h - 48, 28);
    ctx.fillStyle = '#000000';
    ctx.fill();
    ctx.strokeStyle = '#292929';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#C4C4BC';
    ctx.font = '600 13px Manrope, system-ui, sans-serif';
    ctx.fillText('NYX · SLEEP SCHEDULE', 54, 68);
    ctx.fillStyle = '#F5F5F0';
    ctx.font = '600 26px Manrope, system-ui, sans-serif';
    ctx.fillText(data.name ? `${data.name}'s Sleep Schedule` : 'My Sleep Schedule', 54, 102);

    const metrics = [
      ['AVG BEDTIME', data.avgBed],
      ['AVG WAKE-UP', data.avgWake],
      ['WEEKLY AVG', fmt(data.weekAvg)]
    ];
    metrics.forEach(([lbl, val], i) => {
      const mx = 54 + i * 264, my = 128, mw = 244, mh = 76;
      rr(mx, my, mw, mh, 16);
      ctx.fillStyle = '#1A1A1A';
      ctx.fill();
      ctx.strokeStyle = '#292929';
      ctx.stroke();
      ctx.fillStyle = '#C4C4BC';
      ctx.font = '600 11px Manrope, system-ui, sans-serif';
      ctx.fillText(lbl, mx + 18, my + 27);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '500 24px Manrope, system-ui, sans-serif';
      ctx.fillText(val, mx + 18, my + 58);
    });

    data.recent.forEach((r, i) => {
      const ry = 240 + i * 42;
      const [cls] = classify(r.minutes);
      ctx.beginPath();
      ctx.arc(62, ry - 4, 5, 0, Math.PI * 2);
      ctx.fillStyle = COLORS[cls];
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '500 15px Manrope, system-ui, sans-serif';
      ctx.fillText(fmtDate(r.date, { weekday: 'short', day: 'numeric', month: 'short' }), 80, ry);
      ctx.fillStyle = '#C4C4BC';
      ctx.fillText(`${r.bedtime} – ${r.wake}`, 310, ry);
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'right';
      ctx.fillText(fmt(r.minutes), w - 58, ry);
      ctx.textAlign = 'left';
    });

    return new Promise(resolve => c.toBlob(resolve, 'image/png'));
  }

  function shareSleep() {
    if (!Store.data.sleep.length) {
      return App.open('Share sleep schedule', empty('Log at least one night of sleep to share your schedule.', '<button class="btn primary" data-action="addSleep">Log sleep</button>'));
    }
    const d = scheduleData();
    App.open('Share sleep schedule', `
      <div class="share-card">
        <div class="share-top"><span class="eyebrow">${d.name ? esc(d.name) + ' · ' : ''}Sleep schedule</span><span class="small muted">Last ${d.recent.length} night${d.recent.length === 1 ? '' : 's'}</span></div>
        <div class="share-grid">
          <div class="share-metric"><p class="eyebrow">Avg bedtime</p><p class="val">${d.avgBed}</p></div>
          <div class="share-metric"><p class="eyebrow">Avg wake-up</p><p class="val">${d.avgWake}</p></div>
          <div class="share-metric"><p class="eyebrow">Weekly avg</p><p class="val">${fmt(d.weekAvg)}</p></div>
        </div>
        <ul class="share-list">${d.recent.map(r => `<li><span>${badge(r.minutes)} <span class="muted">${fmtDate(r.date, { weekday: 'short', day: 'numeric', month: 'short' })}</span></span><span>${r.bedtime}–${r.wake} · <strong>${fmt(r.minutes)}</strong></span></li>`).join('')}</ul>
      </div>
      <div class="actions">
        <button class="btn" id="copySchedule">Copy text</button>
        <button class="btn" id="downloadSchedule">Download card</button>
        ${navigator.share ? '<button class="btn primary" id="nativeShare">Share…</button>' : ''}
      </div>`);

    $('#copySchedule').onclick = () => navigator.clipboard.writeText(d.text).then(
      () => App.toast('Sleep schedule copied'),
      () => App.toast('Could not access clipboard')
    );
    $('#downloadSchedule').onclick = async () => {
      const blob = await renderShareCard(d);
      if (!blob) return App.toast('Could not generate image');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `nyx-sleep-schedule-${iso()}.png`;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      App.toast('Schedule card downloaded');
    };
    const nativeBtn = $('#nativeShare');
    if (nativeBtn) {
      nativeBtn.onclick = async () => {
        try {
          const blob = await renderShareCard(d);
          const file = blob ? new File([blob], `nyx-sleep-schedule-${iso()}.png`, { type: 'image/png' }) : null;
          if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({ title: 'My Sleep Schedule', text: d.text, files: [file] });
          } else {
            await navigator.share({ title: 'My Sleep Schedule', text: d.text });
          }
        } catch (e) {
          if (e.name !== 'AbortError') App.toast('Could not open share sheet');
        }
      };
    }
  }

  function view(root) {
    const s = stats(), active = Store.data.activeSleep;
    const records = [...Store.data.sleep].sort((a, b) => b.date.localeCompare(a.date) || b.bedtime.localeCompare(a.bedtime));
    root.innerHTML = `
      <section class="card" style="margin-bottom:16px"><div class="head"><div>
        <p class="eyebrow">${active ? 'Sleeping since ' + new Date(active.start).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : 'Sleep timer'}</p>
        <p class="timer" id="timer" role="timer">00:00:00</p></div>
        <div class="row">${active ? '<button class="btn primary" data-action="wake">Wake up</button><button class="btn" data-action="cancelSleep">Cancel</button>' : '<button class="btn primary" data-action="startSleep">Start sleep</button>'}
        <button class="btn" data-action="addSleep">Manual entry</button>
        <button class="btn" data-action="shareSleep"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>Share schedule</button></div></div></section>
      <div class="grid g5 stats">
        ${stat('Today', fmt(s.today), s.today ? badge(s.today) : 'Not logged')}
        ${stat('Average', fmt(s.average), 'All logged days')}
        ${stat('Weekly average', fmt(s.week), 'Last 7 days')}
        ${stat('Best day', s.best ? fmtDate(s.best.date) : '—', s.best ? fmt(s.best.minutes) : 'No data')}
        ${stat('This month', fmt(s.month), 'Total tracked')}
      </div>
      <section class="card" style="margin-bottom:16px">${chartPanel('Sleep trend')}</section>
      <section class="card"><div class="head"><h2>History</h2><span class="small muted">${records.length} record${records.length === 1 ? '' : 's'}</span></div>
        ${records.length ? `<ul class="list">${records.map(r => `<li><div class="grow">
          <p>${fmtDate(r.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })} · <strong>${fmt(r.minutes)}</strong></p>
          <p class="small muted">${badge(r.minutes)} · ${r.bedtime}–${r.wake}${r.quality ? ` · Quality ${r.quality}/5` : ''}${r.notes ? ` · ${esc(r.notes)}` : ''}</p></div>
          <button class="btn ghost" data-action="editSleep" data-id="${r.id}">Edit</button><button class="btn ghost" data-action="deleteSleep" data-id="${r.id}">Delete</button></li>`).join('')}</ul>`
          : empty('Your nights will appear here.')}
      </section>`;
    drawChart(root);
    if (active) {
      const tick = () => {
        const sec = Math.max(0, Math.floor((Date.now() - active.start) / 1000));
        $('#timer', root).textContent = [sec / 3600, (sec % 3600) / 60, sec % 60].map(n => String(Math.floor(n)).padStart(2, '0')).join(':');
      };
      tick(); ticker = setInterval(tick, 1000);
    }
  }

  App.register({ sleep: view }, {
    addSleep: () => editor(),
    editSleep: el => editor(el.dataset.id),
    deleteSleep: el => App.confirm('Delete this sleep record?', () => Store.remove('sleep', el.dataset.id)),
    startSleep: () => { Store.data.activeSleep = { start: Date.now() }; Store.save(); App.refresh(); },
    cancelSleep: () => App.confirm('Discard the running timer without saving?', () => { Store.data.activeSleep = null; Store.save(); }, 'Discard'),
    wake: wakeUp,
    shareSleep,
    range: el => { range = Number(el.dataset.n); App.refresh(); }
  });
  return { stats, fmt, badge, classify, duration, chartPanel, drawChart, destroyCharts };
})();

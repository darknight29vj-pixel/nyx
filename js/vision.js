/* Vision board: image cards by URL (or a small upload), categories, quote. */
const Vision = (() => {
  const { $, esc, empty } = App;
  let filter = 'All';
  const picture = v => (v.image ? `<img src="${esc(v.image)}" alt="${esc(v.title)}" loading="lazy" referrerpolicy="no-referrer">` : `<div class="noimg">${esc(v.category)}</div>`);
  /* Swap a broken image for a plain placeholder. */
  document.addEventListener('error', e => {
    if (e.target.tagName !== 'IMG') return;
    const d = document.createElement('div'); d.className = 'noimg'; d.textContent = 'Image unavailable'; e.target.replaceWith(d);
  }, true);

  /* Downscale uploads so they fit in LocalStorage. */
  function shrink(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 900 / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
        const ctx = c.getContext('2d'); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url); resolve(c.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad image')); };
      img.src = url;
    });
  }

  function editor(id) {
    const v = id ? Store.get('visions', id) : { title: '', description: '', category: filter === 'All' ? Store.CATEGORIES[0] : filter, image: '' };
    const uploaded = v.image.startsWith('data:');
    let upload = '';
    App.form(id ? 'Edit vision' : 'New vision', `
      <div class="field"><label for="v-title">Title</label><input id="v-title" name="title" maxlength="140" value="${esc(v.title)}"></div>
      <div class="field"><label for="v-cat">Category</label><select id="v-cat" name="category">${Store.CATEGORIES.map(c => `<option ${c === v.category ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
      <div class="field"><label for="v-url">Image URL</label><input type="url" id="v-url" name="url" placeholder="https://…" value="${uploaded ? '' : esc(v.image)}"></div>
      <div class="field"><label for="v-file">Or upload an image${uploaded ? ' (one is saved; leave empty to keep it)' : ''}</label><input type="file" id="v-file" accept="image/*"></div>
      <div class="field"><label for="v-desc">Short description</label><textarea id="v-desc" name="description" maxlength="600">${esc(v.description)}</textarea></div>`,
    f => {
      const url = f.url.trim();
      if (!f.title.trim()) return 'Give your vision a title.';
      if (url && !/^https?:\/\/\S+$/i.test(url)) return 'The image URL must start with http:// or https://';
      const rec = { title: f.title.trim(), category: f.category, description: f.description.trim(), image: upload || url || (uploaded ? v.image : '') };
      if (id) Store.update('visions', id, rec); else Store.add('visions', { ...rec, createdAt: Date.now() });
    });
    $('#v-file').addEventListener('change', async e => {
      const save = $('#modalBody .primary'), error = $('#modalBody .error');
      upload = ''; error.textContent = '';
      if (!e.target.files[0]) return;
      save.disabled = true;
      try { upload = await shrink(e.target.files[0]); } catch (_) { error.textContent = 'That file could not be read as an image.'; }
      save.disabled = false;
    });
  }

  function view(root) {
    const s = Store.data.settings;
    const list = Store.data.visions.filter(v => filter === 'All' || v.category === filter).sort((a, b) => b.createdAt - a.createdAt);
    root.innerHTML = `
      <section class="card quote"><blockquote>“${esc(s.quote || 'Add a quote that moves you.')}”</blockquote><p class="small muted">${esc(s.author)}</p><a class="btn ghost" href="#preferences">Change quote</a></section>
      <div class="head"><div class="row"><label for="v-filter" style="margin:0">Category</label><select id="v-filter" style="width:auto">${['All', ...Store.CATEGORIES].map(c => `<option ${c === filter ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
        <button class="btn primary" data-action="addVision">+ Add vision</button></div>
      ${list.length ? `<div class="masonry">${list.map(v => `<article class="card vision">${picture(v)}<div class="body"><span class="tag">${esc(v.category)}</span><h3 style="margin-top:10px">${esc(v.title)}</h3>
        ${v.description ? `<p>${esc(v.description)}</p>` : ''}<div class="row"><button class="btn ghost" data-action="editVision" data-id="${v.id}">Edit</button><button class="btn ghost" data-action="deleteVision" data-id="${v.id}">Delete</button></div></div></article>`).join('')}</div>`
        : empty(filter === 'All' ? 'Your board is blank. What do you want your life to look like?' : 'Nothing in this category yet.', '<button class="btn" data-action="addVision">Add a vision</button>')}`;
    $('#v-filter', root).addEventListener('change', e => { filter = e.target.value; App.refresh(); });
  }

  App.register({ vision: view }, {
    addVision: () => editor(),
    editVision: el => editor(el.dataset.id),
    deleteVision: el => App.confirm('Delete this vision?', () => Store.remove('visions', el.dataset.id))
  });
  return { picture };
})();

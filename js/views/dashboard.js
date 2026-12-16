/* ResumeCraft — dashboard shell + Resume / Cover Letter / Job Tracker / More pages */
(function () {
  const RB = window.RB;
  const { h, ic, icon, Store, toast, modal, confirmBox, promptBox, menu, timeAgo, downloadBlob, pickFile, readText, uid } = RB;

  const go = (hash) => { location.hash = hash; };

  function logoMark() {
    return h('span', { class: 'brand-mark', html: `<svg width="30" height="30" viewBox="0 0 30 30"><rect x="6" y="3" width="18" height="24" rx="4" fill="#e5195f" transform="rotate(12 15 15)"/><rect x="9" y="8" width="12" height="2.4" rx="1.2" fill="#fff" transform="rotate(12 15 15)"/><rect x="9" y="13" width="9" height="2.4" rx="1.2" fill="#fff" opacity=".8" transform="rotate(12 15 15)"/></svg>` });
  }

  function shell(active, ...content) {
    const link = (id, label, href) => h('a', { href, class: active === id ? 'on' : '' }, label);
    const acct = Store.data.account.name || 'My account';
    return h('div', { class: 'shell' },
      h('aside', { class: 'side' },
        h('div', { class: 'brand' }, logoMark(), 'resumecraft'),
        h('nav', { class: 'nav' }, link('resumes', 'Resume', '#/resumes'), link('letters', 'Cover Letter', '#/letters'), link('jobs', 'Job Tracker', '#/jobs'), h('hr'), link('more', 'More', '#/more')),
        h('div', { class: 'side-foot' },
          h('button', { onclick: upgradeModal }, 'Upgrade to Pro'),
          h('button', { onclick: () => go('#/more') }, 'Student Benefits'),
          h('button', { class: 'acct', onclick: accountModal }, h('span', { class: 'avatar' }, ic('user', { size: 26 })), acct))),
      h('main', { class: 'main' }, ...content));
  }

  function upgradeModal() {
    modal('Upgrade to Pro', h('div', null,
      h('p', null, 'ResumeCraft runs entirely in your browser, so there are no plans to buy: every feature is already unlocked.'),
      h('p', { class: 'muted' }, 'To power the AI tools with a real language model, add your own API key under More → AI settings. Without a key the tools fall back to built-in offline checks.')),
      { actions: [{ label: 'Close' }, { label: 'AI settings', primary: true, onclick: () => { aiSettingsModal(); } }] });
  }
  function accountModal() {
    const input = h('input', { class: 'input', value: Store.data.account.name || '' });
    modal('My account', h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
      h('label', { class: 'fld' }, h('span', null, 'Display name'), input),
      h('p', { class: 'muted' }, 'Your data is stored only in this browser (localStorage). Use More → Backup to move it to another machine.')),
      { actions: [{ label: 'Cancel' }, { label: 'Save', primary: true, onclick: () => { Store.data.account.name = input.value.trim(); Store.save(); RB.route(); } }] });
  }
  function aiSettingsModal() {
    const c = Store.data.ai;
    const key = h('input', { class: 'input', type: 'password', value: c.key, placeholder: 'sk-ant-…', autocomplete: 'off' });
    const MODELS = [['claude-sonnet-4-5', 'Claude Sonnet 4.5 (recommended)'], ['claude-opus-4-1', 'Claude Opus 4.1 (most capable)'], ['claude-haiku-4-5', 'Claude Haiku 4.5 (fastest)'],
      ['claude-sonnet-4-0', 'Claude Sonnet 4'], ['claude-3-5-haiku-latest', 'Claude 3.5 Haiku']];
    const CUSTOM = '__custom__';
    const known = MODELS.some((m) => m[0] === c.model);
    const pick = h('select', { class: 'select', value: known ? c.model : CUSTOM, 'aria-label': 'Model' },
      MODELS.map(([v, l]) => h('option', { value: v }, l)), h('option', { value: CUSTOM }, 'Custom model ID…'));
    const customId = h('input', { class: 'input', value: known ? '' : c.model, placeholder: 'e.g. a model name your gateway exposes', style: { display: known ? 'none' : 'block', marginTop: '8px' } });
    pick.addEventListener('change', () => { customId.style.display = pick.value === CUSTOM ? 'block' : 'none'; if (pick.value === CUSTOM) customId.focus(); });
    const model = { get value() { return pick.value === CUSTOM ? customId.value : pick.value; } };
    const base = h('input', { class: 'input', value: c.baseUrl });
    modal('AI settings', h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
      h('p', { class: 'muted' }, 'Optional. Your key is saved in this browser only and is sent straight to the API URL below — nowhere else. Leave empty to use the offline tools.'),
      h('label', { class: 'fld' }, h('span', null, 'Anthropic API key'), key),
      h('label', { class: 'fld' }, h('span', null, 'Model'), pick, customId),
      h('label', { class: 'fld' }, h('span', null, 'API base URL'), base, h('small', null, 'Change this to use a proxy/gateway.'))),
      { actions: [{ label: 'Cancel' }, { label: 'Save', primary: true, onclick: () => {
        Object.assign(Store.data.ai, { key: key.value.trim(), model: model.value.trim() || 'claude-sonnet-4-5', baseUrl: base.value.trim() || 'https://api.anthropic.com' });
        Store.save(); toast(Store.data.ai.key ? 'AI enabled' : 'Using offline tools'); RB.route();
      } }] });
  }

  /* ---------- Resumes ---------- */
  function newResumeModal() {
    const name = h('input', { class: 'input', value: 'Untitled resume' });
    const tpl = h('select', { class: 'select', value: 'modern' }, RB.TEMPLATES.map((t) => h('option', { value: t.id }, t.name)));
    const src = h('select', { class: 'select', value: '' }, h('option', { value: '' }, 'Blank resume'), Store.data.resumes.map((r) => h('option', { value: r.id }, 'Copy content of “' + r.name + '”')));
    modal('New resume', h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
      h('label', { class: 'fld' }, h('span', null, 'Name'), name),
      h('label', { class: 'fld' }, h('span', null, 'Template'), tpl),
      h('label', { class: 'fld' }, h('span', null, 'Start from'), src)),
      { actions: [{ label: 'Cancel' }, { label: 'Create', primary: true, onclick: () => {
        const from = src.value && Store.get(src.value);
        const data = from ? RB.clone(from.data) : RB.emptyData();
        const r = Store.add(RB.newResume(name.value.trim() || 'Untitled resume', data, RB.settingsFor(tpl.value)));
        go(`#/resume/${r.id}/content`);
      } }] });
  }

  async function renameResume(r) {
    const n = await promptBox('Rename resume', 'Name', r.name);
    if (n) { r.name = n; Store.touch(r); RB.route(); }
  }
  async function deleteResume(r) {
    if (await confirmBox('Delete resume?', `“${r.name}” will be permanently removed.`)) { Store.remove(r.id); RB.route(); toast('Resume deleted'); }
  }

  RB.views.resumes = function (root) {
    const cards = Store.data.resumes.map((r) => {
      const open = () => go(`#/resume/${r.id}/content`);
      const kebab = h('button', { class: 'icon-btn boxed', 'aria-label': 'Resume actions', onclick: (e) => { e.stopPropagation(); menu(kebab, [
        { label: 'Open', icon: 'pencil', onclick: open }, { label: 'Rename', icon: 'file', onclick: () => renameResume(r) },
        { label: 'Duplicate', icon: 'copy', onclick: () => { Store.duplicate(r.id); RB.route(); toast('Duplicated'); } },
        { label: 'Download PDF', icon: 'download', onclick: () => RB.printResume(r) },
        { label: 'Export JSON', icon: 'download', onclick: () => downloadBlob(r.name + '.json', JSON.stringify(r, null, 2)) },
        '-', { label: 'Delete', icon: 'trash', danger: true, onclick: () => deleteResume(r) }]); } }, ic('more'));
      return h('div', { class: 'rcard' },
        h('div', { class: 'thumb', onclick: open, html: RB.render.firstPageHTML(r) }),
        h('div', { class: 'rmeta' }, h('div', null, h('b', null, r.name), h('span', null, `edited ${timeAgo(r.updatedAt)} • ${r.settings.pageFormat}`)), kebab));
    });
    root.append(shell('resumes',
      h('h1', null, 'My Resumes'),
      h('p', { class: 'sub' }, 'Build as many resumes as you like — everything is saved in this browser. ', h('a', { href: '#/more' }, 'Back up your data')),
      h('div', { class: 'cards' },
        h('button', { class: 'new-tile', onclick: newResumeModal }, ic('plus'), 'New resume'),
        h('button', { class: 'new-tile', onclick: () => RB.importModal() }, ic('download'), 'Upload a resume', h('span', { style: { fontSize: '14px', fontWeight: 500 } }, 'PDF, Word or text — we build it for you')), cards)));
  };

  /* ---------- Cover letters ---------- */
  RB.views.letters = function (root, id) {
    if (id) return letterEditor(root, id);
    const items = Store.data.letters;
    root.append(shell('letters',
      h('h1', null, 'Cover Letters'),
      h('p', { class: 'sub' }, 'Draft one with the AI Tools tab inside any resume, or write your own here.'),
      h('div', { class: 'letters' },
        h('button', { class: 'new-tile', style: { width: 'auto', height: '150px' }, onclick: () => {
          const l = { id: uid(), title: 'Untitled letter', body: '', updatedAt: Date.now() };
          Store.data.letters.unshift(l); Store.save(); go('#/letters/' + l.id);
        } }, ic('plus'), 'New cover letter'),
        items.map((l) => h('div', { class: 'lcard', onclick: () => go('#/letters/' + l.id) }, h('b', null, l.title), h('p', null, l.body || 'Empty'), h('span', { class: 'muted', style: { fontSize: '12px' } }, 'edited ' + timeAgo(l.updatedAt)))))));
  };
  function letterEditor(root, id) {
    const l = Store.data.letters.find((x) => x.id === id);
    if (!l) return go('#/letters');
    const title = h('input', { class: 'input', value: l.title, 'aria-label': 'Title' });
    const body = h('textarea', { class: 'textarea', rows: 24, 'aria-label': 'Letter body', style: { minHeight: '420px' } });
    body.value = l.body;
    const save = () => { l.title = title.value || 'Untitled letter'; l.body = body.value; l.updatedAt = Date.now(); Store.save(); };
    title.addEventListener('input', RB.debounce(save, 300)); body.addEventListener('input', RB.debounce(save, 300));
    root.append(shell('letters',
      h('a', { href: '#/letters', class: 'chip-btn', style: { textDecoration: 'none', marginBottom: '16px' } }, ic('back', { size: 14 }), 'All letters'),
      h('div', { class: 'card', style: { maxWidth: '820px', display: 'flex', flexDirection: 'column', gap: '12px' } },
        title, body,
        h('div', { style: { display: 'flex', gap: '10px', justifyContent: 'space-between' } },
          h('div', { style: { display: 'flex', gap: '10px' } },
            h('button', { class: 'btn btn-ghost', onclick: () => { save(); navigator.clipboard && navigator.clipboard.writeText(l.body).then(() => toast('Copied')); } }, ic('copy', { size: 16 }), 'Copy'),
            h('button', { class: 'btn btn-ghost', onclick: () => { save(); downloadBlob((l.title || 'letter') + '.txt', l.body, 'text/plain'); } }, ic('download', { size: 16 }), 'Download .txt')),
          h('button', { class: 'btn btn-danger', onclick: async () => { if (await confirmBox('Delete letter?', 'This cannot be undone.')) { Store.data.letters = Store.data.letters.filter((x) => x.id !== id); Store.save(); go('#/letters'); } } }, 'Delete')))));
  }

  /* ---------- Job tracker ---------- */
  const STATUSES = ['Wishlist', 'Applied', 'Interview', 'Offer', 'Rejected'];
  function jobModal(job) {
    const isNew = !job;
    const j = job || { id: uid(), company: '', role: '', status: 'Wishlist', date: new Date().toISOString().slice(0, 10), link: '', notes: '' };
    const f = {};
    const fld = (k, label, el) => { f[k] = el; return h('label', { class: 'fld' + (k === 'notes' ? ' wide' : '') }, h('span', null, label), el); };
    const body = h('div', { class: 'grid2' },
      fld('company', 'Company', h('input', { class: 'input', value: j.company })), fld('role', 'Role', h('input', { class: 'input', value: j.role })),
      fld('status', 'Status', h('select', { class: 'select', value: j.status }, STATUSES.map((s) => h('option', { value: s }, s)))),
      fld('date', 'Date', h('input', { class: 'input', type: 'date', value: j.date })),
      fld('link', 'Posting link', h('input', { class: 'input', value: j.link })),
      fld('notes', 'Notes', h('textarea', { class: 'textarea', rows: 3 }, j.notes)));
    f.link.parentElement.classList.add('wide');
    f.notes.value = j.notes;
    const actions = [{ label: 'Cancel' }];
    if (!isNew) actions.push({ label: 'Delete', danger: true, onclick: () => { Store.data.jobs = Store.data.jobs.filter((x) => x.id !== j.id); Store.save(); RB.route(); } });
    actions.push({ label: 'Save', primary: true, onclick: () => {
      if (!f.company.value.trim() && !f.role.value.trim()) { toast('Add a company or role'); return false; }
      Object.assign(j, { company: f.company.value.trim(), role: f.role.value.trim(), status: f.status.value, date: f.date.value, link: f.link.value.trim(), notes: f.notes.value });
      if (isNew) Store.data.jobs.push(j);
      Store.save(); RB.route();
    } });
    modal(isNew ? 'Add application' : 'Edit application', body, { actions });
  }
  RB.views.jobs = function (root) {
    root.append(shell('jobs',
      h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' } },
        h('h1', { style: { margin: 0 } }, 'Job Tracker'), h('button', { class: 'btn btn-primary', onclick: () => jobModal() }, ic('plus', { size: 16 }), 'Add application')),
      h('div', { class: 'kan' }, STATUSES.map((st) => {
        const jobs = Store.data.jobs.filter((j) => j.status === st);
        return h('div', { class: 'kcol' }, h('h3', null, st, h('span', { class: 'muted' }, jobs.length)),
          jobs.map((j) => h('div', { class: 'kcard', onclick: () => jobModal(j) }, h('b', null, j.role || '(no role)'), h('span', null, [j.company, j.date].filter(Boolean).join(' · ')))));
      }))));
  };

  /* ---------- More ---------- */
  RB.views.more = function (root) {
    const card = (title, text, ...btns) => h('div', { class: 'card' }, h('h3', null, title), h('p', null, text), h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } }, ...btns));
    root.append(shell('more', h('h1', null, 'More'), h('p', { class: 'sub' }, 'Settings and data tools.'),
      h('div', { class: 'more-grid' },
        card('AI settings', RB.AI.available() ? 'An API key is configured — AI tools use the language model.' : 'No key set — AI tools use built-in offline checks.', h('button', { class: 'btn btn-primary', onclick: aiSettingsModal }, 'Configure')),
        card('Back up everything', 'Download all resumes, cover letters and job applications as one JSON file (your API key is never included).',
          h('button', { class: 'btn btn-ghost', onclick: () => downloadBlob('resumecraft-backup.json', Store.exportAll()) }, ic('download', { size: 16 }), 'Export')),
        card('Import', 'Restore a backup or add a single resume exported from ResumeCraft.',
          h('button', { class: 'btn btn-ghost', onclick: async () => {
            const f = await pickFile('.json,application/json'); if (!f) return;
            try { const n = Store.importResume(await readText(f)); toast(`Imported ${n} resume${n === 1 ? '' : 's'}`); RB.route(); } catch (e) { toast('Import failed: ' + e.message); }
          } }, 'Choose file…')),
        card('Reset', 'Delete all data in this browser and restore the sample resume.',
          h('button', { class: 'btn btn-danger', onclick: async () => {
            if (await confirmBox('Reset everything?', 'All resumes, letters and applications will be deleted.', 'Reset')) {
              Store.data.resumes = [RB.seedResume()]; Store.data.letters = []; Store.data.jobs = []; Store.save(); go('#/resumes'); RB.route();
            } }
          }, 'Reset all data')))));
  };

  Object.assign(RB, { shell, aiSettingsModal, renameResume, deleteResume });
})();

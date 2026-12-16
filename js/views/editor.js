/* ResumeCraft — editor shell: top bar, split pane, live preview, history, print */
(function () {
  const RB = window.RB;
  const { h, $, ic, Store, toast, menu, downloadBlob, confirmBox, SCHEMAS } = RB;

  const hist = new Map();
  const TABS = [['overview', 'Overview', 'grid'], ['content', 'Content', 'file'], ['customize', 'Customize', 'wand'], ['assistant', 'Assistant', 'mail2'], ['ai', 'AI Tools', 'sparkles']];

  RB.printResume = function (r) {
    const [pw, ph] = RB.render.dims(r);
    $('#page-style').textContent = `@page{size:${pw}mm ${ph}mm;margin:0}`;
    $('#print-root').innerHTML = RB.render.pagesHTML(r);
    const title = document.title;
    document.title = r.name;
    setTimeout(() => { window.print(); document.title = title; }, 60);
  };

  RB.views.editor = function (root, id, tab = 'content') {
    const r = Store.get(id);
    if (!r) { location.hash = '#/resumes'; return; }
    if (!TABS.some((t) => t[0] === tab)) tab = 'content';
    let hs = hist.get(id);
    if (!hs || hs.r !== r) { hs = new RB.History(r); hist.set(id, hs); }

    const ed = { r, hist: hs, tab, left: null, pillBtns: null };
    RB.editor = ed;

    /* ---- preview ---- */
    const pages = h('div', { class: 'pv-pages' });
    const count = h('p', { class: 'pv-count' });
    const right = h('div', { class: 'ed-right' }, pages, count);
    let raf = 0;
    const paint = () => {
      pages.innerHTML = RB.render.pagesHTML(ed.r);
      const [pw] = RB.render.dims(ed.r);
      const avail = right.clientWidth - 12;
      pages.style.zoom = avail > 50 ? Math.min(1.15, avail / (pw * RB.render.MM)) : 0.7;
      const n = pages.children.length;
      count.textContent = `${n} page${n === 1 ? '' : 's'} · ${ed.r.settings.pageFormat}`;
    };
    ed.paintNow = paint;
    ed.updatePreview = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(paint); };
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(RB.debounce(() => ed.updatePreview(), 80)) : null;
    if (ro) { ro.observe(right); RB.onLeave(() => ro.disconnect()); }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => ed.updatePreview());

    /* ---- state changes ---- */
    ed.change = (key) => {
      hs.commit(key);
      Store.touch(ed.r);
      ed.updatePreview();
      ed.syncPill();
    };
    ed.setting = (k, v, key) => { ed.r.settings[k] = v; ed.change(key || 'set:' + k); };
    ed.rebuild = () => {
      const scroll = ed.left.querySelector('.scroll');
      const y = scroll ? scroll.scrollTop : 0;
      ed.left.replaceChildren(...buildLeft().children);
      const s2 = ed.left.querySelector('.scroll');
      if (s2) s2.scrollTop = y;
    };
    const undo = () => { if (hs.undo()) { Store.touch(ed.r); ed.rebuild(); ed.updatePreview(); ed.syncPill(); } };
    const redo = () => { if (hs.redo()) { Store.touch(ed.r); ed.rebuild(); ed.updatePreview(); ed.syncPill(); } };
    ed.undo = undo; ed.redo = redo;
    ed.syncPill = () => {
      if (!ed.pillBtns) return;
      ed.pillBtns[0].disabled = !hs.canUndo; ed.pillBtns[1].disabled = !hs.canRedo;
    };
    const onKey = (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      const tag = (e.target.tagName || '').toLowerCase();
      if (['input', 'textarea', 'select'].includes(tag) || e.target.isContentEditable) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
      else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); redo(); }
    };
    document.addEventListener('keydown', onKey);
    RB.onLeave(() => document.removeEventListener('keydown', onKey));

    /* ---- chrome ---- */
    function pill() {
      const u = h('button', { 'aria-label': 'Undo', title: 'Undo (Ctrl/⌘ Z)', onclick: undo }, ic('undo'));
      const rd = h('button', { 'aria-label': 'Redo', title: 'Redo (Ctrl/⌘ Shift Z)', onclick: redo }, ic('redo'));
      ed.pillBtns = [u, rd];
      ed.syncPill();
      return h('div', { class: 'pill' }, u, rd);
    }
    function buildLeft() {
      const box = h('div', { class: 'ed-left' });
      const view = (RB.views.tabs[tab] || RB.views.tabs.overview)(ed);
      box.append(view);
      if (tab === 'content' || tab === 'customize') box.append(pill()); else ed.pillBtns = null;
      return box;
    }
    ed.left = buildLeft();

    const downloadBtn = h('button', { class: 'btn btn-primary', onclick: (e) => {
      e.stopPropagation();
      menu(downloadBtn, [
        { label: 'PDF (print dialog)', icon: 'download', onclick: () => RB.printResume(ed.r) },
        { label: 'Plain text (.txt)', icon: 'file', onclick: () => downloadBlob(ed.r.name + '.txt', RB.render.plainText(ed.r), 'text/plain') },
        { label: 'ResumeCraft JSON', icon: 'copy', onclick: () => downloadBlob(ed.r.name + '.json', JSON.stringify(ed.r, null, 2)) }]);
    } }, 'Download', ic('download', { size: 16 }));
    const kebab = h('button', { class: 'icon-btn boxed', 'aria-label': 'More actions', onclick: (e) => { e.stopPropagation(); menu(kebab, [
      { label: 'Rename', icon: 'pencil', onclick: () => RB.renameResume(ed.r).then(() => RB.route()) },
      { label: 'Duplicate', icon: 'copy', onclick: () => { const c = Store.duplicate(ed.r.id); location.hash = `#/resume/${c.id}/${tab}`; toast('Duplicated'); } },
      { label: 'All resumes', icon: 'grid', onclick: () => (location.hash = '#/resumes') }, '-',
      { label: 'Delete', icon: 'trash', danger: true, onclick: async () => { if (await confirmBox('Delete resume?', `“${ed.r.name}” will be permanently removed.`)) { Store.remove(ed.r.id); location.hash = '#/resumes'; } } }]); } }, ic('more'));
    const picker = h('select', { class: 'select', 'aria-label': 'Switch resume', value: id, onchange: (e) => (location.hash = `#/resume/${e.target.value}/${tab}`) },
      Store.data.resumes.map((x) => h('option', { value: x.id }, x.name)));

    const top = h('div', { class: 'ed-top' },
      h('a', { class: 'icon-btn', href: '#/resumes', title: 'All resumes', 'aria-label': 'All resumes' }, ic('back')),
      h('div', { class: 'tabs', role: 'tablist' }, TABS.map(([k, label, icon]) =>
        h('a', { class: 'tab' + (k === tab ? ' on' + (k === 'overview' ? ' plain' : '') : ''), role: 'tab', href: `#/resume/${id}/${k}` }, ic(icon, { size: 16 }), label))),
      picker, downloadBtn, kebab);

    root.append(h('div', { class: 'ed' }, top, h('div', { class: 'ed-main' }, ed.left, right)));
    paint();
  };

  /* ---------- Overview tab ---------- */
  RB.views.tabs = RB.views.tabs || {};
  RB.views.tabs.overview = function (ed) {
    const r = ed.r;
    const words = RB.render.plainText(r).split(/\s+/).filter(Boolean).length;
    const entries = r.data.sections.reduce((n, s) => n + s.entries.length, 0);
    const p = r.data.personal;
    const checks = [
      [!!p.name, 'Add your name'], [!!p.title, 'Add a professional title'], [!!p.email, 'Add an email address'], [!!p.phone, 'Add a phone number'],
      [r.data.sections.some((s) => s.type === 'summary' && s.entries.some((e) => e.text)), 'Add a short professional summary (AI Tools can draft one)'],
      [r.data.sections.some((s) => s.type === 'experience' && s.entries.length), 'Add at least one work experience'],
      [r.data.sections.some((s) => s.type === 'skills' && s.entries.length), 'List your key skills'],
      [words < 900, 'Keep it concise — over ~900 words is hard to skim'],
    ];
    const name = h('input', { class: 'input', value: r.name, 'aria-label': 'Resume name' });
    name.addEventListener('change', () => { r.name = name.value.trim() || r.name; Store.touch(r); });
    const stat = (n, l) => h('div', { class: 'stat' }, h('b', null, n), h('span', null, l));
    return h('div', { class: 'scroll' },
      h('div', { class: 'card' }, h('h2', null, 'Overview'), h('label', { class: 'fld', style: { marginTop: '14px' } }, h('span', null, 'Resume name'), name),
        h('div', { class: 'stat-grid' }, stat(words, 'words'), stat(entries, 'entries'), stat(r.data.sections.length, 'sections'))),
      h('div', { class: 'card' }, h('h3', null, 'Resume checklist'),
        h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '12px' } },
          checks.map(([ok, text]) => h('div', { style: { display: 'flex', gap: '10px', alignItems: 'center', fontSize: '14px', opacity: ok ? 0.55 : 1 } },
            h('span', { style: { color: ok ? '#15803d' : '#b45309' } }, ic(ok ? 'check' : 'plus', { size: 16 })), ok ? h('s', null, text) : text)))),
      h('div', { class: 'card' }, h('h3', null, 'Quick actions'),
        h('div', { style: { display: 'flex', gap: '10px', marginTop: '12px', flexWrap: 'wrap' } },
          h('a', { class: 'btn btn-ghost', href: `#/resume/${r.id}/content`, style: { textDecoration: 'none' } }, 'Edit content'),
          h('a', { class: 'btn btn-ghost', href: `#/resume/${r.id}/customize`, style: { textDecoration: 'none' } }, 'Change design'),
          h('button', { class: 'btn btn-primary', onclick: () => RB.printResume(r) }, 'Download PDF'))));
  };
})();

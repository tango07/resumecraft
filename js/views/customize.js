/* ResumeCraft — Customize tab: 14 design panels, all wired to the undo/redo history */
(function () {
  const RB = window.RB;
  const { h, ic, icon, SCHEMAS, TEMPLATES, FONTS, SWATCHES, LOCALES, clamp, modal, toast } = RB;

  /* ---------- tiny control kit ---------- */
  function seg(opts, current, onPick, cls = '') {
    const wrap = h('div', { class: 'seg ' + cls, role: 'group' });
    const btns = opts.map((o) => {
      const b = h('button', { type: 'button', class: o.v === current ? 'on' : '', 'aria-pressed': o.v === current ? 'true' : 'false', title: o.title || o.label,
        onclick: () => { btns.forEach((x) => { x.el.classList.toggle('on', x === b0(o)); x.el.setAttribute('aria-pressed', x === b0(o) ? 'true' : 'false'); }); onPick(o.v); } },
        o.html ? h('span', { html: o.html }) : null, o.label != null ? h('span', null, o.label) : null);
      return { o, el: b };
    });
    const b0 = (o) => btns.find((x) => x.o === o);
    btns.forEach((x) => wrap.append(x.el));
    return wrap;
  }
  function slider({ label, min, max, step = 1, value, fmt = (v) => v, onChange }) {
    let v = value;
    const val = h('span', null, fmt(v));
    const input = h('input', { type: 'range', min, max, step, value: v, 'aria-label': label });
    const set = (n) => { v = clamp(Math.round(n / step) * step, min, max); v = +v.toFixed(3); input.value = v; val.textContent = fmt(v); onChange(v); };
    input.addEventListener('input', () => set(+input.value));
    return h('div', { class: 'sl' }, h('div', { class: 'sl-top' }, h('span', null, label), val),
      h('div', { class: 'sl-row' }, input,
        h('button', { class: 'stepb', type: 'button', 'aria-label': 'Decrease ' + label, onclick: () => set(v - step) }, '−'),
        h('button', { class: 'stepb', type: 'button', 'aria-label': 'Increase ' + label, onclick: () => set(v + step) }, '+')));
  }
  function check(label, value, onChange) {
    const i = h('input', { type: 'checkbox', checked: !!value });
    i.addEventListener('change', () => onChange(i.checked));
    return h('label', { class: 'check' }, i, label);
  }
  const select = (opts, value, onChange, label) => {
    const s = h('select', { class: 'select', value, 'aria-label': label }, opts.map((o) => h('option', { value: o.v ?? o }, o.l ?? o)));
    s.addEventListener('change', () => onChange(s.value));
    return s;
  };
  const lab = (t) => h('span', { class: 'label' }, t);
  const card = (id, title, ...kids) => h('div', { class: 'card', id: 'cz-' + id, 'data-panel': id }, h('h2', null, title), h('div', { style: { marginTop: '16px' } }, ...kids));
  const bars = (rows) => `<svg width="46" height="30" viewBox="0 0 46 30">${rows}</svg>`;
  const B = (x, y, w, o = 1) => `<rect x="${x}" y="${y}" width="${w}" height="3" rx="1.5" fill="currentColor" opacity="${o}"/>`;

  RB.views.tabs.customize = function (ed) {
    const r = ed.r, s = r.settings;
    const set = (k, v, key) => ed.setting(k, v, key);
    const setAccent = (k, v) => { r.settings.accent[k] = v; ed.change('acc:' + k); };

    /* Document */
    const document_ = card('document', 'Document Settings',
      h('label', { class: 'fld' }, h('span', null, 'Language'), select(Object.keys(LOCALES), s.language, (v) => set('language', v), 'Language')),
      h('div', { style: { height: '12px' } }),
      h('label', { class: 'fld' }, h('span', null, 'Date Format'), select(['Do MMMM YYYY', 'MMMM YYYY', 'MMM YYYY', 'MM/YYYY', 'DD/MM/YYYY', 'YYYY'], s.dateFormat, (v) => set('dateFormat', v), 'Date format'),
        h('small', null, 'Dates are stored as month + year; the day is dropped automatically.')),
      h('div', { style: { height: '12px' } }),
      h('label', { class: 'fld' }, h('span', null, 'Page Format'), select(['A4', 'Letter'], s.pageFormat, (v) => set('pageFormat', v), 'Page format')));

    /* Templates */
    const templates = card('templates', 'Design Templates',
      h('p', { class: 'muted', style: { margin: '0 0 4px' } }, 'Update your entire resume design with one click.'),
      h('div', { class: 'tpl-strip' }, TEMPLATES.slice(0, 5).map(() => h('i')), h('button', { class: 'btn btn-ghost', style: { position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%,-50%)' }, onclick: () => templateModal(ed) }, 'Browse templates')));

    /* Layout */
    const colIcon = (n) => ({
      one: bars(B(6, 5, 34) + B(6, 12, 34, .6) + B(6, 19, 34, .6)),
      two: bars(B(6, 5, 34) + `<rect x="6" y="11" width="22" height="3" rx="1.5" fill="currentColor" opacity=".6"/><rect x="32" y="11" width="8" height="3" rx="1.5" fill="currentColor" opacity=".6"/><rect x="6" y="18" width="22" height="3" rx="1.5" fill="currentColor" opacity=".6"/><rect x="32" y="18" width="8" height="3" rx="1.5" fill="currentColor" opacity=".6"/>`),
      mix: bars(B(6, 4, 34) + B(6, 10, 34, .6) + B(6, 17, 15, .6) + B(25, 17, 15, .6) + B(6, 23, 15, .6) + B(25, 23, 15, .6)),
    }[n]);
    const secLayout = h('div', { class: 'sec-list' },
      h('div', { class: 'sec-item', style: { justifyContent: 'center', flexDirection: 'column', padding: '18px', background: '#f6f4f0', borderStyle: 'dashed' } }, ic('user', { size: 22 }), 'Personal Details'),
      ...r.data.sections.map((sec, i) => h('div', { class: 'sec-item' + (sec.hidden ? ' hiddenrow' : ''), 'data-idx': i, draggable: true },
        h('span', { class: 'handle', title: 'Drag to reorder', style: { cursor: 'grab', color: '#b2adc2' } }, ic('drag', { size: 16 })),
        ic((SCHEMAS[sec.type] || SCHEMAS.custom).icon, { size: 16 }), h('span', { class: 'grow' }, sec.heading),
        seg([{ v: 'main', label: 'Main' }, { v: 'side', label: 'Side' }], sec.col || 'main', (v) => { sec.col = v; ed.change('col:' + sec.id); }, ''))));
    // dragging a section reorders it everywhere (preview, Content tab, Sections panel)
    RB.sortable(secLayout, '.sec-item[data-idx]', () => r.data.sections, () => { ed.change('reorder'); ed.rebuild(); });
    const layout = card('layout', 'Layout',
      lab('Columns'),
      seg([{ v: 'one', label: 'One', html: colIcon('one') }, { v: 'two', label: 'Two', html: colIcon('two') }, { v: 'mix', label: 'Mix', html: colIcon('mix') }], s.columns, (v) => set('columns', v), 'tiles'),
      slider({ label: 'Side column width', min: 22, max: 45, value: s.sideWidth, fmt: (v) => v + '%', onChange: (v) => set('sideWidth', v) }),
      lab('Change Section Layout'),
      h('p', { class: 'muted', style: { margin: '0 0 8px', fontSize: '13px' } }, 'Two: “Side” sections sit in the narrow column. Mix: consecutive “Side” sections are placed two-up.'), secLayout);

    /* Font size */
    const off = (v) => (v >= 0 ? '+' : '') + v + 'pt';
    const fontSize = card('fontsize', 'Font Size',
      slider({ label: 'Base Font Size', min: 8, max: 14, step: 0.5, value: s.baseSize, fmt: (v) => v + 'pt', onChange: (v) => set('baseSize', v) }),
      slider({ label: 'Full Name', min: 0, max: 24, step: 0.5, value: s.nameOffset, fmt: off, onChange: (v) => set('nameOffset', v) }),
      slider({ label: 'Professional Title', min: 0, max: 10, step: 0.5, value: s.titleOffset, fmt: off, onChange: (v) => set('titleOffset', v) }),
      slider({ label: 'Section Headings', min: 0, max: 8, step: 0.5, value: s.headingOffset, fmt: off, onChange: (v) => set('headingOffset', v) }),
      slider({ label: 'Entry Header', min: 0, max: 6, step: 0.5, value: s.entryOffset, fmt: off, onChange: (v) => set('entryOffset', v) }));

    /* Spacing */
    const spacing = card('spacing', 'Spacing',
      slider({ label: 'Line Height', min: 1, max: 1.8, step: 0.05, value: s.lineHeight, onChange: (v) => set('lineHeight', v) }),
      slider({ label: 'Space Between Elements', min: 0, max: 10, value: s.elementSpace, fmt: (v) => '[' + '■'.repeat(Math.round(v / 2)) + '–'.repeat(5 - Math.round(v / 2)) + ']', onChange: (v) => set('elementSpace', v) }),
      slider({ label: 'Left & Right Margin', min: 5, max: 30, value: s.marginX, fmt: (v) => v + 'mm', onChange: (v) => set('marginX', v) }),
      slider({ label: 'Top & Bottom Margin', min: 4, max: 30, value: s.marginY, fmt: (v) => v + 'mm', onChange: (v) => set('marginY', v) }));

    /* Entries */
    const entries = card('entries', 'Entries',
      lab('Entry title'), seg([{ v: 'bold', label: 'Bold' }, { v: 'regular', label: 'Regular' }], s.entryTitleWeight, (v) => set('entryTitleWeight', v)),
      lab('Subtitle style'), seg([{ v: 'italic', label: 'Italic' }, { v: 'normal', label: 'Normal' }], s.entrySubStyle, (v) => set('entrySubStyle', v)),
      lab('Date & location'), seg([{ v: 'right', label: 'Right side' }, { v: 'below', label: 'Under title' }], s.datePos, (v) => set('datePos', v)),
      lab('Bullet style'), seg([{ v: 'disc', label: '● Dot' }, { v: 'dash', label: '— Dash' }, { v: 'none', label: 'None' }], s.bullet, (v) => set('bullet', v)));

    /* Headings */
    const hsIcon = (n) => bars(B(6, 6, 22, 1) + [``, `<rect x="6" y="13" width="34" height="1.5" fill="currentColor" opacity=".7"/>`, `<rect x="6" y="13" width="10" height="2.5" rx="1" fill="currentColor"/>`,
      `<rect x="4" y="3" width="2.5" height="12" fill="currentColor"/>`, `<rect x="4" y="4" width="38" height="12" rx="2" fill="currentColor" opacity=".18"/>`, `<rect x="30" y="7" width="12" height="1.5" fill="currentColor" opacity=".7"/>`,
      `<rect x="4" y="7" width="6" height="1.5" fill="currentColor" opacity=".7"/><rect x="36" y="7" width="6" height="1.5" fill="currentColor" opacity=".7"/>`, `<rect x="4" y="2" width="38" height="2.5" fill="currentColor"/>`][n]);
    const headings = card('headings', 'Section Headings',
      lab('Style'), seg(Array.from({ length: 8 }, (_, i) => ({ v: i, title: 'Style ' + (i + 1), html: hsIcon(i) })), s.headingStyle, (v) => set('headingStyle', v), 'tiles'),
      lab('Capitalization'), seg([{ v: 'capitalize', label: 'Capitalize' }, { v: 'uppercase', label: 'Uppercase' }], s.headingCase, (v) => set('headingCase', v)),
      lab('Icons'), seg([{ v: 'none', label: 'None' }, { v: 'outline', label: 'Outline' }, { v: 'filled', label: 'Filled' }], s.headingIcons, (v) => set('headingIcons', v)));

    /* Font */
    const font = card('font', 'Font',
      h('label', { class: 'fld' }, h('span', null, 'Body Font'), select(FONTS, s.bodyFont, (v) => set('bodyFont', v), 'Body font')),
      h('div', { style: { height: '12px' } }),
      h('label', { class: 'fld' }, h('span', null, 'Name Font'), select([{ v: 'same', l: 'Same as body font' }, ...FONTS.map((f) => ({ v: f, l: f }))], s.nameFont, (v) => set('nameFont', v), 'Name font')));

    /* Colors */
    const colorBody = h('div');
    const swWrap = h('div', { class: 'swatches' });
    function drawSwatches() {
      swWrap.replaceChildren(...SWATCHES.map((c) => h('button', { class: 'sw' + (c === r.settings.color ? ' on' : ''), type: 'button', style: { background: c }, title: c, 'aria-label': 'Colour ' + c,
        onclick: () => { set('color', c); drawSwatches(); } }, c === r.settings.color ? ic('check', { size: 14 }) : null)),
      h('label', { class: 'sw', title: 'Custom colour', style: { background: 'conic-gradient(red,yellow,lime,aqua,blue,magenta,red)', cursor: 'pointer', overflow: 'hidden' } },
        h('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(r.settings.color) ? r.settings.color : '#6b2d50', 'aria-label': 'Custom colour', style: { opacity: 0, width: '100%', height: '100%', cursor: 'pointer' },
          oninput: (e) => { set('color', e.target.value, 'color-pick'); } })));
    }
    function drawColorExtras() {
      const m = r.settings.colorMode;
      colorBody.replaceChildren(
        m === 'multi' ? h('label', { class: 'fld', style: { margin: '10px 0' } }, h('span', null, 'Second colour'), h('input', { type: 'color', class: 'input', style: { height: '38px', padding: '3px' }, value: r.settings.color2, 'aria-label': 'Second colour', oninput: (e) => set('color2', e.target.value, 'color2') })) : null,
        m === 'image' ? h('label', { class: 'fld', style: { margin: '10px 0' } }, h('span', null, 'Pattern'), select(['dots', 'stripes', 'grid', 'waves'], r.settings.pattern, (v) => set('pattern', v), 'Pattern')) : null);
    }
    drawSwatches(); drawColorExtras();
    const ACC = [['name', 'Name'], ['dotsx', null], ['title', 'Job title'], ['dots', 'Dots/bars/bubbles'], ['headings', 'Headings'], ['dates', 'Dates'], ['headingsLine', 'Headings line'], ['entryTitle', 'Entry title'], ['headerIcons', 'Header icons'], ['entrySubtitle', 'Entry subtitle'], ['linkIcons', 'Link icons']].filter((x) => x[1]);
    const colors = card('colors', 'Colors',
      seg([{ v: 'page', label: 'Full Page' }, { v: 'header', label: 'Header' }, { v: 'border', label: 'Border' }], s.colorTarget, (v) => set('colorTarget', v), 'tiles'),
      h('div', { style: { height: '14px' } }),
      seg([{ v: 'single', label: 'Single' }, { v: 'multi', label: 'Multi' }, { v: 'image', label: 'Image' }], s.colorMode, (v) => { set('colorMode', v); drawColorExtras(); }, 'tiles'),
      swWrap, colorBody,
      lab('Apply Accent Color'),
      h('div', { class: 'acc-grid' }, ACC.map(([k, l]) => check(l, s.accent[k], (v) => setAccent(k, v)))));

    /* Header */
    const arrIcon = (n) => bars([B(6, 6, 34) + B(6, 13, 34, .6) + B(6, 20, 20, .6), B(10, 5, 26) + B(10, 12, 26, .6) + B(10, 19, 26, .6), B(6, 6, 34, .9) + B(6, 14, 15, .6) + B(25, 14, 15, .6) + B(6, 21, 15, .6) + B(25, 21, 15, .6)][n - 1]);
    const icoShape = [
      'border-radius:0', 'border:1.5px solid;border-radius:50%', 'background:currentColor;border-radius:50%', 'background:currentColor;border-radius:30%', 'border:1.5px solid;border-radius:30%', 'background:currentColor;border-radius:0', 'border-bottom:2px solid',
    ];
    const header = card('header', 'Header',
      lab('Text Alignment'), seg([{ v: 'left', label: 'Left', html: bars(B(4, 6, 24) + B(4, 13, 16, .6)) }, { v: 'center', label: 'Center', html: bars(B(11, 6, 24) + B(15, 13, 16, .6)) }], s.headerAlign, (v) => set('headerAlign', v), 'tiles'),
      lab('Details Arrangement'), seg([1, 2, 3].map((n) => ({ v: n, html: arrIcon(n), title: 'Arrangement ' + n })), s.headerArrangement, (v) => set('headerArrangement', v), 'tiles'),
      seg([{ v: 'icon', label: 'Icon' }, { v: 'none', label: 'None' }], s.headerIconMode, (v) => set('headerIconMode', v), ''),
      lab('Icon Style'),
      seg(icoShape.map((st, i) => ({ v: i, title: 'Icon style ' + (i + 1), html: `<span style="display:inline-grid;place-items:center;width:22px;height:22px;${st}"><span style="display:inline-flex;mix-blend-mode:difference;color:#fff">${icon('link', { size: 12 })}</span></span>` })), s.headerIconStyle, (v) => set('headerIconStyle', v), ''),
      h('details', { style: { marginTop: '16px' } }, h('summary', { style: { cursor: 'pointer', fontWeight: 700, fontSize: '13px' } }, 'Advanced Settings'),
        slider({ label: 'Contact text size', min: 70, max: 110, step: 2, value: s.contactSize, fmt: (v) => v + '%', onChange: (v) => set('contactSize', v) }),
        slider({ label: 'Header top & bottom padding', min: 4, max: 24, value: s.headerPad, fmt: (v) => v + 'mm', onChange: (v) => set('headerPad', v) })));

    /* Photo / Links / Footer */
    const photo = card('photo', 'Photo',
      check('Show photo (when one is uploaded)', s.showPhoto, (v) => set('showPhoto', v)),
      slider({ label: 'Size', min: 16, max: 44, value: s.photoSize, fmt: (v) => v + 'mm', onChange: (v) => set('photoSize', v) }),
      lab('Shape'), seg([{ v: 'circle', label: 'Circle' }, { v: 'rounded', label: 'Rounded' }, { v: 'square', label: 'Square' }], s.photoShape, (v) => set('photoShape', v)),
      lab('Position'), seg([{ v: 'left', label: 'Left' }, { v: 'right', label: 'Right' }], s.photoSide, (v) => set('photoSide', v)),
      h('p', { class: 'muted', style: { fontSize: '13px', marginBottom: 0 } }, 'Upload a photo from Content → your personal details.'));
    const links = card('links', 'Links',
      lab('Show links as'), seg([{ v: 'url', label: 'Full URL' }, { v: 'label', label: 'Label only' }], s.linkDisplay, (v) => set('linkDisplay', v)),
      h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '14px' } },
        check('Underline links', s.linkUnderline, (v) => set('linkUnderline', v)), check('Show link icon', s.linkIcon, (v) => set('linkIcon', v))));
    const footer = card('footer', 'Footer',
      h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
        check('Page numbers', s.footerPage, (v) => set('footerPage', v)), check('Name', s.footerName, (v) => set('footerName', v)), check('Email', s.footerEmail, (v) => set('footerEmail', v))));

    /* Sections (order + visibility) */
    const secList = h('div', { class: 'sec-list' });
    const drawSections = () => {
      secList.replaceChildren(...r.data.sections.map((sec, i) => h('div', { class: 'sec-item' + (sec.hidden ? ' hiddenrow' : ''), 'data-idx': i, draggable: true },
        h('span', { class: 'handle', style: { cursor: 'grab', color: '#b2adc2' } }, ic('drag', { size: 16 })), ic((SCHEMAS[sec.type] || SCHEMAS.custom).icon, { size: 16 }), h('span', { class: 'grow' }, sec.heading),
        h('button', { class: 'icon-btn', 'aria-label': 'Move up', disabled: i === 0, onclick: () => mv(i, -1) }, ic('up', { size: 15 })),
        h('button', { class: 'icon-btn', 'aria-label': 'Move down', disabled: i === r.data.sections.length - 1, onclick: () => mv(i, 1) }, ic('down', { size: 15 })),
        h('button', { class: 'icon-btn', 'aria-label': sec.hidden ? 'Show section' : 'Hide section', onclick: () => { sec.hidden = !sec.hidden; ed.change('sh'); drawSections(); } }, ic(sec.hidden ? 'eyeoff' : 'eye', { size: 16 })))));
    };
    const mv = (i, d) => { const a = r.data.sections; [a[i], a[i + d]] = [a[i + d], a[i]]; ed.change(); drawSections(); };
    drawSections();
    RB.sortable(secList, '.sec-item', () => r.data.sections, () => { ed.change(); drawSections(); });
    const sections = card('sections', 'Sections', h('p', { class: 'muted', style: { margin: '0 0 10px', fontSize: '13px' } }, 'Drag, reorder or hide whole sections.'), secList);

    const panels = [['document', 'Document', document_], ['templates', 'Templates', templates], ['layout', 'Layout', layout], ['fontsize', 'Font Size', fontSize], ['spacing', 'Spacing', spacing],
      ['entries', 'Entries', entries], ['headings', 'Headings', headings], ['font', 'Font', font], ['colors', 'Colors', colors], ['header', 'Header', header], ['photo', 'Photo', photo],
      ['links', 'Links', links], ['footer', 'Footer', footer], ['sections', 'Sections', sections]];

    const scroll = h('div', { class: 'scroll' }, panels.map((p) => p[2]));
    const rail = h('div', { class: 'rail', role: 'tablist' }, panels.map(([id, label]) => h('button', { 'data-for': id, class: id === 'document' ? 'on' : '', onclick: () => {
      const el = scroll.querySelector('#cz-' + id);
      if (el && el.scrollIntoView) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
    } }, label)));
    scroll.addEventListener('scroll', RB.debounce(() => {
      const top = scroll.getBoundingClientRect().top + 40;
      let cur = panels[0][0];
      for (const [id] of panels) { const el = scroll.querySelector('#cz-' + id); if (el && el.getBoundingClientRect().top <= top) cur = id; }
      rail.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.for === cur));
    }, 30));
    return h('div', { class: 'cz', style: { width: '100%', minHeight: 0 } }, rail, scroll);
  };

  /* ---------- Templates gallery ---------- */
  function templateModal(ed) {
    const grid = h('div', { class: 'tpl-grid' });
    const m = modal('Browse templates', grid, { wide: true });
    const current = ed.r.settings.template;
    TEMPLATES.forEach((t) => {
      const sample = { ...ed.r, settings: RB.settingsFor(t.id) };
      const inner = h('div', { html: RB.render.firstPageHTML(sample) });
      const tw = h('div', { class: 'tw' }, inner);
      grid.append(h('div', { class: 'tpl' + (t.id === current ? ' on' : ''), role: 'button', tabindex: 0, onclick: () => applyTemplate(ed, t.id, m) }, tw, t.name));
      requestAnimationFrame(() => { const w = tw.clientWidth || 164; inner.style.transform = `scale(${w / (RB.render.dims(sample)[0] * RB.render.MM)})`; });
    });
  }
  function applyTemplate(ed, id, m) {
    const keep = { language: ed.r.settings.language, dateFormat: ed.r.settings.dateFormat, pageFormat: ed.r.settings.pageFormat };
    ed.r.settings = Object.assign(RB.settingsFor(id), keep);
    ed.change('template'); ed.rebuild(); m.close(); toast('Template applied — undo to revert');
  }
})();

/* ResumeCraft — Content tab: personal details + collapsible section cards */
(function () {
  const RB = window.RB;
  const { h, ic, Store, SCHEMAS, mkEntry, mkSection, uid, toast, modal, confirmBox, promptBox, pickFile, readImageResized } = RB;

  /* Drag-to-reorder for any list whose items carry data-idx. */
  RB.sortable = function (list, sel, getArr, done) {
    let from = null;
    const clear = () => list.querySelectorAll('.over,.dragging').forEach((x) => x.classList.remove('over', 'dragging'));
    list.addEventListener('dragstart', (e) => {
      const el = e.target.closest && e.target.closest(sel);
      if (!el || !list.contains(el)) return;
      from = +el.dataset.idx; e.dataTransfer.effectAllowed = 'move';
      try { e.dataTransfer.setData('text/plain', String(from)); } catch (err) { /* ignore */ }
      el.classList.add('dragging');
    });
    list.addEventListener('dragover', (e) => {
      if (from == null) return;
      e.preventDefault(); clear();
      const el = e.target.closest(sel); if (el) el.classList.add('over');
    });
    list.addEventListener('drop', (e) => {
      if (from == null) return;
      e.preventDefault();
      const el = e.target.closest(sel), f = from; from = null; clear();
      if (!el || +el.dataset.idx === f) return;
      const a = getArr(), [m] = a.splice(f, 1); a.splice(+el.dataset.idx, 0, m); done();
    });
    list.addEventListener('dragend', () => { from = null; clear(); });
  };

  RB.views.tabs.content = function (ed) {
    const r = ed.r, p = r.data.personal;
    if (ed._open === undefined) ed._open = (r.data.sections[0] || {}).id || null;

    /* ----- personal ----- */
    function personalCard() {
      const card = h('div', { class: 'card pcard' });
      const photoBtn = h('button', { class: 'photo', title: 'Upload photo', 'aria-label': 'Upload photo', onclick: async () => {
        const f = await pickFile('image/*'); if (!f) return;
        try { p.photo = await readImageResized(f); ed.change('photo'); ed.rebuild(); } catch (e) { toast('Could not read that image'); }
      } }, p.photo ? h('img', { src: p.photo, alt: '' }) : ic('camera', { size: 30 }));
      if (!ed._editP) {
        card.append(h('div', null,
          h('div', { class: 'name' }, p.name || 'Your name'), h('div', { class: 'jt' }, p.title || 'Professional title'),
          [['mail', p.email], ['phone', p.phone], ['pin', p.location], ...(p.links || []).map((l) => ['link', l.url])].filter((x) => x[1])
            .map(([i, t]) => h('div', { class: 'line' }, ic(i, { size: 16 }), t))),
          photoBtn,
          h('button', { class: 'edit-fab', title: 'Edit personal details', 'aria-label': 'Edit personal details', onclick: () => { ed._editP = true; ed.rebuild(); } }, ic('pencil', { size: 16 })));
        return card;
      }
      card.style.display = 'block';
      const inp = (k, label, extra = {}) => {
        const i = h('input', { class: 'input', value: p[k] || '', ...extra });
        i.addEventListener('input', () => { p[k] = i.value; ed.change('p:' + k); });
        return h('label', { class: 'fld' }, h('span', null, label), i);
      };
      const links = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px' } }, (p.links || []).map((l, i) => {
        const lab = h('input', { class: 'input', value: l.label, placeholder: 'Label', style: { maxWidth: '130px' }, 'aria-label': 'Link label' });
        const url = h('input', { class: 'input', value: l.url, placeholder: 'https://…', 'aria-label': 'Link URL' });
        lab.addEventListener('input', () => { l.label = lab.value; ed.change('l' + l.id); });
        url.addEventListener('input', () => { l.url = url.value; ed.change('lu' + l.id); });
        return h('div', { style: { display: 'flex', gap: '8px' } }, lab, url,
          h('button', { class: 'icon-btn', 'aria-label': 'Remove link', onclick: () => { p.links.splice(i, 1); ed.change(); ed.rebuild(); } }, ic('trash', { size: 16 })));
      }));
      card.append(h('div', { style: { flex: 1, display: 'flex', flexDirection: 'column', gap: '12px' } },
        h('h2', null, 'Personal details'),
        h('div', { class: 'grid2' }, inp('name', 'Full name'), inp('title', 'Professional title'), inp('email', 'Email', { type: 'email' }), inp('phone', 'Phone'), inp('location', 'Location')),
        h('div', null, h('span', { class: 'label' }, 'Links'), links,
          h('button', { class: 'chip-btn', style: { marginTop: '8px' }, onclick: () => { (p.links = p.links || []).push({ id: uid(), label: 'Website', url: '' }); ed.change(); ed.rebuild(); } }, ic('plus', { size: 14 }), 'Add link')),
        h('div', { style: { display: 'flex', gap: '8px', justifyContent: 'space-between' } },
          p.photo ? h('button', { class: 'chip-btn', onclick: () => { p.photo = ''; ed.change(); ed.rebuild(); } }, 'Remove photo') : h('span'),
          h('button', { class: 'btn btn-primary btn-sm', onclick: () => { ed._editP = false; ed.rebuild(); } }, 'Done'))), photoBtn);
      return card;
    }

    /* ----- entries ----- */
    function rowLabel(sec, e) {
      const S = SCHEMAS[sec.type];
      if (sec.type === 'skills') return [h('b', null, e.label ? e.label + ': ' : ''), e.text || (e.label ? '' : '(empty)')];
      return [S.label_of(e) || '(Untitled)'];
    }
    function fieldEl(sec, e, f, refresh) {
      const upd = (v) => { e[f.k] = v; ed.change('f:' + e.id + f.k); refresh(); };
      const cls = 'fld' + (f.wide || f.t === 'textarea' ? ' wide' : '');
      if (f.t === 'textarea') {
        const t = h('textarea', { class: 'textarea', rows: f.rows || 4, 'aria-label': f.l });
        t.value = e[f.k] || '';
        t.addEventListener('input', () => upd(t.value));
        if (f.k === 'desc') {
          t.addEventListener('keydown', (ev) => {
            if (ev.key !== 'Enter' || ev.shiftKey) return;
            const pos = t.selectionStart, line = t.value.slice(0, pos).split('\n').pop();
            const m = /^([•\-*])\s/.exec(line);
            if (!m) return;
            ev.preventDefault();
            if (line.trim() === m[1]) { t.setRangeText('', pos - line.length, pos, 'end'); }   // empty bullet → end list
            else t.setRangeText('\n' + m[1] + ' ', pos, t.selectionEnd, 'end');
            upd(t.value);
          });
        }
        return h('label', { class: cls }, h('span', null, f.l), t, f.k === 'desc' ? h('small', null, 'Start a line with • or - to make it a bullet. Press Enter to continue the list.') : null);
      }
      if (f.t === 'month') {
        const isPresent = /^present$/i.test(e[f.k] || '');
        const m = h('input', { class: 'input', type: 'month', value: /^\d{4}-\d{2}/.test(e[f.k] || '') ? e[f.k].slice(0, 7) : '', disabled: isPresent, 'aria-label': f.l });
        m.addEventListener('input', () => upd(m.value));
        let pres = null;
        if (f.present) {
          pres = h('input', { type: 'checkbox', checked: isPresent, 'aria-label': 'Present' });
          pres.addEventListener('change', () => { m.disabled = pres.checked; upd(pres.checked ? 'Present' : m.value); });
        }
        return h('label', { class: cls }, h('span', null, f.l), m, pres ? h('span', { class: 'check' }, pres, 'Present') : null);
      }
      const i = h('input', { class: 'input', value: e[f.k] || '', 'aria-label': f.l });
      i.addEventListener('input', () => upd(i.value));
      return h('label', { class: cls }, h('span', null, f.l), i);
    }

    function entryItem(sec, e, idx, body) {
      const S = SCHEMAS[sec.type];
      const lbl = h('div', { class: 'lbl' }, rowLabel(sec, e));
      const refresh = () => lbl.replaceChildren(...rowLabel(sec, e).map((n) => (n.nodeType ? n : document.createTextNode(n))));
      const eye = h('button', { class: 'icon-btn', title: e.hidden ? 'Show on resume' : 'Hide from resume', 'aria-label': 'Toggle visibility', onclick: (ev) => {
        ev.stopPropagation(); e.hidden = !e.hidden; ed.change(); ed.rebuild();
      } }, ic(e.hidden ? 'eyeoff' : 'eye', { size: 17 }));
      const row = h('div', { class: 'erow' + (e.hidden ? ' hiddenrow' : ''), 'data-idx': idx, draggable: true, onclick: () => { ed._openEntry = ed._openEntry === e.id ? null : e.id; ed.rebuild(); } },
        h('span', { class: 'handle', title: 'Drag to reorder' }, ic('drag', { size: 16 })), lbl, eye);
      const wrap = h('div', null, row);
      if (ed._openEntry === e.id) {
        wrap.append(h('div', { class: 'eform' },
          h('div', { class: 'grid2' }, S.fields.map((f) => fieldEl(sec, e, f, refresh))),
          h('div', { class: 'row-actions' },
            h('button', { class: 'chip-btn', onclick: () => { sec.entries = sec.entries.filter((x) => x !== e); ed._openEntry = null; ed.change(); ed.rebuild(); toast('Entry deleted — use undo to restore'); } }, ic('trash', { size: 14 }), 'Delete entry'),
            h('button', { class: 'btn btn-primary btn-sm', onclick: () => { ed._openEntry = null; ed.rebuild(); } }, 'Done'))));
      }
      return wrap;
    }

    /* ----- section card ----- */
    function sectionCard(sec, si) {
      const S = SCHEMAS[sec.type] || SCHEMAS.custom;
      const open = ed._open === sec.id;
      const head = h('div', { class: 'sec-head', onclick: () => { ed._open = open ? null : sec.id; ed._openEntry = null; ed.rebuild(); } },
        ic(S.icon, { size: 20 }), h('h3', null, sec.heading),
        open ? h('button', { class: 'chip-btn', onclick: async (ev) => {
          ev.stopPropagation();
          const n = await promptBox('Edit heading', 'Section heading', sec.heading);
          if (n) { sec.heading = n; ed.change(); ed.rebuild(); }
        } }, ic('pencil', { size: 14 }), 'Edit Heading') : null,
        h('span', { class: 'grow' }),
        h('button', { class: 'icon-btn', title: sec.hidden ? 'Show section' : 'Hide section', 'aria-label': 'Toggle section visibility', onclick: (ev) => { ev.stopPropagation(); sec.hidden = !sec.hidden; ed.change(); ed.rebuild(); } }, ic(sec.hidden ? 'eyeoff' : 'eye', { size: 17 })),
        ic(open ? 'up' : 'down', { size: 18 }));
      const card = h('div', { class: 'sec' + (sec.hidden ? ' hid' : ''), 'data-sec': sec.id }, head);
      if (!open) return card;

      const list = h('div', { class: 'elist' });
      sec.entries.forEach((e, i) => list.append(entryItem(sec, e, i)));
      RB.sortable(list, '.erow', () => sec.entries, () => { ed.change(); ed.rebuild(); });
      const canAdd = !(S.single && sec.entries.length);
      const foot = h('div', { class: 'sec-foot' },
        h('div', { class: 'left', style: { display: 'flex' } },
          h('button', { class: 'icon-btn', title: 'Move section up', 'aria-label': 'Move section up', disabled: si === 0, onclick: () => moveSection(si, -1) }, ic('up', { size: 16 })),
          h('button', { class: 'icon-btn', title: 'Move section down', 'aria-label': 'Move section down', disabled: si === r.data.sections.length - 1, onclick: () => moveSection(si, 1) }, ic('down', { size: 16 }))),
        canAdd ? h('button', { class: 'btn btn-ghost btn-sm', onclick: () => {
          const e = mkEntry(); sec.entries.push(e); ed._openEntry = e.id; ed.change(); ed.rebuild();
        } }, ic('plus', { size: 14 }), 'Add Entry') : null,
        sec.type === 'skills' ? h('button', { class: 'btn btn-brand btn-sm', onclick: () => RB.skillSuggestions(ed, sec) }, ic('sparkles', { size: 14 }), 'AI Skill Suggestions') : null,
        h('button', { class: 'icon-btn right', title: 'Delete section', 'aria-label': 'Delete section', onclick: async () => {
          if (await confirmBox('Delete section?', `“${sec.heading}” and its ${sec.entries.length} entr${sec.entries.length === 1 ? 'y' : 'ies'} will be removed. You can undo this.`)) {
            r.data.sections = r.data.sections.filter((x) => x !== sec); ed._open = null; ed.change(); ed.rebuild();
          }
        } }, ic('trash', { size: 17 })));
      card.append(h('div', { class: 'sec-body' }, list, foot));
      return card;
    }
    function moveSection(i, d) {
      const a = r.data.sections, j = i + d; if (j < 0 || j >= a.length) return;
      [a[i], a[j]] = [a[j], a[i]]; ed.change(); ed.rebuild();
    }

    function addSectionModal() {
      const m = modal('Add section', h('div', { class: 'grid2' }, Object.entries(SCHEMAS).map(([type, S]) => {
        const used = type === 'summary' && r.data.sections.some((s) => s.type === 'summary');
        return h('button', { class: 'btn btn-ghost', disabled: used, style: { justifyContent: 'flex-start' }, onclick: async () => {
          let heading = S.label;
          if (type === 'custom') { m.close(); heading = await promptBox('Custom section', 'Section heading', 'Languages'); if (!heading) return; }
          const sec = mkSection(type, [], { heading, col: 'main' });
          const e = mkEntry(); sec.entries.push(e);
          if (type === 'summary') r.data.sections.unshift(sec); else r.data.sections.push(sec);
          ed._open = sec.id; ed._openEntry = e.id; ed.change(); ed.rebuild(); m.close();
        } }, ic(S.icon, { size: 18 }), S.label);
      })));
    }

    return h('div', { class: 'scroll' },
      personalCard(),
      r.data.sections.map(sectionCard),
      h('button', { class: 'addsec', onclick: addSectionModal }, ic('plus', { size: 18 }), 'Add section'));
  };
})();

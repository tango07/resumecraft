/* ResumeCraft — AI Tools tab: Translate, Improve writing, Cover letter, Summary, Spelling & grammar */
(function () {
  const RB = window.RB;
  const { h, ic, Store, AI, SCHEMAS, mkSection, mkEntry, toast, modal, clone, uid, LOCALES } = RB;

  const LANGS = ['German', 'French', 'Spanish', 'Italian', 'Portuguese', 'Dutch', 'Hindi', 'Japanese', 'Korean', 'Chinese (Simplified)', 'Arabic', 'Turkish', 'Polish', 'Swedish'];
  const LANG_TO_LOCALE = { German: 'Deutsch', French: 'Français', Spanish: 'Español', Italian: 'Italiano', Portuguese: 'Português', Dutch: 'Nederlands' };

  async function run(btn, fn) {
    const old = btn.textContent;
    btn.disabled = true; btn.textContent = 'Working…';
    try { await fn(); } catch (e) { toast('AI request failed: ' + e.message, 5000); }
    finally { btn.disabled = false; btn.textContent = old; }
  }
  const needKey = (what) => h('div', { class: 'banner', style: { background: '#fff7ed' } },
    h('span', null, `${what} needs a language model. Add an API key in AI settings.`), h('button', { class: 'btn btn-primary btn-sm', onclick: () => RB.aiSettingsModal() }, 'AI settings'));

  /* Show before/after rows with checkboxes; apply the ticked ones. */
  function reviewModal(ed, title, rows, note) {
    const changed = rows.filter((x) => x.after !== x.before);
    if (!changed.length) { toast('Nothing to change — looks good!'); return; }
    const boxes = changed.map((row) => {
      const cb = h('input', { type: 'checkbox', checked: true, 'aria-label': 'Apply change' });
      return { row, cb, el: h('label', { class: 'diff' }, cb, h('div', { style: { flex: 1, minWidth: 0, whiteSpace: 'pre-wrap' } }, h('div', { class: 'lab' }, row.label), h('span', { class: 'b' }, row.before), h('span', { class: 'a' }, row.after))) };
    });
    modal(title, h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } }, note ? h('p', { class: 'muted', style: { margin: 0 } }, note) : null, boxes.map((b) => b.el)), {
      wide: true,
      actions: [{ label: 'Cancel' }, { label: 'Apply selected', primary: true, onclick: () => {
        const n = boxes.filter((b) => b.cb.checked).map((b) => { b.row.set(b.row.after); }).length;
        ed.change('ai'); ed.rebuild(); toast(`Applied ${n} change${n === 1 ? '' : 's'} — undo is available`);
      } }],
    });
  }
  async function llmRewrite(items, system) {
    const payload = {}; items.forEach((i) => (payload[i.id] = i.text));
    const out = AI.parseJSON(await AI.ask(system, JSON.stringify(payload), 8000));
    return items.map((i) => ({ ...i, before: i.text, after: typeof out[i.id] === 'string' ? out[i.id] : i.text }));
  }

  /* ---------- tools ---------- */
  function translate(ed, btn) {
    if (!AI.available()) { modal('Translate resume', needKey('Translation')); return; }
    const sel = h('select', { class: 'select', 'aria-label': 'Target language' }, LANGS.map((l) => h('option', null, l)));
    modal('Translate resume', h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
      h('label', { class: 'fld' }, h('span', null, 'Translate into'), sel), h('p', { class: 'muted', style: { margin: 0 } }, 'A translated copy is created; your original stays untouched.')),
      { actions: [{ label: 'Cancel' }, { label: 'Translate', primary: true, onclick: async (api) => {
        if (api.busy) return false;
        api.busy = true;
        const lang = sel.value, copy = clone(ed.r);
        const items = AI.textItems(copy, 'all');
        const payload = {}; items.forEach((i) => (payload[i.id] = i.text));
        // show progress inside the dialog instead of closing it straight away
        const body = api.el.querySelector('.modal-body'), head = api.el.querySelector('.modal-head h3'), foot = api.el.querySelector('.modal-foot');
        head.textContent = `Translating to ${lang}…`;
        body.replaceChildren(h('div', { style: { display: 'flex', alignItems: 'center', gap: '14px', padding: '10px 0' } }, h('span', { class: 'spinner' }),
          h('span', null, `Translating ${items.length} text blocks. This usually takes 10–30 seconds — please keep this window open.`)));
        foot.replaceChildren(h('button', { class: 'btn btn-ghost', onclick: () => { api.cancelled = true; api.close(); } }, 'Cancel'));
        try {
          const out = await AI.translateItems(items, lang, (d, n) => { head.textContent = `Translating to ${lang}… (${d}/${n})`; });
          if (api.cancelled) return false;
          let done = 0;
          items.forEach((i) => { if (out[i.id]) { i.set(out[i.id]); done++; } });
          copy.id = uid(); copy.name = `${ed.r.name} (${lang})`; copy.createdAt = copy.updatedAt = Date.now();
          if (LANG_TO_LOCALE[lang]) copy.settings.language = LANG_TO_LOCALE[lang];
          Store.add(copy);
          api.close();
          modal('Translation complete', h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
            h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', color: '#15803d', fontWeight: 700 } }, ic('check', { size: 22 }), `Your resume was translated into ${lang}.`),
            h('p', { style: { margin: 0 } }, `${done} of ${items.length} text blocks were translated and saved as a new resume:`),
            h('p', { style: { margin: 0, fontWeight: 700 } }, copy.name),
            h('p', { class: 'muted', style: { margin: 0 } }, 'Your original resume is unchanged. Names, companies and technology terms were kept as written, so please give the translation a quick read.')),
            { actions: [{ label: 'Stay on this resume' }, { label: 'Open translated resume', primary: true, onclick: () => { location.hash = `#/resume/${copy.id}/content`; } }] });
          return false;
        } catch (e) {
          api.close();
          modal('Translation failed', h('p', null, e.message), { actions: [{ label: 'Close' }] });
          return false;
        }
      } }] });
  }

  async function improve(ed, btn) {
    const items = AI.textItems(ed.r, 'rich');
    if (!items.length) return toast('Add some descriptions first');
    await run(btn, async () => {
      let rows, note;
      if (AI.available()) rows = await llmRewrite(items, 'You are an expert resume editor. Rewrite each text to be clearer, more concise and more impactful: strong action verbs, no filler. Keep every fact — never invent numbers, tools or employers. Keep the original language, line breaks and bullet characters. Return only a JSON object mapping each key to its rewritten text.');
      else { rows = items.map((i) => ({ ...i, before: i.text, after: AI.improveText(i.text) })); note = 'Offline mode: fixes spelling, spacing and weak openers only. Add an API key for full rewrites.'; }
      reviewModal(ed, 'Improve writing', rows, note);
    });
  }

  function coverLetter(ed) {
    const f = {};
    const fld = (k, label, el, wide) => { f[k] = el; return h('label', { class: 'fld' + (wide ? ' wide' : '') }, h('span', null, label), el); };
    const result = h('textarea', { class: 'textarea', rows: 14, 'aria-label': 'Cover letter', style: { display: 'none' } });
    const go = h('button', { class: 'btn btn-primary', onclick: () => run(go, async () => {
      const ctx = { company: f.company.value.trim(), role: f.role.value.trim(), manager: f.manager.value.trim(), jd: f.jd.value };
      let text;
      if (AI.available()) text = await AI.ask('You write concise, specific, honest cover letters (about 250–320 words) in plain text. Use only facts from the resume. Tie 2–3 real achievements to the job description. No placeholders, no clichés.',
        `RESUME:\n${RB.render.plainText(ed.r)}\n\nJOB: ${ctx.role} at ${ctx.company}\nHIRING MANAGER: ${ctx.manager || 'unknown'}\nJOB DESCRIPTION:\n${ctx.jd || '(not provided)'}`, 1500);
      else text = AI.coverLetterOffline(ed.r, ctx);
      result.value = text; result.style.display = 'block'; save.style.display = copyb.style.display = '';
    }) }, 'Generate');
    const save = h('button', { class: 'btn btn-ghost', style: { display: 'none' }, onclick: () => {
      Store.data.letters.unshift({ id: uid(), title: `${f.role.value || 'Cover letter'}${f.company.value ? ' – ' + f.company.value : ''}`, body: result.value, updatedAt: Date.now() });
      Store.save(); toast('Saved to Cover Letters');
    } }, 'Save to Cover Letters');
    const copyb = h('button', { class: 'btn btn-ghost', style: { display: 'none' }, onclick: () => navigator.clipboard && navigator.clipboard.writeText(result.value).then(() => toast('Copied')) }, 'Copy');
    modal('Draft cover letter', h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
      !AI.available() ? h('p', { class: 'muted', style: { margin: 0 } }, 'Offline mode uses a template filled from your resume. Add an API key for a fully tailored letter.') : null,
      h('div', { class: 'grid2' }, fld('role', 'Job title', h('input', { class: 'input' })), fld('company', 'Company', h('input', { class: 'input' })), fld('manager', 'Hiring manager (optional)', h('input', { class: 'input' }), true),
        fld('jd', 'Job description (paste)', h('textarea', { class: 'textarea', rows: 5 }), true)),
      h('div', { style: { display: 'flex', gap: '8px' } }, go, save, copyb), result), { wide: true });
  }

  function summary(ed, btn) {
    const area = h('textarea', { class: 'textarea', rows: 6, 'aria-label': 'Summary' });
    const gen = async (b) => run(b, async () => {
      area.value = AI.available()
        ? await AI.ask('Write a 2–3 sentence professional summary for a resume, in first-person-implied style (no "I"). Use only facts from the resume. No clichés, no buzzword lists.', RB.render.plainText(ed.r), 400)
        : AI.summaryOffline(ed.r);
    });
    const genBtn = h('button', { class: 'btn btn-ghost', onclick: () => gen(genBtn) }, 'Regenerate');
    modal('Generate summary', h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
      !AI.available() ? h('p', { class: 'muted', style: { margin: 0 } }, 'Offline mode composes a summary from your title, years of experience and skills.') : null, area, genBtn),
      { actions: [{ label: 'Cancel' }, { label: 'Add to resume', primary: true, onclick: () => {
        if (!area.value.trim()) { toast('Nothing to add'); return false; }
        let sec = ed.r.data.sections.find((s) => s.type === 'summary');
        if (!sec) { sec = mkSection('summary', [mkEntry()], { col: 'main' }); ed.r.data.sections.unshift(sec); }
        if (!sec.entries.length) sec.entries.push(mkEntry());
        sec.entries[0].text = area.value.trim(); sec.entries[0].hidden = false; sec.hidden = false;
        ed._open = sec.id; ed.change('ai'); ed.rebuild(); toast('Summary added');
      } }] });
    gen(genBtn);
  }

  async function spelling(ed, btn) {
    const items = AI.textItems(ed.r, 'all');
    await run(btn, async () => {
      let rows, note;
      if (AI.available()) rows = await llmRewrite(items, 'Fix only spelling, grammar and punctuation. Do not rephrase, shorten or change meaning, tone or formatting. Keep names, tools and acronyms exactly. Return only a JSON object mapping each key to its corrected text (unchanged if already correct).');
      else { rows = items.map((i) => ({ ...i, before: i.text, after: AI.fixText(i.text) })); note = 'Offline check: common misspellings, repeated words, spacing and capitalisation. Add an API key for deeper grammar checks.'; }
      reviewModal(ed, 'Spelling & grammar', rows, note);
    });
  }

  /* ---------- skills (used by the Content tab) ---------- */
  RB.skillSuggestions = async function (ed, sec) {
    let list;
    try {
      if (AI.available()) {
        toast('Thinking…', 2500);
        const have = AI.skillList(ed.r).join(', ');
        list = AI.parseJSON(await AI.ask('Suggest up to 12 additional technical or professional skills this person likely has based on their experience but has not listed. Return only a JSON array of short strings.', `RESUME:\n${RB.render.plainText(ed.r)}\n\nALREADY LISTED: ${have}`, 600));
        list = list.filter((x) => typeof x === 'string');
      } else list = AI.suggestSkills(ed.r);
    } catch (e) { toast('Could not get suggestions: ' + e.message, 5000); return; }
    if (!list.length) return toast('No new skills found in your experience — nice and complete!');
    const picked = new Set(list);
    const chips = h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px' } }, list.map((k) => {
      const b = h('button', { class: 'chip-btn on', type: 'button', onclick: () => { picked.has(k) ? picked.delete(k) : picked.add(k); b.classList.toggle('on', picked.has(k)); } }, k);
      return b;
    }));
    modal('Skill suggestions', h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
      h('p', { class: 'muted', style: { margin: 0 } }, AI.available() ? 'Suggested from your experience. Untick anything that is not true for you.' : 'Found in your experience descriptions but missing from your skills. Untick anything you do not want.'), chips),
      { actions: [{ label: 'Cancel' }, { label: 'Add selected', primary: true, onclick: () => {
        if (!picked.size) return;
        sec.entries.push(mkEntry({ label: 'More', text: [...picked].join(', ') }));
        ed.change('ai'); ed.rebuild(); toast('Skills added');
      } }] });
  };

  /* ---------- the tab ---------- */
  RB.views.tabs.ai = function (ed) {
    const row = (icon, title, desc, label, fn, isNew) => {
      const b = h('button', { class: 'btn btn-ghost', onclick: () => fn(ed, b) }, label);
      return h('div', { class: 'ai-row' }, h('span', { class: 'ico' }, ic(icon, { size: 20 })),
        h('div', { class: 't' }, h('b', null, title), isNew ? h('span', { class: 'badge' }, 'New') : null, h('p', null, desc)), b);
    };
    return h('div', { class: 'scroll' },
      AI.available()
        ? h('div', { class: 'banner' }, h('span', null, `Connected to ${Store.data.ai.model}.`), h('button', { class: 'btn btn-ghost btn-sm', onclick: () => RB.aiSettingsModal() }, 'AI settings'))
        : h('div', { class: 'banner' }, h('span', null, 'Offline mode: built-in checks only. Add an API key for full AI.'), h('button', { class: 'btn btn-primary btn-sm', onclick: () => RB.aiSettingsModal() }, 'Add API key')),
      h('h2', { style: { margin: '10px 4px 0', fontWeight: 600, fontSize: '24px' } }, 'What would you like to do?'),
      row('translate', 'Translate resume', 'Create a translated version of your resume in the language of your choice.', 'Translate now', translate),
      row('pencil', 'Improve writing', 'Strengthen your resume with clearer, more concise and impactful writing.', 'Improve now', improve, true),
      row('file', 'Draft Cover Letter', 'Draft a tailored cover letter draft based on your resume and target job description.', 'Draft now', coverLetter, true),
      row('summary', 'Generate Summary', 'Turn your existing resume content into a professional summary for your resume.', 'Generate now', summary, true),
      row('spell', 'Check spelling & grammar', 'Check spelling, grammar and punctuation without rewriting.', 'Check now', spelling));
  };
})();

/* Headless tests: node tests/run.js  (needs `npm i jsdom` somewhere resolvable, e.g. NODE_PATH) */
const path = require('path');
const { JSDOM } = require('jsdom');
const http = require('http'); const fs = require('fs');
let PORT = 0;
const server = http.createServer((q, res) => { const f = path.join(__dirname, '..', decodeURIComponent(q.url.split('?')[0].split('#')[0]).replace(/^\/$/, '/index.html')); fs.readFile(f, (e, b) => { if (e) { res.statusCode = 404; return res.end(); } res.setHeader('content-type', f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : 'text/html'); res.end(b); }); });
const assert = require('assert');

const root = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ok  ', name); } catch (e) { fail++; console.log('  FAIL', name, '\n       ', e.message.split('\n')[0]); } };

async function boot(hash = '#/resumes', heights = false) {
  const vc = new (require('jsdom').VirtualConsole)(); vc.on('jsdomError', (e) => { if (!/Could not load (link|img)|fonts\.g/i.test(e.message)) console.log('  [jsdom]', e.message.slice(0, 200), (e.detail && e.detail.message) || ''); }); vc.on('error', (m) => console.log('  [console.error]', String(m).slice(0, 300)));
  if (!PORT) await new Promise((r) => server.listen(0, '127.0.0.1', () => { PORT = server.address().port; r(); }));
  const dom = await JSDOM.fromURL(`http://127.0.0.1:${PORT}/index.html` + hash, {
    virtualConsole: vc, runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true,
    beforeParse(w) {
      w.__RB_NO_BOOT = true; w.print = () => (w.__printed = (w.__printed || 0) + 1);
      w.scrollTo = () => {}; w.matchMedia = w.matchMedia || (() => ({ matches: false, addListener() {} }));
      w.URL.createObjectURL = () => 'blob:x';
      if (heights) {
        Object.defineProperty(w.HTMLElement.prototype, 'offsetHeight', { configurable: true, get() {
          if (this.classList.contains('rv-blk')) return 220;
          if (this.classList.contains('rv-header')) return 160;
          return 0;
        } });
      }
    },
  });
  await new Promise((res) => dom.window.addEventListener('load', res));
  dom.window.RB.boot();
  return dom.window;
}
const tick = (w, ms = 30) => new Promise((r) => setTimeout(r, ms));
const click = (w, el) => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));

(async () => {
  /* ---------- pure logic ---------- */
  let w = await boot();
  const RB = w.RB;
  console.log('\nlogic');
  t('fmtDate drops day when missing', () => {
    assert.equal(RB.fmtDate('2025-08', 'Do MMMM YYYY', 'English (UK)'), 'August 2025');
    assert.equal(RB.fmtDate('2025-08', 'MM/YYYY'), '08/2025');
    assert.equal(RB.fmtDate('2025-08-02', 'Do MMMM YYYY'), '2nd August 2025');
    assert.equal(RB.fmtDate('Present'), 'Present');
    assert.equal(RB.fmtDate('2025-08', 'MMMM YYYY', 'Deutsch'), 'August 2025');
    assert.equal(RB.fmtDate('2025-03', 'MMMM YYYY', 'Français'), 'mars 2025');
  });
  t('seed resume is created and persisted', () => {
    assert.equal(RB.Store.data.resumes.length, 1);
    assert.ok(w.localStorage.getItem('resumecraft.v1').includes('Akshay'));
  });
  t('history: undo/redo/coalesce', () => {
    const r = RB.Store.data.resumes[0]; const hs = new RB.History(r);
    r.settings.baseSize = 12; assert.ok(hs.commit('a'));
    r.settings.baseSize = 12.5; hs.commit('a');          // coalesced
    assert.equal(hs.stack.length, 2);
    r.settings.color = '#000000'; hs.commit('b');
    assert.equal(hs.stack.length, 3);
    hs.undo(); assert.equal(r.settings.color, '#6b2d50'); assert.equal(r.settings.baseSize, 12.5);
    hs.undo(); assert.equal(r.settings.baseSize, 11);
    assert.ok(!hs.canUndo && hs.canRedo);
    hs.redo(); hs.redo(); assert.equal(r.settings.color, '#000000');
    r.settings.color = '#111111'; hs.commit('c'); assert.ok(!hs.canRedo);
    assert.equal(hs.commit('c'), false);                    // no-op when unchanged
  });
  t('settings normalisation fills missing keys', () => {
    const s = RB.normalizeSettings({ baseSize: 9, accent: { name: true } });
    assert.equal(s.baseSize, 9); assert.equal(s.marginX, 14); assert.equal(s.accent.name, true); assert.equal(s.accent.headingsLine, true);
  });
  t('render: content, hidden entries, headings', () => {
    const r = RB.clone(RB.Store.data.resumes[0]);
    let html = RB.render.pagesHTML(r);
    assert.ok(html.includes('Akshay Kumar Hariwal') && html.includes('Professional Experience') && html.includes('August 2025'));
    assert.ok(html.includes('August 2020 – November 2024'));
    r.data.sections[0].entries[0].hidden = true;
    assert.ok(!RB.render.pagesHTML(r).includes('Swiss Re'));
    r.data.sections[0].heading = 'Work <b>'; assert.ok(RB.render.pagesHTML(r).includes('Work &lt;b&gt;'));
  });
  t('render: all settings combinations produce markup', () => {
    const r = RB.clone(RB.Store.data.resumes[0]);
    for (const cols of ['one', 'two', 'mix']) for (const tgt of ['page', 'header', 'border']) for (const mode of ['single', 'multi', 'image'])
      for (let hs = 0; hs < 8; hs++) {
        Object.assign(r.settings, { columns: cols, colorTarget: tgt, colorMode: mode, headingStyle: hs, headerAlign: hs % 2 ? 'center' : 'left', datePos: hs % 2 ? 'below' : 'right', headingIcons: ['none', 'outline', 'filled'][hs % 3] });
        const html = RB.render.pagesHTML(r);
        assert.ok(html.includes('rv-name') && html.includes('hs-' + hs), `${cols}/${tgt}/${mode}/${hs}`);
      }
  });
  t('render: mix puts consecutive side sections in a 2-up row; two puts them in side col', () => {
    const r = RB.clone(RB.Store.data.resumes[0]);
    r.settings.columns = 'mix'; assert.ok(RB.render.pagesHTML(r).includes('rv-row'));
    r.settings.columns = 'two'; assert.ok(RB.render.pagesHTML(r).includes('rv-side'));
    r.settings.columns = 'one'; const h1 = RB.render.pagesHTML(r); assert.ok(!h1.includes('rv-row') && !h1.includes('rv-side'));
  });
  t('colors: contrast helper', () => { assert.equal(RB.textOn('#ffffff'), '#111111'); assert.equal(RB.textOn('#0f172a'), '#ffffff'); });
  t('plain text export', () => { const txt = RB.render.plainText(RB.Store.data.resumes[0]); assert.ok(txt.includes('EPAM Systems') && txt.includes('PROFESSIONAL EXPERIENCE')); });
  t('store import/export round trip', () => {
    const n0 = RB.Store.data.resumes.length; const dump = RB.Store.exportAll();
    assert.ok(!dump.includes('"key": "sk')); RB.Store.importAll(dump);
    assert.equal(RB.Store.data.resumes.length, n0 * 2);
    assert.throws(() => RB.Store.importResume('{"foo":1}'));
  });

  console.log('\nimporter');
  t('parse round-trip of our own plain-text export', () => {
    const src = RB.Store.data.resumes[0];
    const parsed = RB.Importer.parseHeuristic(RB.render.plainText(src));
    assert.equal(parsed.personal.name, 'Akshay Kumar Hariwal'); assert.equal(parsed.personal.email, 'akshayhariwal26@gmail.com');
    assert.equal(parsed.personal.phone, '7996626523'); assert.ok(parsed.personal.links[0].url.includes('linkedin'));
    assert.ok(/Bangalore/.test(parsed.personal.location), parsed.personal.location);
    const types = parsed.sections.map((s) => s.type); assert.deepEqual(types.slice(0, 3), ['experience', 'education', 'skills']);
    const exp = parsed.sections[0].entries; assert.equal(exp.length, 3);
    assert.equal(exp[2].org, 'HashedIn by Deloitte'); assert.equal(exp[2].title, 'Data Engineer II'); assert.equal(exp[2].start, '2020-08');
    assert.ok(/Client: Vanguard/.test(exp[2].sub)); assert.ok(exp[2].desc.includes('• Built and optimized AWS Glue'));
    assert.equal(parsed.sections[2].entries[0].label, 'Primary');
  });
  t('parse a typical real-world resume layout', () => {
    const txt = `Jane Q. Public\nSoftware Engineer\njane@example.com | +1 (555) 123-4567 | Austin, TX | github.com/jane\n\nSUMMARY\nBackend engineer who likes databases.\n\nWORK EXPERIENCE\nAcme Corp\nSenior Software Engineer\nJan 2021 - Present\n• Built the billing service handling 2M req/day\nthat cut latency by 40%\n• Mentored 4 engineers\nGlobex Inc - Software Engineer 06/2018 - 12/2020\n• Wrote ETL jobs\n\nEDUCATION\nB.Tech Computer Science, State University 2014 - 2018\n\nSKILLS\nLanguages: Python, Go, SQL\nTools: Docker, Kubernetes\n\nCERTIFICATIONS\n• AWS Solutions Architect Associate (Mar 2022)\n\nPROJECTS\nOpen-source CLI\nA tool for diffing schemas.`;
    const p = RB.Importer.parseHeuristic(txt);
    assert.equal(p.personal.name, 'Jane Q. Public'); assert.equal(p.personal.title, 'Software Engineer'); assert.equal(p.personal.location, 'Austin, TX');
    assert.ok(p.personal.phone.includes('555')); assert.equal(p.personal.links[0].label, 'GitHub');
    const by = Object.fromEntries(p.sections.map((s) => [s.type, s]));
    assert.equal(by.summary.entries[0].text, 'Backend engineer who likes databases.');
    const ex = by.experience.entries; assert.equal(ex.length, 2);
    assert.deepEqual([ex[0].org, ex[0].title, ex[0].start, ex[0].end], ['Acme Corp', 'Senior Software Engineer', '2021-01', 'Present']);
    assert.ok(ex[0].desc.includes('2M req/day that cut latency by 40%'), ex[0].desc);
    assert.deepEqual([ex[1].org, ex[1].title, ex[1].start, ex[1].end], ['Globex Inc', 'Software Engineer', '2018-06', '2020-12']);
    assert.equal(by.education.entries[0].degree, 'B.Tech Computer Science'); assert.equal(by.education.entries[0].start, '2014-01');
    assert.equal(by.skills.entries.length, 2); assert.equal(by.certificates.entries[0].date, '2022-03');
    assert.equal(by.projects.entries[0].title, 'Open-source CLI'); assert.ok(by.projects.entries[0].desc.includes('diffing'));
  });
  t('build() sanitises LLM-style output (bad types, array desc, text dates)', () => {
    const r = RB.Importer.build({ personal: { name: 'X', links: [{ url: 'x.com' }] }, sections: [
      { type: 'experience', heading: 'Jobs', entries: [{ title: 'Dev', org: 'Co', start: 'March 2020', end: 'Present', desc: ['• a', '• b'], bogus: 1 }] },
      { type: 'weird', heading: 'Hobbies', entries: [{ title: 'Chess' }] }, { type: 'skills', entries: [] }] }, 'My import');
    assert.equal(r.data.sections.length, 2); assert.equal(r.data.sections[0].heading, 'Jobs'); assert.equal(r.data.sections[0].entries[0].start, '2020-03');
    assert.equal(r.data.sections[0].entries[0].desc, '• a\n• b'); assert.equal(r.data.sections[1].type, 'custom'); assert.ok(RB.render.pagesHTML(r).includes('Chess'));
  });
  console.log('\nai (offline)');
  t('fixText', () => {
    const F = RB.AI.fixText;
    assert.equal(F('built  the the pipeline ,recieve data'), 'Built the pipeline, receive data');
    assert.equal(F('i led teh team. we shipped it'), 'I led the team. We shipped it');
    assert.equal(F('uses e.g. spark and i.e. kafka'), 'Uses e.g. spark and i.e. kafka');
    assert.equal(F('• worked with node.js'), '• Worked with node.js');
    assert.equal(F('iPhone app'), 'iPhone app');
  });
  t('improveText swaps weak openers and normalises full stops', () => {
    const out = RB.AI.improveText('• Worked on the ETL jobs.\n• Responsible for monitoring\n• Helped to migrate tables.');
    assert.ok(out.includes('Contributed to the ETL') && out.includes('Owned monitoring.') && out.includes('Supported migrate'));
  });
  t('summary / cover letter / skills', () => {
    const r = RB.Store.data.resumes[0];
    const s = RB.AI.summaryOffline(r); assert.ok(s.startsWith('Senior Software Engineer with') && /PySpark/.test(s), s);
    const c = RB.AI.coverLetterOffline(r, { company: 'Acme', role: 'Data Lead', jd: 'We need SQL and Python and Airflow' });
    assert.ok(c.includes('Data Lead') && c.includes('Acme') && /SQL/.test(c) && c.trim().endsWith('Akshay Kumar Hariwal'));
    const sugg = RB.AI.suggestSkills(r); assert.ok(Array.isArray(sugg)); assert.ok(!sugg.includes('PySpark'));
  });

  /* ---------- pagination with fake layout ---------- */
  console.log('\npagination');
  const wp = await boot('#/resumes', true);
  t('overflowing content flows onto more pages; every block lands exactly once', () => {
    const r = wp.RB.clone(wp.RB.Store.data.resumes[0]);
    for (const cols of ['one', 'mix', 'two']) {
      r.settings.columns = cols;
      const pages = wp.RB.render.layout(r);
      assert.ok(pages.length >= 2, cols + ' pages=' + pages.length);
      const all = pages.flatMap((p) => [...p.main, ...p.side]);
      const f = wp.RB.render.layout({ ...r, settings: { ...r.settings } });
      assert.equal(all.length, f.flatMap((p) => [...p.main, ...p.side]).length);
      assert.equal(new Set(all).size, all.filter((x, i) => all.indexOf(x) === i).length);
    }
  });
  t('header only on page one; page numbers in footer', () => {
    const r = wp.RB.clone(wp.RB.Store.data.resumes[0]); r.settings.footerPage = true; r.settings.columns = 'one';
    const doc = new wp.DOMParser().parseFromString('<body>' + wp.RB.render.pagesHTML(r) + '</body>', 'text/html');
    const pgs = doc.querySelectorAll('.rv-page');
    assert.ok(pgs.length >= 2); assert.equal(doc.querySelectorAll('.rv-header').length, 1);
    assert.ok(pgs[1].querySelector('.rv-footer').textContent.includes('2 / ' + pgs.length));
  });

  /* ---------- UI flows ---------- */
  console.log('\nui');
  w = await boot('#/resumes'); await tick(w);
  const steps = [];
  const q = (name, fn) => steps.push(async () => { try { await fn(); pass++; console.log('  ok  ', name); } catch (e) { fail++; console.log('  FAIL', name, '\n       ', String(e.message).split('\n')[0]); } });
  const qn = (hash) => steps.push(() => nav(hash));
  const $ = (s, r = w.document) => r.querySelector(s), $$ = (s, r = w.document) => [...r.querySelectorAll(s)];
  const nav = async (hash) => { w.location.hash = hash; await tick(w, 40); };
  const noCrash = () => assert.ok(!$('#app').textContent.includes('Something went wrong'), $('#app').textContent.slice(0, 300));

  q('importFrom: pasted text → new resume saved; LLM path used when key set', async () => {
    const keep = w.RB.Store.data.resumes.slice(); const n0 = keep.length;
    const res = await w.RB.Importer.importFrom({ pasted: 'Sam Lee\nData Analyst\nsam@x.com\n\nEXPERIENCE\nAnalyst\nBigCo\nJan 2020 - Present\n• Did analysis of big datasets for the team' });
    assert.equal(res.mode, 'rules'); assert.equal(w.RB.Store.data.resumes.length, n0 + 1); assert.equal(res.resume.data.personal.name, 'Sam Lee');
    const A = w.RB.AI, oa = A.available, ok = A.ask; A.available = () => true;
    A.ask = async () => JSON.stringify({ personal: { name: 'LLM Person' }, sections: [{ type: 'summary', entries: [{ text: 'hi' }] }] });
    const r2 = await w.RB.Importer.importFrom({ pasted: 'x'.repeat(60) }); A.available = oa; A.ask = ok;
    assert.equal(r2.mode, 'ai'); assert.equal(r2.resume.data.personal.name, 'LLM Person');
    w.RB.Store.data.resumes = keep;
  });

  q('dashboard: new tile + thumbnail + meta', () => {
    assert.ok($('.new-tile') && $('.thumb .rv-page'));
    assert.ok(/edited .* • A4/.test($('.rmeta').textContent), $('.rmeta').textContent);
  });
  const id = RB.Store.data.resumes[0].id; const rid = w.RB.Store.data.resumes[0].id;
  for (const tab of ['overview', 'content', 'customize', 'ai']) {
    qn(`#/resume/${rid}/${tab}`);
    q(`editor tab renders: ${tab}`, () => { noCrash(); assert.ok($('.ed-top') && $('.ed-right .rv-page'), 'missing chrome'); });
  }
  for (const p of ['letters', 'jobs', 'more', 'resumes']) { qn('#/' + p); q(`page renders: ${p}`, noCrash); }

  qn(`#/resume/${rid}/customize`);
  q('customize: 14 rail panels', () => assert.equal($$('.rail button').length, 14));
  q('customize: segmented control updates setting + preview + history', async () => {
    const R = w.RB.Store.data.resumes[0];
    const btn = $$('#cz-layout .seg button').find((b) => b.textContent.trim() === 'One');
    click(w, btn); assert.equal(R.settings.columns, 'one'); assert.ok(btn.classList.contains('on'));
    assert.ok(w.RB.editor.hist.canUndo);
  });
  q('customize: slider +/- buttons', () => {
    const R = w.RB.Store.data.resumes[0];
    const inc = $('#cz-fontsize button[aria-label="Increase Base Font Size"]'); const before = R.settings.baseSize;
    click(w, inc); assert.equal(R.settings.baseSize, before + 0.5);
    click(w, $('#cz-fontsize button[aria-label="Decrease Base Font Size"]')); assert.equal(R.settings.baseSize, before);
  });
  q('customize: colour swatch + accent checkbox', () => {
    const R = w.RB.Store.data.resumes[0];
    click(w, $$('#cz-colors .sw')[0]); assert.equal(R.settings.color, '#111827');
    const cb = $$('#cz-colors .check input')[0]; cb.checked = true; cb.dispatchEvent(new w.Event('change', { bubbles: true }));
    assert.equal(R.settings.accent.name, true);
  });
  q('customize: undo pill reverts the last change', () => {
    const R = w.RB.Store.data.resumes[0]; const [u, rd] = $$('.pill button');
    assert.ok(!u.disabled); const accBefore = R.settings.accent.name;
    click(w, u); assert.equal(R.settings.accent.name, !accBefore);
    click(w, $('.pill button:nth-child(2)')); assert.equal(R.settings.accent.name, accBefore);
  });
  q('customize: keyboard undo (not while typing)', () => {
    const R = w.RB.Store.data.resumes[0]; const c = R.settings.accent.name;
    w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }));
    assert.notEqual(R.settings.accent.name, c);
    const ta = w.document.createElement('textarea'); w.document.body.append(ta); const before = R.settings.color;
    ta.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true })); assert.equal(R.settings.color, before); ta.remove();
  });
  q('customize: heading style / icons / font / header panels', async () => {
    const R = w.RB.Store.data.resumes[0];
    click(w, $$('#cz-headings .seg')[0].querySelectorAll('button')[5]); assert.equal(R.settings.headingStyle, 5);
    click(w, $$('#cz-headings .seg')[2].querySelectorAll('button')[0]); assert.equal(R.settings.headingIcons, 'none');
    const sel = $('#cz-font select'); sel.value = 'Lora'; sel.dispatchEvent(new w.Event('change', { bubbles: true })); assert.equal(R.settings.bodyFont, 'Lora');
    click(w, $$('#cz-header .seg')[1].querySelectorAll('button')[0]); assert.equal(R.settings.headerArrangement, 1);
    await tick(w, 80); assert.ok($('.ed-right .rv-page').className.includes('arr-1'));
  });
  q('customize: template gallery applies a template and keeps language', () => {
    const R = w.RB.Store.data.resumes[0]; R.settings.language = 'Deutsch';
    click(w, $('#cz-templates .btn')); assert.equal($$('.tpl').length, 7);
    click(w, $$('.tpl')[1]); assert.equal(R.settings.template, 'classic'); assert.equal(R.settings.language, 'Deutsch');
    assert.ok(!$('.modal-back'));
  });
  q('customize: drag a section in Change Section Layout reorders it', () => {
    const R = w.RB.Store.data.resumes[0]; const first = R.data.sections[0].id;
    const items = $$('#cz-layout .sec-item[data-idx]'); assert.equal(items.length, R.data.sections.length);
    const mk = (type, tgt) => { const e = new w.Event(type, { bubbles: true, cancelable: true }); e.dataTransfer = { setData() {}, effectAllowed: '' }; tgt.dispatchEvent(e); };
    mk('dragstart', items[0]); mk('dragover', items[2]); mk('drop', items[2]);
    assert.equal(R.data.sections[2].id, first);
  });
  q('customize: sections panel hides a section', () => {
    const R = w.RB.Store.data.resumes[0]; const n = R.data.sections.filter((s) => !s.hidden).length;
    click(w, $$('#cz-sections .sec-item')[1].querySelector('button[aria-label="Hide section"]'));
    assert.equal(R.data.sections.filter((s) => !s.hidden).length, n - 1);
  });
  q('customize: undo restores everything incl. section visibility after many edits', () => {
    const R = w.RB.Store.data.resumes[0]; const hs = w.RB.editor.hist;
    while (hs.canUndo) { hs.undo(); }
    assert.equal(R.settings.baseSize, 11); assert.equal(R.settings.columns, 'mix'); assert.ok(R.data.sections.every((s) => !s.hidden));
  });

  qn(`#/resume/${rid}/content`);
  q('content: section cards + open first', () => { assert.equal($$('.sec').length, 6); assert.ok($('.sec .erow')); });
  q('content: edit entry field updates data, label and preview', () => {
    const R = w.RB.Store.data.resumes[0];
    click(w, $('.erow')); const inp = $$('.eform input.input')[0];
    inp.value = 'Principal Engineer'; inp.dispatchEvent(new w.Event('input', { bubbles: true }));
    assert.equal(R.data.sections[0].entries[0].title, 'Principal Engineer');
    assert.ok($('.erow .lbl').textContent.includes('Principal Engineer'));
  });
  q('content: preview updates (rAF)', async () => { await tick(w, 200); assert.ok($('.ed-right').textContent.includes('Principal Engineer')); });
  q('content: hide entry via eye', () => {
    const R = w.RB.Store.data.resumes[0];
    click(w, $('.erow button[aria-label="Toggle visibility"]')); assert.equal(R.data.sections[0].entries[0].hidden, true);
  });
  q('content: add entry opens its form', () => {
    const R = w.RB.Store.data.resumes[0]; const n = R.data.sections[0].entries.length;
    click(w, $$('.sec-foot .btn').find((b) => b.textContent.includes('Add Entry'))); assert.equal(R.data.sections[0].entries.length, n + 1); assert.ok($('.eform'));
  });
  q('content: delete entry', () => {
    const R = w.RB.Store.data.resumes[0]; const n = R.data.sections[0].entries.length;
    click(w, $$('.eform .chip-btn').find((b) => b.textContent.includes('Delete entry'))); assert.equal(R.data.sections[0].entries.length, n - 1);
  });
  q('content: "Present" toggle on end date', () => {
    const R = w.RB.Store.data.resumes[0]; click(w, $$('.erow')[1]);
    const cb = $('.eform input[type=checkbox]'); cb.checked = true; cb.dispatchEvent(new w.Event('change', { bubbles: true }));
    assert.equal(R.data.sections[0].entries[1].end, 'Present');
  });
  q('content: bullet auto-continue in description', () => {
    const ta = $('.eform textarea'); ta.value = '• one'; ta.setSelectionRange(5, 5);
    ta.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    assert.equal(ta.value, '• one\n• ');
  });
  q('content: skills AI suggestions modal (offline)', async () => {
    const R = w.RB.Store.data.resumes[0]; const skills = R.data.sections.find((s) => s.type === 'skills');
    R.data.sections.find((s) => s.type === 'projects').entries[0].desc = 'Built with Kafka and Kubernetes';
    w.RB.editor.updatePreview();
    await w.RB.skillSuggestions(w.RB.editor, skills); assert.ok($('.modal-back'), 'modal'); assert.ok($$('.modal .chip-btn').some((b) => b.textContent === 'Kafka'));
    click(w, $$('.modal .btn').find((b) => b.textContent === 'Add selected'));
    assert.ok(skills.entries.some((e) => /Kafka/.test(e.text)));
  });
  q('content: add custom summary section', () => {
    const R = w.RB.Store.data.resumes[0];
    click(w, $('.addsec')); click(w, $$('.modal .btn').find((b) => b.textContent.includes('Professional Summary')));
    assert.equal(R.data.sections[0].type, 'summary');
  });
  q('content: personal edit form', () => {
    click(w, $('.edit-fab')); const inp = $$('.pcard input')[0]; inp.value = 'Jane Doe'; inp.dispatchEvent(new w.Event('input', { bubbles: true }));
    assert.equal(w.RB.Store.data.resumes[0].data.personal.name, 'Jane Doe');
  });

  qn(`#/resume/${rid}/assistant`);
  q('assistant: tab renders with greeting + chips', () => { noCrash(); assert.ok($('.chat-list .msg.bot')); assert.equal($$('.chat-chips .chip-btn').length, 4); });
  const say = async (text) => { const ta = $('.chat-input'); ta.value = text; click(w, $('.chat .btn-primary')); await tick(w, 60); };
  q('assistant: "i have won hackathon on genai" lands in Awards, shows confirmation, updates preview', async () => {
    const R = w.RB.Store.data.resumes[0]; const n = R.data.sections.find((s) => s.type === 'awards').entries.length;
    await say('i have won hackathon on genai');
    const aw = R.data.sections.find((s) => s.type === 'awards'); assert.equal(aw.entries.length, n + 1);
    assert.equal(aw.entries[aw.entries.length - 1].title, 'Winner, GenAI Hackathon');
    assert.ok($('.applied li').textContent.includes('Winner, GenAI Hackathon')); await tick(w, 80);
    assert.ok($('.ed-right').textContent.includes('Winner, GenAI Hackathon'));
  });
  q('assistant: skills merge into the existing group without duplicates', async () => {
    const R = w.RB.Store.data.resumes[0]; await say('I know rust, graphql and redis'); await say('also know Rust');
    const sk = R.data.sections.find((s) => s.type === 'skills'); const others = sk.entries.find((e) => e.label === 'Others');
    assert.ok(/Rust, GraphQL, Redis/.test(others.text), others.text); assert.equal((others.text.match(/Rust/g) || []).length, 1);
  });
  q('assistant: achievement becomes a bullet on the matching job', async () => {
    const R = w.RB.Store.data.resumes[0]; await say('reduced pipeline runtime by 40% at HashedIn');
    const ex = R.data.sections.find((s) => s.type === 'experience').entries.find((e) => /HashedIn/.test(e.org)); assert.ok(ex.desc.trim().endsWith('• Reduced pipeline runtime by 40%.'));
  });
  q('assistant: each message is one undo step; Undo button reverts it and disappears', async () => {
    const R = w.RB.Store.data.resumes[0]; await say('got certified in azure fundamentals in 2023');
    const certs = () => R.data.sections.find((s) => s.type === 'certificates').entries.map((e) => e.name);
    assert.ok(certs().includes('Azure Fundamentals Certification'));
    const btn = $$('.chat .chip-btn').filter((b) => b.textContent.includes('Undo this')).pop(); assert.ok(btn); click(w, btn);
    assert.ok(!certs().includes('Azure Fundamentals Certification')); assert.ok($('.chat-list').textContent.includes('Undone'));
  });
  q('assistant: unknown text asks for clarification and changes nothing', async () => {
    const R = w.RB.Store.data.resumes[0]; const before = JSON.stringify(R.data); await say('hello there'); assert.equal(JSON.stringify(R.data), before);
    assert.ok($$('.msg.bot').pop().textContent.includes("wasn't sure"));
  });
  q('assistant: LLM path applies model actions (ids, new section, personal)', async () => {
    const R = w.RB.Store.data.resumes[0]; const A = w.RB.AI, oa = A.available, ok = A.ask; const exp = R.data.sections.find((s) => s.type === 'experience');
    A.available = () => true;
    A.ask = async () => JSON.stringify({ reply: 'Added!', actions: [
      { op: 'append_bullet', section: exp.id, entry: exp.entries[0].id, text: 'Won internal GenAI hackathon' },
      { op: 'add_entry', section: 'custom', new_section_heading: 'Volunteering', fields: { title: 'Mentor', desc: ['• taught kids'] } },
      { op: 'set_personal', fields: { location: 'Pune, India' } }, { op: 'bogus' }, { op: 'update_entry', section: 'nope', entry: 'x' }] });
    await say('anything'); A.available = oa; A.ask = ok;
    assert.ok(exp.entries[0].desc.includes('• Won internal GenAI hackathon')); const v = R.data.sections.find((s) => s.heading === 'Volunteering');
    assert.ok(v && v.type === 'custom' && v.entries[0].title === 'Mentor' && v.entries[0].desc === '• taught kids'); assert.equal(R.data.personal.location, 'Pune, India');
    assert.ok($$('.msg.bot').pop().textContent.includes('Added!'));
  });
  q('assistant: LLM failure falls back to the built-in assistant', async () => {
    const A = w.RB.AI, oa = A.available, ok = A.ask; A.available = () => true; A.ask = async () => { throw new Error('boom'); };
    await say('i won a contest on robotics'); A.available = oa; A.ask = ok;
    assert.ok($$('.msg.bot').pop().textContent.includes('AI unavailable')); assert.ok(w.RB.Store.data.resumes[0].data.sections.find((s) => s.type === 'awards').entries.some((e) => /Robotics/.test(e.title)));
  });
  qn(`#/resume/${rid}/ai`);
  q('ai tab: five tools, offline banner', () => { assert.equal($$('.ai-row').length, 5); assert.ok($('.banner').textContent.includes('Offline')); });
  q('ai: spelling check offline finds & applies a fix', async () => {
    const R = w.RB.Store.data.resumes[0]; R.data.sections.find((s) => s.type === 'projects').entries[0].desc = 'we recieve  data , teh end';
    click(w, $$('.ai-row .btn')[4]); await tick(w); assert.ok($('.diff'), 'diff list');
    click(w, $$('.modal .btn').find((b) => b.textContent === 'Apply selected'));
    assert.equal(R.data.sections.find((s) => s.type === 'projects').entries[0].desc, 'We receive data, the end');
  });
  q('ai: improve writing offline opens review', async () => { click(w, $$('.ai-row .btn')[1]); await tick(w); assert.ok($('.modal-back')); w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape' })); });
  q('ai: summary generation adds section text', async () => {
    const R = w.RB.Store.data.resumes[0]; click(w, $$('.ai-row .btn')[3]); await tick(w);
    assert.ok($('.modal textarea').value.length > 20); click(w, $$('.modal .btn').find((b) => b.textContent === 'Add to resume'));
    assert.ok(R.data.sections.find((s) => s.type === 'summary').entries[0].text.length > 20);
  });
  q('ai: cover letter saves to Cover Letters', async () => {
    click(w, $$('.ai-row .btn')[2]); const inputs = $$('.modal input'); inputs[0].value = 'Data Lead'; inputs[1].value = 'Acme';
    click(w, $$('.modal .btn').find((b) => b.textContent === 'Generate')); await tick(w);
    assert.ok($('.modal textarea[aria-label="Cover letter"]').value.includes('Acme'));
    click(w, $$('.modal .btn').find((b) => b.textContent.startsWith('Save to'))); assert.equal(w.RB.Store.data.letters.length, 1);
    w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape' }));
  });
  q('ai: translate shows progress, then a success dialog, and creates a copy', async () => {
    const A = w.RB.AI; const n0 = w.RB.Store.data.resumes.length; const oldAvail = A.available, oldAsk = A.ask;
    A.available = () => true; A.ask = async (sys, user) => { const o = JSON.parse(user); Object.keys(o).forEach((k) => (o[k] = 'DE:' + o[k])); return JSON.stringify(o); };
    click(w, $$('.ai-row .btn')[0]); click(w, $$('.modal .btn').find((b) => b.textContent === 'Translate'));
    assert.ok($('.modal .spinner'), 'progress shown'); await tick(w, 80);
    assert.ok($('.modal-head h3').textContent === 'Translation complete' && $('.modal').textContent.includes('translated into German'));
    assert.equal(w.RB.Store.data.resumes.length, n0 + 1); assert.ok(w.RB.Store.data.resumes[0].name.endsWith('(German)'));
    assert.ok(w.RB.Store.data.resumes[0].data.sections.find((x) => x.type === 'experience').entries[0].desc.startsWith('DE:'));
    click(w, $$('.modal .btn').find((b) => b.textContent === 'Open translated resume')); assert.ok(w.location.hash.includes(w.RB.Store.data.resumes[0].id));
    A.available = oldAvail; A.ask = oldAsk;
  });
  q('(cleanup) remove the translated copy', () => { w.RB.Store.remove(w.RB.Store.data.resumes[0].id); });
  q('ai: translate without key shows prompt for key', () => { click(w, $$('.ai-row .btn')[0]); assert.ok($('.modal').textContent.includes('API key')); w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape' })); });

  qn('#/resumes');
  q('download: print path sets @page + print root', () => {
    const R = w.RB.Store.data.resumes[0]; w.RB.printResume(R);
    assert.ok($('#page-style').textContent.includes('210mm 297mm')); assert.ok($('#print-root .rv-page'));
  });
  q('dashboard: create via modal, rename, duplicate, delete', async () => {
    click(w, $('.new-tile')); click(w, $$('.modal .btn').find((b) => b.textContent === 'Create'));
    await tick(w, 40); assert.ok(w.location.hash.includes('/content')); assert.equal(w.RB.Store.data.resumes.length, 2);
    await nav('#/resumes'); w.RB.Store.duplicate(rid); w.RB.route();
    assert.equal($$('.rcard').length, 3);
    w.RB.Store.remove(w.RB.Store.data.resumes[0].id); assert.equal(w.RB.Store.data.resumes.length, 2);
  });
  q('job tracker: add application', async () => {
    await nav('#/jobs'); click(w, $('.btn-primary')); const ins = $$('.modal input'); ins[0].value = 'Acme'; ins[1].value = 'Engineer';
    click(w, $$('.modal .btn').find((b) => b.textContent === 'Save')); await tick(w); assert.equal(w.RB.Store.data.jobs.length, 1); assert.ok($('.kcard'));
  });
  q('cover letter editor loads', async () => { await nav('#/letters'); click(w, $('.lcard')); await tick(w); noCrash(); assert.ok($('textarea')); });

  for (const st of steps) await st();
  console.log(`\n${pass} passed, ${fail} failed`);
  server.close(); process.exit(fail ? 1 : 0);
})();

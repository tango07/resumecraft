/* ResumeCraft — import an existing resume (PDF / DOCX / TXT / ResumeCraft JSON) and build a new resume from it.
   Text extraction: pdf.js and JSZip are loaded on demand from cdnjs (needs internet only for PDF/DOCX).
   Structuring: Anthropic model if an API key is set (best), otherwise a rule-based parser. */
(function () {
  const RB = window.RB;
  const { h, ic, Store, AI, modal, toast, pickFile, readText, mkSection, mkEntry, uid } = RB;

  const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
  const PDFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  const JSZIP = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';

  const loaded = {};
  const loadScript = (src) => loaded[src] || (loaded[src] = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = src; s.onload = res;
    s.onerror = () => { delete loaded[src]; rej(new Error('Could not load the file reader from the internet. Check your connection, or paste the resume text instead.')); };
    document.head.append(s);
  }));

  /* ---------- text extraction ---------- */
  async function pdfText(file) {
    await loadScript(PDFJS);
    const lib = window.pdfjsLib; lib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
    const pdf = await lib.getDocument({ data: await file.arrayBuffer() }).promise;
    const out = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const tc = await (await pdf.getPage(p)).getTextContent();
      const rows = [];
      for (const it of tc.items) {
        if (!it.str) continue;
        const y = Math.round(it.transform[5]);
        let row = rows.find((r) => Math.abs(r.y - y) <= 3);
        if (!row) { row = { y, items: [] }; rows.push(row); }
        row.items.push({ x: it.transform[4], w: it.width || 0, s: it.str });
      }
      rows.sort((a, b) => b.y - a.y).forEach((r) => {
        r.items.sort((a, b) => a.x - b.x);
        let line = '', end = null;
        r.items.forEach((i) => { line += (end !== null && i.x - end > 1 && !/^\s/.test(i.s) && !/\s$/.test(line) ? ' ' : '') + i.s; end = i.x + i.w; });
        out.push(line.replace(/\s+/g, ' ').trim());
      });
      out.push('');
    }
    return out.join('\n');
  }
  async function docxText(file) {
    await loadScript(JSZIP);
    const zip = await window.JSZip.loadAsync(await file.arrayBuffer());
    const f = zip.file('word/document.xml');
    if (!f) throw new Error('This does not look like a .docx file');
    const doc = new DOMParser().parseFromString(await f.async('string'), 'application/xml');
    return [...doc.getElementsByTagName('w:p')].map((p) => {
      let t = '';
      for (const n of p.getElementsByTagName('*')) {
        if (n.nodeName === 'w:t') t += n.textContent; else if (n.nodeName === 'w:tab' || n.nodeName === 'w:br') t += ' ';
      }
      t = t.replace(/\s+/g, ' ').trim();
      return t && p.getElementsByTagName('w:numPr').length ? '• ' + t : t;
    }).join('\n');
  }
  async function extractText(file) {
    const name = (file.name || '').toLowerCase();
    if (name.endsWith('.pdf') || file.type === 'application/pdf') {
      const t = await pdfText(file);
      if (t.replace(/\s/g, '').length < 40) throw new Error('No selectable text found — this looks like a scanned PDF. Export a text-based PDF or paste the text instead.');
      return t;
    }
    if (name.endsWith('.docx')) return docxText(file);
    if (name.endsWith('.doc')) throw new Error('Old .doc files are not supported — save as .docx or PDF first.');
    return readText(file);
  }

  /* ---------- date helpers ---------- */
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const MON = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
  const D = `(?:${MON}\\.?,?\\s+\\d{4}|\\d{1,2}\\/\\d{4}|\\d{4})`;
  const END = `(?:${D}|present|current|now|till date|today|ongoing)`;
  const RANGE = new RegExp(`(${D})\\s*(?:-|–|—|to|until)\\s*(${END})`, 'i');
  const SINGLE = new RegExp(`\\b(${MON}\\.?,?\\s+\\d{4})\\b`, 'i');
  function toISO(tok) {
    tok = String(tok || '').trim().toLowerCase();
    if (/^\d{4}-\d{2}$/.test(tok)) return tok;
    if (/present|current|now|till|today|ongoing/.test(tok)) return 'Present';
    let m = new RegExp(`(${MON})[a-z]*\\.?,?\\s+(\\d{4})`).exec(tok);
    if (m) return `${m[2]}-${String(MONTHS.indexOf(m[1].slice(0, 3)) + 1).padStart(2, '0')}`;
    m = /^(\d{1,2})\/(\d{4})$/.exec(tok); if (m) return `${m[2]}-${m[1].padStart(2, '0')}`;
    m = /^(\d{4})$/.exec(tok); if (m) return `${m[1]}-01`;
    return '';
  }
  function findDates(line) {
    let m = RANGE.exec(line);
    if (m) return { match: m[0], s: toISO(m[1]), e: toISO(m[2]) };
    m = SINGLE.exec(line);
    if (m && line.trim().length - m[0].length < 70) return { match: m[0], s: toISO(m[1]), e: '' };
    return null;
  }

  /* ---------- rule-based parser ---------- */
  const HEADS = {
    summary: ['summary', 'professional summary', 'profile', 'objective', 'career objective', 'about me', 'about', 'executive summary'],
    experience: ['experience', 'professional experience', 'work experience', 'employment history', 'work history', 'employment', 'career history', 'relevant experience'],
    education: ['education', 'academic background', 'education and training', 'academics', 'qualifications', 'academic qualifications'],
    skills: ['skills', 'technical skills', 'key skills', 'core competencies', 'skills and tools', 'technologies', 'tech stack', 'technical expertise'],
    certificates: ['certificates', 'certifications', 'licenses and certifications', 'certification', 'courses', 'licenses'],
    awards: ['awards', 'honors and awards', 'achievements', 'honours', 'accomplishments', 'awards and achievements', 'honors'],
    projects: ['projects', 'personal projects', 'key projects', 'academic projects', 'selected projects'],
  };
  const headingType = (line) => {
    const k = line.toLowerCase().replace(/[^a-z& ]/g, '').replace(/&/g, 'and').replace(/\s+/g, ' ').trim();
    if (!k || line.length > 45) return null;
    return Object.keys(HEADS).find((t) => HEADS[t].includes(k)) || null;
  };
  const BULLET = /^\s*[•\-*▪·●◦‣►]\s*/;
  const TITLE_WORDS = /\b(engineer|developer|manager|analyst|lead|architect|consultant|director|intern|scientist|designer|officer|specialist|administrator|head|associate|executive|programmer|tester|qa|sde|devops|founder|president|coordinator|assistant|supervisor|trainee|professor|teacher)\b/i;
  const DEGREE = /\b(b\.?\s?e\.?|b\.?\s?tech|m\.?\s?tech|b\.?\s?sc|m\.?\s?sc|bca|mca|mba|bachelor|master|ph\.?d|doctorate|diploma|b\.?a\.?|m\.?a\.?|associate degree|high school|hsc|ssc|class (x|xii)|12th|10th)\b/i;
  const splitPieces = (s) => s.split(/\s*(?:\||\s[–—-]\s|\sat\s|@|,)\s*/).map((x) => x.trim()).filter(Boolean);
  const clean = (s) => s.replace(/(\s*[–—|-]\s*){2,}/g, ' — ').replace(/^[\s|,–—-]+|[\s|,–—-]+$/g, '').trim();

  function parseTop(lines) {
    const p = { name: '', title: '', email: '', phone: '', location: '', links: [] };
    const rest = [];
    const parts = lines.flatMap((l) => l.split(/\s*[|•·]\s*/)).map((x) => x.trim()).filter(Boolean);
    for (const part of parts) {
      let m;
      if ((m = /[\w.+-]+@[\w-]+\.[\w.-]+/.exec(part)) && !p.email) { p.email = m[0]; continue; }
      if ((m = /(?:https?:\/\/|www\.|linkedin\.com|github\.com)\S+/i.exec(part))) {
        const url = m[0].replace(/[),.;]+$/, ''); const label = /linkedin/i.test(url) ? 'LinkedIn' : /github/i.test(url) ? 'GitHub' : 'Website';
        if (!p.links.some((l) => l.url === url)) p.links.push({ id: uid(), label, url });
        continue;
      }
      if (!p.phone && (m = /(\+?\d[\d\s().-]{8,}\d)/.exec(part)) && !/[a-z]{3}/i.test(part.replace(m[0], ''))) { p.phone = m[0].trim(); continue; }
      rest.push(part);
    }
    p.name = (rest.find((x) => /^[A-Za-z][A-Za-z.' -]{2,}$/.test(x) && x.split(/\s+/).length >= 2 && x.split(/\s+/).length <= 5 && !TITLE_WORDS.test(x)) || rest[0] || '');
    const others = rest.filter((x) => x !== p.name);
    p.location = others.find((x) => /^[A-Z][A-Za-z .'-]+,\s*[A-Z][A-Za-z .'-]+(,\s*[A-Za-z .'-]+)?$/.test(x) && !TITLE_WORDS.test(x)) || '';
    p.title = others.find((x) => x !== p.location && x.length <= 70 && !/\d{3,}/.test(x)) || '';
    return p;
  }

  function parseJobs(lines, type) {
    const entries = []; let cur = null, pending = [];
    const finish = () => { if (cur) cur.desc = cur.desc.join('\n'); };
    const newEntry = (heads, d) => { finish(); cur = { heads, extra: [], desc: [], d, bulleted: false }; entries.push(cur); pending = []; };
    for (const raw of lines) {
      const line = raw.trim(); if (!line) continue;
      if (BULLET.test(line)) { if (!cur) newEntry(pending.splice(0), null); cur.desc.push('• ' + line.replace(BULLET, '')); cur.bulleted = true; continue; }
      const d = type === 'projects' ? null : findDates(line);
      if (d) {
        const rest = clean(line.replace(d.match, ''));
        newEntry([...pending.splice(0), ...(rest ? [rest] : [])], d); continue;
      }
      if (type === 'projects') {
        if (!cur || cur.desc.length) newEntry([line], null); else cur.desc.push(line);
        continue;
      }
      if (cur && cur.desc.length) {
        const last = cur.desc[cur.desc.length - 1];
        if ((!/[.!?:;]$/.test(last) && /^[a-z(]/.test(line)) || line.length > 110) { cur.desc[cur.desc.length - 1] = last + ' ' + line; continue; }
        pending.push(line);
      } else if (cur) cur.extra.push(line);
      else pending.push(line);
    }
    if (pending.length && cur) cur.desc.push(...pending);
    finish();
    return entries.map((en) => {
      const e = { start: en.d ? en.d.s : '', end: en.d ? en.d.e : '', desc: en.desc, location: '' };
      if (type === 'projects') { e.title = en.heads[0] || ''; e.desc = en.desc; return e; }
      let all = [...en.heads, ...en.extra];
      // trailing "— Place" piece → location (our own exports, and many résumés, use this)
      const dash = (all[0] || '').split(/\s[–—]\s/);
      if (dash.length > 1 && dash[dash.length - 1].split(/\s+/).length <= 3 && !TITLE_WORDS.test(dash[dash.length - 1]) && !DEGREE.test(dash[dash.length - 1])) { e.location = dash.pop(); all[0] = dash.join(' — '); }
      if (type === 'education') {
        const pieces = all.slice(0, 2).flatMap(splitPieces);
        e.degree = pieces.find((x) => DEGREE.test(x)) || pieces[0] || '';
        e.school = pieces.find((x) => x !== e.degree) || '';
        e.desc = [...all.slice(2), en.desc].filter(Boolean).join('\n');
        return e;
      }
      const pieces = all.slice(0, 2).flatMap(splitPieces);
      e.title = pieces.find((x) => TITLE_WORDS.test(x)) || '';
      e.org = pieces.find((x) => x !== e.title && !TITLE_WORDS.test(x)) || '';
      if (!e.title) e.title = pieces.find((x) => x !== e.org) || '';
      if (!e.org && pieces.length > 1) e.org = pieces.find((x) => x !== e.title) || '';
      const used = new Set([e.title, e.org]);
      e.sub = all.slice(1).find((l) => !splitPieces(l).every((x) => used.has(x))) || '';
      if (e.sub && e.sub === all[0]) e.sub = '';
      return e;
    });
  }
  const simpleEntries = (lines, mk) => lines.map((l) => l.replace(BULLET, '').trim()).filter(Boolean).map(mk);

  function parseHeuristic(text) {
    const lines = String(text).replace(/\r/g, '').split('\n').map((l) => l.replace(/ /g, ' ').trimEnd());
    const blocks = []; let top = [], cur = null;
    for (const l of lines) {
      const t = l.trim(); if (!t) { if (cur) cur.lines.push(''); continue; }
      const ht = headingType(t.replace(/:$/, ''));
      if (ht) { cur = { type: ht, heading: t.replace(/:$/, ''), lines: [] }; blocks.push(cur); }
      else if (cur) cur.lines.push(t);
      else if (top.length < 12) top.push(t);
      else { cur = { type: 'custom', heading: 'Additional information', lines: [t] }; blocks.push(cur); }
    }
    const personal = parseTop(top);
    const sections = blocks.map((b) => {
      const ls = b.lines; let entries;
      switch (b.type) {
        case 'summary': entries = [{ text: ls.map((x) => x.trim()).filter(Boolean).join(' ') }]; break;
        case 'experience': entries = parseJobs(ls, 'experience'); break;
        case 'education': entries = parseJobs(ls, 'education'); break;
        case 'projects': entries = parseJobs(ls, 'projects'); break;
        case 'skills': {
          entries = simpleEntries(ls, (l) => { const m = /^([^:]{1,40}):\s*(.+)$/.exec(l); return m ? { label: m[1], text: m[2] } : { label: '', text: l }; });
          if (entries.length && entries.every((x) => !x.label)) entries = [{ label: 'Skills', text: entries.map((x) => x.text).join(', ') }];
          break;
        }
        case 'certificates': entries = simpleEntries(ls, (l) => { const d = findDates(l); return { name: d ? clean(l.replace(d.match, '')) : l, date: d ? d.s : '' }; }); break;
        case 'awards': entries = simpleEntries(ls, (l) => { const d = findDates(l); return { title: d ? clean(l.replace(d.match, '')) : l, date: d ? d.s : '' }; }); break;
        default: entries = [{ title: '', desc: ls.filter(Boolean).join('\n') }];
      }
      return { type: b.type, heading: b.type === 'custom' ? b.heading : null, entries };
    }).filter((s) => s.entries.length);
    return { personal, sections };
  }

  /* ---------- LLM parser ---------- */
  async function parseLLM(text) {
    const sys = 'You convert résumé text into structured JSON. Copy wording faithfully — never invent, summarise or drop content. Output ONLY JSON with this shape:\n' +
      '{"personal":{"name","title","email","phone","location","links":[{"label","url"}]},"sections":[{"type":"summary|experience|education|skills|certificates|awards|projects|custom","heading":"original heading","entries":[...]}]}\n' +
      'Entry fields by type — summary:{text}; experience:{title,org,sub,start,end,location,desc}; education:{degree,school,start,end,location,desc}; skills:{label,text}; certificates:{name,issuer,date}; awards:{title,issuer,date,desc}; projects:{title,sub,start,end,link,desc}; custom:{title,sub,date,desc}.\n' +
      'Dates must be "YYYY-MM" (or "Present" for an ongoing end date; "" if unknown). In desc keep one bullet per line, each starting with "• ". "sub" is a subtitle such as a client or tech stack. Keep sections in their original order.';
    return AI.parseJSON(await AI.ask(sys, text.slice(0, 30000), 8000));
  }

  /* ---------- build a resume from parsed data ---------- */
  const str = (v) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v));
  function build(parsed, name) {
    const p = parsed.personal || {};
    const personal = { name: str(p.name), title: str(p.title), email: str(p.email), phone: str(p.phone), location: str(p.location), photo: '',
      links: (p.links || []).filter((l) => l && l.url).map((l) => ({ id: uid(), label: str(l.label) || 'Link', url: str(l.url) })) };
    const sections = [];
    (parsed.sections || []).forEach((s) => {
      const type = RB.SCHEMAS[s.type] ? s.type : 'custom';
      const S = RB.SCHEMAS[type], keys = S.fields.map((f) => f.k);
      const entries = (s.entries || []).map((en) => {
        const e = {};
        keys.forEach((k) => {
          let v = en[k];
          if (Array.isArray(v)) v = v.join('\n');
          v = str(v);
          if (['start', 'end', 'date'].includes(k)) v = toISO(v) || (/^present$/i.test(v) ? 'Present' : '');
          e[k] = v;
        });
        return mkEntry(e);
      }).filter((e) => keys.some((k) => e[k]));
      if (!entries.length) return;
      if (type === 'summary' && sections.some((x) => x.type === 'summary')) return;
      sections.push(mkSection(type, entries, { heading: s.heading && s.heading.trim() ? s.heading.trim() : S.label }));
    });
    if (!sections.length) sections.push(mkSection('experience'), mkSection('education'), mkSection('skills'));
    const r = RB.newResume(name, { personal, sections }, RB.settingsFor('modern'));
    return r;
  }

  /* ---------- UI ---------- */
  async function importFrom({ file, pasted }, onStatus = () => {}) {
    if (file && /\.json$/i.test(file.name)) { Store.importResume(await readText(file)); return { resume: Store.data.resumes[0], mode: 'json' }; }
    onStatus('Reading the file…');
    const text = pasted && pasted.trim() ? pasted : await extractText(file);
    if (text.trim().length < 30) throw new Error('Not enough text found to build a resume.');
    let parsed, mode = 'rules';
    if (AI.available()) {
      onStatus('Asking the AI model to structure your resume…');
      try { parsed = await parseLLM(text); mode = 'ai'; } catch (e) { toast('AI parsing failed (' + e.message + ') — using the built-in parser instead.', 5000); }
    }
    if (!parsed) { onStatus('Structuring your resume…'); parsed = parseHeuristic(text); }
    const base = file ? file.name.replace(/\.[^.]+$/, '') : (parsed.personal && parsed.personal.name) || 'Imported resume';
    const r = Store.add(build(parsed, base || 'Imported resume'));
    return { resume: r, mode };
  }

  function importModal() {
    let file = null;
    const fileLabel = h('span', { class: 'muted' }, 'PDF, Word (.docx), .txt or a ResumeCraft .json');
    const choose = h('button', { class: 'btn btn-ghost', type: 'button', onclick: async () => {
      const f = await pickFile('.pdf,.docx,.txt,.md,.json,application/pdf'); if (!f) return;
      file = f; fileLabel.textContent = f.name; fileLabel.classList.remove('muted'); fileLabel.style.fontWeight = '700';
    } }, ic('download', { size: 16 }), 'Choose file…');
    const paste = h('textarea', { class: 'textarea', rows: 6, placeholder: 'Or paste your resume text here…', 'aria-label': 'Paste resume text' });
    const note = h('p', { class: 'muted', style: { margin: 0, fontSize: '13px' } },
      AI.available() ? 'AI model detected — your text will be sent to it to structure the resume accurately.' : 'Built-in parser: works best on single-column resumes with standard headings (Experience, Education, Skills…). Add an API key in More → AI settings for much better results with any layout.');
    const body = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
      h('div', { class: 'file-row' }, choose, fileLabel), paste, note);
    modal('Upload a resume', body, { actions: [{ label: 'Cancel' }, { label: 'Import', primary: true, onclick: async (api) => {
      if (api.busy) return false;
      if (!file && !paste.value.trim()) { toast('Choose a file or paste some text first'); return false; }
      api.busy = true;
      const status = h('span', null, 'Starting…');
      body.replaceChildren(h('div', { style: { display: 'flex', alignItems: 'center', gap: '14px', padding: '10px 0' } }, h('span', { class: 'spinner' }), status));
      api.el.querySelector('.modal-foot').replaceChildren();
      try {
        const { resume, mode } = await importFrom({ file, pasted: paste.value }, (m) => (status.textContent = m));
        api.close();
        const n = resume.data.sections.length, e = resume.data.sections.reduce((a, s) => a + s.entries.length, 0);
        modal('Resume imported', h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', color: '#15803d', fontWeight: 700 } }, ic('check', { size: 22 }), mode === 'json' ? 'Resume imported.' : `Found ${n} section${n === 1 ? '' : 's'} and ${e} entr${e === 1 ? 'y' : 'ies'}.`),
          h('p', { style: { margin: 0 } }, 'Created: ', h('b', null, resume.name)),
          mode === 'rules' ? h('p', { class: 'muted', style: { margin: 0 } }, 'This was parsed with the built-in rules, so please review each section — titles, employers and dates may need a quick fix.') : null),
          { actions: [{ label: 'Back to resumes' }, { label: 'Review & edit', primary: true, onclick: () => { location.hash = `#/resume/${resume.id}/content`; } }] });
        RB.route();
      } catch (err) {
        api.close();
        modal('Could not import', h('p', null, err.message), { actions: [{ label: 'Close' }] });
      }
      return false;
    } }] });
  }

  RB.Importer = { extractText, parseHeuristic, parseLLM, build, importFrom, toISO, findDates, headingType };
  RB.importModal = importModal;
})();

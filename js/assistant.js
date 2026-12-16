/* ResumeCraft — chat assistant.
   You type something casual ("I won a hackathon on GenAI"); the assistant works out WHICH section it belongs to,
   writes it up properly, and inserts it. Every message becomes ONE undoable change.
   Brain: Anthropic model when an API key is set, otherwise a rule-based interpreter (same action format). */
(function () {
  const RB = window.RB;
  const { h, ic, AI, SCHEMAS, mkEntry, mkSection, Store } = RB;

  /* ================= text helpers ================= */
  const DICT = {};
  AI.SKILL_BANK.forEach((k) => { if (k.toLowerCase() !== 'go') DICT[k.toLowerCase()] = k; });
  Object.assign(DICT, { genai: 'GenAI', ai: 'AI', ml: 'ML', 'ai/ml': 'AI/ML', aws: 'AWS', gcp: 'GCP', iit: 'IIT', nit: 'NIT', iiit: 'IIIT', mlops: 'MLOps', devops: 'DevOps', llms: 'LLMs', rag: 'RAG', api: 'API', apis: 'APIs',
    ui: 'UI', ux: 'UX', etl: 'ETL', nlp: 'NLP', sql: 'SQL', ctf: 'CTF', js: 'JS', 'ci/cd': 'CI/CD', openai: 'OpenAI', chatgpt: 'ChatGPT', gpt: 'GPT', langchain: 'LangChain', pyspark: 'PySpark', mongodb: 'MongoDB',
    postgresql: 'PostgreSQL', mysql: 'MySQL', github: 'GitHub', javascript: 'JavaScript', typescript: 'TypeScript', nodejs: 'Node.js', 'node.js': 'Node.js', 'power bi': 'Power BI', ec2: 'EC2', ibm: 'IBM', sap: 'SAP',
    'machine learning': 'Machine Learning', 'deep learning': 'Deep Learning', 'data science': 'Data Science', epam: 'EPAM', 'react.js': 'React.js', ios: 'iOS', 'c#': 'C#', dbt: 'DBT', mtech: 'M.Tech', btech: 'B.Tech', 'm.tech': 'M.Tech', 'b.tech': 'B.Tech', msc: 'M.Sc', bsc: 'B.Sc', mba: 'MBA', iisc: 'IISc', bca: 'BCA', mca: 'MCA', phd: 'PhD' });
  const STOP = new Set(['a', 'an', 'the', 'of', 'on', 'in', 'for', 'and', 'at', 'with', 'to', 'by', 'from', 'as', 'or']);
  function tcase(s) {
    return String(s || '').trim().split(/\s+/).map((w, i) => {
      const lw = w.toLowerCase().replace(/[.,;:]+$/, ''), tail = w.slice(lw.length);
      if (DICT[lw]) return DICT[lw] + tail;
      if (i > 0 && STOP.has(lw)) return lw + tail;
      return w === w.toLowerCase() ? w.charAt(0).toUpperCase() + w.slice(1) : w;
    }).join(' ');
  }
  const fixTech = (s) => String(s).replace(/[A-Za-z][A-Za-z0-9.+#/]*/g, (w) => (DICT[w.toLowerCase()] && w === w.toLowerCase() ? DICT[w.toLowerCase()] : w));
  const sentence = (s) => { s = fixTech(s.trim()); s = s.charAt(0).toUpperCase() + s.slice(1); return /[.!?]$/.test(s) ? s : s + '.'; };
  const MON = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
  function extractDate(t) {
    const re = new RegExp(`\\b(?:in|during|since|back in|of|on|around)?\\s*(?:(${MON})\\.?\\s+)?((?:19|20)\\d{2})\\b`, 'i');
    const m = re.exec(t);
    if (!m) return { date: '', rest: t };
    const date = m[1] ? RB.Importer.toISO(`${m[1]} ${m[2]}`) : m[2];   // year-only stays a plain year (no invented month)
    return { date, rest: t.replace(m[0], ' ').replace(/\s+/g, ' ').trim() };
  }
  const clean = (s) => String(s || '').replace(/\s+/g, ' ').replace(/^[\s,.-]+|[\s,.-]+$/g, '').trim();
  const lead = /^(?:(?:please\s+)?(?:add|note|also|and|so|btw|fyi|update|put|include)\b[:,]?\s+)?(?:(?:that\s+)?i(?:'ve|\s+have|\s+had|\s+also|\s+just|\s+recently|\s+am|'m)?\s+)*/i;
  const strip = (s) => clean(s.replace(lead, '').replace(/[.!]+$/, ''));

  /* ================= offline interpreter ================= */
  const KW = /\b(hackathon|competition|contest|challenge|datathon|codeathon|olympiad|ctf|award|prize|recognition|employee of the (?:month|year)|star performer)\b/i;
  const NOT_EVENT_WORD = new Set(['won', 'win', 'winner', 'secured', 'bagged', 'clinched', 'first', 'second', 'third', '1st', '2nd', '3rd', 'place', 'prize', 'position', 'received', 'got', 'awarded', 'the', 'a', 'an', 'in', 'at', 'of', 'for', 'and', 'my', 'our', 'team', 'with', 'i', 'have', 'has', 'been', 'participated', 'ranked', 'rank', 'top', 'finalist', 'runner-up', 'runnerup', 'level']);

  function award(t, raw) {
    const { date, rest } = extractDate(t); t = rest;
    let place = '';
    if (/\b(first|1st)\b/i.test(t)) place = '1st Place';
    else if (/\b(second|2nd)\b/i.test(t)) place = '2nd Place';
    else if (/\b(third|3rd)\b/i.test(t)) place = '3rd Place';
    else if (/runner[- ]?up/i.test(t)) place = 'Runner-up';
    else if (/\btop\s*(\d+)/i.test(t)) place = 'Top ' + /\btop\s*(\d+)/i.exec(t)[1];
    else if (/\bfinalist\b/i.test(t)) place = 'Finalist';
    else if (/\b(won|win|winner|winning|secured|bagged|clinched)\b/i.test(t)) place = 'Winner';
    else if (/\bparticipat/i.test(t)) place = 'Participant';
    const km = KW.exec(t);
    const words = t.slice(0, km.index).trim().split(/\s+/).filter(Boolean);
    const pre = []; for (let i = words.length - 1; i >= 0 && pre.length < 3; i--) { if (NOT_EVENT_WORD.has(words[i].toLowerCase())) break; pre.unshift(words[i]); }
    const after = t.slice(km.index + km[0].length);
    const topic = (/\b(?:on|about|around|themed|related to|based on)\s+(.+?)(?=\s+(?:at|by|in|where|with|organi[sz]ed|conducted|hosted)\b|[,.]|$)/i.exec(after) || [])[1] || '';
    const issuer = (/\b(?:organi[sz]ed by|conducted by|hosted by|by|at)\s+(.+?)(?=\s+(?:on|for|in|where|with)\b|[,.]|$)/i.exec(after) || [])[1] || '';
    const kwTitle = /^(award|prize)$/i.test(km[0]) && pre.length === 0 ? '' : tcase([...pre, km[0]].join(' '));
    let event = kwTitle ? clean(`${tcase(topic)} ${kwTitle}`) : tcase(clean(raw.replace(/^(?:won|received|got|awarded)\s+(?:the\s+|an?\s+)?/i, '')));
    if (!event) event = tcase(km[0]);
    const title = place && kwTitle ? `${place}, ${event}` : event;
    const missing = [!issuer && 'who organised it', !date && 'the year'].filter(Boolean);
    return { actions: [{ op: 'add_entry', section: 'awards', fields: { title, issuer: tcase(issuer), date } }],
      reply: `Congratulations! 🎉 I added “${title}” to your Awards.` + (missing.length ? ` If you tell me ${missing.join(' and ')}, I'll add that too.` : '') };
  }

  function certification(t) {
    const { date, rest } = extractDate(t); t = rest;
    const issuer = (/\bfrom\s+(.+?)(?=\s+(?:in|on)\b|[,.]|$)/i.exec(t) || [])[1] || '';
    t = t.replace(/\bfrom\s+.+$/i, '');
    let name;
    const cm = /\bcertified\s+(?:in|as|on)\s+(.+)$/i.exec(t);
    if (cm) name = tcase(clean(cm[1])) + ' Certification';
    else {
      name = clean(t.replace(/^(?:(?:got|am|became|earned|obtained|cleared|passed|completed|finished|received|achieved|have|been|now|the|my|an?)\s+)+/i, ''));
      name = tcase(name);
      if (!/certif|associate|professional|practitioner|specialty|fundamentals|expert|foundation|exam/i.test(name)) name += ' Certification';
    }
    return { actions: [{ op: 'add_entry', section: 'certificates', fields: { name, issuer: tcase(issuer), date } }],
      reply: `Added “${name}” to Certificates.` + (date ? '' : ' What year did you get it?') };
  }

  function skills(t) {
    const m = /\b(?:know|learned|learnt|picked up|skilled in|proficient in|experience (?:with|in)|familiar with|working knowledge of|worked with|using|use|expertise in|good at|comfortable with)\s+(.+)$/i.exec(t);
    if (!m) return null;
    const items = m[1].split(/\s*(?:,|\band\b|&|\bas well as\b)\s*/i).map((x) => clean(x.replace(/^(?:also|a bit of|basic|some|strong|good)\s+/i, ''))).filter(Boolean);
    if (!items.length || items.length > 12 || items.some((x) => x.split(/\s+/).length > 4)) return null;
    const list = items.map((x) => DICT[x.toLowerCase()] || tcase(x));
    return { actions: [{ op: 'add_skills', group: 'Others', skills: list }], reply: `Added ${list.join(', ')} to your Skills.` };
  }

  function job(t) {
    const { date, rest } = extractDate(t); t = rest;
    const promoted = /\bpromoted\s+to\b/i.test(t);
    const title = (promoted ? /\bpromoted\s+to\s+(?:an?\s+|the\s+)?(.+?)(?=\s+(?:at|in|with|from|since|for)\b|[,.]|$)/i : /\bas\s+(?:an?\s+|the\s+)?(.+?)(?=\s+(?:at|in|with|from|since|for)\b|[,.]|$)/i).exec(t);
    const org = /\b(?:joined|at|with|for)\s+(?!as\b)(?:the\s+)?(.+?)(?=\s+(?:as|in|from|since|where|on)\b|[,.]|$)/i.exec(t.replace(/^\s*(?:got\s+)?promoted\s+to\s+.+?(?=\s+at\b)/i, ''));
    if (!title && !org) return null;
    const f = { title: tcase((title || [])[1] || ''), org: tcase((org || [])[1] || ''), start: date, end: /\buntil|till|left|quit|resigned\b/i.test(t) ? '' : 'Present' };
    return { actions: [{ op: 'add_entry', section: 'experience', fields: f }],
      reply: `Added ${[f.title, f.org].filter(Boolean).join(' at ')} to your Experience.` + (f.start ? '' : ' When did you start?') + ' Tell me what you did there and I\'ll add bullet points.' };
  }

  function education(t) {
    const { date, rest } = extractDate(t); t = rest;
    const degree = /\b(b\.?\s?tech|m\.?\s?tech|b\.?\s?e\b\.?|b\.?\s?sc|m\.?\s?sc|bca|mca|mba|bachelor(?:'s)?(?:\s+of\s+[\w\s]+?)?|master(?:'s)?(?:\s+of\s+[\w\s]+?)?|ph\.?d|diploma(?:\s+in\s+[\w\s]+?)?)(?=\s+(?:from|at|in)\b|[,.]|$)/i.exec(t);
    if (!degree) return null;
    const school = (/\b(?:from|at)\s+(.+?)(?=\s+(?:in|on)\b|[,.]|$)/i.exec(t) || [])[1] || '';
    const field = /\b(?:in)\s+([\w\s&]+?)(?=\s+(?:from|at)\b|[,.]|$)/i.exec(t.slice(degree.index + degree[0].length));
    const deg = tcase(clean(degree[0] + (field && !/\bin\b/i.test(degree[0]) ? ' in ' + field[1] : '')));
    return { actions: [{ op: 'add_entry', section: 'education', fields: { degree: deg, school: tcase(school), end: date } }],
      reply: `Added “${deg}” to Education.` + (school ? '' : ' Which institution was it?') };
  }

  const ACH = /^(reduced|improved|increased|decreased|saved|cut|optimi[sz]ed|automated|migrated|led|managed|mentored|delivered|built|developed|designed|implemented|created|launched|deployed|scaled|streamlined|resolved|achieved|boosted|enhanced|introduced|set up|worked on|handled|owned|reviewed|wrote|trained|architected|refactored|integrated|shipped|cleaned|analy[sz]ed)\b/i;
  const PROJ = /\b(project|side project|personal project|open[- ]?source|chrome (?:plugin|extension)|chatbot|app|website|bot|tool|plugin)\b/i;

  function project(t) {
    const m = /\b(?:built|developed|created|made|designed|launched|working on)\s+(?:an?\s+|the\s+|my\s+)?(.+?)(?=\s+(?:using|with|that|which|to|for|in|on)\b|[,.]|$)/i.exec(t);
    const title = tcase(clean((m ? m[1] : t).replace(/\b(?:side|personal)\s+project\b/i, '').replace(/^(?:project|app)\s+/i, ''))) || 'New project';
    return { actions: [{ op: 'add_entry', section: 'projects', fields: { title, desc: '• ' + sentence(t) } }],
      reply: `Added “${title}” to Projects. Want to include the tech stack or a link?` };
  }

  function achievement(t, r) {
    const exp = r.data.sections.filter((s) => s.type === 'experience').flatMap((s) => s.entries.filter((e) => !e.hidden).map((e) => ({ s, e })));
    if (!exp.length) return null;
    const low = t.toLowerCase();
    const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const key = (e) => (e.org || '').toLowerCase().split(/\s+/)[0];
    const hit = exp.find(({ e }) => e.org && e.org.length >= 3 && low.includes(e.org.toLowerCase())) || exp.find(({ e }) => key(e).length >= 4 && low.includes(key(e))) || exp[0];
    const label = [hit.e.org, hit.e.title].filter(Boolean).join(', ');
    let body = t;
    if (hit.e.org) {
      const full = esc(hit.e.org).replace(/\s+/g, '\\s+'), k = esc(key(hit.e));
      body = body.replace(new RegExp('\\b(?:at|for|in)\\s+(?:' + full + ')', 'i'), '').replace(new RegExp('\\b(?:at|for|in)\\s+' + k + '\\b', 'i'), '');
    }
    return { actions: [{ op: 'append_bullet', section: hit.s.id, entry: hit.e.id, text: sentence(clean(body)) }],
      reply: `Added that as a bullet under ${label || 'your latest role'}. If it belongs to a different job, tell me which one.` };
  }

  function interpretSentence(raw, r) {
    const t = strip(raw);
    if (!t) return null;
    let m;
    if ((m = /^(?:summary|about me|profile)\s*[:\-]\s*(.+)$/i.exec(t))) return { actions: [{ op: 'set_summary', text: sentence(m[1]) }], reply: 'Updated your summary.' };
    if ((m = /\bmy\s+(email|e-mail|phone|mobile|number|contact number|location|city|name|job title|title|designation)(?:\s+(?:address|id))?\s+(?:is|:|=)\s*(.+)$/i.exec(t))) {
      const key = { email: 'email', 'e-mail': 'email', phone: 'phone', mobile: 'phone', number: 'phone', 'contact number': 'phone', location: 'location', city: 'location', name: 'name', 'job title': 'title', title: 'title', designation: 'title' }[m[1].toLowerCase()];
      return { actions: [{ op: 'set_personal', fields: { [key]: key === 'email' || key === 'phone' ? clean(m[2]) : tcase(clean(m[2])) } }], reply: `Updated your ${m[1].toLowerCase()}.` };
    }
    if (KW.test(t) && !/\b(?:built|developed|created)\b.*\b(?:for|during)\b.*hackathon$/i.test(t) && (/\b(won|win|winner|secured|bagged|clinched|award|prize|runner|place|finalist|rank|top \d|participat|received|got)\b/i.test(t))) return award(t, t);
    if (/\b(certified|certification|certificate|cleared|passed)\b/i.test(t) && !/\bprefer|looking for\b/i.test(t)) return certification(t);
    if (/\b(?:graduated|pursuing|studied|doing|completed|finished|did|got)\b.*\b(?:b\.?\s?tech|m\.?\s?tech|bachelor|master|mba|msc|bsc|bca|mca|ph\.?d|diploma|b\.?e\b)/i.test(t)) { const e = education(t); if (e) return e; }
    if (/\b(?:joined|started(?:\s+working)?\s+(?:at|with)|working\s+(?:at|for)|currently\s+(?:at|with|working)|promoted\s+to|moved\s+to|switched\s+to)\b/i.test(t)) { const j = job(t); if (j) return j; }
    if (PROJ.test(t) && /\b(built|developed|created|made|designed|launched|working on)\b/i.test(t) && !/\bat\s+\w+\s+(?:i|we)\b/i.test(t)) return project(t);
    if (ACH.test(t)) { const a = achievement(t, r); if (a) return a; }
    const s = skills(t); if (s) return s;
    if (/\b(built|developed|created|designed|implemented|reduced|improved|increased|led|managed|automated|migrated)\b/i.test(t)) { const a = achievement(t, r); if (a) return a; }
    return null;
  }

  function offline(text, r) {
    const parts = String(text).split(/(?<=[.!?])\s+|\n+|;\s+/).map((x) => x.trim()).filter(Boolean);
    const actions = [], replies = [];
    for (const p of parts) { const res = interpretSentence(p, r); if (res) { actions.push(...res.actions); replies.push(res.reply); } else replies.push(`I wasn't sure where “${p.length > 60 ? p.slice(0, 57) + '…' : p}” belongs.`); }
    if (!actions.length) return { actions: [], reply: replies.join(' ') + ' Try something like “I won a hackathon on GenAI”, “I know Kafka and Airflow”, “I got AWS Solutions Architect certified in 2024”, or “I reduced pipeline runtime by 40%”. (For free-form requests, add an API key in More → AI settings.)' };
    return { actions, reply: replies.join(' ') };
  }

  /* ================= applying actions ================= */
  const findSection = (r, ref) => {
    if (!ref) return null;
    const k = String(ref).toLowerCase();
    return r.data.sections.find((s) => s.id === ref) || r.data.sections.find((s) => s.type === k) || r.data.sections.find((s) => s.heading.toLowerCase() === k) || null;
  };
  function ensureSection(r, ref, heading) {
    let s = findSection(r, ref);
    if (s) return s;
    const type = SCHEMAS[String(ref).toLowerCase()] ? String(ref).toLowerCase() : 'custom';
    s = mkSection(type, [], { heading: heading || (type === 'custom' ? tcase(String(ref)) : SCHEMAS[type].label), col: 'main' });
    if (type === 'summary') r.data.sections.unshift(s); else r.data.sections.push(s);
    return s;
  }
  function cleanFields(type, f) {
    const S = SCHEMAS[type] || SCHEMAS.custom, out = {};
    S.fields.forEach((fd) => {
      let v = f && f[fd.k];
      if (Array.isArray(v)) v = v.join('\n');
      if (v == null || v === '') return;
      v = String(v).trim();
      if (fd.t === 'month') v = /^present$/i.test(v) ? 'Present' : /^\d{4}$/.test(v) ? v : RB.Importer.toISO(v);
      if (v) out[fd.k] = v;
    });
    return out;
  }
  const bullet = (t) => '• ' + String(t).replace(/^\s*[•\-*]\s*/, '').trim();
  const isBlank = (e) => Object.entries(e).every(([k, v]) => ['id', 'hidden'].includes(k) || !v);

  function applyOne(r, a) {
    switch (a.op) {
      case 'add_entry': {
        const sec = ensureSection(r, a.section, a.new_section_heading);
        if (sec.type === 'summary') { sec.entries = [mkEntry({ text: String((a.fields || {}).text || '') })]; return `Updated ${sec.heading}`; }
        const fields = cleanFields(sec.type, a.fields);
        if (!Object.keys(fields).length) return null;
        const label = SCHEMAS[sec.type].label_of(mkEntry(fields));
        if (sec.entries.some((e) => SCHEMAS[sec.type].label_of(e).trim().toLowerCase() === label.trim().toLowerCase() && label)) return `Already in ${sec.heading}: “${label}”`;
        const blank = sec.entries.length === 1 && isBlank(sec.entries[0]) ? sec.entries[0] : null;
        if (blank) Object.assign(blank, fields);
        else if (['experience', 'education'].includes(sec.type)) sec.entries.unshift(mkEntry(fields)); else sec.entries.push(mkEntry(fields));
        sec.hidden = false; r._touched = sec.id;
        return `Added to ${sec.heading}: “${label}”`;
      }
      case 'update_entry': {
        const sec = findSection(r, a.section), e = sec && sec.entries.find((x) => x.id === a.entry);
        if (!e) return null;
        Object.assign(e, cleanFields(sec.type, a.fields)); r._touched = sec.id;
        return `Updated ${sec.heading}: “${SCHEMAS[sec.type].label_of(e)}”`;
      }
      case 'append_bullet': {
        const sec = findSection(r, a.section), e = sec && sec.entries.find((x) => x.id === a.entry);
        if (!e || !a.text) return null;
        if ((e.desc || '').toLowerCase().includes(String(a.text).toLowerCase().slice(0, 40))) return `Already there: “${a.text}”`;
        e.desc = (e.desc ? e.desc.replace(/\s+$/, '') + '\n' : '') + bullet(a.text); r._touched = sec.id;
        return `Added a bullet under ${SCHEMAS[sec.type].label_of(e) || sec.heading}`;
      }
      case 'add_skills': {
        const list = (a.skills || []).map((x) => String(x).trim()).filter(Boolean);
        if (!list.length) return null;
        const sec = ensureSection(r, 'skills');
        const have = new Set(sec.entries.flatMap((e) => String(e.text || '').split(/,|\band\b/i).map((x) => x.trim().toLowerCase())));
        const fresh = list.filter((x) => !have.has(x.toLowerCase()));
        if (!fresh.length) return 'Those skills are already listed';
        const group = (a.group || 'Others').toLowerCase();
        const target = sec.entries.find((e) => (e.label || '').toLowerCase() === group);
        if (target) target.text = (target.text ? target.text.replace(/[,\s]+$/, '') + ', ' : '') + fresh.join(', ');
        else { const blank = sec.entries.length === 1 && isBlank(sec.entries[0]) ? sec.entries[0] : null; const fields = { label: a.group || 'Others', text: fresh.join(', ') }; if (blank) Object.assign(blank, fields); else sec.entries.push(mkEntry(fields)); }
        sec.hidden = false; r._touched = sec.id;
        return `Added skills: ${fresh.join(', ')}`;
      }
      case 'set_summary': {
        if (!a.text) return null;
        let sec = r.data.sections.find((s) => s.type === 'summary');
        if (!sec) sec = ensureSection(r, 'summary');
        if (!sec.entries.length) sec.entries.push(mkEntry());
        sec.entries[0].text = String(a.text).trim(); sec.entries[0].hidden = false; sec.hidden = false; r._touched = sec.id;
        return 'Updated your summary';
      }
      case 'set_personal': {
        const p = r.data.personal, done = [];
        ['name', 'title', 'email', 'phone', 'location'].forEach((k) => { const v = a.fields && a.fields[k]; if (v) { p[k] = String(v).trim(); done.push(k); } });
        return done.length ? `Updated personal details: ${done.join(', ')}` : null;
      }
      case 'remove_entry': {
        const sec = findSection(r, a.section), e = sec && sec.entries.find((x) => x.id === a.entry);
        if (!e) return null;
        const label = SCHEMAS[sec.type].label_of(e); sec.entries = sec.entries.filter((x) => x !== e);
        return `Removed from ${sec.heading}: “${label}”`;
      }
      default: return null;
    }
  }
  function apply(r, actions) {
    const done = [];
    (actions || []).forEach((a) => { try { const m = applyOne(r, a); if (m) done.push(m); } catch (e) { /* skip a bad action */ } });
    return done;
  }

  /* ================= LLM brain ================= */
  function digest(r) {
    return r.data.sections.map((s) => ({ id: s.id, type: s.type, heading: s.heading, entries: s.entries.map((e) => {
      const o = { id: e.id };
      SCHEMAS[s.type].fields.forEach((f) => { if (e[f.k]) o[f.k] = String(e[f.k]).slice(0, 140); });
      return o;
    }) }));
  }
  async function llm(text, r, history) {
    const sys = 'You are the editing assistant inside a résumé builder. The user tells you, casually, something about their career. Decide where it belongs and write it up in polished, résumé-ready wording, then return JSON edit actions.\n' +
      'Return ONLY JSON: {"reply":"one or two friendly sentences saying what you did (or a clarifying question)","actions":[...]}.\n' +
      'Actions:\n{"op":"add_entry","section":"<section id or type>","new_section_heading":"(only if a new custom section is needed)","fields":{...}}\n{"op":"update_entry","section":"<id>","entry":"<id>","fields":{...}}\n' +
      '{"op":"append_bullet","section":"<id>","entry":"<id>","text":"achievement phrased as a strong past-tense résumé bullet"}\n{"op":"add_skills","group":"<existing skill group label, or a new short one>","skills":["..."]}\n{"op":"set_summary","text":"..."}\n{"op":"set_personal","fields":{"name","title","email","phone","location"}}\n{"op":"remove_entry","section":"<id>","entry":"<id>"}\n' +
      'Fields by section type — experience:{title,org,sub,start,end,location,desc}; education:{degree,school,start,end,location,desc}; skills:{label,text}; certificates:{name,issuer,date}; awards:{title,issuer,date,desc}; projects:{title,sub,start,end,link,desc}; custom:{title,sub,date,desc}. Dates are "YYYY-MM" (end may be "Present").\n' +
      'Rules: never invent facts (employers, dates, numbers, results) — leave unknown fields out and ask for them in "reply". Fix capitalisation of technologies (GenAI, PySpark, AWS). Put achievements as bullets (start each desc line with "• ") on the most relevant existing job; if it is unclear which job, ask. Prefer existing sections; only create a section when none fits. Use the exact ids from the résumé. If the message is not about the résumé, return no actions and answer briefly.';
    const ctx = `CURRENT RESUME (JSON):\n${JSON.stringify({ personal: { name: r.data.personal.name, title: r.data.personal.title }, sections: digest(r) })}\n\nRECENT CHAT:\n${history.slice(-6).map((m) => `${m.role}: ${m.text}`).join('\n')}\n\nUSER MESSAGE:\n${text}`;
    const out = AI.parseJSON(await AI.ask(sys, ctx, 2000));
    return { reply: String(out.reply || 'Done.'), actions: Array.isArray(out.actions) ? out.actions : [] };
  }

  /* ================= chat tab ================= */
  const chats = {};
  RB.Assistant = { offline, apply, applyOne, tcase, llm };

  RB.views.tabs.assistant = function (ed) {
    const r = ed.r;
    const msgs = (chats[r.id] = chats[r.id] || []);
    const list = h('div', { class: 'chat-list', 'aria-live': 'polite' });
    const input = h('textarea', { class: 'textarea chat-input', rows: 2, placeholder: 'Tell me something to add… e.g. “I won a hackathon on GenAI”', 'aria-label': 'Message the assistant' });
    const sendBtn = h('button', { class: 'btn btn-primary', type: 'button', onclick: () => send(input.value) }, ic('sparkles', { size: 16 }), 'Send');
    let busy = false;

    function bubble(m) {
      if (m.role === 'user') return h('div', { class: 'msg user' }, h('div', { class: 'bub' }, m.text));
      const canUndo = m.applied && m.applied.length && !m.undone && ed.hist.i === m.hi;
      return h('div', { class: 'msg bot' }, h('div', { class: 'bub' }, m.text,
        m.applied && m.applied.length ? h('ul', { class: 'applied' }, m.applied.map((a) => h('li', null, ic('check', { size: 14 }), a))) : null,
        m.undone ? h('div', { class: 'muted', style: { fontSize: '12px', marginTop: '6px' } }, 'Undone.') : null,
        canUndo ? h('button', { class: 'chip-btn', style: { marginTop: '8px' }, onclick: () => { m.undone = true; ed.undo(); } }, ic('undo', { size: 13 }), 'Undo this') : null));
    }
    function draw() {
      list.replaceChildren(...msgs.map(bubble));
      if (busy) list.append(h('div', { class: 'msg bot' }, h('div', { class: 'bub' }, h('span', { class: 'spinner', style: { width: '14px', height: '14px', borderWidth: '2px', display: 'inline-block', verticalAlign: 'middle', marginRight: '8px' } }), 'Thinking…')));
      list.scrollTop = list.scrollHeight;
    }
    async function send(text) {
      text = (text || '').trim();
      if (!text || busy) return;
      input.value = ''; msgs.push({ role: 'user', text }); busy = true; sendBtn.disabled = true; draw();
      let res, note = '';
      try {
        if (AI.available()) res = await llm(text, ed.r, msgs.slice(0, -1));
      } catch (e) { note = ` (AI unavailable: ${e.message} — used the built-in assistant.)`; }
      if (!res) res = offline(text, ed.r);
      const applied = apply(ed.r, res.actions);
      const msg = { role: 'assistant', text: res.reply + note, applied };
      if (applied.length) {
        const touched = ed.r._touched; delete ed.r._touched;
        if (touched) ed._open = touched;
        ed.change('chat' + Date.now()); msg.hi = ed.hist.i;
      }
      msgs.push(msg); busy = false; sendBtn.disabled = false; draw(); input.focus();
    }
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input.value); } });

    if (!msgs.length) msgs.push({ role: 'assistant', text: `Hi! Tell me anything you want on your resume and I'll put it in the right place — wins, skills, certifications, new jobs, projects, results. You can type it casually.${AI.available() ? '' : ' (Running in offline mode — I understand common phrasings. Add an API key in More → AI settings for free-form requests.)'}` });
    const chips = ['I won a hackathon on GenAI', 'I know Kafka, Airflow and dbt', 'I got AWS Solutions Architect certified in 2024', 'Reduced pipeline runtime by 40% at EPAM'];
    draw();
    return h('div', { class: 'chat' },
      h('div', { class: 'card chat-card' },
        h('h2', null, 'Assistant'),
        list,
        h('div', { class: 'chat-chips' }, chips.map((c) => h('button', { class: 'chip-btn', type: 'button', onclick: () => { input.value = c; input.focus(); } }, c))),
        h('div', { class: 'chat-compose' }, input, sendBtn)));
  };
})();

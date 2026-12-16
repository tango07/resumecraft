/* ResumeCraft — AI helpers.
   Two modes: (1) LLM via the Anthropic Messages API if the user adds a key in More → AI settings,
   (2) deterministic offline heuristics so every tool still does something useful with no key. */
(function () {
  const RB = window.RB;
  const { Store, SCHEMAS, clone } = RB;

  /* ---------- LLM ---------- */
  async function ask(system, user, max = 4096) {
    const c = Store.data.ai;
    const res = await fetch(c.baseUrl.replace(/\/$/, '') + '/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': c.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model: c.model, max_tokens: max, system, messages: [{ role: 'user', content: user }] }),
    });
    if (!res.ok) {
      let msg = res.status + ' ' + res.statusText;
      try { msg = (await res.json()).error.message || msg; } catch (e) { /* ignore */ }
      throw new Error(msg);
    }
    const j = await res.json();
    return (j.content || []).map((b) => b.text || '').join('').trim();
  }
  function parseJSON(text) {
    const m = /[\[{][\s\S]*[\]}]/.exec(text);
    if (!m) throw new Error('The model did not return JSON');
    return JSON.parse(m[0]);
  }
  const available = () => !!(Store.data.ai && Store.data.ai.key);

  /* ---------- Field access ---------- */
  // rich: long-form text only. all: every translatable/proofreadable string.
  function textItems(r, scope = 'rich') {
    const items = [];
    const p = r.data.personal;
    if (scope === 'all') {
      items.push({ id: 'p|title', label: 'Professional title', text: p.title, set: (v) => (p.title = v) });
    }
    r.data.sections.forEach((sec) => {
      if (scope === 'all') items.push({ id: `h|${sec.id}`, label: 'Section heading', text: sec.heading, set: (v) => (sec.heading = v) });
      const S = SCHEMAS[sec.type];
      sec.entries.forEach((e) => {
        S.fields.forEach((f) => {
          if (f.t === 'month' || f.k === 'link') return;
          const rich = f.t === 'textarea';
          if (scope === 'rich' && !rich) return;
          if (scope === 'all' && ['location'].includes(f.k) && false) return;
          if (!e[f.k] || !String(e[f.k]).trim()) return;
          items.push({ id: `e|${sec.id}|${e.id}|${f.k}`, label: `${sec.heading} › ${S.label_of(e).slice(0, 40) || 'Entry'}`, text: e[f.k], set: (v) => (e[f.k] = v) });
        });
      });
    });
    return items;
  }

  /* ---------- Offline proofreading ---------- */
  const MISSPELL = { teh: 'the', recieve: 'receive', recieved: 'received', seperate: 'separate', definately: 'definitely', occured: 'occurred', occurence: 'occurrence',
    accomodate: 'accommodate', acheive: 'achieve', acheived: 'achieved', adress: 'address', begining: 'beginning', beleive: 'believe', calender: 'calendar', collegue: 'colleague',
    comming: 'coming', commited: 'committed', completly: 'completely', enviroment: 'environment', enviornment: 'environment', existance: 'existence', goverment: 'government',
    immediatly: 'immediately', independant: 'independent', knowlege: 'knowledge', liason: 'liaison', maintainance: 'maintenance', managment: 'management', neccessary: 'necessary',
    necessary: 'necessary', noticable: 'noticeable', occassion: 'occasion', persistant: 'persistent', posession: 'possession', priviledge: 'privilege', proffesional: 'professional',
    publically: 'publicly', realy: 'really', refered: 'referred', relevent: 'relevant', responsability: 'responsibility', sucessful: 'successful', succesful: 'successful',
    tommorow: 'tomorrow', untill: 'until', wich: 'which', wierd: 'weird', writting: 'writing', developement: 'development', performence: 'performance', experiance: 'experience',
    langauge: 'language', databse: 'database', algorithim: 'algorithm', implmented: 'implemented', impelemented: 'implemented', aplication: 'application', applicaton: 'application',
    devlopment: 'development', infrastucture: 'infrastructure', deployement: 'deployment', intergration: 'integration', integeration: 'integration', manger: 'manager', leadign: 'leading' };
  const NO_DEDUP = new Set(['had', 'that', 'is', 'very']);

  function fixText(text) {
    let t = String(text);
    t = t.replace(/\b([A-Za-z']+)\b/g, (w) => {
      const fix = MISSPELL[w.toLowerCase()];
      if (!fix) return w;
      return w[0] === w[0].toUpperCase() && w.slice(1) === w.slice(1).toLowerCase() ? fix[0].toUpperCase() + fix.slice(1) : fix;
    });
    t = t.replace(/[ \t]{2,}/g, ' ');
    t = t.replace(/[ \t]+([,;:!?])/g, '$1').replace(/[ \t]+\.(?=\s|$)/g, '.');
    t = t.replace(/,(?=[A-Za-z])/g, ', ');
    t = t.replace(/\b([a-z]{2,})\.([A-Z][a-z])/g, '$1. $2');
    t = t.replace(/\b([A-Za-z]+)(\s+)\1\b/gi, (m, w) => (NO_DEDUP.has(w.toLowerCase()) || /^\d+$/.test(w) ? m : w));
    t = t.replace(/(^|[\s(])i(?=[\s',!?)]|\.(?!\w)|$)/g, '$1I');
    t = t.replace(/(?<!\b(?:e\.g|i\.e|etc|vs|approx))([.!?]\s+)([a-z])/g, (m, a, b) => a + b.toUpperCase());
    t = t.split('\n').map((line) => {
      const m = /^(\s*(?:[•\-*·▪]\s*)?)([a-z][^\s]*)(.*)$/.exec(line);
      if (!m || /[A-Z0-9.]/.test(m[2])) return line; // leave iPhone, node.js, k8s etc. alone
      return m[1] + m[2][0].toUpperCase() + m[2].slice(1) + m[3];
    }).join('\n');
    return t.trim();
  }

  const WEAK = [[/^(was\s+)?responsible\s+for\b/i, 'Owned'], [/^worked\s+on\b/i, 'Contributed to'], [/^helped\s+(to\s+)?/i, 'Supported '], [/^in\s+charge\s+of\b/i, 'Led'],
    [/^handled\b/i, 'Managed'], [/^used\b/i, 'Leveraged'], [/^made\b/i, 'Built'], [/^did\b/i, 'Performed'], [/^was\s+involved\s+in\b/i, 'Contributed to']];
  function improveText(text) {
    const lines = fixText(text).split('\n');
    const bullets = lines.map((l) => /^[•\-*·▪]\s*/.test(l));
    const out = lines.map((l) => {
      const m = /^([•\-*·▪]\s*)?(.*)$/.exec(l);
      let body = m[2];
      for (const [re, rep] of WEAK) if (re.test(body)) { body = body.replace(re, rep); break; }
      return (m[1] || '') + body;
    });
    const bl = out.filter((l, i) => bullets[i] && l.trim().length > 2);
    const withDot = bl.filter((l) => /[.!?]$/.test(l.trim())).length;
    if (bl.length && withDot / bl.length >= 0.5) return out.map((l, i) => (bullets[i] && !/[.!?:]$/.test(l.trim()) ? l.trimEnd() + '.' : l)).join('\n');
    return out.join('\n');
  }

  /* ---------- Facts from the resume ---------- */
  function yearsExperience(r) {
    const ex = r.data.sections.filter((s) => s.type === 'experience').flatMap((s) => s.entries.filter((e) => !e.hidden));
    const starts = ex.map((e) => e.start).filter((v) => /^\d{4}/.test(v)).map((v) => +v.slice(0, 4));
    if (!starts.length) return 0;
    return Math.max(0, new Date().getFullYear() - Math.min(...starts));
  }
  function skillList(r) {
    const out = [];
    r.data.sections.filter((s) => s.type === 'skills').forEach((s) => s.entries.forEach((e) => {
      String(e.text || '').replace(/\(([^)]*)\)/g, ', $1').split(/,|\band\b|;/i).map((x) => x.trim()).filter((x) => x && x.length < 28).forEach((x) => out.push(x));
    }));
    return [...new Set(out)];
  }
  const firstBullet = (r) => {
    const ex = r.data.sections.find((s) => s.type === 'experience');
    const e = ex && ex.entries.find((x) => !x.hidden && x.desc);
    if (!e) return null;
    const line = e.desc.split('\n').map((l) => l.replace(/^[•\-*·▪]\s*/, '').trim()).find((l) => l.length > 20 && !/:$/.test(l));
    return line ? { org: e.org, text: line.replace(/\.$/, '') } : null;
  };
  const lower1 = (s) => s.charAt(0).toLowerCase() + s.slice(1);
  const list = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);

  function summaryOffline(r) {
    const p = r.data.personal, n = yearsExperience(r), sk = skillList(r).slice(0, 5), fb = firstBullet(r);
    let t = `${p.title || 'Professional'}${n ? ` with ${n}+ years of experience` : ''}${sk.length ? ` working with ${list(sk)}` : ''}.`;
    if (fb) t += ` ${fb.org ? `Most recently at ${fb.org}, ` : 'Most recently, '}${lower1(fb.text.replace(/^(Contributing|Leveraging|Leading|Building)\b/, (m) => ({ Contributing: 'contributed', Leveraging: 'leveraged', Leading: 'led', Building: 'built' }[m])))}.`;
    return t.replace(/\s+/g, ' ');
  }
  function coverLetterOffline(r, { company, role, manager, jd }) {
    const p = r.data.personal, n = yearsExperience(r), fb = firstBullet(r);
    const jdl = String(jd || '').toLowerCase();
    const hits = skillList(r).filter((s) => jdl.includes(s.toLowerCase())).slice(0, 5);
    const para = [`Dear ${manager || 'Hiring Manager'},`, '',
      `I am writing to apply for the ${role || p.title || 'open'} position${company ? ` at ${company}` : ''}. ${n ? `With ${n}+ years of experience as a ${p.title || 'professional'}, ` : ''}I enjoy turning complex problems into reliable, well-built solutions, and this role looks like a strong match for my background.`];
    if (hits.length) para.push('', `Your posting emphasises ${list(hits)} — areas where I have hands-on experience and have delivered results.`);
    if (fb) para.push('', `${fb.org ? `At ${fb.org}, ` : ''}${lower1(fb.text.replace(/^(Contributing|Leveraging|Leading|Building)\b/, (m) => ({ Contributing: 'I contributed', Leveraging: 'I leveraged', Leading: 'I led', Building: 'I built' }[m]) || m))}. I would bring the same ownership and attention to quality to your team${company ? ' at ' + company : ''}.`);
    para.push('', 'I would welcome the opportunity to discuss how I can contribute. Thank you for your time and consideration.', '', 'Sincerely,', p.name || '');
    return para.join('\n');
  }

  const SKILL_BANK = ['Python', 'Java', 'JavaScript', 'TypeScript', 'SQL', 'NoSQL', 'Scala', 'Go', 'Kotlin', 'C++', 'React', 'Node.js', 'Spring Boot', 'Flask', 'FastAPI', 'Django', 'REST APIs', 'GraphQL', 'Microservices',
    'Docker', 'Kubernetes', 'Terraform', 'Jenkins', 'GitHub Actions', 'CI/CD', 'Git', 'Linux', 'AWS', 'Azure', 'GCP', 'Lambda', 'S3', 'Glue', 'EMR', 'Redshift', 'DynamoDB', 'Athena', 'EventBridge', 'SNS', 'SQS', 'CloudFormation', 'IAM',
    'Spark', 'PySpark', 'Airflow', 'Kafka', 'DBT', 'Databricks', 'Snowflake', 'Hadoop', 'Hive', 'Palantir', 'Tableau', 'Power BI', 'Splunk', 'Datadog', 'Grafana', 'Prometheus', 'PostgreSQL', 'MySQL', 'MongoDB', 'Redis', 'Elasticsearch',
    'Pandas', 'NumPy', 'scikit-learn', 'TensorFlow', 'PyTorch', 'NLP', 'LLM', 'GenAI', 'Machine Learning', 'ETL', 'Data Modeling', 'Data Quality', 'Agile', 'Scrum', 'JMeter', 'OAuth', 'Spring Security', 'Mountebank', 'OpenAPI'];
  function suggestSkills(r) {
    const have = skillList(r).join(' | ').toLowerCase() + ' ' + r.data.sections.filter((s) => s.type === 'skills').map((s) => s.entries.map((e) => e.text).join(' ')).join(' ').toLowerCase();
    const hay = r.data.sections.filter((s) => s.type !== 'skills').map((s) => s.entries.map((e) => Object.values(e).filter((v) => typeof v === 'string').join(' ')).join(' ')).join(' ') + ' ' + (r.data.personal.title || '');
    return SKILL_BANK.filter((k) => {
      const re = new RegExp('(^|[^A-Za-z0-9+#])' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^A-Za-z0-9+#])', 'i');
      return re.test(hay) && !re.test(have);
    });
  }

  /* Translate in small batches (a whole resume in one reply often gets truncated or skips keys).
     A batch that fails to parse is split in half and retried; keys the model skipped are retried once. */
  async function translateItems(items, lang, onProgress) {
    const sys = `You are a professional résumé translator. Translate every JSON value into ${lang}. Keep the keys exactly as given. ` +
      'Translate job titles, descriptions, headings and skill group names, but keep company names, product names, technologies, acronyms, URLs and numbers as written. ' +
      'Preserve line breaks and bullet characters (•, -). Do not add or remove items. Return ONLY a JSON object.';
    const result = {};
    const batches = [];
    let cur = [], size = 0;
    items.forEach((i) => { if (cur.length && size + i.text.length > 2500) { batches.push(cur); cur = []; size = 0; } cur.push(i); size += i.text.length; });
    if (cur.length) batches.push(cur);
    let done = 0;
    async function run(batch) {
      const payload = {}; batch.forEach((i) => (payload[i.id] = i.text));
      try {
        const out = parseJSON(await RB.AI.ask(sys, JSON.stringify(payload), 4096));
        batch.forEach((i) => { if (typeof out[i.id] === 'string' && out[i.id].trim()) result[i.id] = out[i.id]; });
      } catch (e) {
        if (batch.length === 1) throw e;
        const mid = Math.ceil(batch.length / 2);
        await run(batch.slice(0, mid)); await run(batch.slice(mid));
      }
    }
    for (const b of batches) { await run(b); done++; onProgress && onProgress(done, batches.length); }
    const missing = items.filter((i) => !result[i.id]);
    if (missing.length) await run(missing);
    return result;
  }

  RB.AI = { translateItems, ask, parseJSON, available, textItems, fixText, improveText, yearsExperience, skillList, summaryOffline, coverLetterOffline, suggestSkills, SKILL_BANK };
})();

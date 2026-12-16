/* ResumeCraft — section schemas, default settings, templates, seed data */
(function () {
  const RB = window.RB;
  const { uid, clone, fmtDate } = RB;

  /* ---------- Section schemas ---------- */
  const join = (...a) => a.filter(Boolean).join(', ');
  const range = (e, s) => {
    const a = fmtDate(e.start, s.dateFormat, s.language), b = fmtDate(e.end, s.dateFormat, s.language);
    return a && b ? `${a} – ${b}` : a || b;
  };
  const single = (e, s) => fmtDate(e.date, s.dateFormat, s.language);

  const SCHEMAS = {
    summary: { label: 'Professional Summary', icon: 'summary', single: true,
      fields: [{ k: 'text', l: 'Summary', t: 'textarea', rows: 5 }],
      label_of: (e) => (e.text || '').slice(0, 48) || 'Summary' },
    experience: { label: 'Professional Experience', icon: 'briefcase',
      fields: [{ k: 'title', l: 'Job title' }, { k: 'org', l: 'Employer' }, { k: 'sub', l: 'Subtitle (e.g. client)', wide: true },
        { k: 'start', l: 'Start date', t: 'month' }, { k: 'end', l: 'End date', t: 'month', present: true }, { k: 'location', l: 'Location' },
        { k: 'link', l: 'Link' }, { k: 'desc', l: 'Description', t: 'textarea', rows: 6 }],
      title: (e) => join(e.org, e.title), sub: (e) => e.sub, date: range, label_of: (e) => join(e.org, e.title) },
    education: { label: 'Education', icon: 'graduation',
      fields: [{ k: 'degree', l: 'Degree / qualification' }, { k: 'school', l: 'School' },
        { k: 'start', l: 'Start date', t: 'month' }, { k: 'end', l: 'End date', t: 'month', present: true }, { k: 'location', l: 'Location' },
        { k: 'link', l: 'Link' }, { k: 'desc', l: 'Description', t: 'textarea', rows: 3 }],
      title: (e) => join(e.degree, e.school), date: range, label_of: (e) => join(e.degree, e.school) },
    skills: { label: 'Skills', icon: 'skills',
      fields: [{ k: 'label', l: 'Group (e.g. Primary)' }, { k: 'text', l: 'Skills (comma separated)', t: 'textarea', rows: 3, wide: true }],
      label_of: (e) => (e.label ? `${e.label}: ` : '') + (e.text || '') },
    certificates: { label: 'Certificates', icon: 'cert',
      fields: [{ k: 'name', l: 'Certificate' }, { k: 'issuer', l: 'Issuer' }, { k: 'date', l: 'Date', t: 'month' }, { k: 'link', l: 'Link' }],
      title: (e) => e.name, sub: (e) => e.issuer, date: single, label_of: (e) => e.name },
    awards: { label: 'Awards', icon: 'award',
      fields: [{ k: 'title', l: 'Award' }, { k: 'issuer', l: 'Awarded by' }, { k: 'date', l: 'Date', t: 'month' }, { k: 'desc', l: 'Description', t: 'textarea', rows: 2 }],
      title: (e) => e.title, sub: (e) => e.issuer, date: single, label_of: (e) => join(e.title, e.issuer) },
    projects: { label: 'Projects', icon: 'projects',
      fields: [{ k: 'title', l: 'Project' }, { k: 'sub', l: 'Subtitle / stack' }, { k: 'start', l: 'Start date', t: 'month' }, { k: 'end', l: 'End date', t: 'month', present: true },
        { k: 'link', l: 'Link' }, { k: 'desc', l: 'Description', t: 'textarea', rows: 4 }],
      title: (e) => e.title, sub: (e) => e.sub, date: range, label_of: (e) => e.title },
    custom: { label: 'Custom Section', icon: 'custom',
      fields: [{ k: 'title', l: 'Title' }, { k: 'sub', l: 'Subtitle' }, { k: 'date', l: 'Date', t: 'month' }, { k: 'desc', l: 'Description', t: 'textarea', rows: 4 }],
      title: (e) => e.title, sub: (e) => e.sub, date: single, label_of: (e) => e.title },
  };
  const SIDE_BY_DEFAULT = ['skills', 'certificates'];

  /* ---------- Settings ---------- */
  const DEFAULT_SETTINGS = {
    language: 'English (UK)', dateFormat: 'Do MMMM YYYY', pageFormat: 'A4', template: 'modern',
    columns: 'mix', sideWidth: 32,
    baseSize: 11, nameOffset: 11, titleOffset: 3.5, headingOffset: 2, entryOffset: 0,
    lineHeight: 1.2, elementSpace: 5, marginX: 14, marginY: 10,
    headingStyle: 2, headingCase: 'uppercase', headingIcons: 'filled',
    bodyFont: 'Mulish', nameFont: 'same',
    colorTarget: 'header', colorMode: 'single', color: '#6b2d50', color2: '#c2417a', pattern: 'dots',
    accent: { name: false, title: false, headings: false, headingsLine: true, headerIcons: true, dots: true, dates: false, entryTitle: false, entrySubtitle: false, linkIcons: false },
    headerAlign: 'left', headerArrangement: 3, headerIconMode: 'icon', headerIconStyle: 0, contactSize: 88, headerPad: 10,
    entryTitleWeight: 'bold', entrySubStyle: 'italic', datePos: 'right', bullet: 'disc', entryIndent: true,
    showPhoto: true, photoSize: 26, photoShape: 'circle', photoSide: 'right',
    linkUnderline: false, linkDisplay: 'url', linkIcon: true,
    footerPage: false, footerName: false, footerEmail: false,
  };

  const FONTS = ['Mulish', 'Inter', 'Lato', 'Roboto', 'Open Sans', 'Poppins', 'Montserrat', 'Raleway', 'Source Sans 3', 'Merriweather', 'Playfair Display', 'Lora', 'Source Serif 4', 'Georgia', 'Times New Roman', 'Arial'];
  const SERIF = ['Merriweather', 'Playfair Display', 'Lora', 'Source Serif 4', 'Georgia', 'Times New Roman'];
  const fontStack = (f) => (f === 'same' ? null : `'${f}', ${SERIF.includes(f) ? 'serif' : 'sans-serif'}`);

  const SWATCHES = ['#111827', '#374151', '#455a64', '#78909c', '#0e7490', '#0891b2', '#1d4ed8', '#4f7cc0', '#5b9bd5', '#38bdf8',
    '#3b0764', '#6b2d50', '#9d4a7a', '#be185d', '#e11d48', '#f87171', '#b45309', '#15803d'];

  /* ---------- Templates (partial settings patches) ---------- */
  const TEMPLATES = [
    { id: 'modern', name: 'Modern', patch: {} },
    { id: 'classic', name: 'Classic', patch: { columns: 'one', headerAlign: 'center', headerArrangement: 1, colorTarget: 'border', color: '#1f2937', headingStyle: 1, headingIcons: 'none', bodyFont: 'Lato', headerIconMode: 'none', accent: { headingsLine: true, headings: false, dots: false, headerIcons: false } } },
    { id: 'sidebar', name: 'Sidebar', patch: { columns: 'two', color: '#0e7490', headingStyle: 3, headingIcons: 'outline', bodyFont: 'Inter', headerArrangement: 2 } },
    { id: 'minimal', name: 'Minimal', patch: { columns: 'one', headerAlign: 'center', headerArrangement: 1, colorTarget: 'border', color: '#9ca3af', headingStyle: 6, headingIcons: 'none', bodyFont: 'Lora', nameFont: 'Playfair Display', headerIconMode: 'none', headingCase: 'capitalize', accent: { headingsLine: true, headings: false, headerIcons: false, dots: false } } },
    { id: 'bold', name: 'Bold', patch: { columns: 'one', colorTarget: 'page', color: '#0f172a', headingStyle: 5, headingIcons: 'outline', bodyFont: 'Poppins', accent: { headingsLine: true, headings: false, headerIcons: true, dots: true } } },
    { id: 'compact', name: 'Compact', patch: { columns: 'one', baseSize: 10, marginX: 11, marginY: 8, elementSpace: 3, color: '#1d4ed8', headingStyle: 4, headingIcons: 'none', bodyFont: 'Source Sans 3', headerArrangement: 3 } },
    { id: 'elegant', name: 'Elegant', patch: { columns: 'mix', color: '#b45309', color2: '#7c2d12', colorMode: 'multi', headingStyle: 7, headingIcons: 'none', bodyFont: 'Merriweather', nameFont: 'Playfair Display', baseSize: 10 } },
  ];
  const settingsFor = (tplId) => {
    const t = TEMPLATES.find((x) => x.id === tplId) || TEMPLATES[0];
    const s = clone(DEFAULT_SETTINGS);
    const patch = clone(t.patch);
    if (patch.accent) patch.accent = Object.assign({}, s.accent, patch.accent);
    return Object.assign(s, patch, { template: t.id });
  };

  /* ---------- Data builders ---------- */
  const mkEntry = (o = {}) => Object.assign({ id: uid(), hidden: false }, o);
  const mkSection = (type, entries = [], extra = {}) => ({
    id: uid(), type, heading: SCHEMAS[type].label, hidden: false,
    col: SIDE_BY_DEFAULT.includes(type) ? 'side' : 'main', entries, ...extra,
  });
  const emptyData = () => ({
    personal: { name: '', title: '', email: '', phone: '', location: '', photo: '', links: [] },
    sections: [mkSection('experience'), mkSection('education'), mkSection('skills')],
  });

  function seedResume() {
    const data = {
      personal: { name: 'Akshay Kumar Hariwal', title: 'Senior Software Engineer', email: 'akshayhariwal26@gmail.com', phone: '7996626523', location: 'Bangalore, India', photo: '',
        links: [{ id: uid(), label: 'LinkedIn', url: 'https://www.linkedin.com/in/akshayhariwal26/' }] },
      sections: [
        mkSection('experience', [
          mkEntry({ org: 'EPAM Systems', title: 'Senior Data Engineer', sub: 'Client: Swiss Re (Palantir, PySpark, GenAI)', start: '2025-08', end: '', location: 'Bengaluru',
            desc: '• Contributing to the automation of the Claims Quality Assurance process, enabling the business to identify claims with potential recovery opportunities.\n• Leveraging GPT-based NLP models and rule-driven screening to extract structured information from unstructured claim notes and policy documents, predict key claim attributes, and validate the accuracy and consistency of claim handling to enhance recovery identification.' }),
          mkEntry({ org: 'EPAM Systems', title: 'Senior Data engineer', sub: 'Client: Atlassian (DBT, Medallion Architecture, Data Quality):', start: '2024-12', end: '2025-07', location: 'Bengaluru, India',
            desc: '• Led the migration and modeling of 100+ tables using DBT, delivering scalable data products aligned with Medallion architecture (current, history, and dimension layers).\n• Identified and resolved legacy data issues during modernization.\n• Implemented data quality checks and created stakeholder adoption pages.' }),
          mkEntry({ org: 'HashedIn by Deloitte', title: 'Data Engineer II', sub: 'Client: Vanguard (Glue, Lambda, S3, EventBridge, DynamoDB, IAM, Splunk):', start: '2020-08', end: '2024-11', location: 'Bengaluru, India',
            desc: '• Built and optimized AWS Glue ETL jobs (reduced run time by ~50%) and validated millions of DynamoDB records.\n• Developed S3 event-driven Glue workflows with EventBridge, integrating multiple APIs for data processing and flat file generation.\n• Created Lambda functions for report archiving and stakeholder notifications via SNS.\n• Managed IAM roles/policies and designed Splunk dashboards for Glue job monitoring.\n• Worked on AWS services with MR OOR configurations.\nJava, Spring Boot, Microservices:\n• Secured and optimized REST APIs using Spring Security with OAuth 2.0 and JMeter-based performance tuning (20% improvement).\n• Enhanced database efficiency by integrating stored procedures within Spring Boot applications.\n• Developed mock APIs using Mountebank and modernized legacy systems with business process APIs.' }),
        ]),
        mkSection('education', [mkEntry({ degree: 'Bachelor of Engineering', school: 'Acharya Institute of Technology', start: '2016-08', end: '2020-08', location: 'Bengaluru, India', desc: '' })]),
        mkSection('skills', [
          mkEntry({ label: 'Primary', text: 'PySpark, SQL, Python, AWS, Java and Stargate Palantir' }),
          mkEntry({ label: 'Secondary', text: 'Terraform, Spring boot, Splunk, Flask, Kotlin, React, Docker, DBT(Data Build Tool), Jinja template, Databricks and Airflow' }),
          mkEntry({ label: 'Others', text: 'DataLake, Git, CronJob and CI/CD' }),
          mkEntry({ label: 'AWS', text: 'S3, Glue, Lambda, Step Function, DynamoDB, IAM, CloudWatch, SNS, SQS, DLQ and CFT' }),
        ]),
        mkSection('certificates', [
          mkEntry({ name: 'AWS Certified Cloud Practitioner (29/09/2023-29/09/2026)' }),
          mkEntry({ name: 'Databricks Associate' }),
          mkEntry({ name: 'Snowpro core' }),
        ]),
        mkSection('awards', [mkEntry({ title: 'Top Impactor(June-2021 & Nov-2023)' }), mkEntry({ title: '7 Excellence Awards, HashedIn by Deloitte' })], { col: 'main' }),
        mkSection('projects', [
          mkEntry({ title: 'GenAI, Data engineering Tools', desc: 'Developed GenAI application for data engineering usecase, this included generating batch, validation, recon and datalake scripts.' }),
          mkEntry({ title: 'Fake profile detection', desc: 'Created a chrome plugin integrated Machine Learning model' }),
        ], { col: 'main' }),
      ],
    };
    return newResume('Akshay_kumar_hariwal_data_engineer', data, settingsFor('modern'));
  }
  function newResume(name, data, settings) {
    return { id: uid(), name, createdAt: Date.now(), updatedAt: Date.now(), data: data || emptyData(), settings: settings || settingsFor('modern') };
  }

  /* Merge saved settings with defaults so old saves keep working */
  function normalizeSettings(s) {
    const d = clone(DEFAULT_SETTINGS);
    const out = Object.assign(d, s || {});
    out.accent = Object.assign(clone(DEFAULT_SETTINGS.accent), (s && s.accent) || {});
    return out;
  }

  Object.assign(RB, { SCHEMAS, DEFAULT_SETTINGS, FONTS, fontStack, SWATCHES, TEMPLATES, settingsFor, mkEntry, mkSection, emptyData, seedResume, newResume, normalizeSettings });
})();

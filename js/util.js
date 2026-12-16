/* ResumeCraft — shared helpers (classic script; everything hangs off window.RB so index.html works from file://) */
(function () {
  const RB = (window.RB = window.RB || { views: {} });

  /* ---------- DOM ---------- */
  function append(el, kids) {
    for (const k of kids.flat(Infinity)) {
      if (k == null || k === false) continue;
      el.append(k.nodeType ? k : document.createTextNode(String(k)));
    }
  }
  const PROPS = ['value', 'checked', 'disabled', 'selected', 'draggable'];
  function h(tag, props, ...kids) {
    let cls = '';
    if (tag.includes('.')) { const p = tag.split('.'); tag = p[0] || 'div'; cls = p.slice(1).join(' '); }
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    let deferredValue;
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (v == null || v === false) continue;
        if (k === 'class') el.className = (el.className ? el.className + ' ' : '') + v;
        else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
        else if (k === 'html') el.innerHTML = v;
        else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else if (k === 'value' && tag === 'select') deferredValue = v;
        else if (PROPS.includes(k)) el[k] = v;
        else el.setAttribute(k, v === true ? '' : v);
      }
    }
    append(el, kids);
    if (deferredValue !== undefined) el.value = deferredValue;
    return el;
  }
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3);
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function debounce(fn, ms) {
    let t;
    return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  }

  /* ---------- Icons (24px grid, lucide-style paths) ---------- */
  const P = {
    briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>',
    graduation: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5"/>',
    skills: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>',
    cert: '<circle cx="12" cy="9" r="6"/><path d="M8.5 14L7 21l5-3 5 3-1.5-7"/>',
    award: '<path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2-5.5-3-5.5 3 1-6.2L3 9.6l6.2-.9z"/>',
    projects: '<path d="M3 6a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    summary: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-7 8-7s8 3 8 7"/>',
    custom: '<path d="M5 4h14v16H5zM9 9h6M9 13h6"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
    pin: '<path d="M12 21s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.6 0l3-3a4 4 0 0 0-5.6-5.6l-1 1M14 10a4 4 0 0 0-5.6 0l-3 3a4 4 0 0 0 5.6 5.6l1-1"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeoff: '<path d="M3 3l18 18M10.6 6.1A9.7 9.7 0 0 1 12 6c6 0 10 6 10 6a17 17 0 0 1-3.3 3.8M6.6 6.7A17 17 0 0 0 2 12s4 7 10 7a9.6 9.6 0 0 0 4.2-1M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    drag: '<circle cx="9" cy="6" r="1.2"/><circle cx="15" cy="6" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="18" r="1.2"/><circle cx="15" cy="18" r="1.2"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    up: '<path d="M6 15l6-6 6 6"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>',
    more: '<circle cx="12" cy="5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="19" r="1.4"/>',
    pencil: '<path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z"/>',
    sparkles: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
    wand: '<path d="M4 20L15 9M14 4l1 2 2 1-2 1-1 2-1-2-2-1 2-1zM19 12l.7 1.3 1.3.7-1.3.7L19 16l-.7-1.3L17 14l1.3-.7z"/>',
    translate: '<path d="M4 6h9M8.5 4v2M6 6c0 4 3 7 6 8M11 6c0 3-3 6-7 8M13 20l4-9 4 9M14.5 17h5"/>',
    file: '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>',
    check: '<path d="M5 12l5 5 9-10"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    spell: '<path d="M3 18l4.5-12L12 18M4.7 14h5.6M14 15l3 3 5-6"/>',
    grid: '<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>',
    layout: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9 9v11"/>',
    kanban: '<rect x="3" y="4" width="5" height="16" rx="1"/><rect x="10" y="4" width="5" height="10" rx="1"/><rect x="17" y="4" width="4" height="13" rx="1"/>',
    mail2: '<path d="M4 5h16v14H4zM4 7l8 6 8-6"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-7 8-7s8 3 8 7"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v12H4z"/><circle cx="12" cy="13" r="3.5"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V6a2 2 0 0 1 2-2h10"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    dots: '<path d="M5 12h.01M12 12h.01M19 12h.01"/>',
  };
  function icon(name, { size = 18, fill = false, sw = 1.8 } = {}) {
    const body = P[name] || P.custom;
    return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="${fill ? 'currentColor' : 'none'}" stroke="${fill ? 'none' : 'currentColor'}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  }
  const ic = (name, opts) => h('span', { class: 'ic', html: icon(name, opts) });

  /* ---------- Toast / modal / menu ---------- */
  function toast(msg, ms = 2400) {
    let box = $('#toasts');
    if (!box) { box = h('div', { id: 'toasts' }); document.body.append(box); }
    const t = h('div', { class: 'toast' }, msg);
    box.append(t);
    setTimeout(() => t.remove(), ms);
  }

  function modal(title, body, { actions = [], wide = false, onClose } = {}) {
    const close = () => { back.remove(); document.removeEventListener('keydown', onKey); onClose && onClose(); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    const foot = actions.length
      ? h('div', { class: 'modal-foot' }, actions.map((a) =>
          h('button', { class: 'btn ' + (a.primary ? 'btn-primary' : a.danger ? 'btn-danger' : 'btn-ghost'),
            onclick: async () => { const keep = a.onclick ? await a.onclick(api) : null; if (keep !== false) close(); } }, a.label)))
      : null;
    const back = h('div', { class: 'modal-back', onmousedown: (e) => { if (e.target === back) close(); } },
      h('div', { class: 'modal' + (wide ? ' wide' : ''), role: 'dialog' },
        h('div', { class: 'modal-head' }, h('h3', null, title), h('button', { class: 'icon-btn', 'aria-label': 'Close', onclick: close }, ic('x'))),
        h('div', { class: 'modal-body' }, body),
        foot));
    document.body.append(back);
    document.addEventListener('keydown', onKey);
    const api = { close, el: back };
    const first = back.querySelector('input,textarea,select');
    if (first) setTimeout(() => first.focus(), 0);
    return api;
  }

  function confirmBox(title, text, okLabel = 'Delete') {
    return new Promise((res) => {
      let done = false;
      modal(title, h('p', null, text), {
        actions: [
          { label: 'Cancel', onclick: () => { done = true; res(false); } },
          { label: okLabel, danger: true, onclick: () => { done = true; res(true); } },
        ],
        onClose: () => { if (!done) res(false); },
      });
    });
  }

  function promptBox(title, label, value = '', okLabel = 'Save') {
    return new Promise((res) => {
      let done = false;
      const input = h('input', { class: 'input', value, 'aria-label': label });
      const submit = () => { done = true; res(input.value.trim() || null); };
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const m = input.closest('.modal-back'); submit(); m && m.remove(); } });
      modal(title, h('label', { class: 'fld' }, h('span', null, label), input), {
        actions: [{ label: 'Cancel', onclick: () => { done = true; res(null); } }, { label: okLabel, primary: true, onclick: submit }],
        onClose: () => { if (!done) res(null); },
      });
    });
  }

  let openMenu = null;
  function menu(anchor, items) {
    closeMenu();
    const m = h('div', { class: 'menu' }, items.filter(Boolean).map((it) =>
      it === '-' ? h('div', { class: 'menu-sep' }) :
      h('button', { class: 'menu-item' + (it.danger ? ' danger' : ''), onclick: (e) => { e.stopPropagation(); closeMenu(); it.onclick(); } }, it.icon ? ic(it.icon, { size: 16 }) : null, it.label)));
    document.body.append(m);
    const r = anchor.getBoundingClientRect();
    m.style.top = r.bottom + 6 + window.scrollY + 'px';
    m.style.left = Math.max(8, Math.min(window.innerWidth - 230, r.right - 210)) + 'px';
    openMenu = m;
    setTimeout(() => document.addEventListener('click', closeMenu, { once: true }), 0);
  }
  function closeMenu() { if (openMenu) { openMenu.remove(); openMenu = null; } }

  /* ---------- Dates ---------- */
  const LOCALES = { 'English (UK)': 'en-GB', 'English (US)': 'en-US', Deutsch: 'de-DE', Français: 'fr-FR', Español: 'es-ES', Italiano: 'it-IT', Português: 'pt-PT', Nederlands: 'nl-NL' };
  const PRESENT = { 'English (UK)': 'Present', 'English (US)': 'Present', Deutsch: 'Heute', Français: "Aujourd'hui", Español: 'Actualidad', Italiano: 'Presente', Português: 'Atual', Nederlands: 'Heden' };
  function fmtDate(v, fmt = 'Do MMMM YYYY', lang = 'English (UK)') {
    if (!v) return '';
    if (/^present$/i.test(v)) return PRESENT[lang] || 'Present';
    const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(v);
    if (!m) return v;
    const y = +m[1], mo = +m[2] - 1, d = m[3] ? +m[3] : null;
    const loc = LOCALES[lang] || 'en-GB';
    const mk = (style) => new Intl.DateTimeFormat(loc, { month: style, timeZone: 'UTC' }).format(Date.UTC(y, mo, 1));
    let f = fmt;
    if (d == null) f = f.replace(/(Do|DD|D)[\s/.\-]*/, '');
    const ord = (n) => { const s = ['th', 'st', 'nd', 'rd'], v2 = n % 100; return n + (s[(v2 - 20) % 10] || s[v2] || s[0]); };
    return f.replace(/Do|DD|D|MMMM|MMM|MM|YYYY|YY/g, (t) => ({
      Do: () => ord(d), DD: () => String(d).padStart(2, '0'), D: () => d, MMMM: () => mk('long'), MMM: () => mk('short'),
      MM: () => String(mo + 1).padStart(2, '0'), YYYY: () => y, YY: () => String(y).slice(2),
    }[t]())).trim();
  }
  function timeAgo(ts) {
    const s = (Date.now() - ts) / 1000;
    if (s < 60) return 'just now';
    const steps = [[60, 'minute'], [3600, 'hour'], [86400, 'day'], [2592000, 'month'], [31536000, 'year']];
    let unit = 'minute', div = 60;
    for (const [lim, name] of [[3600, 'minute'], [86400, 'hour'], [2592000, 'day'], [31536000, 'month'], [Infinity, 'year']]) {
      if (s < lim) { unit = name; div = steps.find((x) => x[1] === name)[0]; break; }
    }
    const n = Math.floor(s / div);
    return `${n} ${unit}${n === 1 ? '' : 's'} ago`;
  }

  /* ---------- Colour ---------- */
  function hexToRgb(hex) {
    let x = String(hex || '#000').replace('#', '');
    if (x.length === 3) x = x.split('').map((c) => c + c).join('');
    const n = parseInt(x, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function luminance(hex) {
    const [r, g, b] = hexToRgb(hex).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  const textOn = (hex) => (luminance(hex) > 0.45 ? '#111111' : '#ffffff');

  /* ---------- Files ---------- */
  function downloadBlob(name, text, type = 'application/json') {
    const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
    document.body.append(a); a.click(); a.remove();
  }
  function pickFile(accept) {
    return new Promise((res) => {
      const i = h('input', { type: 'file', accept, style: { display: 'none' } });
      i.addEventListener('change', () => res(i.files[0] || null));
      document.body.append(i); i.click(); setTimeout(() => i.remove(), 60000);
    });
  }
  const readText = (f) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsText(f); });
  function readImageResized(file, max = 360) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onerror = rej;
      r.onload = () => {
        const img = new Image();
        img.onerror = rej;
        img.onload = () => {
          const k = Math.min(1, max / Math.max(img.width, img.height));
          const c = document.createElement('canvas');
          c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          res(c.toDataURL('image/jpeg', 0.88));
        };
        img.src = r.result;
      };
      r.readAsDataURL(file);
    });
  }

  Object.assign(RB, { h, $, $$, uid, clone, clamp, esc, debounce, icon, ic, toast, modal, confirmBox, promptBox, menu, closeMenu,
    fmtDate, timeAgo, textOn, luminance, hexToRgb, downloadBlob, pickFile, readText, readImageResized, LOCALES, PRESENT });
})();

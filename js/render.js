/* ResumeCraft — resume renderer + paginator. Produces HTML strings of fixed-size pages. */
(function () {
  const RB = window.RB;
  const { esc, icon, textOn, fmtDate, SCHEMAS, fontStack } = RB;

  const PAGES = { A4: [210, 297], Letter: [215.9, 279.4] };
  const MM = 96 / 25.4;
  const dims = (r) => PAGES[r.settings.pageFormat] || PAGES.A4;

  /* ---------- Theme → CSS variables + classes ---------- */
  function patternBg(kind, c) {
    const svg = {
      dots: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><circle cx="3" cy="3" r="1.6" fill="white" fill-opacity=".22"/></svg>',
      stripes: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14"><path d="M0 14L14 0" stroke="white" stroke-opacity=".18" stroke-width="3"/></svg>',
      grid: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18"><path d="M18 0H0v18" fill="none" stroke="white" stroke-opacity=".18"/></svg>',
      waves: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="12"><path d="M0 6q10-8 20 0t20 0" fill="none" stroke="white" stroke-opacity=".2" stroke-width="2"/></svg>',
    }[kind] || '';
    const size = { dots: 16, stripes: 14, grid: 18, waves: 40 }[kind] || 16;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 0 0/${size}px ${kind === 'waves' ? 12 : size}px, ${c}`;
  }

  function theme(r) {
    const s = r.settings, a = s.accent, c = s.color, c2 = s.color2 || c;
    const band = s.colorTarget === 'header', pageBg = s.colorTarget === 'page', border = s.colorTarget === 'border';
    const grad = s.colorMode === 'multi' ? `linear-gradient(110deg, ${c}, ${c2})` : s.colorMode === 'image' ? patternBg(s.pattern, c) : c;
    const on = textOn(c);
    const fg = pageBg ? on : '#1a1a1a';
    const accent = pageBg ? on : c;
    const hfg = band ? on : fg;
    const hic = band ? hfg : a.headerIcons ? accent : fg;
    const [pw, ph] = dims(r);
    const gap = 1 + s.elementSpace * 0.6;
    const nf = fontStack(s.nameFont);
    const vars = {
      '--pw': pw + 'mm', '--ph': (ph - 0.3) + 'mm', '--fs': s.baseSize + 'pt', '--lh': s.lineHeight, '--gap': gap + 'mm',
      '--mx': s.marginX + 'mm', '--my': s.marginY + 'mm', '--font': fontStack(s.bodyFont) || 'sans-serif', '--nfont': nf || 'var(--font)',
      '--name-fs': s.baseSize + s.nameOffset + 'pt', '--title-fs': s.baseSize + s.titleOffset + 'pt', '--head-fs': s.baseSize + s.headingOffset + 'pt', '--entry-fs': s.baseSize + s.entryOffset + 'pt',
      '--c': accent, '--fg': fg, '--hbg': grad, '--hfg': hfg, '--pagebg': pageBg ? grad : '#ffffff',
      '--line': a.headingsLine ? accent : pageBg ? on : '#9ca3af', '--head-c': a.headings ? accent : fg,
      '--name-c': band ? hfg : a.name ? accent : fg, '--title-c': band ? hfg : a.title ? accent : fg,
      '--hic': hic, '--hic-on': band ? c : textOn(hic.startsWith('#') ? hic : '#1a1a1a'),
      '--ed-c': a.dates ? accent : 'inherit', '--et-c': a.entryTitle ? accent : 'inherit', '--es-c': a.entrySubtitle ? accent : 'inherit',
      '--dot-c': a.dots ? accent : fg, '--lic-c': a.linkIcons ? accent : 'inherit',
      '--side-w': s.sideWidth + '%', '--contact-fs': s.contactSize + '%', '--hpad': s.headerPad + 'mm', '--ph-size': s.photoSize + 'mm',
    };
    const cls = ['rv-page', band && 'band', pageBg && 'pagebg', border && 'border', 'hs-' + s.headingStyle,
      s.headingCase === 'uppercase' ? 'hc-upper' : 'hc-cap', 'ha-' + s.headerAlign, 'arr-' + s.headerArrangement, 'ics-' + s.headerIconStyle,
      s.headerIconMode === 'none' && 'icon-none', 'bullet-' + s.bullet, 'dp-' + s.datePos, s.entryTitleWeight === 'bold' ? 'ew-bold' : 'ew-reg',
      s.entrySubStyle === 'italic' ? 'es-italic' : 'es-normal', s.linkUnderline && 'lu', 'ph-' + s.photoShape, 'pside-' + s.photoSide]
      .filter(Boolean).join(' ');
    const style = Object.entries(vars).map(([k, v]) => `${k}:${String(v).replace(/"/g, "'")}`).join(';');
    return { cls, style };
  }

  /* ---------- Pieces ---------- */
  function descHTML(text) {
    const lines = String(text || '').split('\n').map((l) => l.trim()).filter(Boolean);
    let out = '', list = false;
    for (const raw of lines) {
      const m = /^([•\-*·▪])\s*(.*)$/.exec(raw);
      if (m) { if (!list) { out += '<ul>'; list = true; } out += `<li>${esc(m[2])}</li>`; }
      else { if (list) { out += '</ul>'; list = false; } out += /:$/.test(raw) ? `<p class="rv-sh">${esc(raw)}</p>` : `<p>${esc(raw)}</p>`; }
    }
    if (list) out += '</ul>';
    return out;
  }
  function linkHTML(url, s, label) {
    if (!url) return '';
    const href = /^(https?:|mailto:)/.test(url) ? url : 'https://' + url;
    const text = s.linkDisplay === 'url' ? url.replace(/^https?:\/\//, '').replace(/\/$/, '') : label || 'Link';
    return `<a class="rv-link" href="${esc(href)}">${s.linkIcon ? `<span class="rv-lic">${icon('link', { size: 11 })}</span>` : ''}${esc(text)}</a>`;
  }
  function headerHTML(r) {
    const p = r.data.personal, s = r.settings;
    const items = [];
    if (p.email) items.push(['mail', esc(p.email)]);
    if (p.phone) items.push(['phone', esc(p.phone)]);
    if (p.location) items.push(['pin', esc(p.location)]);
    (p.links || []).forEach((l) => l.url && items.push(['link', linkHTML(l.url, s, l.label).replace(/<span class="rv-lic">.*?<\/span>/, '')]));
    const contact = items.map(([ic, t]) => `<div class="rv-ci"><span class="rv-cic">${icon(ic, { size: 14 })}</span><span class="rv-cit">${t}</span></div>`).join('');
    const photo = s.showPhoto && p.photo ? `<img class="rv-photo" alt="" src="${esc(p.photo)}">` : '';
    return `<header class="rv-header"><div class="rv-hbody"><h1 class="rv-name">${esc(p.name || 'Your Name')}</h1>` +
      (p.title ? `<div class="rv-jt">${esc(p.title)}</div>` : '') + (contact ? `<div class="rv-contact">${contact}</div>` : '') + `</div>${photo}</header>`;
  }
  function headingHTML(sec, s) {
    const sch = SCHEMAS[sec.type] || SCHEMAS.custom;
    const ico = s.headingIcons === 'none' ? '' : `<span class="rv-hi">${icon(sch.icon, { size: 16, fill: s.headingIcons === 'filled' })}</span>`;
    return `<h2 class="rv-h">${ico}<span class="rv-ht">${esc(sec.heading)}</span></h2>`;
  }
  function entryHTML(type, e, s) {
    if (type === 'skills') {
      return `<div class="rv-entry rv-skill">${e.label ? `<b>${esc(e.label)}:</b> ` : ''}${esc(e.text)}</div>`;
    }
    if (type === 'summary') return `<div class="rv-entry"><div class="rv-desc">${descHTML(e.text)}</div></div>`;
    const S = SCHEMAS[type] || SCHEMAS.custom;
    const title = S.title ? S.title(e) : '', sub = S.sub ? S.sub(e) : '', date = S.date ? S.date(e, s) : '', place = e.location || '';
    const below = s.datePos === 'below';
    let head = '';
    if (title || sub || date || place) {
      const right = below ? '' : `<div class="rv-er">${date ? `<div class="rv-ed">${esc(date)}</div>` : ''}${place ? `<div class="rv-ep">${esc(place)}</div>` : ''}</div>`;
      const meta = below && (date || place) ? `<div class="rv-ed rv-meta">${esc([date, place].filter(Boolean).join(' · '))}</div>` : '';
      head = `<div class="rv-eh"><div class="rv-el">${title ? `<div class="rv-et">${esc(title)}</div>` : ''}${sub ? `<div class="rv-es">${esc(sub)}</div>` : ''}${meta}</div>${right}</div>`;
    }
    const link = e.link ? `<div class="rv-lk">${linkHTML(e.link, s, 'Link')}</div>` : '';
    return `<div class="rv-entry">${head}${link}${e.desc ? `<div class="rv-desc">${descHTML(e.desc)}</div>` : ''}</div>`;
  }
  const visible = (sec) => !sec.hidden && sec.entries.some((e) => !e.hidden);
  function sectionBlocks(r, sec) {
    const s = r.settings, es = sec.entries.filter((e) => !e.hidden);
    return es.map((e, i) => `<div class="rv-blk">${i === 0 ? headingHTML(sec, s) : ''}${entryHTML(sec.type, e, s)}</div>`);
  }
  function sectionWhole(r, sec) {
    const s = r.settings;
    return headingHTML(sec, s) + sec.entries.filter((e) => !e.hidden).map((e) => `<div class="rv-item">${entryHTML(sec.type, e, s)}</div>`).join('');
  }
  function rowBlock(cells) {
    return `<div class="rv-blk rv-row${cells.length === 1 ? ' rv-row1' : ''}">${cells.map((c) => `<div class="rv-cell">${c}</div>`).join('')}</div>`;
  }

  function buildFlow(r) {
    const s = r.settings, secs = r.data.sections.filter(visible);
    if (s.columns === 'two') {
      const main = [], side = [];
      secs.forEach((sec) => (sec.col === 'side' ? side : main).push(...sectionBlocks(r, sec)));
      return { two: true, main, side };
    }
    const flow = [];
    if (s.columns === 'mix') {
      let pending = [];
      const flush = () => { if (pending.length) { flow.push(rowBlock(pending)); pending = []; } };
      secs.forEach((sec) => {
        if (sec.col === 'side') { pending.push(sectionWhole(r, sec)); if (pending.length === 2) flush(); }
        else { flush(); flow.push(...sectionBlocks(r, sec)); }
      });
      flush();
    } else secs.forEach((sec) => flow.push(...sectionBlocks(r, sec)));
    return { two: false, main: flow, side: [] };
  }

  function pageHTML(r, th, { header, main, side, two, idx, total }) {
    const s = r.settings, p = r.data.personal;
    const foot = [];
    if (s.footerName) foot.push(`<span>${esc(p.name)}</span>`);
    if (s.footerEmail) foot.push(`<span>${esc(p.email)}</span>`);
    if (s.footerPage) foot.push(`<span>${idx + 1} / ${total}</span>`);
    const footer = foot.length ? `<footer class="rv-footer">${foot.join('')}</footer>` : '';
    return `<div class="${th.cls}" style="${th.style}" data-page="${idx}">${header ? headerHTML(r) : ''}` +
      `<div class="rv-body${two ? ' two' : ''}${idx > 0 ? ' cont' : ''}"><div class="rv-main">${main.join('')}</div>${two ? `<div class="rv-side">${side.join('')}</div>` : ''}</div>${footer}</div>`;
  }

  /* ---------- Pagination (measure real DOM, pack blocks greedily) ---------- */
  let host = null;
  function getHost() {
    if (!host || !host.isConnected) {
      host = document.createElement('div');
      host.setAttribute('aria-hidden', 'true');
      host.style.cssText = 'position:absolute;left:-10000px;top:0;visibility:hidden;pointer-events:none;';
      document.body.append(host);
    }
    return host;
  }
  function pack(heights, first, rest) {
    const pages = [[]]; let used = 0, cap = first;
    heights.forEach((h, i) => {
      if (used + h > cap && pages[pages.length - 1].length) { pages.push([]); used = 0; cap = rest; }
      pages[pages.length - 1].push(i); used += h;
    });
    return pages;
  }

  function layout(r) {
    const s = r.settings, th = theme(r), f = buildFlow(r), [, ph] = dims(r);
    const el = getHost();
    el.innerHTML = pageHTML(r, th, { header: true, main: f.main, side: f.side, two: f.two, idx: 0, total: 1 });
    const q = (sel) => [...el.querySelectorAll(sel)];
    const headerH = (el.querySelector('.rv-header') || { offsetHeight: 0 }).offsetHeight;
    const mainH = q('.rv-main > .rv-blk').map((b) => b.offsetHeight);
    const sideH = q('.rv-side > .rv-blk').map((b) => b.offsetHeight);
    el.innerHTML = '';
    const foot = s.footerName || s.footerEmail || s.footerPage ? 8 * MM : 0;
    const PH = ph * MM, my = s.marginY * MM;
    const first = Math.max(PH - headerH - 4 * MM - my - foot, 80);
    const rest = Math.max(PH - 2 * my - foot, 80);
    const pm = pack(mainH, first, rest), ps = f.two ? pack(sideH, first, rest) : [[]];
    const n = Math.max(pm.length, ps.length);
    return Array.from({ length: n }, (_, i) => ({
      main: (pm[i] || []).map((k) => f.main[k]), side: (ps[i] || []).map((k) => f.side[k]),
    })).map((p, i, arr) => ({ ...p, th, two: f.two, idx: i, total: arr.length }));
  }

  function pagesHTML(r) {
    return layout(r).map((p) => pageHTML(r, p.th, { header: p.idx === 0, main: p.main, side: p.side, two: p.two, idx: p.idx, total: p.total })).join('');
  }
  const firstPageHTML = (r) => {
    const p = layout(r)[0];
    return pageHTML(r, p.th, { header: true, main: p.main, side: p.side, two: p.two, idx: 0, total: p.total });
  };

  /* ---------- Plain text (TXT export + AI context) ---------- */
  function plainText(r) {
    const s = r.settings, p = r.data.personal, out = [];
    out.push(p.name, p.title, [p.email, p.phone, p.location, ...(p.links || []).map((l) => l.url)].filter(Boolean).join(' | '), '');
    r.data.sections.filter(visible).forEach((sec) => {
      out.push(sec.heading.toUpperCase());
      const S = SCHEMAS[sec.type];
      sec.entries.filter((e) => !e.hidden).forEach((e) => {
        if (sec.type === 'skills') out.push(`${e.label ? e.label + ': ' : ''}${e.text}`);
        else if (sec.type === 'summary') out.push(e.text);
        else {
          out.push([S.title && S.title(e), S.date && S.date(e, s), e.location].filter(Boolean).join(' — '));
          if (S.sub && S.sub(e)) out.push(S.sub(e));
          if (e.desc) out.push(e.desc);
        }
      });
      out.push('');
    });
    return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }

  RB.render = { pagesHTML, firstPageHTML, layout, dims, MM, plainText, descHTML, theme, PAGES };
})();

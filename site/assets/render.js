/* Renders the content published from /dashboard into the pages.
   The HTML files hold the same content as a fallback, so the site still works if the API is unreachable.
   Text formatting: *serif accent*  _accent_  **bold**  [link text](https://…)  and a new line for a line break. */
(() => {
  const DEFAULT_RESUME = 'assets/Lukhmaan-Shariff-Resume.pdf';

  /* ---------- where the content comes from ---------- */
  const params = new URLSearchParams(location.search);
  if (params.has('preview')) sessionStorage.setItem('lk-preview', '1');
  const previewing = sessionStorage.getItem('lk-preview') === '1';
  let content = null;
  const up = c => (window.LKUpgrade ? LKUpgrade(c) : c);
  const ready = (async () => {
    if (!location.protocol.startsWith('http')) return null;
    if (previewing) {
      try { const d = JSON.parse(localStorage.getItem('lk-preview-draft') || 'null'); if (d) return (content = up(d)); } catch {}
    }
    try {
      const r = await fetch('/api/content', { cache: 'no-store', credentials: 'omit' });
      if (r.status !== 200) return null;
      return (content = up(await r.json()));
    } catch { return null; }
  })();

  /* ---------- technology logos for the skill chips ---------- */
  const LOGOS = {
    java: 'java', python: 'python', javascript: 'javascript', js: 'javascript', c: 'c', 'c++': 'cplusplus', cpp: 'cplusplus',
    react: 'react', reactjs: 'react', html: 'html', html5: 'html', css: 'css', css3: 'css', tailwind: 'tailwind', tailwindcss: 'tailwind',
    springboot: 'spring', spring: 'spring', hibernate: 'hibernate', jdbc: 'jdbc', php: 'php', phpmail: 'php',
    sql: 'sql', mysql: 'mysql', postgresql: 'postgresql', postgres: 'postgresql', oracle: 'oracle', oraclesql: 'oracle',
    git: 'git', github: 'github', postman: 'postman', vscode: 'vscode', visualstudiocode: 'vscode', vite: 'vite',
    antigravity: 'antigravity', googleantigravity: 'antigravity', adobeexpress: 'adobeexpress', claude: 'claude', claudecode: 'claude', xampp: 'xampp',
  };
  const logoKey = name => {
    const n = String(name || '').toLowerCase().trim(), k = n.replace(/[^a-z0-9+]/g, '');
    return LOGOS[n] || LOGOS[k] || LOGOS[k.replace(/js$/, '')];
  };
  const logoImg = name => { const k = logoKey(name); return k ? `<img class="sk-logo" src="assets/tech/${k}.svg" alt="" width="18" height="18" loading="lazy" decoding="async">` : ''; };
  const skillChip = name => `<span class="skill${logoKey(name) ? ' has-logo' : ''}">${logoImg(name)}${esc(name)}</span>`;
  function decorate(scope = document) {
    scope.querySelectorAll('.skill:not(.has-logo)').forEach(el => {
      const html = logoImg(el.textContent);
      if (html) { el.insertAdjacentHTML('afterbegin', html); el.classList.add('has-logo'); }
    });
  }

  /* ---------- safe text + links ---------- */
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function safeUrl(u) {
    u = String(u || '').trim();
    if (!u) return '';
    if (/^(https?:|mailto:|tel:)/i.test(u)) return u;
    if (/^(\/(?!\/)|#|assets\/|[\w-]+\.html)/i.test(u)) return u;
    return '';
  }
  const attr = s => esc(s);
  function rich(s) {
    let t = esc(s).replace(/\s*\u2197/g, '');   // links glow on hover instead of showing an arrow
    t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label, u) => {
      const h = safeUrl(u.replace(/&amp;/g, '&'));
      return h ? `<a href="${attr(h)}"${/^https?:/i.test(h) ? ' target="_blank" rel="noopener"' : ''} class="ilink">${label}</a>` : label;
    });
    t = t.replace(/\*\*(.+?)\*\*/g, '<strong class="hl">$1</strong>')
         .replace(/\*(.+?)\*/g, '<span class="serif accent">$1</span>')
         .replace(/(^|[\s(>])_([^_\n]+?)_(?=[\s.,!?;:)<]|$)/g, '$1<span class="accent">$2</span>')
         .replace(/\n/g, '<br> ');
    return t;
  }
  const lines = s => String(s || '').split('\n').map(l => `<span class="line">${rich(l)}</span>`).join(' ');
  const get = (obj, path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
  const tags = list => (list || []).filter(Boolean).map(t => `<span class="tag">${esc(t)}</span>`).join('');
  const ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M13 5l7 7-7 7"/></svg>';

  const ICONS = {
    screen: '<rect x="3" y="4" width="18" height="14" rx="2"/><path d="M3 9h18M8 21h8"/>',
    api: '<path d="M8 4c-3 0-3 2-3 4s-2 4-2 4 2 0 2 4 0 4 3 4M16 4c3 0 3 2 3 4s2 4 2 4-2 0-2 4 0 4-3 4"/>',
    layout: '<path d="M4 6h16M4 12h16M4 18h10"/>',
    database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
    star: '<path d="M12 2l3 7h7l-5.5 4.5L18 21l-6-4-6 4 1.5-7.5L2 9h7z"/>',
    code: '<path d="M8 6l-6 6 6 6M16 6l6 6-6 6"/>',
    mobile: '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/>',
    rocket: '<path d="M5 15c-1.5 1.5-2 5-2 5s3.5-.5 5-2M9 15l-3-3c1-4 5-9 13-9 0 8-5 12-9 13z"/><circle cx="15" cy="9" r="1.5"/>',
  };
  const icon = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">${ICONS[k] || ICONS.star}</svg>`;

  /* ---------- list renderers ---------- */
  function media(p) {
    const m = p.media || {}, imgs = (m.images || []).filter(i => safeUrl(i.src));
    if (!imgs.length) return '';
    if (m.type === 'art') return `<div class="project-visual"><img src="${attr(safeUrl(imgs[0].src))}" alt="${attr(imgs[0].alt)}" loading="lazy" style="width:100%;height:100%;object-fit:cover"></div>`;
    const bar = `<div class="browser-bar"><i></i><i></i><i></i><span>${esc(imgs[0].url || m.label || p.name)}</span></div>`;
    if (imgs.length === 1) return `<div class="project-visual shot">${bar}<img src="${attr(safeUrl(imgs[0].src))}" alt="${attr(imgs[0].alt)}" loading="lazy"></div>`;
    return `<div class="project-visual shot">${bar}<div class="reel" data-reel>${
      imgs.map((i, n) => `<img${n ? '' : ' class="on"'} src="${attr(safeUrl(i.src))}" data-url="${attr(i.url || m.label || '')}" alt="${attr(i.alt)}" decoding="async"${n ? ' loading="lazy"' : ''}>`).join('')
    }<div class="reel-bar">${imgs.map(() => '<i></i>').join('')}</div></div></div>`;
  }
  const EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const SHIELD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z"/><path d="M8.8 12.2l2.2 2.2 4.3-4.5"/></svg>';
  const CHEV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
  // every picture of a certificate: the main image first, then any extra pages (they play like a short video)
  const certPics = c => [{ src: safeUrl(c.image), label: c.imageLabel || '' }, ...(c.slides || []).map(s => ({ src: safeUrl(s && s.src), label: (s && s.label) || '' }))].filter(p => p.src);
  function certCard(c, i = 0) {
    const pics = certPics(c), logo = safeUrl(c.logo), n = String(i + 1).padStart(2, '0');
    const view = `data-cert-view data-pics="${attr(JSON.stringify(pics))}" data-title="${attr(c.title)}"`;
    const details = (c.details || []).filter(Boolean).map(d => {
      const k = String(d).indexOf(':');
      return k > 0 ? `<div><dt>${esc(d.slice(0, k))}</dt><dd>${esc(d.slice(k + 1).trim())}</dd></div>` : `<div class="wide"><dd>${esc(d)}</dd></div>`;
    }).join('');
    const logoTile = logo ? `<span class="cert-logo"><img src="${attr(logo)}" alt="${attr(c.issuer)} logo" loading="lazy" draggable="false"></span>` : '';
    const badge = c.verifiable ? `<span class="cert-verified" title="Can be verified with the issuer">${SHIELD}Verifiable</span>` : '';
    const top = `<div class="cert-top">${logoTile}<span class="cert-kind">${esc(c.kind || 'Certificate')} · ${n}</span>${badge}</div>`;
    const meta = `<p class="cert-meta">${esc(c.issuer)}${c.issuer && c.date ? ' · ' : ''}${esc(c.date)}</p>`;
    const thumb = !pics.length ? '<span class="cert-ph">Certificate</span>'
      : pics.length === 1 ? `<img src="${attr(pics[0].src)}" alt="${attr(c.title)} certificate" loading="lazy" decoding="async" draggable="false">`
      : `<div class="cert-reel" data-reel>${pics.map((p, k) => `<img${k ? '' : ' class="on"'} src="${attr(p.src)}" alt="${attr(p.label || c.title)}" decoding="async" draggable="false"${k ? ' loading="lazy"' : ''}>`).join('')}<div class="reel-bar">${pics.map(() => '<i></i>').join('')}</div></div>`;
    // the "View details" popup is filled from this template
    const pop = `<template class="cert-pop">
            <div class="cd-head">${top}</div>
            <div class="cd-main">
              ${pics.length ? `<button type="button" class="cd-preview" ${view} aria-label="View certificate: ${attr(c.title)}"><img src="${attr(pics[0].src)}" alt="" draggable="false"><span>${EYE}View certificate${pics.length > 1 ? ` · ${pics.length} pages` : ''}</span></button>` : ''}
              <div class="cd-info"><h3 class="cd-title">${esc(c.title)}</h3>${meta}${c.text ? `<p class="cd-text">${rich(c.text)}</p>` : ''}</div>
            </div>
            ${details ? `<div class="cd-details"><span class="cd-label">Certificate details</span><dl>${details}</dl></div>` : ''}
          </template>`;
    return `<article class="cert-card reveal"${i % 2 ? ' style="transition-delay:.08s"' : ''}>
        <div class="cert-thumb">
          ${thumb}
          ${pics.length ? `<button type="button" class="cert-zoom" ${view}>View certificate ${EYE}</button>` : ''}
        </div>
        <div class="cert-body">
          ${top}
          <h3>${esc(c.title)}</h3>
          ${meta}
          ${c.text ? `<p class="cert-text">${rich(c.text)}</p>` : ''}
          <div class="cert-actions"><button type="button" class="btn ghost sm cert-toggle" aria-haspopup="dialog">View details ${CHEV}</button></div>
          ${pop}
        </div></article>`;
  }
  const liveBtn = link => safeUrl(link) ? `<div class="p-actions"><a href="${attr(safeUrl(link))}" target="_blank" rel="noopener" class="btn warm">Visit live site ${ARROW}</a></div>` : '';

  const LISTS = {
    'home.stats': (list) => list.map(s => {
      const num = /^\d+(\.\d+)?$/.test(String(s.value).trim());
      return `<div><b>${num ? `<span data-count="${attr(s.value)}">0</span>` : esc(s.value)}${esc(s.suffix)}</b><span>${esc(s.label)}</span></div>`;
    }).join(''),
    'home.marquee': (list) => { const one = list.map(t => `<span>${esc(t)}</span>`).join(''); return one + one; },
    'home.services': (list) => list.map((s, i) => {
      const size = [0, 3].includes(i % 4) ? 'b-wide' : 'b-third';
      const extra = (s.flow && s.flow.length)
        ? `<div class="flow" aria-label="${attr(s.flow.join(' to '))}">${s.flow.map(f => `<span>${esc(f)}</span>`).join('<i></i>')}</div>`
        : (s.tags && s.tags.length ? `<div class="tags">${tags(s.tags)}</div>` : '');
      return `<article class="card ${size} reveal"${i % 2 ? ' style="transition-delay:.08s"' : ''}>
        <div class="ico">${icon(s.icon)}</div><h3>${esc(s.title)}</h3><p>${rich(s.text)}</p>${extra ? `<div class="spacer"></div>${extra}` : ''}</article>`;
    }).join(''),
    'home.teams': (list) => list.map((t, i) => `<article class="card reveal"${i ? ` style="transition-delay:${(i * .08).toFixed(2)}s"` : ''}>
        <span class="t-when">${esc(t.dates)}</span>
        <h3>${safeUrl(t.url) ? `<a href="${attr(safeUrl(t.url))}" target="_blank" rel="noopener">${esc(t.company)}</a>` : esc(t.company)}</h3>
        <p>${rich(t.text)}</p><div class="spacer"></div><p class="credit">${rich(t.credit)}</p></article>`).join(''),
    'about.story': (list) => list.map(p => `<p>${rich(p)}</p>`).join(''),
    // entries with a score (the degree) get the big card; schooling without marks sits below as smaller cards
    'about.education': (list) => {
      const big = e => `<div class="card edu reveal" style="margin-top:1.6rem;padding:2.6rem">
        <div><span class="t-date">${esc(e.dates)}</span>
          <h3 style="font-size:clamp(1.5rem,3vw,2.2rem);margin:.6rem 0 .3rem">${esc(e.degree)}</h3>
          <p style="font-size:1.05rem;color:#a7a9ac">${esc(e.field)}</p><p>${esc(e.school)}</p></div>
        <div class="cgpa"><div class="num">${/^\d+(\.\d+)?$/.test(e.score) ? `<span data-count="${attr(e.score)}">0</span>` : esc(e.score)}</div><p>${esc(e.scoreLabel)}</p></div></div>`;
      const small = (e, i) => `<div class="card edu-sm reveal"${i % 2 ? ' style="transition-delay:.08s"' : ''}>
          <span class="t-date">${esc(e.dates)}</span><h3>${esc(e.degree)}</h3>
          ${e.field ? `<p class="edu-field">${esc(e.field)}</p>` : ''}<p>${esc(e.school)}</p></div>`;
      const withScore = list.filter(e => e.score), rest = list.filter(e => !e.score);
      return withScore.map(big).join('') + (rest.length ? `<div class="edu-row">${rest.map(small).join('')}</div>` : '');
    },
    'about.skills': (list) => list.map((g, i) => `<div class="card skill-group reveal"${i % 3 ? ` style="transition-delay:.${i % 3}s"` : ''}>
        <h4>${esc(g.group)}</h4><div class="skill-list">${(g.items || []).map(skillChip).join('')}</div></div>`).join(''),
    'about.certs': (list) => list.map((c, i) => `<div class="ach"><span class="medal">${String(i + 1).padStart(2, '0')}</span><div><h3 style="font-size:1.2rem;margin:0">${esc(c.title)}</h3><p>${esc(c.org)}</p></div></div>`).join(''),
    'about.languages': (list) => list.map(l => `<div class="ach"><span class="medal">${esc(l.code)}</span><div><h3 style="font-size:1.2rem;margin:0">${esc(l.name)}</h3><p>${esc(l.level)}</p></div></div>`).join(''),
    'work.projects': (list) => list.map((p, i) => `<article class="project reveal">
        <div class="p-info"><div class="p-head"><span class="idx">/${String(i + 1).padStart(2, '0')}</span>${p.live ? '<span class="live-pill">LIVE</span>' : ''}</div>
        <div><h3>${esc(p.name)}</h3><span class="kind">${esc(p.kind)}</span>${p.credit ? `<p class="credit-line">${rich(p.credit)}</p>` : ''}<div class="tags">${tags(p.tags)}</div></div>
        <ul>${(p.bullets || []).map(b => `<li>${rich(b)}</li>`).join('')}</ul>${p.live ? liveBtn(p.link) : ''}</div>
        ${media(p)}</article>`).join(''),
    'experience.jobs': (list) => list.map((j, i) => `<div class="t-item reveal"${i === list.length - 1 ? ' style="padding-bottom:0"' : ''}>
        <span class="t-date">${esc(j.dates)}</span>
        <h3>${safeUrl(j.url) ? `<a href="${attr(safeUrl(j.url))}" target="_blank" rel="noopener" style="color:inherit">${esc(j.company)}</a>` : esc(j.company)}</h3>
        <p class="t-role">${esc(j.role)}</p><ul>${(j.bullets || []).map(b => `<li>${rich(b)}</li>`).join('')}</ul>
        <div class="tags">${tags(j.tags)}</div></div>`).join(''),
    'experience.certificates': (list) => list.map(certCard).join(''),
    'experience.achievements': (list, el) => {
      const cta = el.querySelector('[data-keep]');
      return list.map((a, i) => `<div class="card reveal"${i % 2 ? ' style="transition-delay:.1s"' : ''}><div class="ach"><span class="medal">${esc(a.medal)}</span><div><h3>${esc(a.title)}</h3><p>${rich(a.text)}</p></div></div></div>`).join('')
        + (cta ? cta.outerHTML : '');
    },
  };

  function featured(c) {
    const p = (c.work.projects || []).find(x => x.name === c.home.featuredProject) || (c.work.projects || [])[0];
    if (!p) return '';
    const pills = (p.live ? '<span class="live-pill">LIVE</span>' : '') + (p.own ? '<span class="own-pill">Designed &amp; built by me</span>' : '');
    return `<article class="featured reveal"><div class="p-info">
        ${pills ? `<div style="display:flex;gap:.5rem;flex-wrap:wrap">${pills}</div>` : ''}
        <h3>${esc(p.name)}</h3><span class="kind" style="color:var(--accent);margin-top:.4rem">${esc(p.kind)}</span>
        <p class="muted" style="margin-top:1.2rem">${rich(p.summary || (p.bullets || [])[0] || '')}</p>
        <div class="tags">${tags(p.tags)}</div>${p.live ? liveBtn(p.link) : ''}</div>${media(p)}</article>`;
  }

  /* ---------- apply ---------- */
  function apply(scope, c = content) {
    if (!c || !scope) return;
    scope.querySelectorAll('[data-c]').forEach(el => {
      const v = get(c, el.dataset.c);
      if (v == null) return;
      const mode = el.dataset.mode;
      el.innerHTML = mode === 'lines' ? lines(v) : mode === 'text' ? esc(v) : rich(v);
      if (el.hasAttribute('data-hide-empty')) el.hidden = !String(v).trim();
    });
    scope.querySelectorAll('[data-list]').forEach(el => {
      const key = el.dataset.list;
      if (key === 'home.featured') { el.innerHTML = featured(c); return; }
      const list = get(c, key), fn = LISTS[key];
      if (Array.isArray(list) && fn) el.innerHTML = fn(list, el);
    });
    scope.querySelectorAll('[data-img]').forEach(el => { const v = safeUrl(get(c, el.dataset.img)); if (v) el.src = v; });
    applyGlobal(scope, c);   // contact links, résumé links and copy buttons inside this page
    decorate(scope);
  }

  function applyGlobal(doc = document, c = content) {
    if (!c || !c.site) return;
    const s = c.site;
    doc.querySelectorAll('[data-c^="site."]').forEach(el => { const v = get(c, el.dataset.c); if (v != null) el.textContent = v; });
    doc.querySelectorAll('[data-img^="site."]').forEach(el => { const v = safeUrl(get(c, el.dataset.img)); if (v) el.src = v; });
    const setHref = (sel, href) => href && doc.querySelectorAll(sel).forEach(a => { a.href = href; });
    if (s.email) setHref('a[href^="mailto:"]', 'mailto:' + s.email);
    doc.querySelectorAll('[data-copy-site]').forEach(b => { const v = s[b.dataset.copySite]; if (v) b.dataset.copy = v; });
    if (s.phoneIntl) setHref('a[href^="tel:"]', 'tel:+' + String(s.phoneIntl).replace(/\D/g, ''));
    if (s.phoneIntl) setHref('a[href*="wa.me/"]', `https://wa.me/${String(s.phoneIntl).replace(/\D/g, '')}?text=${encodeURIComponent(s.whatsappText || '')}`);
    setHref('a[href*="linkedin.com"]', safeUrl(s.linkedin));
    setHref('a[href*="instagram.com"]', safeUrl(s.instagram));
    setHref('a[href*="github.com"]', safeUrl(s.github));
    const cv = safeUrl(s.resume);
    if (cv && cv !== DEFAULT_RESUME) {
      doc.querySelectorAll('a[href$=".pdf"], a[href*="/api/media/"][href$=".pdf"]').forEach(a => { a.href = cv; });
      doc.querySelectorAll('iframe[data-src]').forEach(f => { f.dataset.src = cv + '#view=FitH&navpanes=0'; });
    }
  }

  /* ---------- preview badge ---------- */
  if (previewing) {
    addEventListener('DOMContentLoaded', () => {
      const b = document.createElement('div');
      b.className = 'lk-preview-badge';
      b.innerHTML = 'Preview of your unpublished changes <button type="button">Exit preview</button>';
      b.querySelector('button').onclick = () => { sessionStorage.removeItem('lk-preview'); location.href = location.pathname; };
      document.body.appendChild(b);
    });
  }

  window.LKRender = { ready, apply, applyGlobal, decorate, certCard, get content() { return content; } };
})();

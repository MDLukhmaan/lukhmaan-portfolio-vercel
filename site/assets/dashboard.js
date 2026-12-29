/* Portfolio dashboard: sign in, edit every section, confirm each change, publish. */
(() => {
  'use strict';
  const app = document.getElementById('app');
  const toasts = document.getElementById('toasts');

  /* =========================================================
     helpers
     ========================================================= */
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const el = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const clone = o => JSON.parse(JSON.stringify(o));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const getP = (o, p) => p.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o);
  const setP = (o, p, v) => { const ks = p.split('.'); const last = ks.pop(); const t = ks.reduce((x, k) => (x[k] ??= {}), o); t[last] = v; };
  const plain = s => String(s ?? '').replace(/\*\*|\*|(^|\s)_|_(\s|$)|\[([^\]]+)\]\([^)]*\)/g, (m, a, b, c) => c || a || b || '').replace(/\n/g, ' ');

  async function api(path, { method = 'GET', json, body, headers = {} } = {}) {
    const opts = { method, credentials: 'same-origin', headers: { 'x-lk-dashboard': '1', ...headers } };
    if (json !== undefined) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(json); }
    else if (body !== undefined) opts.body = body;
    let r;
    try {
      r = await fetch('/api/' + path, opts);
      // a read that hits a momentary server hiccup is simply tried again once
      if (r.status >= 500 && method === 'GET') { await new Promise(res => setTimeout(res, 600)); r = await fetch('/api/' + path, opts); }
    }
    catch { throw Object.assign(new Error('Could not reach the server. Check your connection.'), { status: 0 }); }
    let data = null;
    if (r.status !== 204 && !/json/i.test(r.headers.get('content-type') || '')) {
      // no API behind this site (e.g. a drag-and-drop deploy): the host answers with an HTML page
      throw Object.assign(new Error('The dashboard server is not running on this site.'), { status: r.status, noServer: true });
    }
    if (r.status !== 204) { try { data = await r.json(); } catch {} }
    if (!r.ok) {
      if (r.status === 401 && state.signedIn && path !== 'login') { sessionExpired(); }
      throw Object.assign(new Error((data && data.error) || `Request failed (${r.status})`), { status: r.status });
    }
    return data;
  }

  const I = {
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/>',
    home: '<path d="M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6h-6v6H4a1 1 0 01-1-1z"/>',
    about: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
    work: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 012-2h4a2 2 0 012 2v2"/>',
    exp: '<path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/>',
    contact: '<path d="M21 12a8 8 0 01-11.6 7.1L4 20l1-4.6A8 8 0 1121 12z"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    reply: '<path d="M9 17l-5-5 5-5"/><path d="M4 12h11a5 5 0 015 5v2"/>',
    history: '<path d="M3 12a9 9 0 103-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
    lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 018 0v3"/>',
    edit: '<path d="M4 20h4L20 8l-4-4L4 16z"/><path d="M14 6l4 4"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    publish: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="M3 3l18 18M10.6 5.1A10 10 0 0112 5c6.4 0 10 7 10 7a17 17 0 01-3.2 4M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a9.7 9.7 0 005.4-1.6"/><path d="M9.9 9.9a3 3 0 004.2 4.2"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 010 10h-3"/>',
    warn: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>',
    check: '<path d="M5 12l5 5 9-11"/>',
    out: '<path d="M15 4h4a1 1 0 011 1v14a1 1 0 01-1 1h-4M10 17l5-5-5-5M15 12H3"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
  };
  const ico = (k, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${I[k]}</svg>`;

  function toast(msg, kind = '') {
    const t = el(`<div class="toast ${kind}">${esc(msg)}</div>`);
    toasts.appendChild(t);
    setTimeout(() => { t.style.transition = 'opacity .3s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 300); }, kind === 'err' ? 5200 : 3200);
  }

  /* "Are you sure?" — resolves true/false */
  function confirmBox({ title, text, ok = 'Yes, continue', tone = 'warn' }) {
    return new Promise(resolve => {
      const okClass = tone === 'danger' ? 'b-danger' : tone === 'success' ? 'b-publish' : 'b-save';
      const icon = tone === 'danger' ? 'trash' : tone === 'success' ? 'publish' : 'warn';
      const m = el(`<div class="modal" role="alertdialog" aria-modal="true" aria-labelledby="cf-t">
        <div class="confirm"><div class="warn ${tone}">${ico(icon)}</div>
          <h3 id="cf-t">${esc(title)}</h3><p>${esc(text)}</p>
          <div class="acts"><button class="b b-ghost" data-no>Cancel</button><button class="b ${okClass}" data-yes>${esc(ok)}</button></div></div></div>`);
      const done = v => { m.remove(); document.removeEventListener('keydown', key); resolve(v); };
      const key = e => { if (e.key === 'Escape') done(false); };
      m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-no]')) done(false); if (e.target.closest('[data-yes]')) done(true); });
      document.addEventListener('keydown', key);
      document.body.appendChild(m);
      m.querySelector('[data-yes]').focus();
    });
  }

  /* =========================================================
     content schema: what the dashboard can edit
     ========================================================= */
  const F = (k, label, type = 'text', o = {}) => ({ k, label, type, ...o });
  const RICH = 'Formatting: *serif accent*  _accent_  **bold**  [link text](https://…)';
  const ICON_OPTS = [['screen', 'Screen'], ['api', 'API braces'], ['layout', 'Layout lines'], ['database', 'Database'], ['code', 'Code'], ['mobile', 'Phone'], ['rocket', 'Rocket'], ['star', 'Star']];
  const hero = (title) => ({ group: 'Page header', fields: [F('eyebrow', 'Small label'), F('title', 'Headline', 'textarea', { rich: true, hint: `${RICH}. A new line starts a new line in the headline.` }), F('lead', 'Intro text', 'textarea', { full: true, rich: true })] });

  const SECTIONS = [
    { id: 'site', title: 'Profile & links', icon: 'user', desc: 'Your name, contact details, social links and files used on every page.', blocks: [
      { group: 'Profile', fields: [F('name', 'Full name'), F('location', 'Location')] },
      { group: 'Contact & social', fields: [
        F('email', 'Email', 'email'), F('phoneDisplay', 'Phone (as shown on the site)'),
        F('phoneIntl', 'Phone for Call & WhatsApp', 'text', { hint: 'Digits with country code, e.g. 919108159768' }), F('instagramHandle', 'Instagram handle'),
        F('linkedin', 'LinkedIn URL', 'url'), F('instagram', 'Instagram URL', 'url'),
        F('github', 'GitHub URL', 'url'), F('githubHandle', 'GitHub username (as shown)'),
        F('whatsappText', 'WhatsApp greeting message', 'textarea', { full: true }),
      ] },
      { group: 'Photo & résumé', fields: [F('headerPhoto', 'Header photo (small round)', 'image', { full: true }), F('resume', 'Résumé PDF', 'file', { full: true, accept: 'application/pdf' })] },
    ] },
    { id: 'home', title: 'Overview page', icon: 'home', desc: 'The first page visitors see.', blocks: [
      { group: 'Hero', fields: [F('status', 'Status line', 'text', { full: true }), F('title', 'Headline', 'textarea', { rich: true, hint: 'Each line of text is one line of the big headline. ' + RICH }), F('lead', 'Intro paragraph', 'textarea', { rich: true })] },
      { list: 'stats', title: 'Hero numbers', name: 'number', item: [F('value', 'Number'), F('suffix', 'After the number', 'text', { hint: 'e.g. + (optional)' }), F('label', 'Label', 'text', { full: true })],
        sum: i => [`${i.value}${i.suffix || ''}`, i.label], blank: { value: '', suffix: '', label: '' } },
      { list: 'marquee', title: 'Scrolling skills strip', name: 'skill', strings: true, field: F('value', 'Skill') },
      { group: '"Who I am"', fields: [F('intro', 'Intro text', 'textarea', { full: true, rich: true, hint: RICH })] },
      { group: '"What I do" heading', fields: [F('servicesEyebrow', 'Small label'), F('servicesTitle', 'Heading', 'text', { hint: RICH }), F('servicesLead', 'Text', 'textarea', { full: true })] },
      { list: 'services', title: '"What I do" cards', name: 'card', item: [F('title', 'Title'), F('icon', 'Icon', 'select', { options: ICON_OPTS }), F('text', 'Text', 'textarea', { full: true, rich: true }), F('tags', 'Tags', 'tags', { full: true }), F('flow', 'Flow chips (optional, shown instead of tags)', 'tags', { full: true, hint: 'e.g. UI, API, DB' })],
        sum: i => [i.title, plain(i.text)], blank: { icon: 'star', title: '', text: '', tags: [], flow: [] } },
      { group: 'Featured project', fields: [F('featuredEyebrow', 'Small label'), F('featuredTitle', 'Heading', 'text', { hint: RICH }), F('featuredProject', 'Project to feature', 'select', { full: true, options: d => (d.work.projects || []).map(p => [p.name, p.name]), hint: 'Pick one of your projects from the Work page.' })] },
      { group: 'Internships heading', fields: [F('teamsEyebrow', 'Small label'), F('teamsTitle', 'Heading', 'text', { hint: RICH }), F('creditNote', 'Credit note under the cards', 'textarea', { full: true })] },
      { list: 'teams', title: 'Internship cards', name: 'internship', item: [F('company', 'Company'), F('url', 'Company website', 'url'), F('dates', 'Dates'), F('text', 'What you did', 'textarea', { full: true, rich: true }), F('credit', 'Credit line', 'textarea', { full: true, rich: true, hint: RICH })],
        sum: i => [i.company, i.dates], blank: { dates: '', company: '', url: '', text: '', credit: '' } },
      { group: 'Call to action', fields: [F('ctaEyebrow', 'Small label'), F('ctaTitle', 'Heading', 'text', { hint: RICH })] },
    ] },
    { id: 'about', title: 'About page', icon: 'about', desc: 'Your story, education, skills, certifications and languages.', blocks: [
      hero(),
      { group: 'Story', fields: [F('photo', 'Photo', 'image', { full: true }), F('caption', 'Photo caption'), F('born', 'Date of birth (shown under your name)', 'text', { hint: 'For example: Born 14 March 2004. Leave empty to hide it.' }), F('bigText', 'Big opening line', 'textarea', { rich: true, hint: RICH })] },
      { list: 'story', title: 'Story paragraphs', name: 'paragraph', strings: true, field: F('value', 'Paragraph', 'textarea', { rich: true, hint: RICH }) },
      { list: 'education', title: 'Education', name: 'education', item: [F('degree', 'Degree'), F('field', 'Field of study'), F('school', 'School / college', 'text', { full: true }), F('dates', 'Dates'), F('score', 'Score (e.g. 8.40), leave empty to hide marks'), F('scoreLabel', 'Score label (e.g. CGPA)')],
        sum: i => [i.degree, `${i.school} · ${i.dates}`], blank: { dates: '', degree: '', field: '', school: '', score: '', scoreLabel: 'CGPA' } },
      { group: 'Résumé card', fields: [F('resumeTitle', 'Heading', 'text', { hint: RICH }), F('resumeText', 'Text')] },
      { group: 'Skills heading', fields: [F('skillsEyebrow', 'Small label'), F('skillsTitle', 'Heading', 'text', { hint: RICH }), F('skillsLead', 'Text', 'textarea', { full: true })] },
      { list: 'skills', title: 'Skill groups', name: 'skill group', item: [F('group', 'Group name', 'text', { full: true }), F('items', 'Skills', 'tags', { full: true })],
        sum: i => [i.group, (i.items || []).join(', ')], blank: { group: '', items: [] } },
      { list: 'certs', title: 'Training & certifications', name: 'certification', item: [F('title', 'Course / certificate'), F('org', 'Organisation')], sum: i => [i.title, i.org], blank: { title: '', org: '' } },
      { list: 'languages', title: 'Languages', name: 'language', item: [F('code', 'Short code (e.g. EN)'), F('name', 'Language'), F('level', 'Level')], sum: i => [i.name, i.level], blank: { code: '', name: '', level: '' } },
    ] },
    { id: 'work', title: 'Work page', icon: 'work', desc: 'Your projects, with screenshots, links and credits.', blocks: [
      hero(),
      { list: 'projects', title: 'Projects', name: 'project', item: [
          F('name', 'Project name'), F('kind', 'Type (e.g. Web App · QR Generator)'),
          F('summary', 'Short summary (used when featured on the Overview)', 'textarea', { full: true, rich: true }),
          F('bullets', 'Bullet points (one per line)', 'lines', { full: true, hint: RICH }),
          F('tags', 'Tech tags', 'tags', { full: true }),
          F('live', 'Show LIVE badge and "Visit live site" button', 'bool'), F('own', 'Personal project ("Designed & built by me")', 'bool'),
          F('link', 'Live site URL', 'url', { full: true }),
          F('credit', 'Credit line (for company / client work)', 'textarea', { full: true, rich: true, hint: 'e.g. Built as an intern at [Windflex Creative](https://windflexcreative.com/).' }),
          F('media.type', 'Picture style', 'select', { options: [['screenshot', 'Screenshots in a browser window (2+ play like a video)'], ['art', 'Illustration, no browser window']] }),
          F('media.label', 'Address shown in the browser bar'),
          F('media.images', 'Pictures', 'list', { full: true, name: 'picture', item: [F('src', 'Image', 'image', { full: true }), F('url', 'Address shown for this picture'), F('alt', 'Description (for screen readers)')], blank: { src: '', url: '', alt: '' } }),
        ],
        sum: i => [i.name, i.kind], thumb: i => getP(i, 'media.images.0.src'), badge: i => (i.live ? 'LIVE' : ''),
        blank: { name: '', kind: '', live: false, own: true, link: '', credit: '', summary: '', tags: [], bullets: [], media: { type: 'screenshot', label: '', images: [] } },
        onRename: (d, oldName, newName) => { if (d.home.featuredProject === oldName) d.home.featuredProject = newName; } },
    ] },
    { id: 'experience', title: 'Experience page', icon: 'exp', desc: 'Internships, jobs and achievements.', blocks: [
      hero(),
      { list: 'jobs', title: 'Work history', name: 'job', item: [F('company', 'Company'), F('url', 'Company website', 'url'), F('role', 'Role'), F('dates', 'Dates'), F('bullets', 'What you did (one per line)', 'lines', { full: true, hint: RICH }), F('tags', 'Tags', 'tags', { full: true })],
        sum: i => [i.company, `${i.role} · ${i.dates}`], blank: { dates: '', company: '', url: '', role: '', bullets: [], tags: [] } },
      { group: 'Achievements heading', fields: [F('achEyebrow', 'Small label'), F('achTitle', 'Heading', 'text', { hint: RICH }), F('achLead', 'Text', 'textarea', { full: true })] },
      { list: 'achievements', title: 'Achievements', name: 'achievement', item: [F('medal', 'Badge (short, e.g. 1st)'), F('title', 'Title'), F('text', 'Description', 'textarea', { full: true, rich: true })],
        sum: i => [`${i.medal} · ${i.title}`, plain(i.text)], blank: { medal: '', title: '', text: '' } },
      { group: 'Certificates tab', fields: [F('certEyebrow', 'Small label'), F('certTitle', 'Heading', 'text', { hint: RICH }), F('certLead', 'Text', 'textarea', { full: true })] },
      { list: 'certificates', title: 'Certificates', name: 'certificate', item: [F('title', 'Certificate title', 'text', { full: true }), F('issuer', 'Issued by'), F('date', 'Date or period'), F('kind', 'Type (e.g. Internship, Course)'), F('verifiable', 'Show the VERIFIABLE badge', 'bool'), F('text', 'Description', 'textarea', { full: true, rich: true }),
          F('details', 'Details shown under "View details" (one per line, e.g. Reference no.: ABC/123)', 'lines', { full: true }),
          F('logo', 'Issuer logo (small square)', 'image', { full: true }), F('image', 'Certificate image (view only, no download)', 'image', { full: true }),
          F('imageLabel', 'Caption for this image (optional)'),
          F('slides', 'More pages / certificates (shown after the main image, play like a video)', 'list', { full: true, name: 'page', item: [F('src', 'Image', 'image', { full: true }), F('label', 'Caption')], blank: { src: '', label: '' } })],
        sum: i => [i.title, `${i.issuer} · ${i.date}`], thumb: i => i.logo || i.image, badge: i => (i.verifiable ? 'VERIFIABLE' : ''),
        blank: { title: '', issuer: '', date: '', kind: '', verifiable: true, text: '', details: [], logo: '', image: '' } },
    ] },
    { id: 'contact', title: 'Contact page', icon: 'contact', desc: 'The contact page text. Email, phone and links come from Profile & links.', blocks: [
      { group: 'Page header', fields: [F('eyebrow', 'Small label'), F('title', 'Headline', 'textarea', { rich: true, hint: RICH }), F('lead', 'Intro text', 'textarea', { full: true }), F('bigText', 'Big line above the contact details', 'textarea', { full: true, rich: true })] },
    ] },
  ];
  const EXTRA = [{ id: 'inbox', title: 'Inbox', icon: 'mail' }, { id: 'versions', title: 'Published versions', icon: 'history' }, { id: 'account', title: 'Account', icon: 'lock' }];

  /* =========================================================
     state
     ========================================================= */
  const state = { signedIn: false, email: '', published: null, base: null, draft: null, view: 'site', publishedAt: null };
  const DRAFT_KEY = 'lk-draft';
  const saveDraft = () => localStorage.setItem(DRAFT_KEY, JSON.stringify({ base: state.publishedAt || 'default', data: state.draft }));
  const dirty = id => (id ? !same(state.draft[id], state.base[id]) : !same(strip(state.draft), strip(state.base)));
  const strip = c => { const x = clone(c); delete x._meta; return x; };

  /* =========================================================
     auth screens
     ========================================================= */
  const brand = (sub = 'Portfolio dashboard') => `<div class="auth-brand"><span class="face"><img src="assets/face.jpg" alt=""></span><div><b>Lukhmaan<span class="grad">.</span></b><small>${esc(sub)}</small></div></div>`;
  const pwField = (name, label, auto) => `<label class="f"><span>${label}</span><div class="pw"><input class="in" type="password" name="${name}" autocomplete="${auto}" required><button type="button" data-eye aria-label="Show password">${ico('eye')}</button></div></label>`;
  function bindEyes(root) {
    root.querySelectorAll('[data-eye]').forEach(b => b.addEventListener('click', () => {
      const i = b.previousElementSibling, show = i.type === 'password';
      i.type = show ? 'text' : 'password'; b.innerHTML = ico(show ? 'eyeOff' : 'eye'); b.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    }));
  }
  const setMsg = (box, text, kind) => { box.textContent = text; box.className = `msg show ${kind}`; };

  function showLogin(note) {
    state.signedIn = false;
    app.innerHTML = `<main class="auth"><div class="auth-card">${brand()}
      <h1>Welcome <span class="serif grad">back.</span></h1><p class="sub">Sign in to edit and publish your portfolio.</p>
      <form novalidate>
        <div class="msg"></div>
        <label class="f"><span>Email (user ID)</span><input class="in" type="email" name="email" autocomplete="username" required></label>
        ${pwField('password', 'Password', 'current-password')}
        <div class="row-between"><span></span><button type="button" class="link" data-forgot>Forgot password?</button></div>
        <button class="b b-brand" type="submit" style="padding:.8rem">Sign in</button>
      </form></div></main>`;
    const form = app.querySelector('form'), box = form.querySelector('.msg');
    bindEyes(form);
    if (note) setMsg(box, note, note.startsWith('Your password') ? 'ok' : 'err');
    form.email.focus();
    app.querySelector('[data-forgot]').onclick = () => showForgot(form.email.value);
    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (!form.email.value.trim() || !form.password.value) return setMsg(box, 'Enter your email and password.', 'err');
      const btn = form.querySelector('[type=submit]'); btn.disabled = true; btn.innerHTML = '<span class="spinner" style="width:18px;height:18px;border-width:2px"></span>';
      try {
        const r = await api('login', { method: 'POST', json: { email: form.email.value.trim(), password: form.password.value } });
        state.email = r.email; await startApp();
      } catch (err) { setMsg(box, err.message, 'err'); btn.disabled = false; btn.textContent = 'Sign in'; form.password.select(); }
    });
  }

  function showForgot(prefill = '') {
    app.innerHTML = `<main class="auth"><div class="auth-card">${brand('Reset password')}
      <h1>Forgot your <span class="serif grad">password?</span></h1><p class="sub">Enter your email. If it matches the dashboard account, we'll send a one-time reset link that works for 30 minutes.</p>
      <form novalidate><div class="msg"></div>
        <label class="f"><span>Email</span><input class="in" type="email" name="email" autocomplete="username" required value="${esc(prefill)}"></label>
        <button class="b b-brand" type="submit" style="padding:.8rem">Send reset link</button>
        <div class="row-between"><button type="button" class="link" data-back>← Back to sign in</button></div>
      </form></div></main>`;
    const form = app.querySelector('form'), box = form.querySelector('.msg');
    form.email.focus();
    app.querySelector('[data-back]').onclick = () => showLogin();
    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.value.trim())) return setMsg(box, 'Enter a valid email address.', 'err');
      const btn = form.querySelector('[type=submit]'); btn.disabled = true;
      try { const r = await api('forgot', { method: 'POST', json: { email: form.email.value.trim() } }); setMsg(box, r.message, 'ok'); btn.textContent = 'Link sent'; }
      catch (err) { setMsg(box, err.message, 'err'); btn.disabled = false; }
    });
  }

  const RULES = [[p => p.length >= 10, 'At least 10 characters'], [p => /[a-z]/.test(p) && /[A-Z]/.test(p), 'Upper and lower case letters'], [p => /\d/.test(p), 'A number'], [p => /[^A-Za-z0-9]/.test(p), 'A symbol (e.g. @ # !)']];
  const checklist = () => `<ul class="checks">${RULES.map(r => `<li>${r[1]}</li>`).join('')}</ul>`;
  function liveChecks(input, list) { const upd = () => [...list.children].forEach((li, n) => li.classList.toggle('ok', RULES[n][0](input.value))); input.addEventListener('input', upd); upd(); }
  const strong = p => RULES.every(r => r[0](p));

  function showReset(token) {
    app.innerHTML = `<main class="auth"><div class="auth-card">${brand('Reset password')}
      <h1>Choose a new <span class="serif grad">password.</span></h1><p class="sub">This link works once. After saving, every device that was signed in is signed out.</p>
      <form novalidate><div class="msg"></div>
        ${pwField('password', 'New password', 'new-password')}${checklist()}
        ${pwField('again', 'Repeat new password', 'new-password')}
        <button class="b b-brand" type="submit" style="padding:.8rem">Save new password</button>
        <div class="row-between"><button type="button" class="link" data-back>← Back to sign in</button></div>
      </form></div></main>`;
    const form = app.querySelector('form'), box = form.querySelector('.msg');
    bindEyes(form); liveChecks(form.password, form.querySelector('.checks'));
    const leave = () => history.replaceState(null, '', location.pathname);
    app.querySelector('[data-back]').onclick = () => { leave(); showLogin(); };
    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (!strong(form.password.value)) return setMsg(box, 'The new password does not meet every rule yet.', 'err');
      if (form.password.value !== form.again.value) return setMsg(box, 'The two passwords do not match.', 'err');
      if (!(await confirmBox({ title: 'Change your password?', text: 'Your old password will stop working and you will be signed out everywhere.', ok: 'Yes, change it' }))) return;
      try { await api('reset', { method: 'POST', json: { token, password: form.password.value } }); leave(); showLogin('Your password was changed. Sign in with the new one.'); }
      catch (err) { setMsg(box, err.message, 'err'); }
    });
  }

  function showNoServer() {
    app.innerHTML = `<main class="auth"><div class="auth-card">${brand()}
      <h1>Dashboard is <span class="serif grad">offline.</span></h1>
      <p class="sub">This copy of the site was uploaded without its server part (only the static files), so signing in, publishing and the inbox are switched off. Your public pages work normally.</p>
      <p class="sub">To turn the dashboard on, deploy the full project to Vercel, connect the database and add the environment variables (see SETUP.md).</p>
      <a class="b b-brand" href="index.html" style="padding:.8rem;text-decoration:none">Go to the website</a></div></main>`;
  }

  function sessionExpired() {
    if (!state.signedIn) return;
    state.signedIn = false;
    document.querySelectorAll('.modal').forEach(m => m.remove());
    showLogin('Your session ended. Sign in again; your unpublished changes are kept.');
  }

  /* =========================================================
     app
     ========================================================= */
  async function loadContent() {
    const pub = await api('content');
    state.published = pub;
    state.publishedAt = pub && pub._meta ? pub._meta.publishedAt : null;
    if (!pub) {
      const r = await fetch('content/default.json', { cache: 'no-store' });
      state.base = await r.json();
    } else state.base = strip(pub);
    if (window.LKUpgrade) LKUpgrade(state.base);   // newer site features (GitHub, skill groups…) on top of what was published
    let restored = false;
    try {
      const saved = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
      if (saved && saved.base === (state.publishedAt || 'default') && saved.data && !same(saved.data, state.base)) { state.draft = saved.data; restored = true; }
    } catch {}
    if (!state.draft) state.draft = clone(state.base);
    if (restored) toast('Restored your unpublished changes from last time.');
  }

  async function startApp() {
    state.signedIn = true;
    app.innerHTML = '<div class="boot"><span class="spinner"></span></div>';
    try { await loadContent(); } catch (err) { toast(err.message, 'err'); }
    if (!state.draft) return;
    renderShell();
    loadInbox().catch(() => {});
  }

  /* ---------- inbox (contact-form messages) ---------- */
  const inbox = { list: null, mail: true, open: null };
  async function loadInbox() {
    const r = await api('messages');
    inbox.list = r.messages; inbox.mail = r.mail;
    updateCount();
    return r;
  }
  function updateCount() {
    const b = app.querySelector('[data-go="inbox"] .count'); if (!b || !inbox.list) return;
    const n = inbox.list.filter(m => !m.read).length;
    b.hidden = !n; b.textContent = n > 99 ? '99+' : n;
  }
  const when = iso => {
    const d = new Date(iso), now = new Date(), mins = (now - d) / 60000;
    if (mins < 1) return 'just now';
    if (mins < 60) return `${Math.floor(mins)} min ago`;
    if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    return d.toLocaleDateString([], { day: 'numeric', month: 'short', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
  };

  async function renderInbox(box) {
    box.appendChild(el('<p class="muted" style="font-size:.88rem;margin-top:-.2rem">Messages people send with the contact form on your site. Every message is saved here, even if the email notification fails.</p>'));
    const p = el(`<section class="panel"><div class="panel-h"><div><h3>Messages</h3><p class="sub-count">Loading…</p></div>
      <button class="b b-ghost b-sm" data-refresh>${ico('undo')}Refresh</button></div><div class="rows"><div class="empty"><span class="spinner" style="width:18px;height:18px;border-width:2px"></span></div></div></section>`);
    box.appendChild(p);
    const draw = () => {
      const rows = p.querySelector('.rows'), list = inbox.list || [];
      const unread = list.filter(m => !m.read).length;
      p.querySelector('.sub-count').textContent = `${list.length} message${list.length === 1 ? '' : 's'}${unread ? ` · ${unread} unread` : ''}`;
      box.querySelector('.mail-warn')?.remove();
      if (!inbox.mail) p.before(el(`<div class="msg show err mail-warn">Email is not set up on the server yet, so you won't get an email for new messages. They still arrive here. (Add SMTP_USER and SMTP_PASS, or RESEND_API_KEY, in Vercel.)</div>`));
      rows.innerHTML = list.length ? '' : '<div class="empty">No messages yet. When someone uses your contact form, it shows up here.</div>';
      list.forEach(m => {
        const open = inbox.open === m.id;
        const r = el(`<div class="msg-item${m.read ? '' : ' unread'}${open ? ' open' : ''}">
          <button class="msg-head" aria-expanded="${open}"><i class="ud" aria-hidden="true"></i>
            <span class="who"><b>${esc(m.name)}</b><small>${esc(m.email)}</small></span>
            <span class="topic">${esc(m.topic)}</span><span class="time" title="${esc(new Date(m.at).toLocaleString())}">${esc(when(m.at))}</span>
            <span class="preview">${esc(m.message.replace(/\s+/g, ' ').slice(0, 140))}</span></button>
          ${open ? `<div class="msg-body"><div class="msg-text"></div>
            <div class="msg-meta">${esc(new Date(m.at).toLocaleString())}${m.emailed ? ' · emailed to you' : ''}</div>
            <div class="msg-acts">
              <a class="b b-save b-sm" data-reply>${ico('reply')}Reply by email</a>
              <button class="b b-ghost b-sm" data-toggle>${ico('mail')}Mark as ${m.read ? 'unread' : 'read'}</button>
              <button class="b b-delete b-sm" data-del>${ico('trash')}Delete</button></div></div>` : ''}</div>`);
        if (open) {
          r.querySelector('.msg-text').textContent = m.message;      // shown as plain text, never HTML
          const subject = `Re: ${m.topic}`;
          const body = `Hi ${m.name.split(' ')[0]},\n\n\n\n— Lukhmaan\n\n> ${m.message.split('\n').join('\n> ')}`;
          r.querySelector('[data-reply]').href = `mailto:${m.email.replace(/[^\w.+@-]/g, '')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
          r.querySelector('[data-toggle]').onclick = () => setRead(m, !m.read);
          r.querySelector('[data-del]').onclick = async () => {
            if (!(await confirmBox({ tone: 'danger', title: 'Delete this message?', text: `The message from ${m.name} will be deleted for good. This cannot be undone.`, ok: 'Yes, delete' }))) return;
            try { await api('messages/' + m.id, { method: 'DELETE' }); inbox.list = inbox.list.filter(x => x.id !== m.id); inbox.open = null; updateCount(); draw(); toast('Message deleted.', 'ok'); }
            catch (err) { toast(err.message, 'err'); }
          };
        }
        r.querySelector('.msg-head').onclick = () => {
          inbox.open = open ? null : m.id; draw();
          if (!open && !m.read) setRead(m, true, true);
        };
        rows.appendChild(r);
      });
    };
    const setRead = async (m, read, quiet) => {
      try { await api('messages/' + m.id, { method: 'PATCH', json: { read } }); m.read = read; updateCount(); draw(); if (!quiet) toast(read ? 'Marked as read.' : 'Marked as unread.', 'ok'); }
      catch (err) { toast(err.message, 'err'); }
    };
    const refresh = async () => { try { await loadInbox(); draw(); } catch (err) { p.querySelector('.rows').innerHTML = `<div class="empty">${esc(err.message)}</div>`; } };
    p.querySelector('[data-refresh]').onclick = refresh;
    if (inbox.list) draw();
    refresh();
  }

  function renderShell() {
    app.innerHTML = `<div class="shell">
      <aside class="side">${brand()}
        ${[...SECTIONS, ...EXTRA].map(s => `<button class="nav-btn" data-go="${s.id}">${ico(s.icon)}<span>${esc(s.title)}</span>${SECTIONS.includes(s) ? '<i class="dot" hidden></i>' : s.id === 'inbox' ? '<b class="count" hidden></b>' : ''}</button>`).join('')}
        <div class="spacer"></div><div class="who">Signed in as ${esc(state.email)}</div>
        <button class="nav-btn" data-logout>${ico('out')}<span>Sign out</span></button>
      </aside>
      <div class="main">
        <header class="top"><h2></h2><div class="top-acts">
          <span class="state"><i></i><span></span></span>
          <button class="b b-ghost" data-preview>${ico('eye')}Preview</button>
          <button class="b b-ghost" data-discard style="color:#fca5a5">${ico('undo')}Discard</button>
          <button class="b b-publish" data-publish>${ico('publish')}Publish</button></div>
        </header>
        <div class="content"></div>
      </div></div>`;
    app.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { state.view = b.dataset.go; renderView(); scrollTo(0, 0); });
    app.querySelector('[data-logout]').onclick = logout;
    app.querySelector('[data-publish]').onclick = publish;
    app.querySelector('[data-discard]').onclick = discard;
    app.querySelector('[data-preview]').onclick = preview;
    renderView();
  }

  function refreshStatus() {
    const d = dirty();
    const st = app.querySelector('.state'); if (!st) return;
    st.classList.toggle('dirty', d);
    st.querySelector('span').textContent = d ? 'Unpublished changes' : 'Live';
    st.title = state.publishedAt ? 'Last published ' + new Date(state.publishedAt).toLocaleString() : 'The site shows its built-in content (nothing published yet)';
    app.querySelector('[data-publish]').disabled = !d;
    app.querySelector('[data-discard]').disabled = !d;
    SECTIONS.forEach(s => { const dot = app.querySelector(`[data-go="${s.id}"] .dot`); if (dot) dot.hidden = !dirty(s.id); });
  }

  function renderView() {
    app.querySelectorAll('[data-go]').forEach(b => b.classList.toggle('on', b.dataset.go === state.view));
    const box = app.querySelector('.content');
    const sec = SECTIONS.find(s => s.id === state.view);
    const extra = EXTRA.find(s => s.id === state.view);
    app.querySelector('.top h2').textContent = (sec || extra).title;
    box.innerHTML = '';
    if (sec) {
      if (sec.desc) box.appendChild(el(`<p class="muted" style="font-size:.88rem;margin-top:-.2rem">${esc(sec.desc)}</p>`));
      sec.blocks.forEach(b => box.appendChild(b.list ? listPanel(sec, b) : groupPanel(sec, b)));
    } else if (state.view === 'inbox') renderInbox(box);
    else if (state.view === 'versions') renderVersions(box);
    else renderAccount(box);
    refreshStatus();
  }

  /* ---------- a group of single fields ---------- */
  function groupPanel(sec, block) {
    const data = state.draft[sec.id];
    const temp = {}; block.fields.forEach(f => setP(temp, f.k, clone(getP(data, f.k) ?? '')));
    const p = el(`<section class="panel"><div class="panel-h"><div><h3>${esc(block.group)}</h3></div></div><div class="grid"></div>
      <div class="panel-foot"><span class="note">Unsaved edits in this box</span><button class="b b-ghost b-sm" data-reset>${ico('undo')}Undo</button><button class="b b-save b-sm" data-save>${ico('check')}Save changes</button></div></section>`);
    const grid = p.querySelector('.grid');
    const changed = () => { const c = block.fields.some(f => !same(getP(temp, f.k), getP(data, f.k) ?? '')); p.classList.toggle('changed', c); return c; };
    block.fields.forEach(f => grid.appendChild(field(f, temp, changed)));
    changed();
    p.querySelector('[data-reset]').onclick = () => { p.replaceWith(groupPanel(sec, block)); };
    p.querySelector('[data-save]').onclick = async () => {
      if (!changed()) return toast('Nothing to save in this box.');
      if (!(await confirmBox({ title: 'Save these changes?', text: `"${block.group}" will be updated in your draft. Visitors see it after you press Publish.`, ok: 'Yes, save' }))) return;
      block.fields.forEach(f => setP(data, f.k, clone(getP(temp, f.k))));
      saveDraft(); toast('Saved to your draft. Publish when you are ready.', 'ok');
      p.replaceWith(groupPanel(sec, block)); refreshStatus();
    };
    return p;
  }

  /* ---------- a list (add / edit / delete / reorder) ---------- */
  function listPanel(sec, block) {
    const list = (state.draft[sec.id][block.list] ??= []);
    const p = el(`<section class="panel"><div class="panel-h"><div><h3>${esc(block.title)}</h3><p>${list.length} ${esc(block.name)}${list.length === 1 ? '' : 's'}</p></div>
      <button class="b b-add b-sm" data-add>${ico('plus')}Add ${esc(block.name)}</button></div><div class="rows"></div></section>`);
    const rows = p.querySelector('.rows');
    if (!list.length) rows.appendChild(el(`<div class="empty">No ${esc(block.name)}s yet. Press "Add ${esc(block.name)}" to create one.</div>`));
    list.forEach((item, n) => {
      const [title, sub] = block.strings ? [plain(item), ''] : block.sum(item);
      const thumb = block.thumb && block.thumb(item);
      const badge = block.badge && block.badge(item);
      const r = el(`<div class="row">
        <div class="move"><button data-up aria-label="Move up" ${n ? '' : 'disabled'}>▲</button><button data-down aria-label="Move down" ${n < list.length - 1 ? '' : 'disabled'}>▼</button></div>
        <span class="idx">${String(n + 1).padStart(2, '0')}</span>
        ${thumb ? `<span class="thumb" style="background-image:url('${esc(thumb)}')"></span>` : ''}
        <div class="txt"><b>${esc(plain(title) || '(untitled)')}${badge ? `<span class="pill">${esc(badge)}</span>` : ''}</b>${sub ? `<small>${esc(plain(sub))}</small>` : ''}</div>
        <div class="acts"><button class="b b-edit b-sm" data-edit>${ico('edit')}Edit</button><button class="b b-delete b-sm" data-del>${ico('trash')}Delete</button></div></div>`);
      r.querySelector('[data-edit]').onclick = () => editItem(sec, block, n);
      r.querySelector('[data-del]').onclick = async () => {
        if (!(await confirmBox({ tone: 'danger', title: `Delete this ${block.name}?`, text: `"${plain(title) || 'untitled'}" will be removed from your draft. It disappears from the live site when you publish.`, ok: 'Yes, delete' }))) return;
        list.splice(n, 1); saveDraft(); toast(`${cap(block.name)} deleted from your draft.`, 'ok'); rerender(p, sec, block);
      };
      const move = d => { const [x] = list.splice(n, 1); list.splice(n + d, 0, x); saveDraft(); rerender(p, sec, block); };
      r.querySelector('[data-up]').onclick = () => move(-1);
      r.querySelector('[data-down]').onclick = () => move(1);
      rows.appendChild(r);
    });
    p.querySelector('[data-add]').onclick = () => editItem(sec, block, -1);
    return p;
  }
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  function rerender(p, sec, block) { p.replaceWith(listPanel(sec, block)); refreshStatus(); }

  function editItem(sec, block, n) {
    const list = state.draft[sec.id][block.list];
    const isNew = n < 0;
    const temp = block.strings ? { value: isNew ? '' : list[n] } : clone(isNew ? block.blank : list[n]);
    const fields = block.strings ? [block.field] : block.item;
    const oldName = !isNew && temp.name;
    const m = el(`<div class="modal" role="dialog" aria-modal="true"><div class="sheet">
      <div class="sheet-h"><h3>${isNew ? 'Add' : 'Edit'} ${esc(block.name)}</h3><button class="b-icon" data-x aria-label="Close">${ico('x')}</button></div>
      <div class="sheet-b"><div class="grid"></div></div>
      <div class="sheet-f"><button class="b b-ghost" data-x>Cancel</button><button class="b ${isNew ? 'b-add' : 'b-save'}" data-ok>${ico(isNew ? 'plus' : 'check')}${isNew ? 'Add ' + esc(block.name) : 'Save changes'}</button></div></div></div>`);
    const grid = m.querySelector('.grid');
    fields.forEach(f => grid.appendChild(field(f, temp, () => {})));
    const close = () => { m.remove(); document.removeEventListener('keydown', key); };
    const key = e => { if (e.key === 'Escape' && !document.querySelector('.confirm')) tryClose(); };
    const tryClose = async () => {
      const orig = block.strings ? { value: isNew ? '' : list[n] } : (isNew ? block.blank : list[n]);
      if (!same(temp, orig) && !(await confirmBox({ title: 'Close without saving?', text: 'Your edits in this window will be lost.', ok: 'Yes, close' }))) return;
      close();
    };
    m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-x]')) tryClose(); });
    document.addEventListener('keydown', key);
    m.querySelector('[data-ok]').onclick = async () => {
      const first = fields[0];
      const v = getP(temp, first.k);
      if (!String(v ?? '').trim()) { toast(`Fill in "${first.label}" first.`, 'err'); grid.querySelector('.in')?.focus(); return; }
      const label = plain(block.strings ? temp.value : block.sum(temp).filter(Boolean).join(' · '));
      if (!(await confirmBox(isNew
        ? { title: `Add this ${block.name}?`, text: `"${label}" will be added to your draft. Visitors see it after you press Publish.`, ok: 'Yes, add it', tone: 'success' }
        : { title: 'Save these changes?', text: `"${label}" will be updated in your draft. Visitors see it after you press Publish.`, ok: 'Yes, save' }))) return;
      const value = block.strings ? temp.value : temp;
      if (isNew) list.push(value); else list[n] = value;
      if (block.onRename && oldName && oldName !== temp.name) block.onRename(state.draft, oldName, temp.name);
      saveDraft(); close();
      toast(isNew ? `${cap(block.name)} added to your draft.` : 'Changes saved to your draft.', 'ok');
      renderView();
    };
    document.body.appendChild(m);
    m.querySelector('.in')?.focus();
  }

  /* ---------- form fields ---------- */
  function field(f, obj, onChange) {
    const wrap = el(`<label class="f${f.full || ['textarea', 'lines', 'tags', 'list', 'image', 'file'].includes(f.type) ? ' full' : ''}"><span>${esc(f.label)}</span></label>`);
    const val = () => getP(obj, f.k);
    const set = v => { setP(obj, f.k, v); onChange(); };
    let input;
    switch (f.type) {
      case 'textarea':
        input = el(`<textarea class="in" rows="${f.rich ? 3 : 3}"></textarea>`); input.value = val() ?? ''; input.oninput = () => set(input.value); break;
      case 'lines':
        input = el('<textarea class="in" rows="4"></textarea>'); input.value = (val() || []).join('\n');
        input.oninput = () => set(input.value.split('\n').map(s => s.trim()).filter(Boolean)); break;
      case 'select': {
        const opts = typeof f.options === 'function' ? f.options(state.draft) : f.options;
        input = el(`<select class="in">${opts.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('')}</select>`);
        if (val() != null && !opts.some(o => o[0] === val())) input.prepend(el(`<option value="${esc(val())}">${esc(val())} (not found)</option>`));
        input.value = val() ?? (opts[0] || [''])[0]; if (val() == null) setP(obj, f.k, input.value);
        input.onchange = () => set(input.value); break;
      }
      case 'bool': {
        const t = el(`<label class="toggle full"><input type="checkbox"><span>${esc(f.label)}</span></label>`);
        const cb = t.querySelector('input'); cb.checked = !!val(); cb.onchange = () => set(cb.checked);
        return t;
      }
      case 'tags': input = chips(val() || [], v => set(v)); break;
      case 'image': case 'file': input = uploader(f, val() || '', v => set(v)); break;
      case 'list': input = subList(f, val() || [], v => set(v)); break;
      default:
        input = el(`<input class="in" type="${f.type === 'email' ? 'email' : f.type === 'url' ? 'url' : 'text'}">`);
        if (f.type === 'url') input.placeholder = 'https://';
        input.value = val() ?? ''; input.oninput = () => set(input.value);
    }
    wrap.appendChild(input);
    if (f.hint) wrap.appendChild(el(`<small>${esc(f.hint)}</small>`));
    return wrap;
  }

  function chips(values, onSet) {
    const vals = [...values];
    const box = el('<div class="chips-in"><input type="text" placeholder="Type and press Enter"></div>');
    const input = box.querySelector('input');
    const draw = () => {
      box.querySelectorAll('.chip').forEach(c => c.remove());
      vals.forEach((v, i) => {
        const c = el(`<span class="chip">${esc(v)}<button type="button" aria-label="Remove ${esc(v)}">×</button></span>`);
        c.querySelector('button').onclick = e => { e.preventDefault(); vals.splice(i, 1); draw(); onSet([...vals]); };
        box.insertBefore(c, input);
      });
    };
    const add = () => { const parts = input.value.split(',').map(s => s.trim()).filter(Boolean); if (!parts.length) return; vals.push(...parts); input.value = ''; draw(); onSet([...vals]); };
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); }
      else if (e.key === 'Backspace' && !input.value && vals.length) { vals.pop(); draw(); onSet([...vals]); }
    });
    input.addEventListener('blur', add);
    box.addEventListener('click', e => { if (e.target === box) input.focus(); });
    draw();
    return box;
  }

  function uploader(f, value, onSet) {
    const isPdf = f.type === 'file';
    const accept = f.accept || 'image/jpeg,image/png,image/webp,image/gif';
    const box = el(`<div class="upload"><span class="thumb"></span><div class="grow">
      <input class="in" type="text" placeholder="${isPdf ? 'assets/file.pdf or an uploaded file' : 'assets/photo.jpg or an uploaded image'}">
      <div class="acts"><button type="button" class="b b-ghost b-sm" data-up>${ico('upload')}Upload ${isPdf ? 'PDF' : 'image'}</button>
      ${isPdf ? '<a class="b b-ghost b-sm" data-open target="_blank" rel="noopener">Open</a>' : ''}
      <input type="file" hidden accept="${accept}"></div></div></div>`);
    const text = box.querySelector('.in'), thumb = box.querySelector('.thumb'), file = box.querySelector('[type=file]'), open = box.querySelector('[data-open]');
    const paint = v => {
      if (isPdf) { thumb.textContent = 'PDF'; if (open) open.href = v || '#'; }
      else { thumb.style.backgroundImage = v ? `url('${v.replace(/'/g, '%27')}')` : ''; thumb.textContent = v ? '' : 'none'; }
    };
    text.value = value; paint(value);
    text.oninput = () => { paint(text.value.trim()); onSet(text.value.trim()); };
    box.querySelector('[data-up]').onclick = () => file.click();
    file.onchange = async () => {
      const fl = file.files[0]; if (!fl) return;
      if (fl.size > 4 * 1024 * 1024) { toast('That file is over 4 MB. Please use a smaller one.', 'err'); return; }
      const btn = box.querySelector('[data-up]'); btn.disabled = true; btn.textContent = 'Uploading…';
      try {
        const r = await api('media', { method: 'POST', body: fl, headers: { 'Content-Type': fl.type, 'x-file-name': encodeURIComponent(fl.name) } });
        text.value = r.url; paint(r.url); onSet(r.url); toast('Uploaded.', 'ok');
      } catch (err) { toast(err.message, 'err'); }
      finally { btn.disabled = false; btn.innerHTML = `${ico('upload')}Upload ${isPdf ? 'PDF' : 'image'}`; file.value = ''; }
    };
    return box;
  }

  function subList(f, values, onSet) {
    const items = clone(values);
    const box = el('<div class="sub"></div>');
    const draw = () => {
      box.innerHTML = '';
      items.forEach((it, i) => {
        const card = el(`<div class="sub-item"><div class="sub-h"><span>${esc(cap(f.name))} ${i + 1}</span><button type="button" class="b b-delete b-sm">${ico('trash')}Remove</button></div><div class="grid"></div></div>`);
        f.item.forEach(sf => card.querySelector('.grid').appendChild(field(sf, it, () => onSet(clone(items)))));
        card.querySelector('.b-delete').onclick = async () => {
          if (!(await confirmBox({ tone: 'danger', title: `Remove this ${f.name}?`, text: 'It is removed from this item when you save.', ok: 'Yes, remove' }))) return;
          items.splice(i, 1); onSet(clone(items)); draw();
        };
        box.appendChild(card);
      });
      const add = el(`<button type="button" class="b b-add b-sm" style="justify-self:start">${ico('plus')}Add ${esc(f.name)}</button>`);
      add.onclick = () => { items.push(clone(f.blank)); onSet(clone(items)); draw(); };
      box.appendChild(add);
    };
    draw();
    return box;
  }

  /* ---------- publish / discard / preview ---------- */
  async function publish() {
    if (!dirty()) return;
    if (!(await confirmBox({ tone: 'success', title: 'Publish your changes?', text: 'Your live portfolio updates for every visitor right away. The current live version is kept under Published versions.', ok: 'Yes, publish' }))) return;
    const btn = app.querySelector('[data-publish]'); btn.disabled = true;
    try {
      const r = await api('content', { method: 'PUT', json: state.draft });
      state.publishedAt = r.publishedAt; state.base = clone(state.draft); state.published = clone(state.draft);
      localStorage.removeItem(DRAFT_KEY);
      toast('Published! Your portfolio is updated.', 'ok');
    } catch (err) { toast(err.message, 'err'); }
    refreshStatus();
  }
  async function discard() {
    if (!dirty()) return;
    if (!(await confirmBox({ tone: 'danger', title: 'Discard all unpublished changes?', text: 'Everything you changed since the last publish is thrown away. This cannot be undone.', ok: 'Yes, discard' }))) return;
    state.draft = clone(state.base); localStorage.removeItem(DRAFT_KEY);
    toast('Unpublished changes discarded.', 'ok'); renderView();
  }
  function preview() {
    localStorage.setItem('lk-preview-draft', JSON.stringify(state.draft));
    window.open('index.html?preview=1', '_blank', 'noopener');
  }
  async function logout() {
    if (dirty() && !(await confirmBox({ title: 'Sign out?', text: 'You have unpublished changes. They stay saved in this browser, so you can publish them next time.', ok: 'Yes, sign out' }))) return;
    try { await api('logout', { method: 'POST' }); } catch {}
    state.signedIn = false; showLogin();
  }

  /* ---------- versions ---------- */
  async function renderVersions(box) {
    box.appendChild(el('<p class="muted" style="font-size:.88rem;margin-top:-.2rem">Every time you publish, the previous live version is kept here (the last 15). Load one into the editor, check it, then publish it to roll back.</p>'));
    const p = el('<section class="panel"><div class="panel-h"><h3>Earlier versions</h3></div><div class="rows"><div class="empty"><span class="spinner" style="width:18px;height:18px;border-width:2px"></span></div></div></section>');
    box.appendChild(p);
    const rows = p.querySelector('.rows');
    try {
      const list = await api('history');
      rows.innerHTML = list.length ? '' : '<div class="empty">No earlier versions yet. They appear after your second publish.</div>';
      list.forEach(v => {
        const r = el(`<div class="ver"><span>${esc(new Date(v.at).toLocaleString())}</span><button class="b b-edit b-sm">${ico('undo')}Load into editor</button></div>`);
        r.querySelector('button').onclick = async () => {
          if (!(await confirmBox({ title: 'Load this version?', text: 'It replaces what is in the editor now (your live site does not change until you publish).', ok: 'Yes, load it' }))) return;
          try { const c = await api('history/' + encodeURIComponent(v.key)); delete c._meta; state.draft = c; saveDraft(); toast('Version loaded. Publish to make it live.', 'ok'); state.view = 'site'; renderView(); }
          catch (err) { toast(err.message, 'err'); }
        };
        rows.appendChild(r);
      });
    } catch (err) { rows.innerHTML = `<div class="empty">${esc(err.message)}</div>`; }
  }

  /* ---------- account ---------- */
  function renderAccount(box) {
    const p = el(`<section class="panel"><div class="panel-h"><div><h3>Change password</h3><p>Signed in as ${esc(state.email)}. Changing it signs out every other device.</p></div></div>
      <form class="grid" novalidate><div class="msg full"></div>
        <div class="full">${pwField('current', 'Current password', 'current-password')}</div>
        <div>${pwField('next', 'New password', 'new-password')}</div><div>${pwField('again', 'Repeat new password', 'new-password')}</div>
        <div class="full">${checklist()}</div>
        <div class="full" style="display:flex;justify-content:flex-end"><button class="b b-save" type="submit">${ico('check')}Change password</button></div></form></section>`);
    const form = p.querySelector('form'), msg = form.querySelector('.msg');
    bindEyes(form); liveChecks(form.next, form.querySelector('.checks'));
    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (!form.current.value) return setMsg(msg, 'Enter your current password.', 'err');
      if (!strong(form.next.value)) return setMsg(msg, 'The new password does not meet every rule yet.', 'err');
      if (form.next.value !== form.again.value) return setMsg(msg, 'The two new passwords do not match.', 'err');
      if (!(await confirmBox({ title: 'Change your password?', text: 'Your old password stops working right away.', ok: 'Yes, change it' }))) return;
      try { await api('password', { method: 'POST', json: { current: form.current.value, next: form.next.value } }); form.reset(); setMsg(msg, 'Password changed.', 'ok'); }
      catch (err) { setMsg(msg, err.message, 'err'); }
    });
    box.appendChild(p);
    const o = el(`<section class="panel"><div class="panel-h"><div><h3>Sign out</h3><p>Sessions end by themselves after 8 hours.</p></div><button class="b b-delete">${ico('out')}Sign out</button></div></section>`);
    o.querySelector('button').onclick = logout;
    box.appendChild(o);
  }

  /* =========================================================
     boot
     ========================================================= */
  (async () => {
    const token = new URLSearchParams(location.search).get('reset');
    if (token) return showReset(token);
    try { const s = await api('session'); state.email = s.email; await startApp(); }
    catch (err) { if (err.noServer) return showNoServer(); showLogin(err.status && err.status !== 401 ? err.message : ''); }
  })();
})();

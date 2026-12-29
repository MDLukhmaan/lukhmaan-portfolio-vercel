/* Lukhmaan Shariff — portfolio interactions
   Navigation swaps only <main>, so the header, footer and floating button stay put. */
(() => {
  const body = document.body;
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isTouch = matchMedia('(hover: none) and (pointer: coarse)').matches;
  const firstVisit = !sessionStorage.getItem('lk-visited');
  const canFetch = location.protocol.startsWith('http');

  /* =========================================================
     ONE-TIME (persistent) PARTS
     ========================================================= */

  /* ---------- Page cache + prefetch ---------- */
  const cache = new Map();
  const keyOf = url => { const u = new URL(url, location.href); u.hash = ''; return u.href; };
  function getPage(url) {
    const k = keyOf(url);
    if (!cache.has(k)) {
      cache.set(k, fetch(k, { credentials: 'same-origin' })
        .then(r => { if (!r.ok) throw new Error(r.status); return r.text(); })
        .then(html => {
          const doc = new DOMParser().parseFromString(html, 'text/html');
          const main = doc.querySelector('main');
          if (!main) throw new Error('no main');
          if (!navigator.connection?.saveData) {
            main.querySelectorAll('img[src]').forEach(i => {
              const im = new Image(); im.src = new URL(i.getAttribute('src'), k).href;
            });
          }
          return { title: doc.title, main };
        })
        .catch(err => { cache.delete(k); throw err; }));
    }
    return cache.get(k);
  }
  const isInternal = a => {
    const href = a.getAttribute('href');
    if (!href || href.startsWith('#') || /^(mailto|tel):/.test(href) || a.target === '_blank' || a.hasAttribute('download')) return false;
    const url = new URL(href, location.href);
    return url.origin === location.origin && /(\.html?|\/)$/.test(url.pathname);
  };
  if (canFetch) {
    const warm = e => { const a = e.target.closest && e.target.closest('a'); if (a && isInternal(a)) getPage(a.href).catch(() => {}); };
    document.addEventListener('pointerover', warm, { passive: true });
    document.addEventListener('touchstart', warm, { passive: true });
    // quietly prefetch the main pages once the browser is idle
    const idle = window.requestIdleCallback || (fn => setTimeout(fn, 200));
    idle(() => document.querySelectorAll('.nav-links a').forEach(a => { if (isInternal(a)) getPage(a.href).catch(() => {}); }));
  }

  /* ---------- Navigation ---------- */
  let navigating = false;
  async function navigate(url, push = true, source = null) {
    if (navigating) return;
    if (!canFetch) { location.href = url; return; }
    navigating = true;
    try {
      // where the new page grows from: the tapped link, else the header tab (measured before the menu closes)
      const tab = source || [...document.querySelectorAll('.nav-links a')].find(a => keyOf(a.href) === keyOf(url));
      let r = tab?.getBoundingClientRect();
      if (!r || !r.width || r.bottom < 0 || r.top > innerHeight) r = document.querySelector('.nav .wrap')?.getBoundingClientRect();
      // header pill starts sliding to the new page right away
      setActiveLink(new URL(url, location.href).pathname);
      const page = await getPage(url);           // the old page stays visible until the new one is ready
      const newMain = document.importNode(page.main, true);
      const swap = () => {
        body.classList.remove('menu-open');
        closeFab();
        document.querySelector('main').replaceWith(newMain);
        document.title = page.title;
        if (push) history.pushState({ lk: 1 }, '', url);
        body.style.overflow = '';
        scrollTo({ top: 0, behavior: 'instant' });
        initPage(newMain, true);
      };
      if (reduce || !r) { swap(); return; }
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      // only scale and fade: the browser can run both on the graphics card, so frames don't drop
      const timing = { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' };
      const grow = origin => [
        { opacity: 0, transform: 'scale(.9)', transformOrigin: origin },
        { opacity: 1, offset: .45, transformOrigin: origin },
        { opacity: 1, transform: 'scale(1)', transformOrigin: origin },
      ];
      if (document.startViewTransition) {
        // the old page stays underneath while the new one opens out of the tab, so nothing ever goes blank
        root.classList.add('lk-swapping');
        const vt = document.startViewTransition(swap);
        vt.finished.finally(() => root.classList.remove('lk-swapping'));
        await vt.ready.then(() => {
          root.animate(grow(`${x}px ${y}px`), { ...timing, pseudoElement: '::view-transition-new(root)' });
          root.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: .35, transform: 'scale(.97)' }],
            { ...timing, fill: 'forwards', pseudoElement: '::view-transition-old(root)' });
        }, () => {});
        await vt.updateCallbackDone;
      } else {
        swap();
        const box = newMain.getBoundingClientRect();
        newMain.animate(grow(`${x - box.left}px ${y - box.top}px`), timing);
      }
    } catch (err) {
      location.href = url; // fall back to a normal page load
    } finally {
      navigating = false;
    }
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('a');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    if (!isInternal(a)) return;
    e.preventDefault();
    if (keyOf(a.href) === keyOf(location.href)) { body.classList.remove('menu-open'); scrollTo({ top: 0, behavior: 'smooth' }); return; }
    navigate(a.href, true, a);
  });
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  history.replaceState({ lk: 1 }, '', location.href);
  addEventListener('popstate', () => navigate(location.href, false));

  /* ---------- Liquid glass pill in the header ---------- */
  const linkList = document.querySelector('.nav-links');
  const pill = document.createElement('li');
  pill.className = 'nav-pill instant';
  pill.setAttribute('aria-hidden', 'true');
  let pillL = null;
  function movePill(a, instant) {
    if (!linkList || !a || getComputedStyle(pill).display === 'none') return;
    const r = a.getBoundingClientRect(), p = linkList.getBoundingClientRect();
    if (!r.width) return;
    const L = r.left - p.left, R = p.right - r.right;
    if (pillL !== null && Math.abs(L - pillL) < 1) return;
    pill.dataset.dir = pillL === null || L > pillL ? 'r' : 'l';
    pill.classList.toggle('instant', !!instant || pillL === null);
    pill.style.left = L + 'px'; pill.style.right = R + 'px';
    if (!instant && pillL !== null) { pill.classList.remove('blob'); void pill.offsetWidth; pill.classList.add('blob'); }
    pillL = L;
    requestAnimationFrame(() => pill.classList.add('ready'));
  }
  const activeLink = () => linkList && linkList.querySelector('a.active');
  if (linkList) {
    linkList.append(pill);
    linkList.classList.add('has-pill');
    linkList.addEventListener('pointerover', e => {
      const a = e.target.closest('a'); if (!a) return;
      linkList.querySelectorAll('a.hot').forEach(x => x.classList.remove('hot'));
      a.classList.add('hot'); movePill(a);
    });
    linkList.addEventListener('pointerleave', () => {
      linkList.querySelectorAll('a.hot').forEach(x => x.classList.remove('hot'));
      movePill(activeLink());
    });
    const snap = () => { pillL = null; movePill(activeLink(), true); };
    addEventListener('resize', snap);
    if (document.fonts) document.fonts.ready.then(snap);
    snap();
  }

  function setActiveLink(path) {
    const here = ((path || location.pathname).split('/').pop() || 'index.html');
    document.querySelectorAll('.nav-links a').forEach(a => {
      a.classList.toggle('active', (a.getAttribute('href') || '') === here);
    });
    movePill(activeLink());
  }
  /* ---------- Nav bar ---------- */
  const nav = document.querySelector('.nav');
  const onScroll = () => nav && nav.classList.toggle('scrolled', scrollY > 30);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  const burger = document.querySelector('.burger');
  if (burger) {
    const scrim = document.createElement('div'); scrim.className = 'menu-scrim'; body.appendChild(scrim);
    scrim.addEventListener('click', () => body.classList.remove('menu-open'));
    burger.addEventListener('click', () => body.classList.toggle('menu-open'));
  }

  /* ---------- Sticky WhatsApp + Call (desktop: two round buttons, phones: bottom bar) ---------- */
  const PHONE = '919108159768';
  const WA_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3z"/></svg>';
  const CALL_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z"/></svg>';
  const MAIL_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm0 3.2V18h16V7.2l-8 5-8-5zM5.6 6 12 10l6.4-4H5.6z"/></svg>';
  const fab = document.createElement('nav');
  fab.className = 'qc';
  fab.setAttribute('aria-label', 'Quick contact');
  fab.innerHTML = `
    <a class="qc-btn call" href="tel:+${PHONE}" aria-label="Call +91 91081 59768">${CALL_ICON}<span>Call</span></a>
    <a class="qc-btn wa" href="https://wa.me/${PHONE}?text=${encodeURIComponent('Hi Lukhmaan! I came across your portfolio and would like to connect.')}" target="_blank" rel="noopener" aria-label="Chat on WhatsApp">${WA_ICON}<span>Chat</span></a>
    <a class="qc-btn qc-extra" href="mailto:lukhmaan321@gmail.com" aria-label="Send an email">${MAIL_ICON}<span>Email</span></a>`;
  body.appendChild(fab);
  function closeFab() {}

  /* ---------- Social links + Share (phone menu panel and footer) ---------- */
  const GH_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.46-1.16-1.11-1.47-1.11-1.47-.9-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.9 1.52 2.34 1.08 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.94 0-1.1.39-1.99 1.03-2.69-.1-.25-.45-1.27.1-2.64 0 0 .84-.27 2.75 1.02a9.5 9.5 0 0 1 5 0c1.91-1.3 2.75-1.02 2.75-1.02.55 1.37.2 2.39.1 2.64.64.7 1.03 1.6 1.03 2.69 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.85v2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2z"/></svg>';
  const LI_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6.94 8.5H3.56V20h3.38V8.5zM5.25 3.5a1.97 1.97 0 100 3.94 1.97 1.97 0 000-3.94zM20.44 13.3c0-3.1-1.66-4.55-3.87-4.55-1.79 0-2.59.98-3.04 1.67V8.5H10.2c.04.95 0 11.5 0 11.5h3.33v-6.42c0-.34.02-.69.13-.93.27-.69.9-1.4 1.96-1.4 1.38 0 1.94 1.05 1.94 2.6V20h3.38v-6.7z"/></svg>';
  const IG_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>';
  const SHARE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>';
  const GITHUB = 'https://github.com/MDLukhmaan';
  const INSTA_URL = 'https://www.instagram.com/__forthright_x/';
  const sharePortfolio = async btn => {
    const url = location.origin.startsWith('http') ? location.origin + '/' : location.href;
    const data = { title: 'Mohammed Lukhmaan Shariff · Portfolio', text: 'Check out the portfolio of Mohammed Lukhmaan Shariff, Full Stack Developer.', url };
    if (navigator.share) {
      try { await navigator.share(data); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    const label = btn.querySelector('span');
    try { await navigator.clipboard.writeText(url); } catch { window.prompt('Copy this link:', url); return; }
    if (label) { const old = label.textContent; label.textContent = 'Link copied ✓'; btn.classList.add('copied'); setTimeout(() => { label.textContent = old; btn.classList.remove('copied'); }, 2200); }
  };
  document.addEventListener('click', e => { const b = e.target.closest('[data-share]'); if (b) { e.preventDefault(); sharePortfolio(b); } });
  if (linkList) {
    const li = document.createElement('li');
    li.className = 'nav-social';
    li.innerHTML = `
      <div class="ns-icons">
        <a href="${GITHUB}" target="_blank" rel="noopener" class="ns-gh" aria-label="GitHub">${GH_ICON}</a>
        <a href="https://www.linkedin.com/in/lukhmaan-shariff-9b5b58368" target="_blank" rel="noopener" class="ns-li" aria-label="LinkedIn">${LI_ICON}</a>
        <a href="${INSTA_URL}" target="_blank" rel="noopener" class="ns-ig" aria-label="Instagram">${IG_ICON}</a>
        <a href="https://wa.me/${PHONE}?text=${encodeURIComponent('Hi Lukhmaan! I came across your portfolio and would like to connect.')}" target="_blank" rel="noopener" class="ns-wa" aria-label="WhatsApp">${WA_ICON}</a>
        <a href="mailto:lukhmaan321@gmail.com" class="ns-mail" aria-label="Email">${MAIL_ICON}</a>
      </div>
      <button type="button" class="ns-share" data-share>${SHARE_ICON}<span>Share portfolio</span></button>`;
    linkList.appendChild(li);
  }

  /* ---------- Experience page: "Experience & achievements" / "Certificates" tabs ---------- */
  function selectTab(name, focus) {
    const tabs = document.querySelectorAll('.ex-tabs [data-tab]');
    if (!tabs.length) return;
    tabs.forEach(t => {
      const on = t.dataset.tab === name;
      t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1;
      const panel = document.getElementById(t.getAttribute('aria-controls'));
      if (panel) panel.hidden = !on;
      if (on && focus) t.focus();
    });
    const bar = document.querySelector('.ex-tabs'); if (bar) bar.dataset.active = name;
    history.replaceState(history.state, '', name === 'certs' ? '#certificates' : location.pathname + location.search);
    // reveal-on-scroll items inside the newly shown panel
    document.querySelectorAll(`#panel-${name} .reveal:not(.in)`).forEach(el => el.classList.add('in'));
  }
  document.addEventListener('click', e => { const t = e.target.closest('.ex-tabs [data-tab]'); if (t) selectTab(t.dataset.tab); });
  document.addEventListener('keydown', e => {
    const t = e.target.closest && e.target.closest('.ex-tabs [data-tab]');
    if (!t || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    selectTab(t.dataset.tab === 'exp' ? 'certs' : 'exp', true); e.preventDefault();
  });

  /* ---------- Certificate viewer (view only) and "View details" popup ---------- */
  const mkModal = (cls, label, inner) => {
    const m = document.createElement('div');
    m.className = cls; m.hidden = true;
    m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-label', label);
    m.innerHTML = inner; body.appendChild(m); return m;
  };
  const cm = mkModal('cert-modal', 'Certificate', `
    <div class="cm-sheet">
      <div class="cm-bar"><span class="cm-title"></span>
        <div class="cm-acts">
          <span class="cm-pager" hidden><button type="button" class="rm-btn cm-prev" aria-label="Previous page">‹</button><span class="cm-count"></span><button type="button" class="rm-btn cm-next" aria-label="Next page">›</button></span>
          <button type="button" class="rm-btn cm-close" aria-label="Close">✕</button></div></div>
      <div class="cm-view"><img alt="" draggable="false"><span class="cm-cap" hidden></span></div>
    </div>`);
  const cd = mkModal('cert-detail', 'Certificate details', `
    <div class="cd-sheet"><button type="button" class="rm-btn cd-close" aria-label="Close">✕</button><div class="cd-body"></div></div>`);
  // no "Save image" from the right-click / long-press menu
  document.addEventListener('contextmenu', e => { if (e.target.closest('.cm-view, .cert-thumb, .cert-logo, .cd-preview')) e.preventDefault(); });

  const stack = [];                 // open popups, newest last (the viewer can open on top of the details card)
  const showModal = (m, from, focusSel) => {
    if (!stack.some(s => s.m === m)) stack.push({ m, from });
    m.hidden = false; body.style.overflow = 'hidden';
    requestAnimationFrame(() => { m.classList.add('open'); m.querySelector(focusSel).focus({ preventScroll: true }); });
  };
  const closeTop = () => {
    const top = stack.pop(); if (!top) return;
    top.m.classList.remove('open');
    setTimeout(() => { if (!top.m.classList.contains('open')) top.m.hidden = true; }, 280);
    if (!stack.length) body.style.overflow = '';
    if (top.from && top.from.isConnected) top.from.focus({ preventScroll: true });
  };

  let pics = [], at = 0, cmTitle = '';
  const paintPic = () => {
    const p = pics[at] || {}, im = cm.querySelector('.cm-view img'), cap = cm.querySelector('.cm-cap');
    im.src = p.src || ''; im.alt = (p.label || cmTitle) + ' certificate';
    cap.textContent = p.label || ''; cap.hidden = !p.label;
    cm.querySelector('.cm-count').textContent = `${at + 1} / ${pics.length}`;
    cm.querySelector('.cm-pager').hidden = pics.length < 2;
    cm.querySelector('.cm-view').scrollTop = 0;
  };
  const openCert = b => {
    try { pics = JSON.parse(b.dataset.pics || '[]'); } catch { pics = []; }
    if (!pics.length) return;
    // start on the page the card's slideshow is showing right now
    const card = b.closest('.cert-card'), on = card && card.querySelector('.cert-reel img.on');
    at = on ? Math.max(0, [...on.parentElement.querySelectorAll('img')].indexOf(on)) : 0;
    cmTitle = b.dataset.title || 'Certificate';
    cm.querySelector('.cm-title').textContent = cmTitle;
    paintPic(); showModal(cm, b, '.cm-close');
  };
  const step = d => { if (pics.length > 1) { at = (at + d + pics.length) % pics.length; paintPic(); } };
  const openDetails = btn => {
    const tpl = btn.closest('.cert-card').querySelector('template.cert-pop'); if (!tpl) return;
    const box = cd.querySelector('.cd-body');
    box.replaceChildren(tpl.content.cloneNode(true));
    // the header (logo, badge, close) stays pinned; only the content below it scrolls
    const sheet = cd.querySelector('.cd-sheet'), head = box.querySelector('.cd-head');
    sheet.querySelectorAll(':scope > .cd-head').forEach(h => h.remove());
    if (head) sheet.insertBefore(head, box);
    cd.setAttribute('aria-label', (box.querySelector('.cd-title') || {}).textContent || 'Certificate details');
    showModal(cd, btn, '.cd-close');
    box.scrollTop = 0;
  };

  document.addEventListener('click', e => {
    const v = e.target.closest('[data-cert-view]'); if (v) { e.preventDefault(); openCert(v); return; }
    const d = e.target.closest('.cert-toggle'); if (d) { e.preventDefault(); openDetails(d); }
  });
  cm.addEventListener('click', e => {
    if (e.target.closest('.cm-prev')) return step(-1);
    if (e.target.closest('.cm-next')) return step(1);
    if (e.target === cm || e.target.closest('.cm-close')) closeTop();
  });
  cd.addEventListener('click', e => { if (e.target === cd || e.target.closest('.cd-close')) closeTop(); });
  addEventListener('keydown', e => {
    if (!stack.length) return;
    if (e.key === 'Escape') closeTop();
    else if (stack[stack.length - 1].m === cm && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) step(e.key === 'ArrowLeft' ? -1 : 1);
  });
  // swipe between pages on phones
  let sx = null;
  cm.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true });
  cm.addEventListener('touchend', e => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1); });

  /* ---------- Scroll to top ---------- */
  const toTop = document.createElement('button');
  toTop.className = 'to-top';
  toTop.setAttribute('aria-label', 'Scroll to top');
  toTop.innerHTML = '<svg class="tt-ring" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22"/><circle class="tt-prog" cx="24" cy="24" r="22" pathLength="100"/></svg><svg class="tt-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
  body.appendChild(toTop);
  const prog = toTop.querySelector('.tt-prog');
  const onTopScroll = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    const p = max > 0 ? Math.min(1, scrollY / max) : 0;
    prog.style.strokeDashoffset = String(100 - p * 100);
    toTop.classList.toggle('show', scrollY > innerHeight * 0.6);
  };
  addEventListener('scroll', onTopScroll, { passive: true });
  addEventListener('resize', onTopScroll, { passive: true });
  toTop.addEventListener('click', () => scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }));
  onTopScroll();

  /* ---------- Cursor: precise dot + gradient ring that trails, grows on links, squeezes on click ---------- */
  if (matchMedia('(hover:hover) and (pointer:fine)').matches && !reduce) {
    root.classList.add('has-cursor');
    const dot = document.createElement('div'); dot.className = 'cursor-dot';
    const ring = document.createElement('div'); ring.className = 'cursor-ring';
    body.append(ring, dot);
    let x = -100, y = -100, rx = x, ry = y, seen = false;
    addEventListener('pointermove', e => {
      x = e.clientX; y = e.clientY;
      dot.style.transform = `translate3d(${x}px,${y}px,0)`;
      if (!seen) { seen = true; rx = x; ry = y; root.classList.add('cursor-on'); }
    }, { passive: true });
    const loop = () => {
      rx += (x - rx) * 0.2; ry += (y - ry) * 0.2;
      ring.style.transform = `translate3d(${rx}px,${ry}px,0)`;
      requestAnimationFrame(loop);
    };
    loop();
    document.addEventListener('pointerover', e => {
      const t = e.target;
      const link = t.closest('a,button,.skill,label,[role="button"]');
      const text = t.closest('input,textarea,select,iframe');
      root.classList.toggle('cursor-link', !!link && !text);
      root.classList.toggle('cursor-text', !!text);
    });
    addEventListener('pointerdown', () => root.classList.add('cursor-down'));
    addEventListener('pointerup', () => root.classList.remove('cursor-down'));
    document.addEventListener('mouseleave', () => root.classList.remove('cursor-on'));
    document.addEventListener('mouseenter', () => { if (seen) root.classList.add('cursor-on'); });
  }
  /* ---------- Pull to refresh (touch devices) ---------- */
  if (isTouch) {
    root.style.overscrollBehaviorY = 'contain';
    const ptr = document.createElement('div');
    ptr.className = 'ptr';
    ptr.innerHTML = '<div class="ptr-ball"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M6 13l6 6 6-6"/></svg></div>';
    body.appendChild(ptr);
    const LIMIT = 130, TRIGGER = 75;
    let startY = null, dist = 0;
    const main = () => document.querySelector('main');
    const blocked = () => body.classList.contains('menu-open') || fab.classList.contains('open') || document.querySelector('.resume-modal:not([hidden]), .lt-modal:not([hidden])');
    const setPull = d => {
      ptr.style.transform = `translate(-50%, ${d}px)`;
      ptr.style.opacity = Math.min(1, d / 50);
      ptr.querySelector('svg').style.transform = `rotate(${d >= TRIGGER ? 180 : d * 1.6}deg)`;
      ptr.classList.toggle('ready', d >= TRIGGER);
      const m = main(); if (m) m.style.transform = d ? `translateY(${d * 0.35}px)` : '';
    };
    addEventListener('touchstart', e => {
      startY = (scrollY <= 0 && !blocked() && e.touches.length === 1) ? e.touches[0].clientY : null;
      ptr.style.transition = 'none'; const m = main(); if (m) m.style.transition = 'none';
    }, { passive: true });
    addEventListener('touchmove', e => {
      if (startY === null) return;
      const dy = e.touches[0].clientY - startY;
      if (dy <= 0 || scrollY > 0) { dist = 0; setPull(0); return; }
      dist = Math.min(LIMIT, dy * 0.5);
      setPull(dist);
      if (e.cancelable) e.preventDefault();
    }, { passive: false });
    addEventListener('touchend', () => {
      if (startY === null) return;
      startY = null;
      ptr.style.transition = 'transform .35s var(--ease-out), opacity .3s';
      const m = main(); if (m) m.style.transition = 'transform .35s var(--ease-out)';
      if (dist >= TRIGGER) {
        ptr.classList.add('refreshing');
        ptr.style.transform = 'translate(-50%, 70px)';
        if (m) m.style.transform = 'translateY(24px)';
        setTimeout(() => location.reload(), 450);
      } else setPull(0);
      dist = 0;
    });
  }

  /* ---------- "Let's talk" popup contact form ---------- */
  const INSTA = 'https://www.instagram.com/__forthright_x/';
  const lt = document.createElement('div');
  lt.className = 'lt-modal'; lt.hidden = true;
  lt.setAttribute('role', 'dialog'); lt.setAttribute('aria-modal', 'true'); lt.setAttribute('aria-labelledby', 'lt-title');
  lt.innerHTML = `
    <form class="contact-form lt-sheet" name="contact" novalidate>
      <p hidden aria-hidden="true"><label>Leave empty <input name="bot-field" tabindex="-1" autocomplete="off"></label></p>
      <button type="button" class="lt-close" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      <div class="lt-head">
        <div class="status"><i></i>Open to job opportunities</div>
        <h2 class="h-md" id="lt-title">Let's <span class="serif accent">talk.</span></h2>
        <p class="muted">Have a role or project in mind? Tell me about it, or reach me directly.</p>
      </div>
      <div class="lt-quick">
        <a href="https://wa.me/${PHONE}?text=${encodeURIComponent('Hi Lukhmaan! I came across your portfolio and would like to connect.')}" target="_blank" rel="noopener" class="q-wa">${WA_ICON}WhatsApp</a>
        <a href="mailto:lukhmaan321@gmail.com" class="q-mail"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M4 7l8 6 8-6"/></svg>Email</a>
        <a href="${INSTA}" target="_blank" rel="noopener" class="q-ig"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>Instagram</a>
        <a href="https://www.linkedin.com/in/lukhmaan-shariff-9b5b58368" target="_blank" rel="noopener" class="q-li"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M6.94 8.5H3.56V20h3.38V8.5zM5.25 3.5a1.97 1.97 0 100 3.94 1.97 1.97 0 000-3.94zM20.44 13.3c0-3.1-1.66-4.55-3.87-4.55-1.79 0-2.59.98-3.04 1.67V8.5H10.2c.04.95 0 11.5 0 11.5h3.33v-6.42c0-.34.02-.69.13-.93.27-.69.9-1.4 1.96-1.4 1.38 0 1.94 1.05 1.94 2.6V20h3.38v-6.7z"/></svg>LinkedIn</a>
        <a href="${GITHUB}" target="_blank" rel="noopener" class="q-gh">${GH_ICON}GitHub</a>
      </div>
      <div class="lt-or"><span>or send a message</span></div>
      <div class="cf-row">
        <label class="field"><input type="text" name="name" placeholder=" " required autocomplete="name"><span>Your name</span></label>
        <label class="field"><input type="email" name="email" placeholder=" " required autocomplete="email"><span>Email address</span></label>
      </div>
      <div class="cf-chips">
        <label><input type="radio" name="topic" value="Job opportunity" checked><span>Job opportunity</span></label>
        <label><input type="radio" name="topic" value="New project"><span>New project</span></label>
        <label><input type="radio" name="topic" value="Freelance website"><span>Freelance website</span></label>
        <label><input type="radio" name="topic" value="Just saying hi"><span>Just saying hi</span></label>
      </div>
      <label class="field"><textarea name="message" rows="3" placeholder=" " required></textarea><span>Your message</span></label>
      <div class="cf-foot">
        <p class="cf-note" aria-live="polite"></p>
        <button type="submit" class="btn warm">Send message
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M13 5l7 7-7 7"/></svg></button>
      </div>
    </form>`;
  body.appendChild(lt);
  bindForm(lt.querySelector('form'));
  let ltLast = null;
  const openTalk = () => {
    ltLast = document.activeElement;
    body.classList.remove('menu-open');
    lt.hidden = false; body.style.overflow = 'hidden';
    requestAnimationFrame(() => { lt.classList.add('open'); setTimeout(() => lt.querySelector('input[name=name]').focus({ preventScroll: true }), 250); });
  };
  const closeTalk = () => {
    if (lt.hidden) return;
    lt.classList.remove('open'); body.style.overflow = '';
    setTimeout(() => { lt.hidden = true; }, 320);
    if (ltLast && ltLast.focus) ltLast.focus({ preventScroll: true });
  };
  lt.addEventListener('click', e => { if (e.target === lt || e.target.closest('.lt-close')) closeTalk(); });
  document.addEventListener('click', e => {
    const t = e.target.closest('.nav-cta, [data-talk]');
    if (!t || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault(); e.stopPropagation(); openTalk();
  }, true);

  /* ---------- Global keys ---------- */
  addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    closeFab(); body.classList.remove('menu-open'); closeTalk();
    const m = document.querySelector('.resume-modal.open'); if (m) m.dispatchEvent(new CustomEvent('lk-close'));
  });

  // footer + pre-loader year follows the calendar (never earlier than 2027)
  const year = Math.max(2027, new Date().getFullYear());
  document.querySelectorAll('#year, .pl-year').forEach(el => { el.textContent = year; });

  /* =========================================================
     PER-PAGE PARTS (run on first load and after every swap)
     ========================================================= */
  const io = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (en.isIntersecting && !en.target.hasAttribute('data-hero')) { en.target.classList.add('in'); io.unobserve(en.target); }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -30px 0px' });

  const cio = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (!en.isIntersecting) return;
      const el = en.target, end = parseFloat(el.dataset.count), dec = (el.dataset.count.split('.')[1] || '').length;
      const t0 = performance.now(), dur = 1200;
      const step = now => {
        const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 4);
        el.textContent = (end * e).toFixed(dec);
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
      cio.unobserve(el);
    });
  }, { threshold: 0.5 });

  function splitWords(scope) {
    scope.querySelectorAll('.split-words').forEach(el => {
      if (el.dataset.split) return; el.dataset.split = '1';
      // `cls` is set inside a pink accent (*word*): each word then carries the gradient itself.
      // A gradient on the outer span can't paint text inside the moving word pieces, which made
      // those words show up late or not at all on phones.
      const walk = (node, cls) => {
        [...node.childNodes].forEach(n => {
          if (n.nodeType === 3) {
            const frag = document.createDocumentFragment();
            n.textContent.split(/(\s+)/).forEach(part => {
              if (!part) return;
              if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
              const w = document.createElement('span'); w.className = 'w';
              const s = document.createElement('span');
              if (cls) { const a = document.createElement('span'); a.className = cls; a.textContent = part; s.appendChild(a); }
              else s.textContent = part;
              w.appendChild(s); frag.appendChild(w);
            });
            n.replaceWith(frag);
          } else if (n.nodeType === 1 && !n.classList.contains('w')) {
            if (n.matches('.accent, .grad') && !n.children.length) {
              const holder = document.createElement('span'); holder.className = 'accent-words';
              holder.textContent = n.textContent; n.replaceWith(holder);
              walk(holder, n.className);
            } else walk(n, cls);
          }
        });
      };
      walk(el);
      el.querySelectorAll('.w > span').forEach((s, i) => { s.style.transitionDelay = Math.min(i * 0.03, 0.5).toFixed(3) + 's'; });
    });
  }

  function lazyShimmer(scope) {
    scope.querySelectorAll('img[loading="lazy"]').forEach(img => {
      if (img.complete) return;
      const box = img.closest('.project-visual') || img.parentElement;
      box.classList.add('img-loading');
      const done = () => box.classList.remove('img-loading');
      img.addEventListener('load', done, { once: true }); img.addEventListener('error', done, { once: true });
    });
  }

  function revealPage(scope, instant) {
    io.disconnect(); cio.disconnect();
    if (instant) {
      const shown = [...scope.querySelectorAll('.reveal, .split-words')]
        .filter(el => el.hasAttribute('data-hero') || el.getBoundingClientRect().top < innerHeight);
      const parts = shown.flatMap(el => [el, ...el.querySelectorAll('.w > span')]);
      parts.forEach(el => { el.style.transition = 'none'; });
      shown.forEach(el => el.classList.add('in'));
      void scope.offsetWidth;
      requestAnimationFrame(() => parts.forEach(el => { el.style.transition = ''; }));
    }
    scope.querySelectorAll('.reveal, .split-words').forEach(el => io.observe(el));
    scope.querySelectorAll('[data-count]').forEach(el => cio.observe(el));
    if (!instant) scope.querySelectorAll('[data-hero]').forEach((el, i) => setTimeout(() => el.classList.add('in'), 30 + i * 80));
  }

  function bindPage(scope) {
    if (scope.querySelector('.ex-tabs')) selectTab(location.hash === '#certificates' ? 'certs' : 'exp');
    // card spotlight
    scope.querySelectorAll('.card').forEach(c => c.addEventListener('pointermove', e => {
      const r = c.getBoundingClientRect();
      c.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      c.style.setProperty('--my', (e.clientY - r.top) + 'px');
    }));

    // live-site reels: cycle page screenshots like a short video
    scope.querySelectorAll('[data-reel]').forEach(reel => {
      const frames = [...reel.querySelectorAll('img')];
      const segs = [...reel.querySelectorAll('.reel-bar i')];
      const label = reel.parentElement.querySelector('.browser-bar span');
      const DUR = 3600;
      reel.style.setProperty('--dur', DUR + 'ms');
      let i = 0, timer = null, visible = false, left = DUR, startedAt = 0;
      const paint = () => {
        frames.forEach((f, n) => f.classList.toggle('on', n === i));
        segs.forEach((s, n) => { s.classList.toggle('done', n < i); s.classList.remove('on'); });
        if (segs[i]) { void segs[i].offsetWidth; segs[i].classList.add('on'); }
        const f = frames[i]; f.style.animation = 'none'; void f.offsetWidth; f.style.animation = '';
        if (label && f.dataset.url && label.textContent !== f.dataset.url) {
          label.classList.add('swap');
          setTimeout(() => { label.textContent = f.dataset.url; label.classList.remove('swap'); }, 250);
        }
      };
      const schedule = ms => { clearTimeout(timer); startedAt = performance.now(); left = ms; timer = setTimeout(next, ms); };
      const next = () => {
        if (!reel.isConnected) return;               // page was swapped away
        i = (i + 1) % frames.length; paint(); schedule(DUR);
      };
      let running = false;
      const play = () => { if (!running && reel.isConnected && visible && !document.hidden) { running = true; reel.classList.remove('paused'); schedule(left); } };
      const pause = () => {
        if (!running) return;
        running = false; clearTimeout(timer);
        left = Math.max(200, left - (performance.now() - startedAt));
        reel.classList.add('paused');
      };
      paint();
      reel.classList.add('paused');
      if (reduce) return;
      new IntersectionObserver(([en]) => { visible = en.isIntersecting; visible ? play() : pause(); }, { threshold: 0.3 }).observe(reel);
      document.addEventListener('visibilitychange', () => document.hidden ? pause() : play());
    });

    // copy email
    scope.querySelectorAll('[data-copy]').forEach(btn => btn.addEventListener('click', () => {
      navigator.clipboard.writeText(btn.dataset.copy).then(() => {
        const t = btn.textContent; btn.textContent = 'Copied ✓';
        setTimeout(() => btn.textContent = t, 1600);
      });
    }));

    // resume viewer (desktop: in-page modal; phones: native PDF viewer)
    const modal = scope.querySelector('.resume-modal');
    if (modal) {
      const frame = modal.querySelector('iframe');
      const open = () => {
        if (!frame.src) frame.src = frame.dataset.src;
        modal.hidden = false; body.style.overflow = 'hidden';
        requestAnimationFrame(() => modal.classList.add('open'));
      };
      const close = () => {
        modal.classList.remove('open'); body.style.overflow = '';
        setTimeout(() => { modal.hidden = true; }, 300);
      };
      scope.querySelectorAll('[data-resume-view]').forEach(a => a.addEventListener('click', e => {
        if (matchMedia('(max-width: 760px), (hover: none)').matches) return;
        e.preventDefault(); e.stopPropagation(); open();
      }, true));
      modal.addEventListener('click', e => { if (e.target === modal || e.target.closest('.rm-close')) close(); });
      modal.addEventListener('lk-close', close);
    }

    // contact form
    const form = scope.querySelector('.contact-form');
    if (form) bindForm(form);
  }

  function bindForm(form) {
    {
      const note = form.querySelector('.cf-note');
      const btn = form.querySelector('button[type=submit]');
      const setNote = (msg, cls) => { note.textContent = msg; note.className = 'cf-note ' + (cls || ''); };
      form.querySelectorAll('input,textarea').forEach(el =>
        el.addEventListener('input', () => el.closest('.field') && el.closest('.field').classList.remove('invalid')));
      form.addEventListener('submit', async e => {
        e.preventDefault();
        let ok = true;
        form.querySelectorAll('.field input, .field textarea').forEach(el => {
          const bad = !el.value.trim() || (el.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(el.value.trim()));
          el.closest('.field').classList.toggle('invalid', bad);
          if (bad) ok = false;
        });
        if (!ok) { setNote('Please fill in every field with a valid email.', 'err'); shake(); return; }
        if (btn.dataset.state === 'sending') return;
        const data = Object.fromEntries(new FormData(form));
        data.t = form.dataset.t;                       // when the form appeared (simple bot check)
        setState('sending'); setNote('');
        const isJson = r => /json/i.test(r.headers.get('content-type') || '');

        // 1) our own API (full deploy): saves to the dashboard inbox and emails you
        let res = null;
        try { res = await fetch('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-lk-dashboard': '1' }, body: JSON.stringify(data) }); } catch {}
        if (res && isJson(res)) {
          if (res.ok) return sent(data);
          const err = await res.json().catch(() => ({}));
          setState(''); shake();
          return setNote(err.error || 'Your message could not be sent. Please try again.', 'err');
        }

        // 2) nothing to send through (e.g. offline): open the visitor's email app instead
        setState('');
        const to = (window.LKRender && LKRender.content && LKRender.content.site && LKRender.content.site.email) || 'lukhmaan321@gmail.com';
        const subject = `${data.topic} — from ${data.name}`;
        const text = `${data.message}\n\n— ${data.name} (${data.email})`;
        location.href = `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
        setNote('Opening your email app to send the message…', 'ok');
      });
      form.dataset.t = Date.now();

      // send button: Send message → (spinner) Sending… → ✓ Sent! → back to normal
      const ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M13 5l7 7-7 7"/></svg>';
      const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path class="sb-check" d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
      btn.classList.add('send-btn');
      btn.innerHTML = `<span class="sb-label">Send message</span><span class="sb-icon">${ARROW}</span>`;
      const lbl = btn.querySelector('.sb-label'), icn = btn.querySelector('.sb-icon');
      let resetTimer = 0;
      function setState(s) {
        clearTimeout(resetTimer);
        if (s && !btn.style.minWidth) btn.style.minWidth = btn.offsetWidth + 'px';   // keep the width steady
        btn.dataset.state = s; btn.disabled = s === 'sending';
        lbl.textContent = s === 'sending' ? 'Sending…' : s === 'sent' ? 'Sent!' : 'Send message';
        icn.innerHTML = s === 'sending' ? '<i class="sb-spin"></i>' : s === 'sent' ? CHECK : ARROW;
        if (!s) btn.style.minWidth = '';
      }
      function sent(d) {
        form.reset(); form.dataset.t = Date.now();
        setState('sent');
        setNote(`Thanks, ${d.name.split(' ')[0]}! I'll reply to ${d.email} soon.`, 'ok');
        resetTimer = setTimeout(() => setState(''), 4000);
      }
      function shake() { btn.classList.remove('sb-shake'); void btn.offsetWidth; btn.classList.add('sb-shake'); }
    }
  }

  function initPage(scope, instant) {
    if (window.LKRender) { LKRender.apply(scope); LKRender.decorate(scope); }   // published content from /dashboard, skill logos
    splitWords(scope);
    lazyShimmer(scope);
    bindPage(scope);
    revealPage(scope, instant);
  }

  /* =========================================================
     FIRST LOAD
     ========================================================= */
  const mainEl = document.querySelector('main');
  // Wait briefly for the published content; if it is slow, keep the built-in HTML for this page view.
  let gateOpen = true;
  const gate = window.LKRender
    ? Promise.race([
        LKRender.ready.then(c => { if (c && gateOpen) { LKRender.applyGlobal(document); LKRender.apply(mainEl); } }),
        new Promise(r => setTimeout(r, 1500)),
      ]).catch(() => {}).then(() => { gateOpen = false; })
    : Promise.resolve();
  if (window.LKRender) LKRender.ready.then(c => c && LKRender.applyGlobal(document)); // header, footer, buttons, popup
  const prepared = gate.then(() => { if (window.LKRender) LKRender.decorate(mainEl); splitWords(mainEl); lazyShimmer(mainEl); bindPage(mainEl); });

  // Skeleton stays only until fonts + above-the-fold images are ready (max 1.2s)
  function contentReady() {
    const imgs = [...document.images].filter(i => !i.complete && i.loading !== 'lazy');
    const waits = [document.fonts ? document.fonts.ready : Promise.resolve(),
      ...imgs.map(i => new Promise(r => { i.addEventListener('load', r, { once: true }); i.addEventListener('error', r, { once: true }); }))];
    return Promise.race([Promise.all(waits), new Promise(r => setTimeout(r, 1200))]);
  }
  const ready = prepared.then(contentReady).then(() => {
    root.classList.add('no-trans');
    root.classList.remove('skeleton');
    void root.offsetWidth;
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('no-trans')));
  });

  const pre = document.getElementById('preloader');
  if (pre && firstVisit && !reduce) {
    // 2.5-second intro, first visit of the session only (page-to-page stays instant)
    body.classList.add('loading');
    const count = pre.querySelector('.pl-count'), bar = pre.querySelector('.pl-bar i');
    const dur = 2500, t0 = performance.now();
    const ease = p => p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    const tick = now => {
      const p = Math.min(1, (now - t0) / dur), v = Math.round(ease(p) * 100);
      count.textContent = String(v).padStart(3, '0'); bar.style.width = v + '%';
      if (p < 1) return requestAnimationFrame(tick);
      ready.then(() => {
        pre.classList.add('done'); body.classList.remove('loading');
        sessionStorage.setItem('lk-visited', '1');
        revealPage(mainEl);
        setTimeout(() => pre.remove(), 700);
      });
    };
    requestAnimationFrame(tick);
  } else {
    if (pre) pre.remove();
    sessionStorage.setItem('lk-visited', '1');
    ready.then(() => revealPage(mainEl));
  }
})();

/* 3D hero scenes tilt towards the pointer (mouse only) */
(() => {
  if (!matchMedia('(hover: hover)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.addEventListener('pointermove', e => {
    const w = document.querySelector('.fs-world'); if (!w) return;
    w.style.setProperty('--mx', ((e.clientX / innerWidth - .5) * 12).toFixed(1) + 'px');
    w.style.setProperty('--my', ((e.clientY / innerHeight - .5) * 8).toFixed(1) + 'px');
    w.style.setProperty('--ry', ((e.clientX / innerWidth - .5) * 18).toFixed(1) + 'deg');
    w.style.setProperty('--rx', ((.5 - e.clientY / innerHeight) * 12).toFixed(1) + 'deg');
  }, { passive: true });
})();

/* offline and repeat-visit caching */
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

/* hero card: cycles through every project marked live (published content first, built-in content otherwise) */
(async () => {
  if (!location.protocol.startsWith('http')) return;
  let c = window.LKRender ? await LKRender.ready : null;
  if (!c) { try { c = await (await fetch('content/default.json')).json(); } catch { return; } }
  const live = ((c.work && c.work.projects) || []).filter(p => p.live && p.name);
  let i = 0;
  const show = card => {
    const p = live[i % live.length];
    card.hidden = !p;
    if (!p) return;
    card.querySelector('[data-live-name]').textContent = p.name;
    card.querySelector('[data-live-kind]').textContent = p.own ? 'Live project' : 'Live client site';
  };
  const first = document.querySelector('.fs-live'); if (first) show(first);
  setInterval(() => {
    const card = document.querySelector('.fs-live'); if (!card || document.hidden) return;
    if (live.length < 2) { show(card); return; }
    card.classList.add('swap');
    setTimeout(() => { i++; show(card); card.classList.remove('swap'); }, 350);
  }, 3000);
})();

/* hero character turns towards the cursor, then back to the viewer when it rests */
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  // poses, as in the sheet: 0 left, 1 straight, 2 right, 3 up-left, 4 up, 5 up-right, 6 down-left, 7 down, 8 down-right
  const EDGES = ['1-0','1-2','1-3','1-4','1-5','1-6','1-7','1-8','0-3','3-4','4-5','5-2','2-8','8-7','7-6','6-0'];
  const SECTOR = [2, 8, 7, 6, 0, 3, 4, 5];          // clockwise from "cursor is to the right"
  const W = 480, H = 385, STEP = 190, REST = 1200;  // ms per pose-to-pose turn, ms before looking back
  const load = n => { const i = new Image(); i.src = `assets/look/${n}.webp?v=9`; return i.decode().then(() => i); };
  let art = null, target = 1, node = 1, edge = null, p = 0, last = 0, raf = 0, rest = 0, canvas = null;

  const prepare = () => art || (art = Promise.all([load('poses'), ...EDGES.map(load)]).then(([poses, ...strips]) => ({ poses, strips })));

  // shortest way between two poses, so he always turns through the poses in between
  const near = n => EDGES.flatMap(e => { const [a, b] = e.split('-').map(Number); return a === n ? [b] : b === n ? [a] : []; });
  const dist = (from, to) => {
    let seen = [from], layer = [from], d = 0;
    while (!layer.includes(to)) { layer = layer.flatMap(near).filter(n => !seen.includes(n) && seen.push(n)); d++; }
    return d;
  };

  function draw({ poses, strips }) {
    const g = canvas.getContext('2d');
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, W, H);
    if (!edge) { g.drawImage(poses, node * W, 0, W, H, 0, 0, W, H); return; }
    const [a, b] = edge.ends, s = strips[edge.i];
    const keys = [[poses, a], [s, 0], [s, 1], [s, 2], [s, 3], [poses, b]];
    const x = p * 5, k = Math.min(4, Math.floor(x)), f = x - k;
    g.globalCompositeOperation = 'lighter';           // a true blend of neighbouring frames, so the body never fades
    [[keys[k], 1 - f], [keys[k + 1], f]].forEach(([[img, col], alpha]) => { g.globalAlpha = alpha; g.drawImage(img, col * W, 0, W, H, 0, 0, W, H); });
  }

  async function run(now) {
    const data = await prepare();
    const found = document.querySelector('canvas.fs-look');
    if (!found) { raf = 0; return; }
    if (found !== canvas) { canvas = found; node = 1; edge = null; }
    const dt = Math.max(0, Math.min(40, now - last)) / STEP; last = now;
    if (!edge && node !== target) {
      const next = near(node).sort((m, n) => dist(m, target) - dist(n, target))[0];
      const i = EDGES.findIndex(e => e === `${node}-${next}` || e === `${next}-${node}`);
      const ends = EDGES[i].split('-').map(Number);
      edge = { i, ends }; p = ends[0] === node ? 0 : 1;
    }
    if (edge) {
      const [a, b] = edge.ends;
      const da = dist(a, target), db = dist(b, target);                     // can turn round part-way
      const dir = da < db || (da === db && p < .5) ? -1 : 1;
      // several turns in a row go a little quicker
      p = Math.max(0, Math.min(1, p + dir * dt * (dist(dir < 0 ? a : b, target) ? 1.5 : 1)));
      if (p === 0 || p === 1) { node = p ? b : a; edge = null; }
    }
    draw(data);
    canvas.hidden = false; canvas.previousElementSibling.hidden = true;
    canvas.dataset.pose = edge ? '' : node;
    raf = edge || node !== target ? requestAnimationFrame(run) : 0;
  }
  const look = pose => {
    target = pose;
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(run); }
  };

  const follow = e => {
    const el = document.querySelector('.fs-hero-char'); if (!el) return;
    const r = el.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height * .5);
    let pose = 1;
    if (Math.hypot(dx, dy) > r.width * .2) pose = SECTOR[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8];
    look(pose);
    clearTimeout(rest); rest = setTimeout(() => look(1), REST);
  };
  ['pointermove', 'pointerdown'].forEach(t => document.addEventListener(t, follow, { passive: true }));
  document.addEventListener('touchmove', e => follow(e.touches[0]), { passive: true });
  document.documentElement.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') look(1); });
  if (document.querySelector('canvas.fs-look')) addEventListener('load', () => prepare().catch(() => { art = null; }));
})();

'use strict';
/* Android-only modern minimal UI + onboarding. Desktop unchanged. */
(function () {
  if (!/Android/i.test(navigator.userAgent)) return;
  document.body.classList.add('android');

  // ---- top bar: small logo left, network speed right ----
  const topbar = document.createElement('div');
  topbar.className = 'topbar';
  topbar.innerHTML = `<span class="top-logo"></span><span class="net-speed">↓ <b id="netDown">0 B/s</b><br>↑ <b id="netUp">0 B/s</b></span>`;
  const logo = document.querySelector('#splash .wordmark');
  if (logo) topbar.querySelector('.top-logo').appendChild(logo.cloneNode(true));
  document.querySelector('#pane').prepend(topbar);
  setInterval(() => {
    const d = document.querySelector('#totalDown')?.textContent || '0 B/s';
    const u = document.querySelector('#totalUp')?.textContent || '0 B/s';
    const nd = document.querySelector('#netDown'), nu = document.querySelector('#netUp');
    if (nd) nd.textContent = d; if (nu) nu.textContent = u;
  }, 1000);

  // ---- visible Go buttons (Android keyboard Enter is unreliable) ----
  for (const formId of ['#splashForm', '#searchForm']) {
    const form = document.querySelector(formId);
    if (!form) continue;
    const go = document.createElement('button');
    go.type = 'button'; go.className = 'go-btn'; go.textContent = 'Go';
    go.onclick = () => {
      const input = form.querySelector('input');
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    };
    form.appendChild(go);
  }

  // ---- category chips (more categorised browsing) ----
  const cats = [
    ['All', 'all'], ['Movies', 'movies'], ['Music', 'audio'], ['Books', 'texts'],
    ['Software', 'software'], ['Games', 'games'], ['Images', 'image'], ['Podcasts', 'podcasts'],
  ];
  const chips = document.createElement('div');
  chips.className = 'cat-chips';
  chips.innerHTML = cats.map(([label, key], i) =>
    `<button class="chip${i === 0 ? ' active' : ''}" data-cat="${key}">${label}</button>`).join('');
  const pane = document.querySelector('#pane');
  pane.insertBefore(chips, pane.children[1] || null);
  chips.addEventListener('click', e => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    chips.querySelectorAll('.chip').forEach(c => c.classList.toggle('active', c === btn));
    const key = btn.dataset.cat;
    const nav = document.querySelector(`#sideNav [data-nav="${key}"]`);
    if (nav) { nav.click(); return; }
    // extra categories: search archive by mediatype keyword
    const q = { games: 'games', image: 'images', podcasts: 'podcast' }[key] || key;
    const input = document.querySelector('#searchInput');
    input.value = q;
    document.querySelector('#searchForm').requestSubmit();
  });

  // ---- bottom menu: important tabs with brand icons ----
  const icon = path => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
  const tabs = [
    ['home', 'Home', icon('<path d="M3 11 12 3l9 8"/><path d="M5 10v10h14V10"/>')],
    ['downloads', 'Downloads', icon('<path d="M12 3v12"/><path d="m6 11 6 6 6-6"/><path d="M4 21h16"/>')],
    ['seeding', 'Seeding', icon('<path d="M12 21v-8"/><path d="M12 13C12 8 8 5 3 5c0 5 3 8 9 8z"/><path d="M12 10c0-4 3-7 9-7 0 5-3 8-9 7z"/>')],
    ['share', 'Share', icon('<circle cx="6" cy="12" r="3"/><circle cx="18" cy="6" r="3"/><circle cx="18" cy="18" r="3"/><path d="m8.5 10.5 7-3M8.5 13.5l7 3"/>')],
  ];
  const nav = document.querySelector('#sideNav');
  const old = [...nav.querySelectorAll('.nav-item')];
  nav.innerHTML = tabs.map(([key, label, svg], i) =>
    `<button class="nav-item tab${i === 0 ? ' active' : ''}" data-tab="${key}">${svg}<span>${label}</span></button>`).join('');
  nav.addEventListener('click', e => {
    const btn = e.target.closest('[data-tab]');
    if (!btn) return;
    nav.querySelectorAll('.tab').forEach(x => x.classList.toggle('active', x === btn));
    const key = btn.dataset.tab;
    if (key === 'home') document.querySelector('#browseBtn')?.click();
    else old.find(o => o.dataset.nav === key)?.click();
  });

  // ---- onboarding: Get started -> teach on home -> Skip ----
  if (localStorage.getItem('torlink-onboarded')) return;
  const steps = [
    ['Welcome to torlink', 'A friendly torrent downloader. No terminal, no PowerShell — just buttons.'],
    ['Search or paste', 'Search free & public-domain content above, or paste a magnet link and tap Enter.'],
    ['Categories', 'Use the chips to browse Movies, Music, Books, Software, Games and more.'],
    ['Downloads', 'Tap a result to download. Progress, speed and pause live in Downloads below.'],
  ];
  let i = 0;
  const ov = document.createElement('div');
  ov.className = 'onboard';
  document.body.appendChild(ov);
  function finish() {
    localStorage.setItem('torlink-onboarded', '1');
    ov.remove();
    document.querySelector('#browseBtn')?.click();
  }
  function render() {
    const [title, body] = steps[i];
    const last = i === steps.length - 1;
    ov.innerHTML = `
      <div class="onboard-card">
        <div class="onboard-dots">${steps.map((_, d) => `<span class="${d === i ? 'on' : ''}"></span>`).join('')}</div>
        <h2>${title}</h2><p>${body}</p>
        <button class="onboard-main">${i === 0 ? 'Get started' : last ? 'Start downloading' : 'Next'}</button>
        <button class="onboard-skip">Skip</button>
      </div>`;
    ov.querySelector('.onboard-main').onclick = () => { i++; i >= steps.length ? finish() : render(); };
    ov.querySelector('.onboard-skip').onclick = finish;
  }
  render();
})();

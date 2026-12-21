'use strict';
/* Android-only modern minimal UI + onboarding. Desktop unchanged. */
(function () {
  if (!/Android/i.test(navigator.userAgent)) return;
  document.body.classList.add('android');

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

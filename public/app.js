'use strict';

const content = document.getElementById('content');
const statusBox = document.getElementById('status');
const searchForm = document.getElementById('searchForm');
const searchInput = document.getElementById('searchInput');
const navButtons = [...document.querySelectorAll('[data-view]')];

let currentView = 'home';
let currentDetail = null;
let previousDetail = null;
let episodeRequestToken = 0;
let lastHomeFirstSlug = '';

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
}

function safeExternalUrl(raw) {
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

function safeEmbedUrl(raw) {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:') return '';
    const host = url.hostname.toLowerCase();
    const allowed = host === 'hidoristream.my.id'
      || host.endsWith('.hidoristream.my.id')
      || host === 'hidoristream.online'
      || host.endsWith('.hidoristream.online')
      || host === 'player.abyssplayer.com'
      || host === 'serh.4meplayer.online';
    return allowed ? url.href : '';
  } catch {
    return '';
  }
}

function shuffle(items) {
  const output = [...items];
  for (let index = output.length - 1; index > 0; index--) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [output[index], output[randomIndex]] = [output[randomIndex], output[index]];
  }
  return output;
}

function showStatus(message = '') {
  statusBox.textContent = message;
  statusBox.classList.toggle('show', Boolean(message));
}

function loading(message = 'Memuat data...') {
  content.innerHTML = `<div class="loading-line"><span></span>${escapeHtml(message)}</div>`;
}

async function api(path) {
  const response = await fetch(path, { headers: { Accept: 'application/json' } });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.status) {
    throw new Error(payload.error || `Request gagal (${response.status})`);
  }
  return payload.data;
}

function setNav(view) {
  navButtons.forEach(button => button.classList.toggle('active', button.dataset.view === view));
}

function renderGrid(items, title, metaKey = 'status') {
  const cards = (items || []).filter(item => item && item.title && item.url);
  if (!cards.length) {
    return `<section class="section"><div class="section-head"><h2>${escapeHtml(title)}</h2><span>0 anime</span></div><div class="empty">Belum ada data untuk ditampilkan.</div></section>`;
  }

  return `
    <section class="section">
      <div class="section-head"><h2>${escapeHtml(title)}</h2><span>${cards.length} anime</span></div>
      <div class="grid">
        ${cards.map(item => {
          const thumb = safeExternalUrl(item.thumb);
          const meta = item[metaKey] || item.status || item.type || item.date || '';
          return `
            <button class="anime-card" data-detail="${escapeHtml(item.url)}" type="button">
              <div class="poster-wrap">
                ${thumb ? `<img src="${escapeHtml(thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.hidden=false">` : ''}
                <div class="poster-fallback" ${thumb ? 'hidden' : ''}>${escapeHtml((item.title || 'A').slice(0, 1).toUpperCase())}</div>
              </div>
              <div class="card-meta"><span>${escapeHtml(item.date || '')}</span><span>${escapeHtml(meta)}</span></div>
              <span class="card-title">${escapeHtml(item.title)}</span>
            </button>`;
        }).join('')}
      </div>
    </section>`;
}

function bindDetailButtons() {
  content.querySelectorAll('[data-detail]').forEach(button => {
    button.addEventListener('click', () => openDetail(button.dataset.detail));
  });
}

async function loadHome() {
  currentView = 'home';
  currentDetail = null;
  episodeRequestToken++;
  setNav('home');
  showStatus();
  loading('Mengambil katalog beranda...');

  try {
    const data = await api('/api/home');
    const randomized = shuffle(data.items || []);
    if (randomized.length > 1 && randomized[0].slug === lastHomeFirstSlug) {
      const alternate = randomized.findIndex(item => item.slug !== lastHomeFirstSlug);
      if (alternate > 0) [randomized[0], randomized[alternate]] = [randomized[alternate], randomized[0]];
    }
    lastHomeFirstSlug = randomized[0]?.slug || '';
    content.innerHTML = renderGrid(randomized, 'Jelajahi anime', 'status');
    bindDetailButtons();
  } catch (error) {
    content.innerHTML = '<div class="empty">Katalog tidak dapat dimuat.</div>';
    showStatus(error.message);
  }
}

async function loadList(view) {
  currentView = view;
  currentDetail = null;
  episodeRequestToken++;
  setNav(view);
  showStatus();
  loading(view === 'ongoing' ? 'Mengambil anime ongoing...' : 'Mengambil anime complete...');

  try {
    const data = await api(`/api/${view}`);
    content.innerHTML = renderGrid(shuffle(data || []), view === 'ongoing' ? 'Sedang tayang' : 'Anime complete', 'status');
    bindDetailButtons();
  } catch (error) {
    content.innerHTML = '<div class="empty">Daftar anime tidak dapat dimuat.</div>';
    showStatus(error.message);
  }
}

async function searchAnime(query) {
  query = query.trim();
  if (!query) return;
  currentView = 'search';
  currentDetail = null;
  episodeRequestToken++;
  setNav('');
  showStatus();
  loading(`Mencari “${query}”...`);

  try {
    const data = await api(`/api/search?q=${encodeURIComponent(query)}`);
    content.innerHTML = renderGrid(data, `Hasil pencarian: ${query}`, 'status');
    bindDetailButtons();
  } catch (error) {
    content.innerHTML = '<div class="empty">Pencarian tidak berhasil.</div>';
    showStatus(error.message);
  }
}

function episodeLabel(episode, index) {
  const number = episode.number || index + 1;
  return episode.title || `Episode ${number}`;
}

function renderDetail(detail) {
  const episodes = [...(detail.episodes || [])];
  episodes.sort((a, b) => {
    const getNumber = episode => {
      const match = String(episode.number || episode.title || '').match(/\d+(?:\.\d+)?/);
      return match ? Number(match[0]) : Number.POSITIVE_INFINITY;
    };
    return getNumber(a) - getNumber(b);
  });
  detail.episodes = episodes;

  content.innerHTML = `
    <button class="back-button" id="backButton" type="button">← Kembali</button>
    <div class="episode-page-head">
      <p class="eyebrow">HIDORISTREAM</p>
      <h1>${escapeHtml(detail.title || 'Anime')}</h1>
    </div>
    <section class="player-box" id="playerBox">
      <iframe id="animePlayer" title="Pemutar anime" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" loading="eager" hidden></iframe>
      <div class="player-placeholder" id="playerPlaceholder"><span class="spinner"></span><p>Memuat episode pertama...</p></div>
    </section>
    <section class="section">
      <div class="section-head"><h2>Daftar episode</h2><span>${episodes.length} episode · mulai dari 1</span></div>
      <div class="episodes-list">
        ${episodes.length ? episodes.map((episode, index) => {
          const slug = episode.slug || episode.url;
          return `<div class="episode-row" data-episode-row="${escapeHtml(slug)}">
            <button class="episode-open" type="button" data-episode="${escapeHtml(slug)}">
              <span class="episode-title">${escapeHtml(episodeLabel(episode, index))}</span>
              <span class="episode-date">${escapeHtml(episode.date || '')}</span>
            </button>
            <span class="episode-extra">Putar →</span>
          </div>`;
        }).join('') : '<div class="empty">Episode belum ditemukan.</div>'}
      </div>
    </section>`;

  document.getElementById('backButton').addEventListener('click', () => restorePrevious());
  content.querySelectorAll('[data-episode]').forEach(button => {
    button.addEventListener('click', () => playEpisode(button.dataset.episode));
  });
}

async function openDetail(slug) {
  previousDetail = { view: currentView, query: searchInput.value };
  currentView = 'detail';
  currentDetail = null;
  episodeRequestToken++;
  setNav('');
  showStatus();
  loading('Mengambil detail anime dan daftar episode...');

  try {
    const detail = await api(`/api/detail?slug=${encodeURIComponent(slug)}`);
    currentDetail = detail;
    renderDetail(detail);

    const firstEpisode = detail.episodes?.[0];
    if (firstEpisode) {
      await playEpisode(firstEpisode.slug || firstEpisode.url);
    } else {
      const placeholder = document.getElementById('playerPlaceholder');
      if (placeholder) placeholder.innerHTML = '<p>Episode belum tersedia.</p>';
    }
  } catch (error) {
    content.innerHTML = '<div class="empty">Detail anime tidak dapat dimuat.</div>';
    showStatus(error.message);
  }
}

async function playEpisode(slug) {
  if (!currentDetail || !slug) return;
  const requestId = ++episodeRequestToken;
  const player = document.getElementById('animePlayer');
  const placeholder = document.getElementById('playerPlaceholder');
  if (!player || !placeholder) return;

  player.hidden = true;
  placeholder.hidden = false;
  placeholder.innerHTML = '<span class="spinner"></span><p>Memuat embed episode...</p>';
  showStatus();

  try {
    const episode = await api(`/api/episode?slug=${encodeURIComponent(slug)}`);
    if (requestId !== episodeRequestToken || !currentDetail) return;

    const embed = safeEmbedUrl(episode.embedUrl);
    if (!embed) throw new Error('Embed utama tidak tersedia atau domain embed tidak dikenali.');

    player.src = embed;
    player.title = episode.title || 'Pemutar anime';
    player.hidden = false;
    placeholder.hidden = true;

    content.querySelectorAll('[data-episode-row]').forEach(row => {
      const active = row.dataset.episodeRow === slug;
      row.classList.toggle('active', active);
      const extra = row.querySelector('.episode-extra');
      if (extra) extra.textContent = active ? 'Sedang diputar' : 'Putar →';
    });
  } catch (error) {
    if (requestId !== episodeRequestToken) return;
    placeholder.hidden = false;
    placeholder.innerHTML = `<p>${escapeHtml(error.message)}</p>`;
    player.removeAttribute('src');
    player.hidden = true;
  }
}

function restorePrevious() {
  if (previousDetail?.view === 'ongoing' || previousDetail?.view === 'complete') return loadList(previousDetail.view);
  if (previousDetail?.view === 'search' && previousDetail.query) return searchAnime(previousDetail.query);
  return loadHome();
}

navButtons.forEach(button => button.addEventListener('click', () => {
  const view = button.dataset.view;
  if (view === 'home') loadHome();
  else loadList(view);
}));

searchForm.addEventListener('submit', event => {
  event.preventDefault();
  searchAnime(searchInput.value);
});

loadHome();

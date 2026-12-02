const content = document.getElementById('content');
const statusBox = document.getElementById('status');
const searchForm = document.getElementById('searchForm');
const searchInput = document.getElementById('searchInput');
const navButtons = [...document.querySelectorAll('[data-view]')];

let currentView = 'home';
let currentDetail = null;
let previousDetail = null;

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
}

function safeExternalUrl(raw) {
  try {
    const url = new URL(raw);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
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
  if (!response.ok || !payload.status) throw new Error(payload.error || `Request gagal (${response.status})`);
  return payload.data;
}

function setNav(view) {
  navButtons.forEach(button => button.classList.toggle('active', button.dataset.view === view));
}

function renderGrid(items, title, metaKey = 'episode') {
  const cards = (items || []).filter(item => item && item.title && item.url);
  if (!cards.length) return `<section class="section"><div class="section-head"><h2>${escapeHtml(title)}</h2><span>0 anime</span></div><div class="empty">Belum ada data untuk ditampilkan.</div></section>`;

  return `
    <section class="section">
      <div class="section-head"><h2>${escapeHtml(title)}</h2><span>${cards.length} anime</span></div>
      <div class="grid">
        ${cards.map(item => {
          const thumb = safeExternalUrl(item.thumb);
          const meta = item[metaKey] || item.episodes || item.score || item.date || '';
          return `
            <button class="anime-card" data-detail="${escapeHtml(item.url)}" type="button">
              <div class="poster-wrap">
                ${thumb ? `<img src="${escapeHtml(thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.hidden=false">` : ''}
                <div class="poster-fallback" ${thumb ? 'hidden' : ''}>${escapeHtml((item.title || 'A').slice(0, 1).toUpperCase())}</div>
              </div>
              <div class="card-meta"><span>${escapeHtml(item.date || item.day || '')}</span><span>${escapeHtml(meta)}</span></div>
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
  setNav('home');
  showStatus();
  loading('Mengambil katalog beranda...');
  try {
    const data = await api('/api/home');
    content.innerHTML = renderGrid(data.ongoing, 'Sedang tayang', 'episode') + renderGrid(data.complete, 'Anime tamat', 'episodes');
    bindDetailButtons();
  } catch (error) {
    content.innerHTML = '<div class="empty">Katalog tidak dapat dimuat.</div>';
    showStatus(error.message);
  }
}

async function loadList(view) {
  currentView = view;
  currentDetail = null;
  setNav(view);
  showStatus();
  loading(view === 'ongoing' ? 'Mengambil anime ongoing...' : 'Mengambil anime complete...');
  try {
    const data = await api(`/api/${view}`);
    content.innerHTML = renderGrid(data, view === 'ongoing' ? 'Sedang tayang' : 'Anime tamat', view === 'ongoing' ? 'episode' : 'episodes');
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

function renderDetail(detail) {
  const poster = safeExternalUrl(detail.thumb);
  const fields = [
    detail.status && `Status: ${detail.status}`,
    detail.skor && `Skor: ${detail.skor}`,
    detail.genre && `Genre: ${detail.genre}`
  ].filter(Boolean);
  const episodes = detail.episodes || [];

  content.innerHTML = `
    <button class="back-button" id="backButton" type="button">← Kembali</button>
    <section class="detail-top">
      ${poster ? `<img class="detail-poster" src="${escapeHtml(poster)}" alt="Poster ${escapeHtml(detail.title || 'anime')}" referrerpolicy="no-referrer">` : '<div class="detail-poster poster-fallback">A</div>'}
      <div class="detail-info">
        <p class="eyebrow">DETAIL ANIME</p>
        <h1>${escapeHtml(detail.title || 'Tanpa judul')}</h1>
        <div class="tags">${fields.map(field => `<span class="tag">${escapeHtml(field)}</span>`).join('')}</div>
        <div class="synopsis">${escapeHtml(detail.sinopsis || 'Sinopsis tidak tersedia.')}</div>
        ${detail.batch ? `<div class="detail-actions"><a class="action-link" href="${escapeHtml(safeExternalUrl(detail.batch))}" target="_blank" rel="noopener noreferrer">Buka batch ↗</a></div>` : ''}
      </div>
    </section>
    <section class="section">
      <div class="section-head"><h2>Daftar episode</h2><span>${episodes.length} episode</span></div>
      <div class="episodes-list">
        ${episodes.length ? episodes.map((episode, index) => {
          const downloadCount = (episode.downloads || []).reduce((sum, group) => sum + (group.links || []).length, 0);
          return `<div class="episode-row">
            <button class="episode-open" type="button" data-episode="${escapeHtml(episode.url)}">
              <span class="episode-title">${escapeHtml(episode.title || `Episode ${index + 1}`)}</span>
              <span class="episode-date">${escapeHtml(episode.date || '')}</span>
            </button>
            <span class="episode-extra">${downloadCount ? `${downloadCount} tautan` : 'Detail →'}</span>
          </div>`;
        }).join('') : '<div class="empty">Episode belum ditemukan.</div>'}
      </div>
    </section>`;

  document.getElementById('backButton').addEventListener('click', () => restorePrevious());
  content.querySelectorAll('[data-episode]').forEach(button => {
    button.addEventListener('click', () => openEpisode(button.dataset.episode));
  });
}

async function openDetail(url) {
  previousDetail = { view: currentView, query: searchInput.value };
  currentView = 'detail';
  setNav('');
  showStatus();
  loading('Mengambil detail dan data episode...');
  try {
    const detail = await api(`/api/detail?url=${encodeURIComponent(url)}`);
    currentDetail = detail;
    renderDetail(detail);
  } catch (error) {
    content.innerHTML = '<div class="empty">Detail anime tidak dapat dimuat.</div>';
    showStatus(error.message);
  }
}

async function openEpisode(url) {
  showStatus();
  loading('Mengambil stream dan tautan episode...');
  try {
    const episode = await api(`/api/episode?url=${encodeURIComponent(url)}`);
    renderEpisode(episode);
  } catch (error) {
    content.innerHTML = '<div class="empty">Data episode tidak dapat dimuat.</div>';
    showStatus(error.message);
  }
}

function renderEpisode(episode) {
  const stream = safeExternalUrl(episode.stream);
  const downloads = episode.downloads || [];
  const links = episode.links || [];
  content.innerHTML = `
    <div class="episode-page-head">
      <button class="back-button" id="episodeBack" type="button">← Kembali ke anime</button>
      <p class="eyebrow" style="margin-top:22px">EPISODE</p>
      <h1>${escapeHtml(episode.title || 'Episode')}</h1>
    </div>
    <section class="player-box">
      <div><strong>Pemutar</strong><p>${stream ? 'Stream tersedia dari sumber eksternal.' : 'Tautan stream tidak ditemukan pada halaman ini.'}</p></div>
      ${stream ? `<a class="action-link" href="${escapeHtml(stream)}" target="_blank" rel="noopener noreferrer">Buka stream ↗</a>` : ''}
    </section>
    <section class="section">
      <div class="section-head"><h2>Unduhan</h2><span>${downloads.length} pilihan kualitas</span></div>
      ${downloads.length ? downloads.map(group => `
        <div class="download-group">
          <h3>${escapeHtml(group.quality || 'Kualitas')} <span class="episode-date">${escapeHtml(group.size || '')}</span></h3>
          <div class="download-links">${(group.links || []).map(link => {
            const href = safeExternalUrl(link.url);
            return href ? `<a class="action-link" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(link.host || 'Buka tautan')} ↗</a>` : '';
          }).join('')}</div>
        </div>`).join('') : '<div class="empty">Pilihan unduhan tidak ditemukan.</div>'}
      ${links.length ? `<div class="download-group"><h3>Tautan lain</h3><div class="download-links">${links.map(link => {
        const href = safeExternalUrl(link.url);
        return href ? `<a class="action-link" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(link.host || 'Buka tautan')} ↗</a>` : '';
      }).join('')}</div></div>` : ''}
    </section>`;
  document.getElementById('episodeBack').addEventListener('click', () => {
    if (currentDetail) renderDetail(currentDetail);
    else restorePrevious();
  });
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

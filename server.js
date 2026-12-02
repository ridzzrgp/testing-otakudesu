'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const { hidoristream, episodeLinks, animeLinks, CREATOR, normalizeSlug } = require('./otakudesu');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const CACHE_TTL = 45 * 1000;
const cache = new Map();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml'
};

function sendJson(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(JSON.stringify(payload));
}

async function cached(key, task) {
  const now = Date.now();
  const found = cache.get(key);
  if (found && found.expiry > now) return found.value;
  const value = await task();
  cache.set(key, { value, expiry: now + CACHE_TTL });
  if (cache.size > 100) {
    for (const [keyName, entry] of cache) if (entry.expiry <= now) cache.delete(keyName);
    while (cache.size > 100) cache.delete(cache.keys().next().value);
  }
  return value;
}

function requiredParam(url, ...keys) {
  for (const key of keys) {
    const value = (url.searchParams.get(key) || '').trim();
    if (value) return value;
  }
  throw new Error(`Parameter '${keys[0]}' wajib diisi.`);
}

function serveStatic(res, pathname) {
  const fileMap = {
    '/': 'index.html',
    '/index.html': 'index.html',
    '/style.css': 'style.css',
    '/app.js': 'app.js'
  };
  const filename = fileMap[pathname];
  if (!filename) return false;
  const filePath = path.join(PUBLIC_DIR, filename);
  fs.readFile(filePath, (error, data) => {
    if (error) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('File tidak ditemukan.');
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': filename === 'index.html' ? 'no-cache' : 'public, max-age=300'
    });
    res.end(data);
  });
  return true;
}

const server = http.createServer(async (req, res) => {
  const base = `http://${req.headers.host || 'localhost'}`;
  const url = new URL(req.url, base);

  if (req.method !== 'GET') {
    return sendJson(res, 405, { status: false, error: 'Method tidak didukung.' });
  }
  if (!url.pathname.startsWith('/api/')) {
    if (serveStatic(res, url.pathname)) return;
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Halaman tidak ditemukan.');
  }

  try {
    let data;
    switch (url.pathname) {
      case '/api/home':
        // Jangan cache hasil acak: urutan kartu harus berubah setiap home dibuka.
        data = await hidoristream('home');
        break;
      case '/api/search': {
        const query = requiredParam(url, 'q');
        data = await cached(`search:${query.toLowerCase()}`, () => hidoristream('search', query));
        break;
      }
      case '/api/ongoing':
        data = await cached('ongoing', () => hidoristream('ongoing'));
        break;
      case '/api/complete':
        data = await cached('complete', () => hidoristream('complete'));
        break;
      case '/api/detail': {
        const slug = normalizeSlug(requiredParam(url, 'slug', 'id', 'url'));
        data = await cached(`detail:${slug}`, () => animeLinks(slug));
        break;
      }
      case '/api/episode': {
        const slug = normalizeSlug(requiredParam(url, 'slug', 'id', 'url'));
        data = await cached(`episode:${slug}`, () => episodeLinks(slug));
        break;
      }
      default:
        return sendJson(res, 404, { status: false, error: 'Endpoint tidak ditemukan.' });
    }
    sendJson(res, 200, { status: true, creator: CREATOR, data });
  } catch (error) {
    const message = error?.name === 'TimeoutError'
      ? 'Permintaan ke sumber terlalu lama. Coba lagi.'
      : error.message || 'Terjadi kesalahan.';
    sendJson(res, 502, { status: false, creator: CREATOR, error: message });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`OtaShelf berjalan di http://localhost:${PORT}`);
  console.log(`Scraper aktif: Hidoristream (${CREATOR})`);
});

process.on('SIGINT', () => server.close(() => process.exit(0)));
process.on('SIGTERM', () => server.close(() => process.exit(0)));

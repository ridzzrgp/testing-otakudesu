'use strict';

/**
 * OtaShelf scraper adapter — Hidoristream
 * Parser diadaptasi dari HIDORISTREAM SCRAPER FULL MODE.
 * Original author: JH a.k.a Dhika
 * Credit: Fiony Alveria♡
 *
 * Nama file dipertahankan agar struktur proyek lama tetap kompatibel.
 * Modul ini hanya mengambil metadata, daftar episode, dan URL embed utama.
 * Link unduhan tidak diproses maupun dikirim ke browser.
 */

const ORIGIN = (process.env.HIDORISTREAM_BASE || 'https://v10.hidoristream.online').replace(/\/+$/, '');
const CREATOR = 'JH a.k.a Dhika · Fiony Alveria♡';
const USER_AGENT = process.env.HIDORISTREAM_UA || 'Mozilla/5.0 (Linux; Android 13; 23021RAA2Y Build/TKQ1.221114.001) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Mobile Safari/537.36';
const REQUEST_TIMEOUT = 25000;
const REQUEST_DELAY = 300;
const RESPONSE_TTL = 60 * 1000;

const responseCache = new Map();
let lastRequestAt = 0;
let lastHomeFirstSlug = '';

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function decodeEntities(value) {
  return String(value || '')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function stripTags(value) {
  return decodeEntities(String(value || '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function absoluteUrl(value) {
  try {
    return new URL(value, ORIGIN).href;
  } catch {
    return null;
  }
}

function normalizeSlug(input) {
  let value = String(input || '').trim();
  if (!value) throw new Error('Slug anime/episode kosong.');

  if (/^https?:\/\//i.test(value)) {
    let parsed;
    try {
      parsed = new URL(value);
    } catch {
      throw new Error('URL sumber tidak valid.');
    }
    const expectedHost = new URL(ORIGIN).hostname;
    if (parsed.protocol !== 'https:' || parsed.hostname !== expectedHost) {
      throw new Error(`URL harus berasal dari ${expectedHost}.`);
    }
    value = parsed.pathname;
  }

  value = value.replace(/^\/+|\/+$/g, '');
  if (value.startsWith('anime/')) value = value.slice('anime/'.length);
  const slug = value.split('/').filter(Boolean).pop() || '';
  if (!/^[a-z0-9][a-z0-9-]*$/i.test(slug)) throw new Error('Slug tidak valid.');
  return slug;
}

function shuffle(items) {
  const output = [...items];
  for (let i = output.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [output[i], output[j]] = [output[j], output[i]];
  }
  return output;
}

async function request(url, options = {}) {
  const target = new URL(url, ORIGIN);
  const source = new URL(ORIGIN);
  if (target.protocol !== 'https:' || target.hostname !== source.hostname) {
    throw new Error('Permintaan dibatasi ke domain sumber Hidoristream.');
  }

  const cacheKey = target.href;
  if (!options.noCache) {
    const cached = responseCache.get(cacheKey);
    if (cached && Date.now() - cached.time < RESPONSE_TTL) return cached;
  }

  const wait = REQUEST_DELAY - (Date.now() - lastRequestAt);
  if (wait > 0) await sleep(wait);
  lastRequestAt = Date.now();

  let response;
  try {
    response = await fetch(target.href, {
      headers: {
        'user-agent': USER_AGENT,
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'accept-language': 'id-ID,id;q=0.9,en;q=0.8',
        referer: options.referer || `${ORIGIN}/`,
        'upgrade-insecure-requests': '1'
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT)
    });
  } catch (error) {
    const reason = error?.cause?.code || error?.message || 'network error';
    throw new Error(`Gagal menghubungi Hidoristream (${reason}).`);
  }

  const finalUrl = new URL(response.url || target.href);
  if (finalUrl.protocol !== 'https:' || finalUrl.hostname !== source.hostname) {
    throw new Error('Sumber mengalihkan permintaan ke domain lain.');
  }

  const html = await response.text();
  if ([403, 429, 503].includes(response.status) && /just a moment|cf-chl|challenge-platform|attention required/i.test(html)) {
    throw new Error('Hidoristream sedang menampilkan pemeriksaan keamanan. Coba lagi nanti.');
  }
  if (!response.ok) throw new Error(`Hidoristream merespons HTTP ${response.status}.`);

  const result = { status: response.status, url: finalUrl.href, text: html, time: Date.now() };
  responseCache.set(cacheKey, result);
  if (responseCache.size > 120) {
    for (const [key, item] of responseCache) {
      if (Date.now() - item.time > RESPONSE_TTL) responseCache.delete(key);
    }
    while (responseCache.size > 120) responseCache.delete(responseCache.keys().next().value);
  }
  return result;
}

function parseCardsEgg(html) {
  const output = [];
  const regex = /<article\b[^>]*class="[^"]*\bbs styleegg\b[^"]*"[\s\S]*?<\/article>/g;
  let match;
  while ((match = regex.exec(html))) {
    const block = match[0];
    const anchor = /<a\s+href="([^"]+)"[^>]*title="([^"]*)"/.exec(block);
    if (!anchor) continue;
    const image = /<noscript><img\s+src="([^"]+)"/.exec(block);
    const title = /<div class="eggtitle">([^<]*)<\/div>/.exec(block);
    const type = /<div class="eggtype\s*([^"]*)">([^<]*)<\/div>/.exec(block);
    const episode = /<div class="eggepisode">([^<]*)<\/div>/.exec(block);
    output.push({
      kind: 'episode',
      slug: normalizeSlug(anchor[1]),
      title: title ? decodeEntities(title[1]).trim() : decodeEntities(anchor[2]).trim(),
      episodeTitle: decodeEntities(anchor[2]).trim(),
      url: absoluteUrl(anchor[1]),
      type: type ? type[2].trim() : null,
      episodeLabel: episode ? decodeEntities(episode[1]).trim() : null,
      poster: image ? absoluteUrl(image[1]) : null
    });
  }
  return output;
}

function parseCardsPlain(html) {
  const output = [];
  const regex = /<article\b[^>]*class="[^"]*\bbs\b(?![^"]*styleegg)[^"]*"[\s\S]*?<\/article>/g;
  let match;
  while ((match = regex.exec(html))) {
    const block = match[0];
    const anchor = /<a\s+href="([^"]+)"[^>]*title="([^"]*)"/.exec(block);
    if (!anchor) continue;
    const image = /<noscript><img\s+src="([^"]+)"/.exec(block);
    const type = /class="typez\s+([^"]*)"/.exec(block);
    const status = /<span class="epx">([^<]*)<\/span>/.exec(block);
    output.push({
      kind: 'series',
      slug: normalizeSlug(anchor[1]),
      title: decodeEntities(anchor[2]).trim(),
      url: absoluteUrl(anchor[1]),
      type: type ? type[1].trim() : null,
      status: status ? decodeEntities(status[1]).trim() : null,
      poster: image ? absoluteUrl(image[1]) : null
    });
  }
  return output;
}

function parseCardList(html) {
  return [...parseCardsPlain(html), ...parseCardsEgg(html)];
}

function positionsOf(html, regex) {
  const output = [];
  regex.lastIndex = 0;
  let match;
  while ((match = regex.exec(html))) output.push(match.index);
  return output;
}

function sectionLabelFor(headings, position) {
  for (let index = headings.length - 1; index >= 0; index--) {
    if (headings[index].position < position) return headings[index].label;
  }
  return '(tanpa judul section)';
}

function parseHomeSections(html) {
  const headings = [];
  const headingRegex = /<h3>([^<]{2,80})<\/h3>/g;
  let match;
  while ((match = headingRegex.exec(html))) {
    headings.push({ position: match.index, label: decodeEntities(match[1]).trim() });
  }

  const episodeItems = parseCardsEgg(html);
  const seriesItems = parseCardsPlain(html);
  const episodePositions = positionsOf(html, /<article\b[^>]*class="[^"]*\bbs styleegg\b[^"]*"/g);
  const seriesPositions = positionsOf(html, /<article\b[^>]*class="[^"]*\bbs\b(?![^"]*styleegg)[^"]*"/g);
  const sections = new Map();

  const add = (item, position) => {
    const label = sectionLabelFor(headings, position);
    if (!sections.has(label)) sections.set(label, []);
    sections.get(label).push(item);
  };

  episodeItems.forEach((item, index) => add(item, episodePositions[index] ?? 0));
  seriesItems.forEach((item, index) => add(item, seriesPositions[index] ?? 0));
  return [...sections.entries()].map(([label, items]) => ({ label, items }));
}

async function fetchList(pathname, params = {}) {
  const url = new URL(pathname, ORIGIN);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
  }
  const response = await request(url.href);
  return { cards: parseCardList(response.text), source: url.href };
}

function sliceBetween(html, startRegex, endRegex) {
  const start = startRegex.exec(html);
  if (!start) return null;
  const from = start.index + start[0].length;
  endRegex.lastIndex = from;
  const end = endRegex.exec(html);
  return html.slice(from, end ? end.index : html.length);
}

function parseSeriesInfo(html) {
  const section = sliceBetween(html, /<div class="spe">/, /<div class="genxed">/g);
  if (!section) return {};
  const info = {};
  const regex = /<span[^>]*>\s*<b>([^<:]+):?<\/b>\s*([\s\S]*?)<\/span>/g;
  let match;
  let releaseFound = false;
  while ((match = regex.exec(section))) {
    const key = match[1].trim().toLowerCase();
    const raw = match[2];
    if (key === 'dirilis' && !releaseFound && !/<time/.test(raw)) {
      info.aired = stripTags(raw);
      releaseFound = true;
      continue;
    }
    if (key === 'casts') continue;
    const value = stripTags(raw);
    if (value && !(key in info)) info[key] = value;
  }

  const published = /<time\s+itemprop="datePublished"[^>]*>([^<]*)<\/time>/.exec(section);
  const modified = /<time\s+itemprop="dateModified"[^>]*>([^<]*)<\/time>/.exec(section);
  if (published) info.postedOn = decodeEntities(published[1]).trim();
  if (modified) info.updatedOn = decodeEntities(modified[1]).trim();

  const casts = [...section.matchAll(/<a\s+class="casts"[^>]*>([^<]+)<\/a>/g)]
    .map(item => decodeEntities(item[1]).trim());
  if (casts.length) info.casts = casts;
  return info;
}

function parseGenres(html) {
  const section = sliceBetween(html, /<div class="genxed">/, /<div class="desc">|<\/div>\s*<\/div>\s*<\/div>/g);
  if (!section) return [];
  return [...section.matchAll(/<a[^>]*>([^<]+)<\/a>/g)]
    .map(item => decodeEntities(item[1]).trim())
    .filter(Boolean);
}

function parseSynopsis(html) {
  const match = /<div class="desc">\s*([\s\S]*?)\s*<\/div>/.exec(html);
  return match ? stripTags(match[1]) || null : null;
}

function parseEpisodeList(html) {
  const section = sliceBetween(html, /<div class="eplister">/, /<\/ul>/g);
  if (!section) return [];
  const chunks = section.split(/<li\s+data-index="\d+">/).slice(1);
  return chunks.map(chunk => {
    const href = /<a\s+href="([^"]+)"/.exec(chunk);
    const number = /<div class="epl-num">([^<]*)<\/div>/.exec(chunk);
    const title = /<div class="epl-title">([^<]*)<\/div>/.exec(chunk);
    const date = /<div class="epl-date">([^<]*)<\/div>/.exec(chunk);
    if (!href) return null;
    return {
      episodeId: normalizeSlug(href[1]),
      url: absoluteUrl(href[1]),
      number: number ? decodeEntities(number[1]).trim() : null,
      title: title ? decodeEntities(title[1]).trim() : null,
      date: date ? decodeEntities(date[1]).trim() : null
    };
  }).filter(Boolean).sort((a, b) => {
    const getNumber = episode => {
      const parsed = String(episode.number || episode.title || '').match(/\d+(?:\.\d+)?/);
      return parsed ? Number(parsed[0]) : Number.POSITIVE_INFINITY;
    };
    return getNumber(a) - getNumber(b);
  });
}

function parseDetail(html, slug) {
  const title = /<h1\s+class="entry-title"[^>]*>([^<]*)<\/h1>/.exec(html);
  const nativeTitle = /<span class="alter">([^<]*)<\/span>/.exec(html);
  const followers = /<div class="bmc">([^<]*)<\/div>/.exec(html);
  const poster = /<div class="thumb"[^>]*>[\s\S]*?<noscript><img\s+src="([^"]+)"/.exec(html);
  const info = parseSeriesInfo(html);

  return {
    slug,
    title: title ? decodeEntities(title[1]).trim() : slug,
    nativeTitle: nativeTitle ? decodeEntities(nativeTitle[1]).trim() || null : null,
    poster: poster ? absoluteUrl(poster[1]) : null,
    status: info.status || null,
    type: info.tipe || null,
    studio: info.studio || null,
    director: info.director || null,
    casts: info.casts || [],
    aired: info.aired || null,
    season: info.season || null,
    postedOn: info.postedOn || null,
    updatedOn: info.updatedOn || null,
    followers: followers ? stripTags(followers[1]) : null,
    genres: parseGenres(html),
    synopsis: parseSynopsis(html),
    episodes: parseEpisodeList(html)
  };
}

const detailCache = new Map();
async function fetchDetail(slugOrUrl) {
  const slug = normalizeSlug(slugOrUrl);
  const cached = detailCache.get(slug);
  if (cached && Date.now() - cached.time < RESPONSE_TTL) return cached.value;

  const response = await request(`${ORIGIN}/anime/${slug}/`);
  const detail = parseDetail(response.text, slug);
  if (!detail.episodes.length && !detail.synopsis) {
    throw new Error(`Detail anime '${slug}' terbuka, tetapi parser tidak menemukan daftar episode.`);
  }
  detailCache.set(slug, { value: detail, time: Date.now() });
  return detail;
}

function decodeBase64Html(value) {
  try {
    return Buffer.from(value, 'base64').toString('utf8');
  } catch {
    return null;
  }
}

function extractSrc(html) {
  if (!html) return null;
  const match = /\bsrc=["']([^"']+)["']/i.exec(html);
  return match ? absoluteUrl(decodeEntities(match[1])) : null;
}

function parseMirrors(html) {
  const section = sliceBetween(html, /<select class="mirror"/, /<\/select>/g);
  if (!section) return [];
  const mirrors = [];
  const regex = /<option\s+value="([^"]*)"\s+data-index="(\d+)">\s*([^<]*?)\s*<\/option>/g;
  let match;
  while ((match = regex.exec(section))) {
    const decoded = decodeBase64Html(match[1]);
    const embedUrl = extractSrc(decoded);
    mirrors.push({
      index: Number(match[2]),
      label: decodeEntities(match[3]).trim(),
      embedUrl,
      hasMedia: Boolean(embedUrl)
    });
  }
  return mirrors;
}

function parseDefaultEmbed(html) {
  const section = sliceBetween(html, /<div class="player-embed"[^>]*>/, /<\/div>\s*<\/div>/g);
  return section ? extractSrc(section) : null;
}

function parseEpisodePage(html, episodeId) {
  const title = /<h1\s+class="entry-title"[^>]*>([^<]*)<\/h1>/.exec(html);
  const number = /<meta\s+itemprop="episodeNumber"\s+content="([^"]*)">/.exec(html);
  const released = /Dirilis pada <span class="updated">([^<]*)<\/span>/.exec(html);
  const series = /series <a href="([^"]+)">([^<]*)<\/a>/.exec(html);
  const previous = /<div class="nvs"><a aria-label="prev" href="([^"]+)"/.exec(html);
  const next = /<div class="nvs"><a aria-label="next" href="([^"]+)"/.exec(html);
  const rating = /<div class="rating">\s*<strong>Rating\s*([\d.]+)<\/strong>/.exec(html);
  const mirrors = parseMirrors(html);
  const defaultEmbedUrl = parseDefaultEmbed(html);

  return {
    episodeId,
    title: title ? decodeEntities(title[1]).trim() : episodeId,
    episodeNumber: number ? number[1] : null,
    releasedOn: released ? stripTags(released[1]) : null,
    series: series ? {
      slug: normalizeSlug(series[1]),
      title: decodeEntities(series[2]).trim()
    } : null,
    seriesRating: rating ? Number(rating[1]) : null,
    defaultEmbedUrl,
    mirrors,
    prevEpisode: previous ? normalizeSlug(previous[1]) : null,
    nextEpisode: next ? normalizeSlug(next[1]) : null
  };
}

const episodeCache = new Map();
async function fetchEpisode(slugOrUrl) {
  const episodeId = normalizeSlug(slugOrUrl);
  const cached = episodeCache.get(episodeId);
  if (cached && Date.now() - cached.time < RESPONSE_TTL) return cached.value;

  const response = await request(`${ORIGIN}/${episodeId}/`);
  const episode = parseEpisodePage(response.text, episodeId);
  if (!episode.defaultEmbedUrl && !episode.mirrors.some(mirror => mirror.embedUrl)) {
    throw new Error(`Embed episode '${episodeId}' tidak ditemukan.`);
  }
  episodeCache.set(episodeId, { value: episode, time: Date.now() });
  return episode;
}

function normalizeCard(card) {
  return {
    title: card.title,
    url: card.slug,
    slug: card.slug,
    thumb: card.poster,
    type: card.type || null,
    status: card.status || card.episodeLabel || null,
    date: card.episodeLabel || null,
    kind: card.kind || 'series'
  };
}

async function getHomeData() {
  const response = await request(`${ORIGIN}/`);
  const sections = parseHomeSections(response.text);
  const seriesCards = [];
  const episodeCards = [];
  const seenSlugs = new Set();

  for (const section of sections) {
    for (const card of section.items) {
      if (!card.slug || seenSlugs.has(card.slug)) continue;
      seenSlugs.add(card.slug);
      const entry = { ...card, section: section.label };
      if (card.kind === 'series') seriesCards.push(entry);
      else if (card.kind === 'episode') episodeCards.push(entry);
    }
  }

  // Episode terbaru juga ditampilkan sebagai kartu anime. Saat dibuka, detail
  // episode akan diarahkan ke halaman seri sehingga pemutaran tetap mulai ep 1.
  const titleKey = value => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const knownTitles = new Set(seriesCards.map(card => titleKey(card.title)));
  const uniqueLatest = [];
  for (const card of episodeCards) {
    const key = titleKey(card.title);
    if (!key || knownTitles.has(key)) continue;
    knownTitles.add(key);
    uniqueLatest.push(card);
  }

  const allCards = [...seriesCards, ...uniqueLatest];
  if (!allCards.length) {
    throw new Error('Belum ada kartu anime yang bisa dibaca dari halaman utama Hidoristream.');
  }

  const isComplete = item => /complete|completed|tamat|selesai/i.test(`${item.status || ''} ${item.section || ''}`);
  const complete = seriesCards.filter(isComplete);
  let ongoing = uniqueLatest.length ? uniqueLatest : seriesCards.filter(item => !isComplete(item));
  if (!ongoing.length && !complete.length) ongoing = [...allCards];

  let randomItems = shuffle(allCards.map(normalizeCard));
  if (randomItems.length > 1 && randomItems[0].slug === lastHomeFirstSlug) {
    const otherIndex = randomItems.findIndex(item => item.slug !== lastHomeFirstSlug);
    if (otherIndex > 0) [randomItems[0], randomItems[otherIndex]] = [randomItems[otherIndex], randomItems[0]];
  }
  lastHomeFirstSlug = randomItems[0]?.slug || '';

  return {
    items: randomItems,
    ongoing: shuffle(ongoing.map(normalizeCard)),
    complete: shuffle(complete.map(normalizeCard))
  };
}

async function hidoristream(action, query = '') {
  const command = String(action || '').toLowerCase();
  const value = String(query || '').trim();
  switch (command) {
    case 'home':
      return getHomeData();
    case 'search': {
      if (!value) throw new Error('Masukkan judul anime.');
      const result = await fetchList('/', { s: value });
      return result.cards.map(normalizeCard);
    }
    case 'ongoing': {
      const result = await getHomeData();
      return result.ongoing;
    }
    case 'complete': {
      const result = await getHomeData();
      return result.complete;
    }
    case 'detail':
      if (!value) throw new Error('Slug anime wajib diisi.');
      return animeLinks(value);
    case 'episode':
      if (!value) throw new Error('Slug episode wajib diisi.');
      return episodeLinks(value);
    default:
      throw new Error(`Perintah '${command}' tidak dikenal.`);
  }
}

async function animeLinks(slugOrUrl) {
  let detail;
  try {
    detail = await fetchDetail(slugOrUrl);
  } catch (error) {
    // Kartu rilisan terbaru mengarah ke halaman episode, bukan halaman seri.
    if (!/HTTP 404/.test(error.message || '')) throw error;
    const episode = await fetchEpisode(slugOrUrl);
    if (!episode.series?.slug) throw error;
    detail = await fetchDetail(episode.series.slug);
  }
  return {
    slug: detail.slug,
    title: detail.title,
    nativeTitle: detail.nativeTitle,
    thumb: detail.poster,
    status: detail.status,
    type: detail.type,
    studio: detail.studio,
    director: detail.director,
    genre: detail.genres.join(', '),
    sinopsis: detail.synopsis,
    episodes: detail.episodes.map(episode => ({
      title: episode.title || `Episode ${episode.number || ''}`.trim(),
      number: episode.number,
      date: episode.date,
      url: episode.episodeId,
      slug: episode.episodeId
    }))
  };
}

async function episodeLinks(slugOrUrl) {
  const episode = await fetchEpisode(slugOrUrl);
  const primary = episode.defaultEmbedUrl || episode.mirrors.find(mirror => mirror.embedUrl)?.embedUrl || null;
  return {
    episodeId: episode.episodeId,
    title: episode.title,
    episodeNumber: episode.episodeNumber,
    releasedOn: episode.releasedOn,
    embedUrl: primary,
    series: episode.series,
    prevEpisode: episode.prevEpisode,
    nextEpisode: episode.nextEpisode
  };
}

module.exports = {
  hidoristream,
  episodeLinks,
  animeLinks,
  CREATOR,
  normalizeSlug,
  parseHomeSections,
  parseDetail,
  parseEpisodePage
};

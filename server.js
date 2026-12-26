'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'maria-maxim-2027';
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'rsvps.json');
const PUBLIC_DIR = path.join(__dirname, 'public');

if (!process.env.ADMIN_PASSWORD) {
  console.warn('[warn] ADMIN_PASSWORD не задан — используется пароль по умолчанию. Задайте свой перед публикацией.');
}

fs.mkdirSync(DATA_DIR, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

// ---------- storage ----------

function readAll() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch (e) {
    if (e.code === 'ENOENT') return [];
    throw e;
  }
}

let writeQueue = Promise.resolve();
function append(entry) {
  writeQueue = writeQueue.then(() => {
    const all = readAll();
    all.push(entry);
    const tmp = DATA_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(all, null, 2));
    fs.renameSync(tmp, DATA_FILE);
  });
  return writeQueue;
}

function removeById(id) {
  writeQueue = writeQueue.then(() => {
    const all = readAll().filter((r) => r.id !== id);
    const tmp = DATA_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(all, null, 2));
    fs.renameSync(tmp, DATA_FILE);
  });
  return writeQueue;
}

// ---------- helpers ----------

function send(res, status, body, headers = {}) {
  const isObj = typeof body === 'object' && !Buffer.isBuffer(body);
  res.writeHead(status, {
    'Content-Type': isObj ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  res.end(isObj ? JSON.stringify(body) : body);
}

function readBody(req, limit = 20_000) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('too_large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function isAdmin(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const a = crypto.createHash('sha256').update(token).digest();
  const b = crypto.createHash('sha256').update(ADMIN_PASSWORD).digest();
  return crypto.timingSafeEqual(a, b);
}

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const oneOf = (v, list) => (list.includes(v) ? v : '');

// простая защита от спама: не чаще 5 анкет в минуту с одного IP
const hits = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 5;
}

// ---------- API ----------

async function handleRsvp(req, res) {
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  if (rateLimited(ip)) return send(res, 429, { error: 'Слишком много попыток, попробуйте через минуту' });

  let data;
  try {
    data = JSON.parse(await readBody(req));
  } catch {
    return send(res, 400, { error: 'Некорректные данные' });
  }

  // honeypot — поле, которое человек не видит
  if (data.website) return send(res, 200, { ok: true });

  const entry = {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    name: str(data.name, 120),
    attendance: oneOf(data.attendance, ['yes', 'plus_one', 'no']),
    plusOneName: str(data.plusOneName, 120),
    allergies: str(data.allergies, 500),
    transfer: oneOf(data.transfer, ['yes', 'no']),
    overnight: oneOf(data.overnight, ['yes', 'no']),
    comment: str(data.comment, 1000),
  };

  if (!entry.name) return send(res, 400, { error: 'Укажите, пожалуйста, ФИО' });
  if (!entry.attendance) return send(res, 400, { error: 'Отметьте, сможете ли вы прийти' });
  if (entry.attendance !== 'plus_one') entry.plusOneName = '';
  if (entry.attendance === 'no') {
    entry.transfer = '';
    entry.overnight = '';
    entry.allergies = '';
  }

  await append(entry);
  send(res, 201, { ok: true });
}

async function route(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;

  if (p === '/api/rsvp' && req.method === 'POST') return handleRsvp(req, res);

  if (p === '/api/rsvps') {
    if (!isAdmin(req)) return send(res, 401, { error: 'Неверный пароль' });
    if (req.method === 'GET') return send(res, 200, readAll(), { 'Cache-Control': 'no-store' });
    if (req.method === 'DELETE') {
      const id = url.searchParams.get('id');
      if (!id) return send(res, 400, { error: 'id required' });
      await removeById(id);
      return send(res, 200, { ok: true });
    }
    return send(res, 405, { error: 'Method not allowed' });
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');

  // статика
  const ROUTES = { '/': '/index.html', '/admin': '/admin.html', '/anketa': '/rsvp.html' };
  const rel = ROUTES[p] || p;
  const file = path.normalize(path.join(PUBLIC_DIR, decodeURIComponent(rel)));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) return send(res, 403, 'Forbidden');

  fs.readFile(file, (err, buf) => {
    if (err) return send(res, 404, 'Not found');
    const headers = {
      'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
    };
    if (rel === '/admin.html') headers['X-Robots-Tag'] = 'noindex, nofollow';
    res.writeHead(200, headers);
    res.end(req.method === 'HEAD' ? undefined : buf);
  });
}

http
  .createServer((req, res) => {
    route(req, res).catch((e) => {
      console.error(e);
      if (!res.headersSent) send(res, 500, { error: 'Ошибка сервера' });
    });
  })
  .listen(PORT, () => console.log(`Свадебный сайт: http://localhost:${PORT}`));

const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { processProfileInput } = require('./src/profileProcessor');

const PUBLIC_DIR = path.join(__dirname, 'public');
const MAX_BODY_BYTES = 64 * 1024;
const MAX_RECENT_CARDS = 12;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function sendJson(res, statusCode, data) {
  const body = JSON.stringify(data, null, 2);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readRequestBody(req, maxBytes = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let settled = false;

    req.on('data', (chunk) => {
      if (settled) return;
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        settled = true;
        const err = new Error('Payload too large');
        err.statusCode = 413;
        req.destroy();
        reject(err);
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks).toString('utf8'));
    });

    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

function parseBody(rawBody, contentType = '') {
  const mime = contentType.split(';')[0].trim().toLowerCase();

  if (mime === 'application/x-www-form-urlencoded') {
    const params = new URLSearchParams(rawBody);
    return Object.fromEntries(params.entries());
  }

  if (!rawBody.trim()) {
    return {};
  }

  try {
    return JSON.parse(rawBody);
  } catch {
    const err = new Error('Malformed JSON payload.');
    err.statusCode = 400;
    throw err;
  }
}

async function serveStatic(res, pathname) {
  const requested = pathname === '/' ? '/index.html' : pathname;
  const safePath = path.normalize(requested).replace(/^(\.\.[/\\])+/, '');
  const filePath = path.join(PUBLIC_DIR, safePath);

  if (!filePath.startsWith(PUBLIC_DIR)) {
    sendJson(res, 403, { error: 'Forbidden' });
    return;
  }

  try {
    const stat = await fs.stat(filePath);
    if (!stat.isFile()) {
      sendJson(res, 404, { error: 'Not found' });
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const content = await fs.readFile(filePath);

    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': content.length
    });
    res.end(content);
  } catch (err) {
    if (err.code === 'ENOENT') {
      sendJson(res, 404, { error: 'Not found' });
      return;
    }
    sendJson(res, 500, { error: 'Failed to serve static asset.' });
  }
}

function createRequestHandler() {
  const recentCards = [];

  return async function handleRequest(req, res) {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;

    if (pathname === '/api/health' && req.method === 'GET') {
      sendJson(res, 200, { ok: true, service: 'profile-card-generator' });
      return;
    }

    if (pathname === '/api/profiles' && req.method === 'GET') {
      sendJson(res, 200, { count: recentCards.length, profiles: recentCards });
      return;
    }

    if (pathname === '/api/profile') {
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        sendJson(res, 405, {
          ok: false,
          error: 'Method not allowed. Use POST /api/profile.'
        });
        return;
      }

      try {
        const rawBody = await readRequestBody(req);
        const payload = parseBody(rawBody, req.headers['content-type']);
        const result = processProfileInput(payload);

        if (!result.ok) {
          sendJson(res, 400, {
            ok: false,
            error: 'Validation failed. Please review the highlighted fields.',
            errors: result.errors
          });
          return;
        }

        recentCards.unshift(result.card);
        if (recentCards.length > MAX_RECENT_CARDS) {
          recentCards.pop();
        }

        sendJson(res, 201, {
          ok: true,
          message: 'Profile card generated successfully.',
          card: result.card
        });
      } catch (err) {
        const statusCode = err.statusCode || 500;
        sendJson(res, statusCode, {
          ok: false,
          error: err.message || 'Unexpected server error.'
        });
      }
      return;
    }

    if (req.method === 'GET' || req.method === 'HEAD') {
      await serveStatic(res, pathname);
      return;
    }

    sendJson(res, 404, { ok: false, error: 'Route not found.' });
  };
}

function createServer() {
  return http.createServer(createRequestHandler());
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  const server = createServer();
  server.listen(port, () => {
    console.log(`Profile Card Generator running at http://localhost:${port}`);
  });
}

module.exports = { createRequestHandler, createServer };

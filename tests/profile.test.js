const test = require('node:test');
const assert = require('node:assert/strict');
const { PassThrough } = require('node:stream');
const { createRequestHandler } = require('../server');
const {
  computeInitials,
  generateHandle,
  parseTags,
  processProfileInput,
  validateImageUrl
} = require('../src/profileProcessor');

async function invokeHandler(handler, { method = 'GET', url = '/', headers = {}, body = '' } = {}) {
  const req = new PassThrough();
  req.method = method;
  req.url = url;
  req.headers = { host: 'localhost:3000', ...headers };

  const resHeaders = {};
  let statusCode = 200;
  const chunks = [];

  const res = {
    setHeader(name, value) {
      resHeaders[name.toLowerCase()] = value;
    },
    writeHead(code, hdrs = {}) {
      statusCode = code;
      for (const [k, v] of Object.entries(hdrs)) {
        resHeaders[k.toLowerCase()] = v;
      }
    },
    end(chunk) {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      }
    }
  };

  const pending = handler(req, res);
  if (body) {
    req.write(body);
  }
  req.end();
  await pending;

  const text = Buffer.concat(chunks).toString('utf8');
  const isJson = (resHeaders['content-type'] || '').includes('application/json');
  return {
    status: statusCode,
    headers: resHeaders,
    text,
    json: isJson ? JSON.parse(text) : null
  };
}

test('computeInitials handles single, multi-word, and empty names', () => {
  assert.equal(computeInitials('Ada Lovelace'), 'AL');
  assert.equal(computeInitials('Grace Hopper'), 'GH');
  assert.equal(computeInitials('Cher'), 'CH');
  assert.equal(computeInitials(''), '?');
});

test('generateHandle creates lowercase URL-safe slug handles', () => {
  assert.equal(generateHandle('Ada Lovelace'), '@ada-lovelace');
  assert.equal(generateHandle('  Dr. Jane   Doe! '), '@dr-jane-doe');
  assert.equal(generateHandle('***'), '@user');
});

test('parseTags deduplicates case-insensitively and caps at 6 items', () => {
  const tags = parseTags('Node.js, css, node.js, APIs, HTML, Testing, Security, Extra');
  assert.deepEqual(tags, ['Node.js', 'css', 'APIs', 'HTML', 'Testing', 'Security']);
});

test('validateImageUrl permits empty or http/https URLs and rejects unsafe schemes', () => {
  assert.deepEqual(validateImageUrl(''), { valid: true, value: null });
  assert.equal(validateImageUrl('https://example.com/pic.png').valid, true);
  assert.equal(validateImageUrl('javascript:alert(1)').valid, false);
  assert.equal(validateImageUrl('not-a-url').valid, false);
});

test('processProfileInput normalizes input, escapes formattedHtml, and computes stats', () => {
  const result = processProfileInput({
    name: '  Ada   Lovelace ',
    role: ' Mathematician ',
    location: 'London',
    bio: 'Pioneer of <computing> & algorithms.',
    imageUrl: 'https://example.com/ada.jpg',
    tags: 'Math, Logic, math',
    theme: 'rose'
  });

  assert.equal(result.ok, true);
  assert.equal(result.card.name, 'Ada Lovelace');
  assert.equal(result.card.handle, '@ada-lovelace');
  assert.equal(result.card.initials, 'AL');
  assert.equal(result.card.theme, 'rose');
  assert.deepEqual(result.card.tags, ['Math', 'Logic']);
  assert.equal(result.card.stats.bioWords, 5);
  assert.match(result.card.formattedHtml, /&lt;computing&gt; &amp; algorithms\./);
});

test('processProfileInput returns field-level validation errors on invalid data', () => {
  const result = processProfileInput({
    name: 'A',
    bio: '   ',
    imageUrl: 'ftp://example.com/avatar.png'
  });

  assert.equal(result.ok, false);
  assert.ok(result.errors.name);
  assert.ok(result.errors.bio);
  assert.ok(result.errors.imageUrl);
});

test('HTTP handler serves frontend, processes POST /api/profile (JSON & form-urlencoded), and tracks recent profiles', async () => {
  const handler = createRequestHandler();

  const homeRes = await invokeHandler(handler, { method: 'GET', url: '/' });
  assert.equal(homeRes.status, 200);
  assert.match(homeRes.text, /User Profile Card Generator/);

  const postRes = await invokeHandler(handler, {
    method: 'POST',
    url: '/api/profile',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      name: 'Linus Torvalds',
      role: 'Kernel Maintainer',
      location: 'Portland, OR',
      bio: 'Creator of Linux and Git.',
      imageUrl: 'https://example.com/linus.png',
      tags: 'C, Linux, Git',
      theme: 'emerald'
    })
  });

  assert.equal(postRes.status, 201);
  assert.equal(postRes.json.ok, true);
  assert.equal(postRes.json.card.name, 'Linus Torvalds');
  assert.equal(postRes.json.card.handle, '@linus-torvalds');
  assert.equal(postRes.json.card.theme, 'emerald');

  const formRes = await invokeHandler(handler, {
    method: 'POST',
    url: '/api/profile',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      name: 'Grace Hopper',
      bio: 'Built the first compiler and championed COBOL.'
    }).toString()
  });
  assert.equal(formRes.status, 201);
  assert.equal(formRes.json.card.initials, 'GH');

  const listRes = await invokeHandler(handler, { method: 'GET', url: '/api/profiles' });
  assert.equal(listRes.status, 200);
  assert.equal(listRes.json.count, 2);
  assert.equal(listRes.json.profiles[0].name, 'Grace Hopper');
});

test('HTTP handler rejects invalid method, malformed JSON, and validation errors', async () => {
  const handler = createRequestHandler();

  const getProfileRes = await invokeHandler(handler, { method: 'GET', url: '/api/profile' });
  assert.equal(getProfileRes.status, 405);
  assert.equal(getProfileRes.headers.allow, 'POST');

  const badJsonRes = await invokeHandler(handler, {
    method: 'POST',
    url: '/api/profile',
    headers: { 'content-type': 'application/json' },
    body: '{bad json'
  });
  assert.equal(badJsonRes.status, 400);

  const invalidDataRes = await invokeHandler(handler, {
    method: 'POST',
    url: '/api/profile',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: '', bio: '' })
  });
  assert.equal(invalidDataRes.status, 400);
  assert.equal(invalidDataRes.json.ok, false);
  assert.ok(invalidDataRes.json.errors.name);
  assert.ok(invalidDataRes.json.errors.bio);
});

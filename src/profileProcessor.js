const crypto = require('node:crypto');

const ALLOWED_THEMES = new Set(['indigo', 'emerald', 'amber', 'rose', 'slate']);

const THEME_PALETTES = {
  indigo: { label: 'Indigo', accent: '#4f46e5', soft: '#eef2ff' },
  emerald: { label: 'Emerald', accent: '#059669', soft: '#ecfdf5' },
  amber: { label: 'Amber', accent: '#d97706', soft: '#fffbeb' },
  rose: { label: 'Rose', accent: '#e11d48', soft: '#fff1f2' },
  slate: { label: 'Slate', accent: '#334155', soft: '#f1f5f9' }
};

function normalizeText(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim();
}

function normalizeBio(value) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function computeInitials(name) {
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function generateHandle(name) {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  return `@${slug || 'user'}`;
}

function parseTags(rawTags) {
  let list = [];
  if (Array.isArray(rawTags)) {
    list = rawTags.map((item) => normalizeText(String(item)));
  } else if (typeof rawTags === 'string') {
    list = rawTags.split(',').map((item) => normalizeText(item));
  }

  const seen = new Set();
  const unique = [];
  for (const tag of list) {
    if (!tag) continue;
    const trimmed = tag.slice(0, 24);
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(trimmed);
    }
    if (unique.length >= 6) break;
  }
  return unique;
}

function validateImageUrl(rawUrl) {
  const value = normalizeText(rawUrl);
  if (!value) {
    return { valid: true, value: null };
  }

  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    return { valid: false, error: 'Image URL must be a valid URL starting with http:// or https://.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, error: 'Image URL must use http:// or https://.' };
  }

  if (value.length > 1000) {
    return { valid: false, error: 'Image URL must be 1000 characters or fewer.' };
  }

  return { valid: true, value: parsed.toString() };
}

function processProfileInput(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return {
      ok: false,
      errors: { general: 'Request body must be a valid JSON object or form payload.' }
    };
  }

  const errors = {};

  const name = normalizeText(payload.name);
  if (!name) {
    errors.name = 'Name is required.';
  } else if (name.length < 2 || name.length > 80) {
    errors.name = 'Name must be between 2 and 80 characters.';
  }

  const bio = normalizeBio(payload.bio);
  if (!bio) {
    errors.bio = 'Bio is required.';
  } else if (bio.length > 400) {
    errors.bio = 'Bio must be 400 characters or fewer.';
  }

  const role = normalizeText(payload.role).slice(0, 60);
  const location = normalizeText(payload.location).slice(0, 60);

  const imageCheck = validateImageUrl(payload.imageUrl);
  if (!imageCheck.valid) {
    errors.imageUrl = imageCheck.error;
  }

  const rawTheme = normalizeText(payload.theme).toLowerCase();
  const theme = ALLOWED_THEMES.has(rawTheme) ? rawTheme : 'indigo';

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  const tags = parseTags(payload.tags);
  const initials = computeInitials(name);
  const handle = generateHandle(name);
  const wordCount = bio.split(/\s+/).filter(Boolean).length;
  const createdAt = new Date().toISOString();
  const palette = THEME_PALETTES[theme];

  const card = {
    id: crypto.randomUUID(),
    name,
    handle,
    role: role || 'Community Member',
    location: location || null,
    bio,
    imageUrl: imageCheck.value,
    initials,
    tags,
    theme,
    palette,
    stats: {
      bioCharacters: bio.length,
      bioWords: wordCount,
      tagCount: tags.length
    },
    formattedDate: new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    }).format(new Date(createdAt)),
    createdAt
  };

  // Safe, server-formatted plain summary & HTML snippet for downstream consumers
  card.formattedSummary = `${card.name} (${card.handle}) — ${card.role}${card.location ? ` · ${card.location}` : ''}`;
  card.formattedHtml = [
    `<article class="profile-card-export" data-theme="${escapeHtml(card.theme)}">`,
    `  <h2>${escapeHtml(card.name)}</h2>`,
    `  <p class="handle">${escapeHtml(card.handle)} · ${escapeHtml(card.role)}</p>`,
    `  <p class="bio">${escapeHtml(card.bio)}</p>`,
    `</article>`
  ].join('\n');

  return { ok: true, card };
}

module.exports = {
  ALLOWED_THEMES,
  THEME_PALETTES,
  computeInitials,
  escapeHtml,
  generateHandle,
  parseTags,
  processProfileInput,
  validateImageUrl
};

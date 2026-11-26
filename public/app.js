const form = document.getElementById('profile-form');
const nameInput = document.getElementById('name');
const roleInput = document.getElementById('role');
const locationInput = document.getElementById('location');
const bioInput = document.getElementById('bio');
const imageUrlInput = document.getElementById('imageUrl');
const tagsInput = document.getElementById('tags');
const bioCounter = document.getElementById('bio-counter');

const submitBtn = document.getElementById('submit-btn');
const resetBtn = document.getElementById('reset-btn');
const fillSampleBtn = document.getElementById('fill-sample-btn');
const formStatus = document.getElementById('form-status');
const httpBadge = document.getElementById('http-badge');

const emptyState = document.getElementById('empty-state');
const profileCard = document.getElementById('profile-card');
const cardAvatarImg = document.getElementById('card-avatar-img');
const cardAvatarInitials = document.getElementById('card-avatar-initials');
const cardDate = document.getElementById('card-date');
const cardName = document.getElementById('card-name');
const cardHandle = document.getElementById('card-handle');
const cardRole = document.getElementById('card-role');
const cardLocation = document.getElementById('card-location');
const cardBio = document.getElementById('card-bio');
const cardTags = document.getElementById('card-tags');
const statWords = document.getElementById('stat-words');
const statChars = document.getElementById('stat-chars');
const statTags = document.getElementById('stat-tags');

const copyJsonBtn = document.getElementById('copy-json-btn');
const copyHtmlBtn = document.getElementById('copy-html-btn');
const responseJsonPre = document.getElementById('response-json');

const historySection = document.getElementById('history-section');
const historyCount = document.getElementById('history-count');
const historyList = document.getElementById('history-list');

let latestCard = null;

function updateBioCounter() {
  bioCounter.textContent = `${bioInput.value.length} / 400`;
}

function clearFieldErrors() {
  for (const field of ['name', 'bio', 'imageUrl']) {
    const errEl = document.getElementById(`error-${field}`);
    const inputEl = document.getElementById(field);
    if (errEl) errEl.textContent = '';
    if (inputEl) inputEl.classList.remove('has-error');
  }
}

function showFieldErrors(errors = {}) {
  for (const [field, message] of Object.entries(errors)) {
    const errEl = document.getElementById(`error-${field}`);
    const inputEl = document.getElementById(field);
    if (errEl) errEl.textContent = message;
    if (inputEl) inputEl.classList.add('has-error');
  }
}

function setStatus(message, type = '') {
  formStatus.textContent = message;
  formStatus.className = `form-status${type ? ` ${type}` : ''}`;
}

function renderAvatar(card) {
  cardAvatarInitials.textContent = card.initials;

  if (!card.imageUrl) {
    cardAvatarImg.classList.add('hidden');
    cardAvatarImg.removeAttribute('src');
    cardAvatarInitials.classList.remove('hidden');
    return;
  }

  cardAvatarImg.alt = `${card.name}'s avatar`;
  cardAvatarImg.onload = () => {
    cardAvatarImg.classList.remove('hidden');
    cardAvatarInitials.classList.add('hidden');
  };
  cardAvatarImg.onerror = () => {
    cardAvatarImg.classList.add('hidden');
    cardAvatarInitials.classList.remove('hidden');
  };
  cardAvatarImg.src = card.imageUrl;
}

function renderProfileCard(card) {
  latestCard = card;
  emptyState.classList.add('hidden');
  profileCard.classList.remove('hidden');

  if (card.palette) {
    profileCard.style.setProperty('--card-accent', card.palette.accent);
    profileCard.style.setProperty('--card-soft', card.palette.soft);
  }

  renderAvatar(card);

  cardDate.textContent = `Created ${card.formattedDate}`;
  cardName.textContent = card.name;
  cardHandle.textContent = card.handle;
  cardRole.textContent = card.role;

  if (card.location) {
    cardLocation.textContent = `📍 ${card.location}`;
    cardLocation.classList.remove('hidden');
  } else {
    cardLocation.textContent = '';
    cardLocation.classList.add('hidden');
  }

  cardBio.textContent = card.bio;

  cardTags.innerHTML = '';
  if (Array.isArray(card.tags) && card.tags.length > 0) {
    for (const tag of card.tags) {
      const pill = document.createElement('span');
      pill.className = 'tag-pill';
      pill.textContent = tag;
      cardTags.appendChild(pill);
    }
    cardTags.classList.remove('hidden');
  } else {
    cardTags.classList.add('hidden');
  }

  statWords.textContent = String(card.stats?.bioWords ?? 0);
  statChars.textContent = String(card.stats?.bioCharacters ?? 0);
  statTags.textContent = String(card.stats?.tagCount ?? 0);
}

async function refreshHistory() {
  try {
    const response = await fetch('/api/profiles');
    if (!response.ok) return;
    const data = await response.json();
    if (!Array.isArray(data.profiles) || data.profiles.length === 0) {
      historySection.classList.add('hidden');
      return;
    }

    historyCount.textContent = String(data.profiles.length);
    historyList.innerHTML = '';

    for (const card of data.profiles) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'history-chip';

      const dot = document.createElement('span');
      dot.className = 'history-dot';
      dot.style.background = card.palette?.accent || '#4f46e5';

      const label = document.createElement('span');
      label.textContent = card.name;

      btn.append(dot, label);
      btn.addEventListener('click', () => {
        renderProfileCard(card);
        responseJsonPre.textContent = JSON.stringify({ ok: true, card }, null, 2);
      });
      historyList.appendChild(btn);
    }

    historySection.classList.remove('hidden');
  } catch {
    // Non-blocking history panel
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearFieldErrors();
  setStatus('Sending POST /api/profile...');
  submitBtn.disabled = true;

  const selectedTheme = form.querySelector('input[name="theme"]:checked')?.value || 'indigo';

  const payload = {
    name: nameInput.value,
    role: roleInput.value,
    location: locationInput.value,
    bio: bioInput.value,
    imageUrl: imageUrlInput.value,
    tags: tagsInput.value,
    theme: selectedTheme
  };

  const startedAt = performance.now();

  try {
    const response = await fetch('/api/profile', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    const elapsedMs = Math.round(performance.now() - startedAt);
    const data = await response.json();
    responseJsonPre.textContent = JSON.stringify(data, null, 2);

    if (!response.ok) {
      httpBadge.textContent = `POST ${response.status} (${elapsedMs} ms)`;
      httpBadge.className = 'http-badge err';
      showFieldErrors(data.errors);
      setStatus(data.error || 'Could not generate profile card.', 'error');
      return;
    }

    httpBadge.textContent = `POST ${response.status} Created (${elapsedMs} ms)`;
    httpBadge.className = 'http-badge ok';
    setStatus(data.message || 'Profile card generated.', 'success');
    renderProfileCard(data.card);
    await refreshHistory();
  } catch (err) {
    httpBadge.textContent = 'POST Failed';
    httpBadge.className = 'http-badge err';
    setStatus('Network error while contacting backend.', 'error');
  } finally {
    submitBtn.disabled = false;
  }
});

fillSampleBtn.addEventListener('click', () => {
  clearFieldErrors();
  nameInput.value = 'Maya Lin';
  roleInput.value = 'Product Designer & Frontend Developer';
  locationInput.value = 'Seattle, WA';
  bioInput.value =
    'Designing accessible interfaces and resilient web APIs. Currently exploring design systems, typography, and fast full-stack prototypes.';
  imageUrlInput.value = 'https://avatars.githubusercontent.com/u/9919?s=200';
  tagsInput.value = 'UI Systems, Node.js, Accessibility, CSS, Prototyping';
  const emeraldRadio = form.querySelector('input[name="theme"][value="emerald"]');
  if (emeraldRadio) emeraldRadio.checked = true;
  updateBioCounter();
  setStatus('Sample details filled. Submit to test POST /api/profile.');
});

resetBtn.addEventListener('click', () => {
  form.reset();
  clearFieldErrors();
  updateBioCounter();
  setStatus('');
});

async function copyText(text, label) {
  try {
    await navigator.clipboard.writeText(text);
    setStatus(`${label} copied to clipboard.`, 'success');
  } catch {
    setStatus(`Clipboard access unavailable for ${label}.`, 'error');
  }
}

copyJsonBtn.addEventListener('click', () => {
  if (!latestCard) return;
  copyText(JSON.stringify(latestCard, null, 2), 'Card JSON');
});

copyHtmlBtn.addEventListener('click', () => {
  if (!latestCard) return;
  copyText(latestCard.formattedHtml, 'HTML snippet');
});

bioInput.addEventListener('input', updateBioCounter);
updateBioCounter();
refreshHistory();

# User Profile Card Generator

A lightweight full-stack application where users submit profile details (name, role, location, bio, image URL, skills, and theme) via an HTML form. The frontend sends an HTTP `POST` request to the Node.js backend, which validates, normalizes, and enriches the data before returning a formatted profile card for immediate rendering.

## Project Structure

- `server.js` — Zero-dependency Node.js HTTP server serving static assets and handling `/api/profile`, `/api/profiles`, and `/api/health`.
- `src/profileProcessor.js` — Backend validation, sanitization, handle/initials generation, URL safety checks, and card formatting logic.
- `public/index.html` — Form and formatted profile card UI with a live backend POST response inspector.
- `public/styles.css` — Responsive two-column layout and themeable card styling.
- `public/app.js` — Form submission via `fetch` (`POST /api/profile`), field error rendering, avatar fallback handling, and session card history.
- `tests/profile.test.js` — Unit and HTTP integration tests using `node:test`.

## Running Locally

```bash
npm start
```

Open `http://localhost:3000` in your browser.

## Running Tests

```bash
npm test
```

## API Overview

### `POST /api/profile`

Accepts `application/json` or `application/x-www-form-urlencoded`:

```json
{
  "name": "Ada Lovelace",
  "role": "Mathematician",
  "location": "London, UK",
  "bio": "Pioneer of computing and algorithms.",
  "imageUrl": "https://example.com/ada.jpg",
  "tags": "Math, Logic, Algorithms",
  "theme": "indigo"
}
```

Returns `201 Created` with the processed `card` object (`id`, `handle`, `initials`, `stats`, `formattedDate`, `formattedSummary`, `formattedHtml`, `palette`), or `400 Bad Request` with per-field validation errors.

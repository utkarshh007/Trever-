# Trever — Custom Software Development & Engineering

Marketing and portfolio website for **Trever**, a custom software engineering company.
It is a single-page React application with a scroll-driven 3D/animation experience and a
lightweight backend that receives "Get a Demo" project inquiries.

The production site is deployed to **Hostinger** (Apache + PHP shared hosting) as static
files; a separate **Node/Express** server is available for local development and Node-based
hosting.

---

## Tech stack

| Area | Choice |
|------|--------|
| UI | React 19 + TypeScript |
| Build | Vite 8 |
| Styling | Tailwind CSS v4 |
| Animation | GSAP, `motion`, and a bespoke **ScrollCraft** scroll-driven engine |
| 3D | Three.js (WebGL hero + interactive logo cube) |
| Icons | `lucide-react` |
| Dev/prod server | Express 4 (run via `tsx`) |
| Email (Node) | Nodemailer → Zoho SMTP / webhook |
| Email (PHP/prod) | PHP `mail()` |
| Package manager | Bun |

---

## Getting started

[Bun](https://bun.sh/) is the project's package manager — `bun.lock` is the committed
source of truth and CI installs with `bun install --frozen-lockfile`.

```bash
bun install          # install dependencies
bun run dev          # start the Express + Vite dev server on http://localhost:3000
```

> **npm / yarn / pnpm also work.** The scripts are package-manager-agnostic (e.g.
> `npm install`, `npm run dev`, `npm test`). Only `bun.lock` is committed, so those tools'
> lockfiles are gitignored to avoid conflicting with it — keep dependency changes in sync by
> running `bun install` (which updates `bun.lock`) before committing.

Other scripts:

```bash
bun run build        # production build into dist/
bun run preview      # preview the built site (Vite)
bun run start        # run the Express server (serves dist/ when NODE_ENV=production)
bun run lint         # type-check only (tsc --noEmit)
```

### Environment variables

Copy `.env.example` to `.env` and fill in the values you need. The `.env` file is only read
by the **Node/Express** server — the PHP endpoint reads its config from the hosting control
panel's environment instead.

| Variable | Used by | Purpose |
|----------|---------|---------|
| `ZOHO_MAIL_HOST` / `ZOHO_MAIL_PORT` | Node | Zoho SMTP host/port (defaults `smtp.zoho.com` / `465`) |
| `ZOHO_MAIL_USER` / `ZOHO_MAIL_PASSWORD` | Node | Zoho SMTP credentials (enables SMTP mode) |
| `ZOHO_WEBHOOK_URL` | Node | Alternative to SMTP — posts the inquiry to a webhook |
| `ZOHO_RECIPIENT_EMAIL` | Node + PHP | Destination inbox for inquiries |
| `DEMO_MAIL_FROM` | PHP | Verified sender address for `mail()` (falls back to `ZOHO_MAIL_USER`) |
| `GOOGLE_SHEETS_WEBHOOK_URL` | Node | Apps Script / webhook URL to log submissions to a Sheet |
| `GOOGLE_SHEET_ID` / `GOOGLE_SHEETS_ACCESS_TOKEN` | Node | Direct Sheets API logging (alternative to the webhook) |
| `GEMINI_API_KEY` / `APP_URL` | — | Injected by AI Studio tooling (scaffold origin) |

Secrets are server-side only and never exposed to the browser. Do **not** commit `.env`.

---

## Project structure

```
index.html                     App entry (fonts, meta, ScrollCraft assets, #root)
server.ts                      Express server: inquiry validation, SMTP/webhook + Sheets, security headers
server.test.ts                 Tests for the server logic
vite.config.ts                 Vite config (React + Tailwind, @ alias)

src/
  main.tsx                     React bootstrap
  App.tsx                      Hand-rolled router (home + 3 legal pages), ScrollCraft mount
  index.css
  components/                  UI sections: Hero, Services, Work, Process, About,
                               EstimatorContact (the form), Footer, 3D/animation pieces
  utils/                       Pure logic + data: validation, calculator, workspaceApi,
                               security, scroll/animation helpers, services/projects data
                               (each with .test.ts / .edge.test.ts / .security.test.ts suites)

public/
  send-demo.php                PHP inquiry endpoint used in production on Hostinger
  .htaccess                    HTTPS redirect, security headers, SPA fallback
  scrollcraft.css / .js        Built ScrollCraft engine
  robots.txt, sitemap.xml      SEO
  .well-known/security.txt     Security contact
  assets/, trever-logo.*       Brand assets

scrollcraft/                   ScrollCraft build brief + generated build for Trever
plugins/nateherk-design/       Vendored ScrollCraft skill/engine source
.github/workflows/             CI: build + deploy to Hostinger over FTPS
```

---

## Routing

`App.tsx` implements a tiny client-side router (no `react-router`). Recognised paths:

- `/` — the full single-page site (Hero → Services → Work → Process → About → Contact)
- `/privacy-policy`, `/terms-of-service`, `/cookie-policy` — legal pages

Anything else normalizes to `/`. On static hosting, `.htaccess` rewrites unknown paths to
`index.html` so these routes resolve after a hard refresh.

---

## How the contact ("Get a Demo") form works

The form lives in `src/components/EstimatorContactSection.tsx`. It validates and sanitizes
input on the client, then `POST`s a JSON payload to **`/send-demo.php`**. There are two
backends behind that URL depending on where the site runs:

### Production (Hostinger — the live path)

1. Browser `POST`s JSON to `/send-demo.php`.
2. `.htaccess` passes the request straight to the real PHP file (it is excluded from the SPA
   fallback because it exists on disk).
3. `public/send-demo.php` re-validates every field server-side, reads mail config from the
   hosting environment (`ZOHO_RECIPIENT_EMAIL`, `DEMO_MAIL_FROM` / `ZOHO_MAIL_USER`), and
   sends a plain-text notification via PHP `mail()`.
4. Returns `{ ok: true, timestamp }`, or a `400/503/500` JSON error.

> In production, delivery is **PHP `mail()` only** — Zoho SMTP/webhook and Google Sheets
> logging are **not** used, because those live in the Node server which is not deployed to
> Hostinger.

### Development / Node hosting

When run via `bun run dev` / `bun run start`, `server.ts` handles the same URL (and
`/api/inquiries/submit`). It validates the payload, optionally logs the submission to Google
Sheets (webhook or API), and sends email via Nodemailer (Zoho SMTP or webhook). If no email
config is present it responds `503`.

Both backends enforce identical field limits, strip control characters and HTML, validate the
email address, and cap the request body (~64–256 KB).

---

## Security

- Strict server-side validation and input sanitization on both backends.
- Full security-header set (HSTS, CSP, `X-Frame-Options`, `X-Content-Type-Options`,
  `Referrer-Policy`, `Permissions-Policy`, COOP) via Express middleware and `.htaccess`.
  The Express CSP has separate dev and production variants.
- `x-powered-by` disabled; request body size limited.
- `public/.well-known/security.txt` provides a disclosure contact.

---

## Deployment

### Manual deploy to Hostinger (build + zip)

For a hand-upload, package the whole site into one zip:

```bash
bun run package        # builds, then writes release/trever-site.zip
```

The zip contains the **contents** of `dist/` at its root — `index.html`, `send-demo.php`,
`.htaccess`, `.well-known/`, and all assets. The script fails if any of
`index.html`, `send-demo.php`, or `.htaccess` is missing, so a bad build won't ship.

Then, each time:

1. Open **Hostinger → File Manager → `public_html/`**.
2. Upload `release/trever-site.zip`.
3. Select it and choose **Extract** (extract into `public_html/`, overwriting existing files).
4. Delete the uploaded zip afterwards.

One-time setup on the host: in the Hostinger control panel set `DEMO_MAIL_FROM` and
`ZOHO_RECIPIENT_EMAIL` (and ensure PHP `mail()` is enabled) so the contact form can send.
To verify after a deploy, submit the "Get a Demo" form and confirm the email arrives.

### Automated deploy (GitHub Actions)

`.github/workflows/deploy-hostinger.yml` runs on every push to `main` (and manual dispatch)
and publishes to the live site **trever.si**:

1. Install with Bun (`--frozen-lockfile`)
2. Type-check (`bun run lint`)
3. Test (`bun run test`)
4. Build (`bun run build`)
5. Deploy `dist/` to trever.si over FTPS

Required GitHub Actions secrets (trever.si's own FTP credentials): `TREVER_SI_FTP_SERVER`,
`TREVER_SI_FTP_USERNAME`, `TREVER_SI_FTP_PASSWORD`, `TREVER_SI_FTP_SERVER_DIR` (the docroot,
e.g. `/public_html`).

Because only the static `dist/` output is deployed (by either method), the PHP endpoint
(copied from `public/`) is what serves inquiries in production. For the form to send email,
set `DEMO_MAIL_FROM` (a verified sender on the site's domain) and `ZOHO_RECIPIENT_EMAIL` on
the trever.si host, and make sure PHP `mail()` is enabled.

---

## Tests

Unit/edge/security test files accompany the logic modules in `src/utils/` and `server.test.ts`
(12 files, 57 tests). They run under **Vitest**:

```bash
bun run test           # run all suites once
bun run test:watch     # watch mode
bun run test:coverage   # run with a V8 coverage report
```

> The suites were originally written against Node's built-in `node:test` + `node:assert/strict`
> runner. `vitest.config.ts` aliases those two imports to thin Vitest-backed shims in
> `test/shims/`, so the suites run unchanged under Vitest. If the tests are ever migrated to
> Vitest's native `describe/it/expect` API, delete the aliases and the shim folder.

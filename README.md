# PARKNET — Smart Parking Management System

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![React](https://img.shields.io/badge/React-19.2.5-61dafb.svg?logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-8.x-646cff.svg?logo=vite&logoColor=white)](https://vite.dev/)

A web-based Smart Parking Management System built with **React 19** and **Vite 8**, featuring an interactive multi-level floor map (`B2`–`L3`), check-in/check-out lifecycle with QR passes, a P2P community parking marketplace, revenue/booking analytics, a floating support chat widget, a standalone in-memory **UI Demo Mode**, and a hardened **Docker / Nginx** production setup.

<p align="center">
  <img src="src/assets/hero.png" alt="PARKNET Multi-Level Architecture" width="220" />
</p>

---

## Features

- **Interactive Multi-Level Live Map**: 6 levels (`B2`, `B1`, `GF`, `L1`, `L2`, `L3`) with slot states (`Available`, `Occupied`, `Reserved`), slot types (`standard`, `ev`, `accessible`, `premium`), vehicle filtering, hold timers, and live pulse indicators.
- **Check-In, Check-Out & QR Passes**: Plate formatting (`XX 00 XX 0000`), vehicle type selection (`Car`, `Bike`, `SUV`, `Truck`, `EV Car`), hourly rate calculation, `qrcode.react` pass generation, and fail-closed QR entry verification.
- **Bookings, Vehicles & Reports**: Filterable booking history, derived vehicle registry with visit/spend totals, and 30-day revenue and booking sparklines/charts.
- **P2P Parking Marketplace**: Browse, filter, inspect, and publish community driveway, garage, private lot, and commercial yard listings.
- **Standalone UI Demo Mode (`VITE_DEMO_MODE=true`)**: Runs completely in memory with seeded slots, bookings, P2P spots, rates, mock Razorpay order responses, waitlist tracking, and a local support chat — no backend required.
- **Custom Backend Integration (`VITE_DEMO_MODE=false`)**: REST (`/api/v1/*`) + `socket.io-client` real-time client for a separate Node/Express/Socket.IO backend (proxied via Vite in development).
- **Command Palette (`Ctrl + K` / `Cmd + K`)**: Quick navigation across floors, bookings, vehicles, P2P listings, and pages.
- **Role-Based Views & Login Protection**: Supports `admin`, `operator`, and `user` roles with client-side lockout after 5 failed sign-in attempts (30-second cooldown).
- **Security Hardening**: Security headers (`CSP`, `HSTS`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`) in both [`nginx.conf`](nginx.conf) and [`vercel.json`](vercel.json), allowlisted payment proof payloads, fail-closed QR and Razorpay signature verification, and 0 known `npm audit` vulnerabilities.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 19, Vite 8, Vanilla CSS |
| **Realtime & QR** | `socket.io-client` 4, `qrcode.react` 4 |
| **Payments** | Razorpay Checkout JS (client-side integration; signature checked via API) |
| **Production Web Server** | Nginx unprivileged (`nginxinc/nginx-unprivileged:1.27.4-alpine3.21`) / Vercel |
| **Optional Legacy Proxy** | Node.js `http` server ([`server/proxy.mjs`](server/proxy.mjs)) → Anthropic Messages API |
| **Linting** | ESLint 9 (`eslint-plugin-react-hooks`, `eslint-plugin-react-refresh`) |

---

## Prerequisites

- **Node.js** 22+ (18+ supported) and **npm** 9+ for local development
- **Docker** & **Docker Compose** for containerized deployment (no local Node.js required)
- *(Optional)* A compatible backend server running on `http://localhost:5000` when `VITE_DEMO_MODE=false`

---

## Installation & Configuration

1. **Clone the repository:**
   ```bash
   git clone https://github.com/nfsprogramming/PARKNET.git
   cd PARKNET
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Create your `.env` from the template:**
   ```bash
   cp .env.example .env
   ```
   Key variables in [`.env.example`](.env.example):
   - `VITE_BACKEND_URL` — API base URL (leave empty to use same-origin / Vite dev proxy)
   - `VITE_DEMO_MODE` — `true` for standalone in-memory UI Demo Mode (**never enable in production**)
   - `VITE_RAZORPAY_KEY_ID` — Public Razorpay key id for live payments
   - `VITE_ALLOWED_HOSTS` — Optional comma-separated extra hostnames allowed by Vite dev server
   - `ANTHROPIC_API_KEY` — *(Optional legacy proxy only)* Server-side only; never prefix with `VITE_`

---

## Usage (Local Development)

Start the Vite dev server:

```bash
npm run dev
```

Open `http://localhost:5173`.

### Demo Accounts (only active when `VITE_DEMO_MODE=true`)

| Role | Email | Password |
|---|---|---|
| Admin | `admin@parknet.in` | `admin123` |
| Operator | `operator@parknet.in` | `op123` |
| Commuter | `nfs@parknet.in` | `nfs123` |

When connecting to a real backend, set `VITE_DEMO_MODE=false` and run your API on `http://localhost:5000` (or set `VITE_BACKEND_URL`).

---

## Docker

Run the production Nginx build in a hardened, non-root, read-only container with no local Node.js install required:

1. Copy `.env.example` to `.env` (leave `VITE_DEMO_MODE=true` for standalone demo mode, or set `VITE_DEMO_MODE=false` and `VITE_BACKEND_URL` for a live backend).
2. Build and start:
   ```bash
   docker compose up --build -d
   ```
3. Open `http://localhost:8080`.
4. Common commands:
   ```bash
   docker compose logs -f          # View logs
   docker compose down             # Stop container
   docker compose down -v          # Stop and remove named volumes (reset cache)
   ```
5. *(Optional)* Legacy Anthropic AI proxy ([`server/proxy.mjs`](server/proxy.mjs)) is behind a Compose profile:
   ```bash
   docker compose --profile legacy-ai-proxy up --build -d
   ```
6. Recommended container vulnerability scan:
   ```bash
   trivy image parknet-web
   # or: docker scout cves parknet-web
   ```

> **Note:** All `VITE_*` variables are baked into the static bundle at build time. Rebuild with `docker compose up --build -d` after changing `.env`.

---

## Project Structure

```
PARKNET/
├── public/
│   └── favicon.svg
├── server/
│   └── proxy.mjs           # Optional legacy Anthropic API proxy + bounded IP rate limiter
├── src/
│   ├── assets/
│   │   └── hero.png
│   ├── design/             # Design system component library (currently unimported; kept for review)
│   ├── styles/
│   │   └── globals.css     # Design system styles (currently unimported; kept for review)
│   ├── api.js              # REST + Socket.IO client & in-memory demo store
│   ├── App.jsx             # Main React application & views
│   ├── ChatWidget.jsx      # Floating Customer Support chat widget
│   ├── firebase.js         # Legacy v1 Firebase helper (unimported; kept for review)
│   ├── Icons.jsx           # Static SVG icon map
│   ├── index.css           # Global base styles
│   └── main.jsx            # React DOM root
├── .dockerignore
├── .env.example            # Environment variables template
├── .gitignore
├── Dockerfile              # Multi-stage build (web + optional api targets, non-root)
├── docker-compose.yml      # Hardened Nginx web service (+ optional legacy-ai-proxy profile)
├── eslint.config.js        # ESLint 9 flat config
├── firestore.rules         # Legacy v1 Firestore RBAC rules (hardened)
├── index.html
├── LICENSE                 # MIT License
├── nginx.conf              # Nginx SPA server + gzip + security headers
├── package.json
├── package-lock.json
├── vercel.json             # Vercel SPA rewrites + security headers
└── vite.config.js          # Vite config + dev proxy
```

---

## Scripts & Build

| Command | Description |
|---|---|
| `npm run dev` | Start Vite dev server on `http://localhost:5173` |
| `npm run build` | Build production bundle into `dist/` |
| `npm run lint` | Run ESLint across JS/JSX files |
| `npm run preview` | Preview production `dist/` bundle locally |

---

## Releases

Pre-built web release archives and SHA-256 checksums are published on [GitHub Releases](https://github.com/nfsprogramming/PARKNET/releases).

---

## Limitations

- The v2 backend API (`localhost:5000`) is **not** included in this repository; standalone execution uses `VITE_DEMO_MODE=true`.
- Demo-mode data resets on full page refresh (only the signed-in demo session persists in `localStorage`).
- Auth tokens are currently stored in `localStorage` for compatibility with the backend API; switching the backend to `HttpOnly; Secure; SameSite=Strict` cookies is recommended for production.
- `server/proxy.mjs`, `src/firebase.js`, `firestore.rules`, `src/design/`, and `src/styles/globals.css` are legacy or currently unimported files retained for owner review.

---

## Contributing

1. Fork the repository and create a feature branch.
2. Run `npm run lint` and `npm run build` before opening a pull request.
3. Never commit `.env` files, API keys, keystores, or credentials.

---

## License

This project is licensed under the [MIT License](LICENSE).

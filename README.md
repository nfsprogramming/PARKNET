# PARKNET — Smart Parking Management System

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![React](https://img.shields.io/badge/React-19.2.5-61dafb.svg?logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-8.4.2-646cff.svg?logo=vite&logoColor=white)](https://vite.dev/)
[![Firebase](https://img.shields.io/badge/Firebase-12.12.1-ffca28.svg?logo=firebase&logoColor=black)](https://firebase.google.com/)

A web-based Smart Parking Management System built with **React 19** and **Vite**, featuring real-time **Firebase Firestore** synchronization, **Firebase Authentication** with role-based access control, interactive multi-level floor maps, a server-side **Anthropic Claude** AI assistant proxy, and a production **Docker** setup.

<p align="center">
  <img src="src/assets/hero.png" alt="PARKNET Multi-Level Architecture" width="220" />
</p>

---

## Features

- **Interactive Multi-Level Live Map**: Visual floor plan across 6 levels (`B2`, `B1`, `GF`, `L1`, `L2`, `L3 (ROOF)`) with slot states (`Available`, `Occupied`, `Reserved`), slot types (`Standard`, `EV`, `Disabled`), search by plate, and live occupancy pulse animations.
- **Check-In & Check-Out**: Per-floor hourly rate calculation, elapsed-time tracking, license plate format validation, vehicle type selection (`Car`, `Bike`, `SUV`, `Truck`, `EV Car`), and booking lifecycle management in Firestore.
- **Real-Time Firebase Sync**: Authenticated Firestore snapshot listeners (`onSnapshot`) for `slots` and `bookings`, plus `vehicles` and `revenue` queries, governed by [`firestore.rules`](firestore.rules).
- **Role-Based Access Control (RBAC)**: Supports `admin`, `operator`, and `user` roles. Login includes client-side validation and temporary lockout after repeated failed attempts.
- **AI Parking Assistant (Server-Side Proxy)**: Conversational assistant in [`src/App.jsx`](src/App.jsx) backed by [`server/proxy.mjs`](server/proxy.mjs) (`/api/ai`), keeping `ANTHROPIC_API_KEY` server-side with payload validation and IP rate limiting.
- **Command Palette (`Ctrl + K` / `Cmd + K`)**: Quick navigation across Dashboard, Live Map, Bookings, Vehicles, Reports, Settings, and AI Assistant.
- **Live Activity Feed**: Slide-out notification drawer showing real-time check-in and check-out events.
- **Vehicle Registry & Revenue Reports**: Searchable vehicle list with `VIP` / `Monthly` tags and 30-day revenue/booking sparklines.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 19, Vite 8, Vanilla CSS design tokens |
| **Auth & Database** | Firebase 12 (Authentication + Cloud Firestore) |
| **AI Backend Proxy** | Node.js built-in `http` server (`server/proxy.mjs`) → Anthropic Messages API |
| **Production Web Server** | Nginx (`nginxinc/nginx-unprivileged:1.27.4-alpine3.21`) / Vercel |
| **Linting** | ESLint 9 (`eslint-plugin-react-hooks`, `eslint-plugin-react-refresh`) |

---

## Prerequisites

- **Node.js** 18+ and **npm** 9+ (for local development)
- **Firebase Project** with **Email/Password Authentication** and **Cloud Firestore** enabled
- **Anthropic API Key** (optional, required only for the AI Assistant)
- **Docker** & **Docker Compose** (for containerized deployment without local Node.js)

---

## Installation & Configuration

1. **Clone the repository:**
   ```bash
   git clone https://github.com/nfsprogramming/Smart-Parking-System.git
   cd Smart-Parking-System
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure environment variables:**
   ```bash
   cp .env.example .env
   ```
   Fill in `.env`:
   - `ANTHROPIC_API_KEY` (server-side only — never prefix with `VITE_`)
   - `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`

4. **Deploy Firestore Security Rules:**
   Deploy [`firestore.rules`](firestore.rules) to your Firebase project (`firebase deploy --only firestore:rules`) and create your users in Firebase Authentication (assigning `role` custom claims for `admin` / `operator`).

---

## Usage (Local Development)

Start the AI API proxy and Vite dev server in separate terminals:

```bash
# Terminal 1: AI proxy (port 3001)
node server/proxy.mjs

# Terminal 2: Vite frontend (port 5173, proxies /api -> localhost:3001)
npm run dev
```

Open `http://localhost:5173`.

---

## Docker

Run PARKNET in production mode (Nginx + Node.js API proxy, non-root containers) without local Node.js installs:

1. Copy `.env.example` to `.env` and fill in your `ANTHROPIC_API_KEY` and `VITE_FIREBASE_*` values.
2. Build and start:
   ```bash
   docker compose up --build -d
   ```
3. Open `http://localhost:8080`.
4. Useful commands:
   ```bash
   docker compose logs -f    # View logs
   docker compose down       # Stop containers
   docker compose down -v    # Stop and reset volumes
   ```

---

## Project Structure

```
Smart-Parking-System/
├── public/
│   └── favicon.svg
├── server/
│   └── proxy.mjs           # Node.js server-side Anthropic API proxy + rate limiter
├── src/
│   ├── assets/
│   │   └── hero.png
│   ├── App.jsx             # Main React application & views
│   ├── firebase.js         # Firebase initialization, auth & Firestore helpers
│   ├── index.css           # Global base styles
│   └── main.jsx            # React DOM root
├── .dockerignore
├── .env.example            # Environment variables template
├── .gitignore
├── Dockerfile              # Multi-stage build (web + api targets, non-root)
├── docker-compose.yml      # Production compose stack (Nginx + API proxy)
├── eslint.config.js        # ESLint 9 flat config
├── firestore.rules         # Firestore RBAC security rules
├── index.html
├── LICENSE
├── nginx.conf              # Nginx SPA + /api reverse proxy + security headers
├── package.json
├── package-lock.json
├── vercel.json             # Vercel SPA rewrites + security headers
└── vite.config.js          # Vite config + /api dev proxy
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

Pre-built web release archives and SHA-256 checksums are published on [GitHub Releases](https://github.com/nfsprogramming/Smart-Parking-System/releases).

---

## Limitations

- `SettingsPage` rate edits update local component state only and are not yet persisted to Firestore.
- `server/proxy.mjs` uses an in-memory per-IP rate limiter suitable for single-instance deployments.
- Check-out payment method buttons in the UI are currently visual selectors; `handleCheckOut` records `"UPI"` as the payment mode.

---

## Contributing

1. Fork the repository and create a feature branch.
2. Run `npm run lint` and `npm run build` before opening a pull request.
3. Never commit `.env` files, API keys, or credentials.

---

## License

This project is licensed under the [MIT License](LICENSE).

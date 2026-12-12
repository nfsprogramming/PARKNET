# syntax=docker/dockerfile:1

# ── Stage 1: Build React/Vite frontend ────────────────────────────────────────
FROM node:22.14.0-alpine3.21 AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts

COPY index.html vite.config.js ./
COPY public ./public
COPY src ./src

# Public Firebase client identifiers passed at build time (never secret keys)
ARG VITE_FIREBASE_API_KEY=""
ARG VITE_FIREBASE_AUTH_DOMAIN=""
ARG VITE_FIREBASE_PROJECT_ID=""
ARG VITE_FIREBASE_STORAGE_BUCKET=""
ARG VITE_FIREBASE_MESSAGING_SENDER_ID=""
ARG VITE_FIREBASE_APP_ID=""

ENV VITE_FIREBASE_API_KEY=$VITE_FIREBASE_API_KEY \
    VITE_FIREBASE_AUTH_DOMAIN=$VITE_FIREBASE_AUTH_DOMAIN \
    VITE_FIREBASE_PROJECT_ID=$VITE_FIREBASE_PROJECT_ID \
    VITE_FIREBASE_STORAGE_BUCKET=$VITE_FIREBASE_STORAGE_BUCKET \
    VITE_FIREBASE_MESSAGING_SENDER_ID=$VITE_FIREBASE_MESSAGING_SENDER_ID \
    VITE_FIREBASE_APP_ID=$VITE_FIREBASE_APP_ID

RUN npm run build

# ── Stage 2: Production API Proxy (non-root) ──────────────────────────────────
FROM node:22.14.0-alpine3.21 AS api
WORKDIR /app
ENV NODE_ENV=production

COPY --chown=node:node server/proxy.mjs ./server/proxy.mjs

USER node
EXPOSE 3001
CMD ["node", "server/proxy.mjs"]

# ── Stage 3: Production Nginx Web Server (non-root) ───────────────────────────
FROM nginxinc/nginx-unprivileged:1.27.4-alpine3.21 AS web

COPY --chown=101:101 nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder --chown=101:101 /app/dist /usr/share/nginx/html

USER 101
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]

# syntax=docker/dockerfile:1

# ── Stage 1: Build React/Vite frontend ────────────────────────────────────────
FROM node:22.14.0-alpine3.21 AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts

COPY index.html vite.config.js ./
COPY public ./public
COPY src ./src

# Public client build-time configuration (never pass secret keys here)
ARG VITE_BACKEND_URL=""
ARG VITE_DEMO_MODE="true"
ARG VITE_RAZORPAY_KEY_ID=""

ENV VITE_BACKEND_URL=$VITE_BACKEND_URL \
    VITE_DEMO_MODE=$VITE_DEMO_MODE \
    VITE_RAZORPAY_KEY_ID=$VITE_RAZORPAY_KEY_ID

RUN npm run build

# ── Stage 2: Production Nginx Web Server (non-root) ───────────────────────────
FROM nginxinc/nginx-unprivileged:1.27.4-alpine3.21 AS web

COPY --chown=101:101 nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder --chown=101:101 /app/dist /usr/share/nginx/html

USER 101
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]

# ── Stage 3 (Optional): Legacy Anthropic AI Proxy (non-root) ──────────────────
FROM node:22.14.0-alpine3.21 AS api
WORKDIR /app
ENV NODE_ENV=production

COPY --chown=node:node server/proxy.mjs ./server/proxy.mjs

USER node
EXPOSE 3001
CMD ["node", "server/proxy.mjs"]

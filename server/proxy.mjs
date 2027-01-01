import http from "node:http";

const PORT = Number(process.env.PORT) || 3001;
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY || "";
const ANTHROPIC_MODEL = process.env.ANTHROPIC_MODEL || "claude-3-5-sonnet-20240620";
const TRUST_PROXY = process.env.TRUST_PROXY === "true";
const MAX_BODY_BYTES = 16 * 1024;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 20;
const RATE_BUCKET_MAX_KEYS = 10_000;

const rateBuckets = new Map();

function pruneRateBuckets(now) {
  for (const [k, v] of rateBuckets) {
    if (now > v.resetAt) rateBuckets.delete(k);
  }
  while (rateBuckets.size >= RATE_BUCKET_MAX_KEYS) {
    const oldestKey = rateBuckets.keys().next().value;
    if (oldestKey === undefined) break;
    rateBuckets.delete(oldestKey);
  }
}

function isRateLimited(ip) {
  const now = Date.now();
  if (rateBuckets.size >= RATE_BUCKET_MAX_KEYS) pruneRateBuckets(now);
  const entry = rateBuckets.get(ip);
  if (!entry || now > entry.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_LIMIT_MAX;
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let settled = false;
    const chunks = [];
    req.on("data", (chunk) => {
      if (settled) return;
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        settled = true;
        reject(Object.assign(new Error("Payload too large"), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (settled) return;
      settled = true;
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(Object.assign(new Error("Invalid JSON"), { status: 400 }));
      }
    });
    req.on("error", () => {
      if (settled) return;
      settled = true;
      reject(Object.assign(new Error("Request error"), { status: 400 }));
    });
  });
}

const server = http.createServer(async (req, res) => {
  let pathname = "/";
  try {
    pathname = new URL(req.url || "/", "http://127.0.0.1").pathname;
  } catch {
    return sendJson(res, 400, { error: "Bad request" });
  }

  if (req.method === "GET" && pathname === "/health") {
    return sendJson(res, 200, { status: "ok" });
  }

  if (req.method === "POST" && pathname === "/api/ai") {
    const forwarded = TRUST_PROXY ? req.headers["x-forwarded-for"]?.split(",")[0]?.trim() : "";
    const clientIp = forwarded || req.socket.remoteAddress || "unknown";
    if (isRateLimited(clientIp)) {
      return sendJson(res, 429, { error: "Rate limit exceeded. Please wait a minute." });
    }
    if (!ANTHROPIC_API_KEY || ANTHROPIC_API_KEY.startsWith("your_")) {
      return sendJson(res, 503, { error: "AI service is not configured on the server." });
    }

    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      return sendJson(res, err.status || 400, { error: err.message });
    }

    const messages = Array.isArray(body?.messages) ? body.messages : null;
    if (!messages || messages.length === 0 || messages.length > 20) {
      return sendJson(res, 400, { error: "Invalid messages array." });
    }

    const sanitizedMessages = [];
    for (const m of messages) {
      if (!m || (m.role !== "user" && m.role !== "assistant") || typeof m.content !== "string") {
        return sendJson(res, 400, { error: "Invalid message format." });
      }
      const trimmed = m.content.trim();
      if (!trimmed || trimmed.length > 1000) {
        return sendJson(res, 400, { error: "Message content must be 1–1000 characters." });
      }
      sanitizedMessages.push({ role: m.role, content: trimmed });
    }

    const system = typeof body?.system === "string" ? body.system.slice(0, 2000) : "";

    try {
      const upstream = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": ANTHROPIC_API_KEY,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: ANTHROPIC_MODEL,
          max_tokens: 1000,
          system,
          messages: sanitizedMessages,
        }),
        signal: AbortSignal.timeout(25_000),
      });

      if (!upstream.ok) {
        return sendJson(res, 502, { error: "AI upstream request failed." });
      }

      const data = await upstream.json();
      const reply = data?.content?.[0]?.text || "Unable to respond.";
      return sendJson(res, 200, { reply });
    } catch {
      return sendJson(res, 502, { error: "Failed to reach AI service." });
    }
  }

  return sendJson(res, 404, { error: "Not found" });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`PARKNET API proxy listening on port ${PORT}`);
});

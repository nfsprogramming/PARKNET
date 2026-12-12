import http from "node:http";

const PORT = Number(process.env.PORT) || 3001;
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY || "";
const MAX_BODY_BYTES = 16 * 1024;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 20;

const rateBuckets = new Map();

function isRateLimited(ip) {
  const now = Date.now();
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
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error("Payload too large"), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(Object.assign(new Error("Invalid JSON"), { status: 400 }));
      }
    });
    req.on("error", () => reject(Object.assign(new Error("Request error"), { status: 400 })));
  });
}

const server = http.createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/health") {
    return sendJson(res, 200, { status: "ok" });
  }

  if (req.method === "POST" && req.url === "/api/ai") {
    const clientIp = req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.socket.remoteAddress || "unknown";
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
          model: "claude-3-5-sonnet-20240620",
          max_tokens: 1000,
          system,
          messages: sanitizedMessages,
        }),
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

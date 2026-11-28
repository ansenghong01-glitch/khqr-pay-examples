"use strict";
/**
 * KHQR PAY — remote MCP server (Streamable HTTP, JSON responses) at POST /mcp.
 * Lets Claude, Cursor, VS Code, etc. create and check ABA / Bakong KHQR payments as tools.
 *
 * It holds no data and no key of its own: every tool call is forwarded to this server's own
 * public API (/api/v1/...) with the caller's own "Authorization: Bearer sk_..." header, so
 * plan limits, key type checks, IP allow-lists, idempotency and quotas behave exactly as for
 * a direct API call. initialize / tools/list work without a key (so clients can discover the
 * tools); tools/call needs the key.
 */
const SERVER_INFO = { name: "khqrpay", title: "KHQR PAY", version: "1.0.0" };
const PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const MAX_BODY = 64 * 1024;

const INSTRUCTIONS =
  "KHQR PAY creates ABA PayWay and Bakong KHQR payments in Cambodia (USD). Use create_bakong_qr with a Bakong API key or create_aba_qr with an ABA API key, " +
  "then give the customer the checkout_url. A QR lasts 10 minutes. Check the result with get_payment. Statuses: Pending, Paid, Expired, Failed, UnderPaid. " +
  "Never treat UnderPaid as paid (wrong amount, needs manual review). Docs: https://khqrpay.site/docs";

const TOOLS = [
  {
    name: "create_bakong_qr",
    title: "Create Bakong KHQR payment",
    description: "Create a Bakong KHQR payment request (needs a Bakong API key). Returns the payment id, expiry (10 minutes) and a checkout_url to give the customer. Money goes to the merchant's own Bakong account.",
    inputSchema: {
      type: "object",
      properties: {
        amount: { type: "number", minimum: 0.01, maximum: 10000, description: "Amount in USD, 0.01 to 10000" },
        webhook: { type: "string", description: "Optional public https URL that receives a signed payment.update event" },
        idempotency_key: { type: "string", minLength: 8, maxLength: 128, description: "Optional unique id (e.g. the order number) so a retry never creates a second QR" },
      },
      required: ["amount"],
      additionalProperties: false,
    },
    annotations: { title: "Create Bakong KHQR payment", readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  },
  {
    name: "create_aba_qr",
    title: "Create ABA PayWay KHQR payment",
    description: "Create an ABA PayWay KHQR payment request (needs an ABA API key). Takes about a second longer than Bakong. Returns the payment id, expiry (10 minutes), a checkout_url and ABA deep links.",
    inputSchema: {
      type: "object",
      properties: {
        amount: { type: "number", minimum: 0.01, maximum: 10000, description: "Amount in USD, 0.01 to 10000" },
        webhook: { type: "string", description: "Optional public https URL that receives a signed payment.update event" },
        idempotency_key: { type: "string", minLength: 8, maxLength: 128, description: "Optional unique id (e.g. the order number) so a retry never creates a second QR" },
      },
      required: ["amount"],
      additionalProperties: false,
    },
    annotations: { title: "Create ABA PayWay KHQR payment", readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  },
  {
    name: "get_payment",
    title: "Check a payment",
    description: "Read one payment by its 12-digit id. Status is Pending, Paid, Expired, Failed or UnderPaid (UnderPaid = wrong amount, never treat as paid).",
    inputSchema: { type: "object", properties: { id: { type: "string", description: "Payment id returned when it was created" } }, required: ["id"], additionalProperties: false },
    annotations: { title: "Check a payment", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  },
  {
    name: "list_payments",
    title: "List recent payments",
    description: "List this API key's most recent payments, newest first.",
    inputSchema: { type: "object", properties: { limit: { type: "integer", minimum: 1, maximum: 200, description: "How many to return (default 20)" } }, additionalProperties: false },
    annotations: { title: "List recent payments", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  },
  {
    name: "check_health",
    title: "API health",
    description: "Check that KHQR PAY and its Bakong and ABA rails are up. No API key needed.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { title: "API health", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  },
];

const KEEP = ["id", "type", "amount", "currency", "status", "created_at", "expires_at", "paid_at", "checkout_url", "aba_deeplink", "aba_deeplink_android", "webhook", "md5"];
function slim(p) {
  if (!p || typeof p !== "object") return p;
  const o = {};
  for (const k of KEEP) if (p[k] !== undefined && p[k] !== null && !(k === "md5")) o[k] = p[k];
  return o;
}
const text = (t, isError) => ({ content: [{ type: "text", text: t }], ...(isError ? { isError: true } : {}) });
const asJson = (label, obj) => text(label + "\n" + JSON.stringify(obj, null, 2));

async function callApi(ctx, method, path, body, extraHeaders) {
  const headers = { Accept: "application/json", Authorization: ctx.auth, ...(extraHeaders || {}) };
  if (ctx.ip) headers["CF-Connecting-IP"] = ctx.ip;   // keep per-IP limits / allow-lists on the real caller
  if (body) headers["Content-Type"] = "application/json";
  const r = await fetch("http://127.0.0.1:" + ctx.port + path, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(25000) });
  let data = {};
  try { data = await r.json(); } catch (_) {}
  return { status: r.status, data };
}
function apiError(r) {
  const d = r.data || {};
  const hint = r.status === 401 || d.error === "invalid_api_key" ? " Check that your API key is correct and sent as 'Authorization: Bearer sk_...'." : "";
  return text("KHQR PAY error" + (d.error ? " (" + d.error + ")" : " (HTTP " + r.status + ")") + ": " + (d.msg || "request failed") + hint, true);
}

async function runTool(name, args, ctx) {
  args = args && typeof args === "object" ? args : {};
  if (name === "check_health") {
    const r = await callApi({ ...ctx, auth: "" }, "GET", "/health");
    return r.status === 200 ? asJson("KHQR PAY is up.", { ok: r.data.ok, bakong: r.data.bakong, aba: r.data.aba }) : text("KHQR PAY health check failed (HTTP " + r.status + ").", true);
  }
  if (!ctx.auth) return text("No API key. Connect this server with the header 'Authorization: Bearer sk_...' (create a key at https://khqrpay.site/dashboard).", true);
  if (name === "create_bakong_qr" || name === "create_aba_qr") {
    const amount = Number(args.amount);
    if (!(amount >= 0.01 && amount <= 10000)) return text("amount must be a number between 0.01 and 10000 (USD).", true);
    const body = { amount };
    if (typeof args.webhook === "string" && args.webhook) body.webhook = args.webhook;
    const idem = typeof args.idempotency_key === "string" && args.idempotency_key ? { "Idempotency-Key": args.idempotency_key } : {};
    const r = await callApi(ctx, "POST", name === "create_aba_qr" ? "/api/v1/aba/create" : "/api/v1/bakong/create", body, idem);
    if (r.status >= 400 || r.data.ok === false) return apiError(r);
    const p = slim(r.data);
    return asJson("Payment created. Give the customer this checkout_url (valid 10 minutes). Check it later with get_payment.", p);
  }
  if (name === "get_payment") {
    const id = String(args.id || "").trim();
    if (!/^[0-9]{6,16}$/.test(id)) return text("id must be the 6-16 digit payment id returned by create.", true);
    const r = await callApi(ctx, "GET", "/api/v1/payment?image=0&id=" + encodeURIComponent(id));
    if (r.status >= 400 || r.data.ok === false) return apiError(r);
    const p = slim(r.data.payment);
    return asJson("Payment " + id + " is " + p.status + ".", p);
  }
  if (name === "list_payments") {
    const limit = Math.max(1, Math.min(200, parseInt(args.limit, 10) || 20));
    const r = await callApi(ctx, "GET", "/api/v1/payments?limit=" + limit);
    if (r.status >= 400 || r.data.ok === false) return apiError(r);
    const list = (r.data.payments || []).map(slim);
    return asJson(list.length + " payment(s), newest first.", list);
  }
  return null;
}

async function rpc(msg, ctx) {
  const id = msg.id;
  const ok = (result) => ({ jsonrpc: "2.0", id, result });
  const err = (code, message) => ({ jsonrpc: "2.0", id: id === undefined ? null : id, error: { code, message } });
  if (!msg || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return err(-32600, "Invalid Request");
  if (id === undefined) return null;   // notification: no response
  switch (msg.method) {
    case "initialize": {
      const want = msg.params && msg.params.protocolVersion;
      return ok({ protocolVersion: PROTOCOLS.includes(want) ? want : PROTOCOLS[0], capabilities: { tools: { listChanged: false } }, serverInfo: SERVER_INFO, instructions: INSTRUCTIONS });
    }
    case "ping": return ok({});
    case "tools/list": return ok({ tools: TOOLS });
    case "tools/call": {
      const p = msg.params || {};
      if (!TOOLS.some((t) => t.name === p.name)) return err(-32602, "Unknown tool: " + p.name);
      try { return ok(await runTool(p.name, p.arguments, ctx)); }
      catch (e) { return ok(text("KHQR PAY could not complete the request: " + (e && e.name === "TimeoutError" ? "timed out" : (e && e.message) || "error"), true)); }
    }
    case "resources/list": return ok({ resources: [] });
    case "prompts/list": return ok({ prompts: [] });
    default: return err(-32601, "Method not found: " + msg.method);
  }
}

function cors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, X-API-Key");
  res.setHeader("Access-Control-Allow-Methods", "POST, GET, DELETE, OPTIONS");
  res.setHeader("Access-Control-Expose-Headers", "Mcp-Session-Id");
}
function send(res, status, obj, extra) {
  cors(res);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...(extra || {}) });
  res.end(obj === undefined ? "" : JSON.stringify(obj));
}

async function handle(req, res, { port, getClientIp, rateAllow }) {
  const ip = getClientIp(req);
  if (req.method === "OPTIONS") { cors(res); res.writeHead(204); return res.end(); }
  if (req.method === "GET" || req.method === "HEAD") {
    if (String(req.headers.accept || "").includes("text/html")) { res.writeHead(302, { Location: "/examples#claude" }); return res.end(); }
    return send(res, 405, { jsonrpc: "2.0", error: { code: -32000, message: "This MCP server answers POST only (no SSE stream)." } }, { Allow: "POST, OPTIONS" });
  }
  if (req.method === "DELETE") { cors(res); res.writeHead(405, { Allow: "POST, OPTIONS" }); return res.end(); }
  if (req.method !== "POST") return send(res, 405, { error: "method_not_allowed" }, { Allow: "POST, OPTIONS" });
  if (rateAllow && !rateAllow("ip:" + ip + ":mcp", 300, 60000)) return send(res, 429, { jsonrpc: "2.0", id: null, error: { code: -32000, message: "Too many requests. Retry shortly." } });

  let raw = "";
  try {
    raw = await new Promise((resolve, reject) => {
      let n = 0; const chunks = [];
      req.on("data", (c) => { n += c.length; if (n > MAX_BODY) { reject(new Error("too_large")); req.destroy(); } else chunks.push(c); });
      req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
      req.on("error", reject);
    });
  } catch (_) { return send(res, 413, { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Request too large" } }); }

  let body;
  try { body = JSON.parse(raw); } catch (_) { return send(res, 400, { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }); }

  let auth = String(req.headers.authorization || "").trim();
  if (!auth && req.headers["x-api-key"]) auth = "Bearer " + String(req.headers["x-api-key"]).trim();
  if (auth && !/^Bearer\s+\S+$/i.test(auth)) auth = "";
  const ctx = { auth, ip, port };

  if (Array.isArray(body)) {
    if (!body.length || body.length > 20) return send(res, 400, { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid batch" } });
    const out = (await Promise.all(body.map((m) => rpc(m, ctx)))).filter(Boolean);
    return out.length ? send(res, 200, out) : (cors(res), res.writeHead(202), res.end());
  }
  const out = await rpc(body, ctx);
  if (!out) { cors(res); res.writeHead(202); return res.end(); }
  return send(res, 200, out);
}

module.exports = { handle, TOOLS, rpc, SERVER_INFO };

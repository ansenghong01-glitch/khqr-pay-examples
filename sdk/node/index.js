"use strict";
/**
 * khqrpay — tiny zero-dependency client for the KHQR PAY API (https://khqrpay.site/docs)
 * Node 18+. Create ABA PayWay / Bakong KHQR payments, read status, wait for payment, verify webhooks.
 */
const crypto = require("crypto");

const FINAL = new Set(["Paid", "Expired", "Failed", "UnderPaid"]);

class KhqrPayError extends Error {
  constructor(message, { code, status, response } = {}) {
    super(message);
    this.name = "KhqrPayError";
    this.code = code || "unknown_error";   // e.g. invalid_amount, invalid_api_key, rate_limited
    this.status = status || 0;             // HTTP status
    this.response = response;
  }
}

class KhqrPay {
  /**
   * @param {{apiKey: string, baseUrl?: string, timeoutMs?: number, retries?: number}} opts
   *   retries: extra attempts on network errors / 502 / 503. Create calls are only retried when an idempotencyKey is given.
   */
  constructor({ apiKey, baseUrl = "https://khqrpay.site", timeoutMs = 15000, retries = 2 } = {}) {
    if (!apiKey) throw new TypeError("apiKey is required");
    this.apiKey = apiKey;
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.timeoutMs = timeoutMs;
    this.retries = retries;
  }

  async _request(method, path, { body, headers = {}, retryable = method === "GET" } = {}) {
    const attempts = 1 + (retryable ? this.retries : 0);
    let lastErr;
    for (let i = 0; i < attempts; i++) {
      if (i) await new Promise((r) => setTimeout(r, 300 * 2 ** (i - 1)));
      try {
        const res = await fetch(this.baseUrl + path, {
          method,
          headers: { Authorization: `Bearer ${this.apiKey}`, Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}), ...headers },
          body: body ? JSON.stringify(body) : undefined,
          signal: AbortSignal.timeout(this.timeoutMs),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok !== false) return data;
        const err = new KhqrPayError(data.msg || `HTTP ${res.status}`, { code: data.error, status: res.status, response: data });
        if ((res.status === 502 || res.status === 503) && i < attempts - 1) { lastErr = err; continue; }
        throw err;
      } catch (e) {
        if (e instanceof KhqrPayError) throw e;
        lastErr = new KhqrPayError(e.message || "network error", { code: "network_error" });
        if (i === attempts - 1) throw lastErr;
      }
    }
    throw lastErr;
  }

  _create(path, { amount, webhook, idempotencyKey } = {}) {
    if (!(Number(amount) >= 0.01 && Number(amount) <= 10000)) throw new RangeError("amount must be between 0.01 and 10000 (USD)");
    return this._request("POST", path, {
      body: { amount: Number(amount), ...(webhook ? { webhook } : {}) },
      headers: idempotencyKey ? { "Idempotency-Key": String(idempotencyKey) } : {},
      retryable: !!idempotencyKey,   // safe to retry only with an idempotency key
    });
  }

  /** Create a Bakong KHQR (fast). Needs a Bakong key. */
  createBakong(opts) { return this._create("/api/v1/bakong/create", opts); }
  /** Create an ABA PayWay KHQR. Needs an ABA key. */
  createAba(opts) { return this._create("/api/v1/aba/create", opts); }

  /** Read one payment (instant, never waits on a bank). Returns the payment object. */
  async getPayment(id) {
    const data = await this._request("GET", `/api/v1/payment?id=${encodeURIComponent(id)}`);
    return data.payment;
  }

  /** Recent payments, newest first (limit 1–200, default 50). */
  async listPayments({ limit = 50 } = {}) {
    const data = await this._request("GET", `/api/v1/payments?limit=${Math.min(200, Math.max(1, limit | 0))}`);
    return data.payments || [];
  }

  /** Is the API up? (no key needed) */
  async health() {
    const res = await fetch(this.baseUrl + "/health", { signal: AbortSignal.timeout(this.timeoutMs) });
    return res.json();
  }

  /**
   * Poll until the payment reaches a final status (Paid / Expired / Failed / UnderPaid) or timeoutMs passes.
   * Prefer webhooks in production; this is handy for scripts and bots. Poll no faster than every 3 s.
   */
  async waitForPayment(id, { intervalMs = 3000, timeoutMs = 11 * 60 * 1000, onUpdate } = {}) {
    const deadline = Date.now() + timeoutMs;
    let last = null;
    for (;;) {
      const p = await this.getPayment(id);
      if (p.status !== last) { last = p.status; if (onUpdate) onUpdate(p); }
      if (FINAL.has(p.status)) return p;
      if (Date.now() + intervalMs > deadline) throw new KhqrPayError("timed out waiting for payment", { code: "wait_timeout" });
      await new Promise((r) => setTimeout(r, Math.max(1000, intervalMs)));
    }
  }

  /** True for Paid / Expired / Failed / UnderPaid. */
  static isFinal(status) { return FINAL.has(status); }

  /** Verify X-Webhook-Signature against the RAW request body. Constant-time. */
  static verifyWebhook(rawBody, signatureHeader, secret) {
    if (!secret) return true;   // no secret configured on the key → nothing to verify
    const body = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody));
    const expect = "sha256=" + crypto.createHmac("sha256", secret).update(body).digest("hex");
    const got = String(signatureHeader || "");
    return got.length === expect.length && crypto.timingSafeEqual(Buffer.from(got), Buffer.from(expect));
  }

  /**
   * Plain Node http handler for webhooks. Verifies the signature, ignores duplicate deliveries, calls onEvent(event).
   *   http.createServer(KhqrPay.webhookHandler({ secret, onEvent })).listen(3000)
   */
  static webhookHandler({ secret, onEvent, seenStore = new Set() }) {
    return (req, res) => {
      if (req.method !== "POST") { res.writeHead(405); return res.end(); }
      const chunks = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", async () => {
        const raw = Buffer.concat(chunks);
        if (!KhqrPay.verifyWebhook(raw, req.headers["x-webhook-signature"], secret)) { res.writeHead(401); return res.end("bad signature"); }
        const delivery = req.headers["x-webhook-delivery"];
        if (delivery && seenStore.has(delivery)) { res.writeHead(200); return res.end("duplicate"); }
        try {
          await onEvent(JSON.parse(raw.toString("utf8")), { delivery });
          if (delivery) seenStore.add(delivery);
          res.writeHead(200); res.end("ok");   // any 2xx stops retries
        } catch (e) { res.writeHead(500); res.end("handler error"); }   // non-2xx → KHQR PAY retries (up to 6 times)
      });
    };
  }
}

module.exports = { KhqrPay, KhqrPayError, FINAL };

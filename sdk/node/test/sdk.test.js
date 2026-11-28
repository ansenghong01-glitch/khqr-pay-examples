const test = require("node:test");
const assert = require("node:assert");
const crypto = require("crypto");
const { KhqrPay, KhqrPayError } = require("../index.js");

const ok = (data, status = 200) => ({ ok: status < 400, status, json: async () => data });
function mockFetch(handler) { const calls = []; global.fetch = async (url, opts) => { calls.push({ url, opts }); return handler(url, opts, calls.length); }; return calls; }

test("createBakong sends amount, auth and idempotency key", async () => {
  const calls = mockFetch(() => ok({ ok: true, id: 1, status: "Pending" }));
  const k = new KhqrPay({ apiKey: "sk_test" });
  const p = await k.createBakong({ amount: 12.5, idempotencyKey: "order-1", webhook: "https://x.example/h" });
  assert.equal(p.id, 1);
  assert.equal(calls[0].url, "https://khqrpay.site/api/v1/bakong/create");
  assert.equal(calls[0].opts.headers.Authorization, "Bearer sk_test");
  assert.equal(calls[0].opts.headers["Idempotency-Key"], "order-1");
  assert.deepEqual(JSON.parse(calls[0].opts.body), { amount: 12.5, webhook: "https://x.example/h" });
});

test("amount is validated before any request", () => {
  mockFetch(() => assert.fail("should not call"));
  const k = new KhqrPay({ apiKey: "sk_test" });
  assert.throws(() => k.createAba({ amount: 0 }), RangeError);
  assert.throws(() => k.createAba({ amount: 10001 }), RangeError);
});

test("API errors become KhqrPayError with code and status", async () => {
  mockFetch(() => ok({ ok: false, code: 1, error: "invalid_api_key", msg: "bad key" }, 401));
  await assert.rejects(new KhqrPay({ apiKey: "x" }).getPayment("1"), (e) => e instanceof KhqrPayError && e.code === "invalid_api_key" && e.status === 401);
});

test("GET retries on 503 then succeeds", async () => {
  let n = 0; mockFetch(() => (++n < 2 ? ok({ ok: false, error: "upstream_unavailable" }, 503) : ok({ ok: true, payment: { id: 5, status: "Paid" } })));
  const p = await new KhqrPay({ apiKey: "x", retries: 2 }).getPayment(5);
  assert.equal(p.status, "Paid"); assert.equal(n, 2);
});

test("create is not retried without an idempotency key", async () => {
  let n = 0; mockFetch(() => { n++; return ok({ ok: false, error: "upstream_unavailable" }, 503); });
  await assert.rejects(new KhqrPay({ apiKey: "x" }).createBakong({ amount: 1 }));
  assert.equal(n, 1);
});

test("waitForPayment polls until a final status", async () => {
  const seq = ["Pending", "Pending", "Paid"]; let i = 0; const seen = [];
  mockFetch(() => ok({ ok: true, payment: { id: 9, status: seq[i++] } }));
  const p = await new KhqrPay({ apiKey: "x" }).waitForPayment(9, { intervalMs: 1000, onUpdate: (x) => seen.push(x.status) });
  assert.equal(p.status, "Paid"); assert.deepEqual(seen, ["Pending", "Paid"]);
});

test("verifyWebhook accepts the right signature and rejects others", () => {
  const body = JSON.stringify({ event: "payment.update", id: 1, status: "Paid" });
  const sig = "sha256=" + crypto.createHmac("sha256", "s3cret").update(body).digest("hex");
  assert.ok(KhqrPay.verifyWebhook(body, sig, "s3cret"));
  assert.ok(!KhqrPay.verifyWebhook(body, sig, "other"));
  assert.ok(!KhqrPay.verifyWebhook(body + " ", sig, "s3cret"));
  assert.ok(!KhqrPay.verifyWebhook(body, "sha256=00", "s3cret"));
});

test("isFinal", () => {
  assert.ok(KhqrPay.isFinal("Paid") && KhqrPay.isFinal("Expired") && !KhqrPay.isFinal("Pending"));
});

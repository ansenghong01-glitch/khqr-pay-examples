# AI prompt

Copy everything below into ChatGPT, Claude or Cursor and fill in the two lines under MY PROJECT. Interactive version: https://khqrpay.site/examples#ai

```text
You are an expert developer. Integrate the KHQR PAY payment API (ABA PayWay and Bakong KHQR for Cambodia) into my project.

MY PROJECT
- Language / framework: <your language / framework>
- What I am building: <what you are building>

HOW KHQR PAY WORKS
- Base URL: https://khqrpay.site   Docs: https://khqrpay.site/docs   OpenAPI: https://khqrpay.site/openapi.json   Full text for AI: https://khqrpay.site/llms-full.txt
- Auth on every call: header  Authorization: Bearer sk_live_...   (read it from the environment variable KHQRPAY_API_KEY, never hard-code it, never put it in front-end code)
- Money goes straight to MY own ABA or Bakong account. Amounts are in USD, 0.01 to 10000.
- Official open-source SDKs and examples (Node.js, PHP, Python, Telegram bot, demo shop): https://github.com/ansenghong01-glitch/khqr-pay-examples  (prefer them, or plain HTTP — no other dependency is needed)

ENDPOINTS
1. POST /api/v1/bakong/create   (Bakong key)  — or —  POST /api/v1/aba/create  (ABA key)
   Headers: Content-Type: application/json; optional Idempotency-Key (8-128 chars, use my order id so a retry never makes a second QR)
   Body: {"amount": 12.50, "webhook": "https://my-site.com/khqr-webhook"}   (webhook is optional and must be public https)
   Response: {"ok":true,"id":"847291036184","type":"bakong","amount":12.5,"status":"Pending","expires_at":"...","qr":"...","qr_image":"data:image/svg+xml;...","checkout_url":"https://khqrpay.site/...","md5":"..."}  (ABA also returns aba_deeplink and aba_deeplink_android)
   Show qr_image in an <img>, or send the customer to checkout_url (hosted page, no key needed). Store id with my order.
2. GET /api/v1/payment?id=847291036184  -> {"ok":true,"payment":{...,"status":"Paid"}}   (instant, read from storage)
3. GET /api/v1/payments?limit=50  -> recent payments, newest first
4. GET /health  -> {"ok":true}

STATUS VALUES: Pending, Paid, Expired, Failed, UnderPaid. A QR lasts 10 minutes, then it is Expired and I must create a new one.
WEBHOOK (preferred over polling): KHQR PAY POSTs {"event":"payment.update","id","type","status","amount","md5","time"} to my webhook URL when a payment becomes Paid, Expired or Failed.
- Verify header  X-Webhook-Signature: sha256=<hex>  = HMAC-SHA256 of the RAW request body with my key's webhook secret (constant-time compare). Reject with 401 if wrong.
- Answer any 2xx quickly; anything else is retried up to 6 times. Use header X-Webhook-Delivery to ignore duplicate deliveries.
ERRORS look like {"ok":false,"code":1,"error":"invalid_amount","msg":"..."} (e.g. invalid_api_key, invalid_amount, rate_limited). Show friendly messages and never crash.
LIMITS: every call counts 1 request on my plan; per IP 5,000 req/min overall and for Bakong create, 600/min for ABA create; headers X-Requests-Limit and X-Requests-Remaining. If polling, wait at least 3 seconds between calls.

RULES
- Only mark an order paid when status is Paid (from a verified webhook or a GET /api/v1/payment). Do NOT auto-credit UnderPaid (wrong amount) — flag it for manual review.
- ABA can confirm slowly, so rely on the webhook and keep my own order record; do not hold the customer on a spinner forever.
- Handle Expired by offering a new QR. Make creates idempotent with Idempotency-Key.
- Put the key and webhook secret in environment variables and add a .env.example. Do not log secrets.

DELIVER
1. The complete, runnable code (all files) for my project above, with comments only where needed.
2. Exact setup and run steps, and how to test it with a $0.01 payment.
3. A short checklist of what I must do in the KHQR PAY dashboard (https://khqrpay.site/dashboard): create the key, save my Bakong ID or ABA PayWay link, copy the webhook secret.
If something is unclear, make a sensible choice and tell me, instead of asking many questions.
```

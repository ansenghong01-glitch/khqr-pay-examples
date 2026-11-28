<div align="center">

# KHQR PAY examples

**Accept ABA PayWay & Bakong KHQR payments in Cambodia — SDKs and copy-paste examples for Node.js, PHP and Python.**

[![CI](https://github.com/ansenghong01-glitch/khqr-pay-examples/actions/workflows/ci.yml/badge.svg)](https://github.com/ansenghong01-glitch/khqr-pay-examples/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Website](https://img.shields.io/badge/website-khqrpay.site-0f9d6b)](https://khqrpay.site/examples)
[![API](https://img.shields.io/badge/API-khqrpay.site-blue)](https://khqrpay.site/docs)

[**khqrpay.site/examples**](https://khqrpay.site/examples) · [API docs](https://khqrpay.site/docs) · [OpenAPI](https://khqrpay.site/openapi.json) · [Pricing](https://khqrpay.site/pricing) · [Get a free key](https://khqrpay.site/dashboard)

</div>

[KHQR PAY](https://khqrpay.site) creates an **ABA PayWay** or **Bakong KHQR** with one HTTP request, shows it to the customer, and tells you the moment it is paid — by **signed webhook**, polling or Telegram alert. Money goes straight to **your own** ABA or Bakong account. Free plan, no card (3,100 requests a month).

> **Build with AI:** copy a ready-made prompt, paste it into ChatGPT, Claude or Cursor, and get working code — https://khqrpay.site/examples#ai · Connect it to ChatGPT as a Custom GPT: https://khqrpay.site/examples#chatgpt · Claude: https://khqrpay.site/examples#claude (skill in [`claude/`](claude)) · MCP connector: [`mcp/`](mcp)

## Contents
- [Quick start](#quick-start)
- [SDKs](#sdks) · [Examples](#examples)
- [How it works](#how-it-works) · [Good to know](#good-to-know)
- [Repository layout](#repository-layout)

## Quick start

1. Sign in at https://khqrpay.site/dashboard (Google) and create an API key. On a **Bakong** key save your Bakong ID and name; on an **ABA** key save your PayWay link.
2. `export KHQRPAY_API_KEY=sk_live_...`
3. Create a QR:

```js
const { KhqrPay } = require("./sdk/node");
const khqr = new KhqrPay({ apiKey: process.env.KHQRPAY_API_KEY });

const pay = await khqr.createBakong({ amount: 12.5, idempotencyKey: "order-1042" });
console.log(pay.checkout_url);                 // send the customer here (hosted page, no key needed)
const done = await khqr.waitForPayment(pay.id); // or use a webhook
console.log(done.status);                       // Paid | Expired | Failed | UnderPaid
```

## SDKs

Zero-dependency clients with the same functions in every language (tested in CI).

| Function | Node.js `sdk/node` | PHP `sdk/php` | Python `sdk/python` |
|---|---|---|---|
| Create Bakong QR | `createBakong` | `createBakong` | `create_bakong` |
| Create ABA PayWay QR | `createAba` | `createAba` | `create_aba` |
| Read one payment | `getPayment` | `getPayment` | `get_payment` |
| Recent payments | `listPayments` | `listPayments` | `list_payments` |
| Wait until final status | `waitForPayment` | `waitForPayment` | `wait_for_payment` |
| Verify webhook signature | `KhqrPay.verifyWebhook` | `KhqrPay::verifyWebhook` | `verify_webhook` |
| Ready-made webhook handler | `KhqrPay.webhookHandler` | — | — |
| API health | `health` | — | — |

Built in: input validation (0.01–10000 USD), typed errors with the API `error` code, **retries on 502/503 and network errors** (creates are retried only when you pass an idempotency key), request timeouts, TypeScript types for Node.

## Examples

| Example | What it shows |
|---|---|
| [`examples/node-shop`](examples/node-shop) | A complete mini shop: product page → QR → live status → webhook. Zero dependencies. |
| [`examples/telegram-bot`](examples/telegram-bot) | A Telegram bot: `/pay 5` → checkout link → "✅ Paid" message. |
| [`examples/php-checkout`](examples/php-checkout) | One-file PHP checkout with live status polling. |
| [`examples/`](examples) (node · php · python · curl) | Quick scripts: create, check, and a webhook receiver that verifies the signature. |

```bash
KHQRPAY_API_KEY=sk_live_... node examples/node-shop/server.js        # http://localhost:3000
KHQRPAY_API_KEY=sk_live_... php -S localhost:8000 examples/php-checkout/index.php
BOT_TOKEN=123:abc KHQRPAY_API_KEY=sk_live_... node examples/telegram-bot/bot.js
```

## How it works

1. `POST /api/v1/bakong/create` (or `/aba/create`) with `{"amount": 12.50}` (USD, 0.01–10000).
2. Show the returned `qr_image` (SVG data URL) or send the customer to `checkout_url`.
3. Learn the result by **webhook** (recommended) or poll `GET /api/v1/payment?id=…`.

A QR lasts **10 minutes**. Status: `Pending` · `Paid` · `Expired` · `Failed` · `UnderPaid`.

## Good to know

- **Idempotency:** send `Idempotency-Key` (8–128 chars) so a retry never creates a second QR.
- **Webhooks** are free and not counted on your plan. We POST `payment.update`, retried up to 6 times. Verify `X-Webhook-Signature: sha256=…` (HMAC-SHA256 of the **raw** body), answer any 2xx, and use `X-Webhook-Delivery` to ignore duplicates.
- **Do not auto-credit `UnderPaid`** (money arrived but the amount was wrong). **ABA** can confirm slowly (sometimes an hour) — keep your own order record and trust the webhook.
- **Errors:** `{"ok": false, "code": 1, "error": "invalid_amount", "msg": "…"}` — [all codes](https://khqrpay.site/errors).
- **Limits:** every call counts 1 request on your plan; per IP 5,000 req/min overall and for Bakong create, 600/min for ABA create.

## Repository layout

```
sdk/node  sdk/php  sdk/python     zero-dependency clients + tests
examples/                         runnable examples (shop, Telegram bot, PHP checkout, quick scripts)
.github/workflows/ci.yml          runs all tests on every push
```

Run the tests: `npm test --prefix sdk/node` · `python sdk/python/tests/test_sdk.py` · `php sdk/php/tests.php`

## License

MIT — see [LICENSE](LICENSE). KHQR PAY is an independent service, not affiliated with ABA Bank or the National Bank of Cambodia.

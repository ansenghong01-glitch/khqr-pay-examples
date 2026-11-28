# How to accept Bakong and ABA KHQR payments with one API (Node.js, PHP, Python)

*Draft for dev.to / Medium / Facebook / Telegram. Suggested tags: cambodia, payments, api, nodejs, php.*

If you build a shop, a game top-up site or an app in Cambodia, customers expect to pay by scanning a KHQR with ABA Mobile or any Bakong banking app. The hard part is not showing a QR. The hard part is **knowing the moment it is paid**, safely, without checking a bank statement by hand.

[KHQR PAY](https://khqrpay.site) is a small API for exactly that. You send an amount, you get back a KHQR and a hosted checkout page, and it tells your server when the payment settles. The money goes straight to your own ABA or Bakong account. There is a free plan with no card (3,100 requests a month).

## 1. Get an API key

Sign in at https://khqrpay.site/dashboard with Google and create a key. For a Bakong key, save your Bakong ID and name. For an ABA key, save your ABA PayWay link. After that your code only ever sends the amount.

## 2. Create a QR (Node.js)

```js
const res = await fetch("https://khqrpay.site/api/v1/bakong/create", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${process.env.KHQRPAY_API_KEY}`,
    "Content-Type": "application/json",
    "Idempotency-Key": "order-1042",
  },
  body: JSON.stringify({ amount: 12.5, webhook: "https://your-site.com/khqr-webhook" }),
});
const pay = await res.json();
// pay.id            12-digit payment id, store it with your order
// pay.qr_image      SVG data URL for <img src="...">
// pay.checkout_url  hosted payment page with a countdown, no key needed
// pay.expires_at    the QR lasts 10 minutes
```

The `Idempotency-Key` header means a retry (double click, network error) returns the first payment instead of creating a second QR. For ABA PayWay use `/api/v1/aba/create` with an ABA key. ABA takes about a second longer because it goes through the real ABA checkout, and it also returns `aba_deeplink` links that open ABA Mobile.

## 3. Find out when it is paid

Two options.

**Webhook (recommended).** KHQR PAY POSTs a `payment.update` event to your URL when the payment becomes Paid, Expired or Failed. Webhooks are free and are not counted against your plan. Verify the signature on the **raw** body:

```js
const expect = "sha256=" + crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
if (req.headers["x-webhook-signature"] !== expect) return res.writeHead(401).end();
```

Answer with any 2xx. Anything else is retried up to 6 times, and `X-Webhook-Delivery` lets you ignore duplicates.

**Polling.** `GET /api/v1/payment?id=847291036184` answers instantly from storage. The status is one of `Pending`, `Paid`, `Expired`, `Failed` or `UnderPaid`. Poll about every 3 seconds at most, and prefer a webhook.

## 4. Two things that save you pain

- **Do not auto-credit `UnderPaid`.** It means money arrived but the amount was wrong. Check it by hand.
- **ABA can confirm slowly.** Payments made inside the ABA app are sometimes confirmed late. Keep your own order record and rely on the webhook instead of waiting on a screen.

## Full examples

Working Node.js, PHP, Python and curl examples, including webhook servers that verify the signature: https://github.com/ansenghong01-glitch/khqr-pay-examples

API docs: https://khqrpay.site/docs · OpenAPI spec: https://khqrpay.site/openapi.json · Pricing: https://khqrpay.site/pricing · Live ABA vs Bakong success rates: https://khqrpay.site/rates

---

### Short version for Facebook / Telegram groups

> I built KHQR PAY, a small API for Cambodian developers: create an ABA PayWay or Bakong KHQR with one request and get a signed webhook the moment it's paid. Money goes straight to your own account. Free plan, no card. Examples in Node.js, PHP and Python: https://github.com/ansenghong01-glitch/khqr-pay-examples — docs: https://khqrpay.site/docs

Khmer version:

> KHQR PAY ជា API តូចមួយសម្រាប់អ្នកអភិវឌ្ឍន៍នៅកម្ពុជា៖ បង្កើត KHQR របស់ ABA PayWay ឬ Bakong តែមួយសំណើ ហើយទទួល webhook ភ្លាមៗពេលគេបង់ប្រាក់។ ប្រាក់ចូលគណនីរបស់អ្នកផ្ទាល់។ មានគម្រោងឥតគិតថ្លៃ មិនបាច់ប្រើកាត។ ឧទាហរណ៍ Node.js, PHP, Python៖ https://github.com/ansenghong01-glitch/khqr-pay-examples — ឯកសារ៖ https://khqrpay.site/docs

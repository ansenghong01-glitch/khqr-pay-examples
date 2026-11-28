// A complete mini shop: product page -> create QR -> live status -> webhook. Zero dependencies (uses ../../sdk/node).
//   KHQRPAY_API_KEY=sk_... KHQRPAY_WEBHOOK_SECRET=... PUBLIC_URL=https://your-domain node server.js
const http = require("http");
const { KhqrPay, KhqrPayError } = require("../../sdk/node");

const PORT = process.env.PORT || 3000;
const PUBLIC_URL = (process.env.PUBLIC_URL || `http://localhost:${PORT}`).replace(/\/+$/, "");
if (!process.env.KHQRPAY_API_KEY) { console.error("Set KHQRPAY_API_KEY (get a free key at https://khqrpay.site/dashboard)"); process.exit(1); }
const khqr = new KhqrPay({ apiKey: process.env.KHQRPAY_API_KEY });
const PRODUCTS = { coffee: { name: "Coffee", price: 1.5 }, tshirt: { name: "T-shirt", price: 12 }, pro: { name: "Pro plan (1 month)", price: 5 } };
const orders = new Map();   // orderId -> { product, paymentId, status }   (use a database in production)

const page = (body) => `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Demo shop</title>
<style>body{font:16px system-ui;max-width:460px;margin:40px auto;padding:0 16px;color:#111}button,a.b{display:block;width:100%;padding:12px;margin:8px 0;border:1px solid #ccc;border-radius:10px;background:#fff;font:inherit;cursor:pointer;text-align:left;text-decoration:none;color:inherit}img{width:100%;max-width:320px;display:block;margin:12px auto}.ok{color:#0a7d3b;font-weight:600}</style>${body}`;
const send = (res, code, body, type = "text/html; charset=utf-8") => { res.writeHead(code, { "Content-Type": type }); res.end(body); };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, PUBLIC_URL);
  try {
    if (req.method === "GET" && url.pathname === "/") {
      return send(res, 200, page(`<h2>Demo shop</h2>${Object.entries(PRODUCTS).map(([id, p]) => `<form method=post action=/buy/${id}><button>${p.name} — $${p.price.toFixed(2)}</button></form>`).join("")}`));
    }
    const buy = url.pathname.match(/^\/buy\/(\w+)$/);
    if (req.method === "POST" && buy && PRODUCTS[buy[1]]) {
      const orderId = "order-" + Date.now();
      const p = await khqr.createBakong({ amount: PRODUCTS[buy[1]].price, idempotencyKey: orderId, webhook: PUBLIC_URL.startsWith("https://") ? PUBLIC_URL + "/khqr-webhook" : undefined });
      orders.set(orderId, { product: buy[1], paymentId: p.id, status: p.status });
      res.writeHead(303, { Location: "/order/" + orderId }); return res.end();
    }
    const order = url.pathname.match(/^\/order\/([\w-]+)$/);
    if (req.method === "GET" && order && orders.has(order[1])) {
      const o = orders.get(order[1]);
      const pay = await khqr.getPayment(o.paymentId);   // instant, read from storage
      o.status = pay.status;
      const done = pay.status === "Paid";
      return send(res, 200, page(`<h2>${PRODUCTS[o.product].name}</h2>
        ${done ? `<p class=ok>Paid — thank you!</p>` : pay.status === "Pending" ? `<img src="${pay.qr_image}" alt="KHQR"><p>Scan with ABA Mobile or any Bakong banking app. Expires ${pay.expires_at}.</p><meta http-equiv=refresh content=3>` : `<p>Payment ${pay.status}. <a href=/>Try again</a></p>`}
        <p><small>Status: ${pay.status} · <a href="${pay.checkout_url}">hosted checkout page</a></small></p>`));
    }
    if (url.pathname === "/khqr-webhook") {   // KHQR PAY calls this when a payment settles
      return KhqrPay.webhookHandler({
        secret: process.env.KHQRPAY_WEBHOOK_SECRET,
        onEvent: (e) => { for (const o of orders.values()) if (o.paymentId === e.id) o.status = e.status; console.log(`webhook: payment ${e.id} ${e.status}`); },
      })(req, res);
    }
    send(res, 404, page("<p>Not found</p>"));
  } catch (e) {
    console.error(e);
    send(res, e instanceof KhqrPayError ? 502 : 500, page(`<p>Could not create the payment: ${e.code || e.message}</p><a href=/>Back</a>`));
  }
});
server.listen(PORT, () => console.log(`Demo shop on ${PUBLIC_URL}  (webhook only registered when PUBLIC_URL is https)`));

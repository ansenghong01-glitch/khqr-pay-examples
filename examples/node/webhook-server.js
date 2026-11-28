// Receive and verify a KHQR PAY webhook.  Usage: KHQRPAY_WEBHOOK_SECRET=... node webhook-server.js
// Expose it with a public https URL and pass that URL as "webhook" when you create a payment.
const http = require("http");
const crypto = require("crypto");
const secret = process.env.KHQRPAY_WEBHOOK_SECRET || "";
const seen = new Set();   // use a database in production

http.createServer((req, res) => {
  if (req.method !== "POST") { res.writeHead(405); return res.end(); }
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    const raw = Buffer.concat(chunks);   // verify the RAW body, do not re-serialise the JSON
    if (secret) {
      const expect = "sha256=" + crypto.createHmac("sha256", secret).update(raw).digest("hex");
      const got = String(req.headers["x-webhook-signature"] || "");
      const ok = got.length === expect.length && crypto.timingSafeEqual(Buffer.from(got), Buffer.from(expect));
      if (!ok) { res.writeHead(401); return res.end("bad signature"); }
    }
    const delivery = req.headers["x-webhook-delivery"];
    if (delivery && seen.has(delivery)) { res.writeHead(200); return res.end("duplicate"); }
    if (delivery) seen.add(delivery);

    const event = JSON.parse(raw.toString("utf8"));   // { event, id, type, status, amount, md5, time }
    if (event.status === "Paid") console.log(`Payment ${event.id} PAID: $${event.amount} (${event.type})`);   // credit your customer here
    else console.log(`Payment ${event.id} is ${event.status}`);
    res.writeHead(200); res.end("ok");   // any 2xx stops the retries
  });
}).listen(3000, () => console.log("Listening on :3000"));

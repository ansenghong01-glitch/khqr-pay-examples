// Create a Bakong KHQR. Node 18+ (built-in fetch).  Usage: node create-bakong.js 12.50
const amount = Number(process.argv[2] || 1);
const key = process.env.KHQRPAY_API_KEY;
if (!key) throw new Error("Set KHQRPAY_API_KEY");

(async () => {
  const res = await fetch("https://khqrpay.site/api/v1/bakong/create", {   // use /api/v1/aba/create for ABA PayWay
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `order-${Date.now()}`,   // use your real order id so a retry never makes a second QR
    },
    body: JSON.stringify({ amount /*, webhook: "https://your-site.com/khqr-webhook" */ }),
  });
  const data = await res.json();
  if (!data.ok) { console.error("Failed:", data.error, data.msg); process.exit(1); }
  console.log("Payment id:    ", data.id);          // 12 digits - store it with your order
  console.log("Status:        ", data.status);      // Pending
  console.log("Expires at:    ", data.expires_at);  // QR lasts 10 minutes
  console.log("Checkout page: ", data.checkout_url);  // send the customer here, no key needed
  // data.qr_image is an SVG data URL you can put in <img src="...">
})();

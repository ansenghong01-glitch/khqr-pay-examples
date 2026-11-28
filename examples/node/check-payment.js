// Read one payment.  Usage: node check-payment.js 847291036184
const id = process.argv[2];
const key = process.env.KHQRPAY_API_KEY;
if (!id || !key) throw new Error("Usage: KHQRPAY_API_KEY=sk_... node check-payment.js <payment id>");

(async () => {
  const res = await fetch(`https://khqrpay.site/api/v1/payment?id=${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${key}` } });
  const data = await res.json();
  if (!data.ok) { console.error("Failed:", data.error, data.msg); process.exit(1); }
  console.log(data.payment.status, data.payment);   // Pending | Paid | Expired | Failed | UnderPaid
})();

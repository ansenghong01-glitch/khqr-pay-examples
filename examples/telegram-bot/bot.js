// Telegram bot that takes KHQR payments:  /pay 5   ->  checkout link  ->  "Paid" message.  Zero dependencies, long polling.
//   BOT_TOKEN=123:abc KHQRPAY_API_KEY=sk_... node bot.js
const { KhqrPay } = require("../../sdk/node");
const BOT = process.env.BOT_TOKEN;
if (!BOT || !process.env.KHQRPAY_API_KEY) throw new Error("Set BOT_TOKEN and KHQRPAY_API_KEY");
const khqr = new KhqrPay({ apiKey: process.env.KHQRPAY_API_KEY });
const tg = (method, body) => fetch(`https://api.telegram.org/bot${BOT}/${method}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());

async function onMessage(m) {
  const chat = m.chat.id, text = (m.text || "").trim();
  const cmd = text.match(/^\/pay(?:@\w+)?\s+(\d+(?:\.\d{1,2})?)$/);
  if (!cmd) return tg("sendMessage", { chat_id: chat, text: "Send /pay 5 to pay $5 by KHQR (ABA, Bakong and any KHQR bank app)." });
  try {
    const p = await khqr.createBakong({ amount: Number(cmd[1]), idempotencyKey: `tg-${m.message_id}-${chat}` });
    await tg("sendMessage", { chat_id: chat, text: `Pay $${p.amount} here (valid 10 minutes):\n${p.checkout_url}` });
    const final = await khqr.waitForPayment(p.id);   // polls every 3 s; use webhooks for many users
    await tg("sendMessage", { chat_id: chat, text: final.status === "Paid" ? `✅ Payment received: $${final.amount}. Thank you!` : `Payment ${final.status}.` });
  } catch (e) { await tg("sendMessage", { chat_id: chat, text: `Could not create the payment (${e.code || e.message}).` }); }
}

(async () => {
  let offset = 0;
  console.log("Bot running — send /pay 5");
  for (;;) {
    const r = await tg("getUpdates", { offset, timeout: 30 }).catch(() => ({ result: [] }));
    for (const u of r.result || []) { offset = u.update_id + 1; if (u.message) onMessage(u.message).catch(console.error); }
  }
})();

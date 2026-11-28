# Examples

Every example reads your key from `KHQRPAY_API_KEY` (get a free one at https://khqrpay.site/dashboard). Browse them on the website: https://khqrpay.site/examples

| Example | Language | What it shows | Run |
|---|---|---|---|
| [`node-shop`](node-shop) | Node.js | Mini shop: product → QR → live status → webhook | `node examples/node-shop/server.js` |
| [`telegram-bot`](telegram-bot) | Node.js | `/pay 5` → checkout link → "✅ Paid" | `BOT_TOKEN=… node examples/telegram-bot/bot.js` |
| [`php-checkout`](php-checkout) | PHP | One-file checkout with live status | `php -S localhost:8000 examples/php-checkout/index.php` |
| [`node`](node) | Node.js | Create · check · webhook receiver | `node examples/node/create-bakong.js 12.50` |
| [`php`](php) | PHP | Create · check · webhook receiver | `php examples/php/create_bakong.php 12.50` |
| [`python`](python) | Python | Create · check · webhook receiver | `python3 examples/python/create_bakong.py 12.50` |
| [`curl`](curl) | Shell | Create · check | `sh examples/curl/create.sh 12.50` |

For ABA PayWay use `createAba` / `/api/v1/aba/create` with an ABA key.

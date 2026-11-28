<?php
// Create a Bakong KHQR.  Usage: php create_bakong.php 12.50
$amount = (float)($argv[1] ?? 1);
$key = getenv('KHQRPAY_API_KEY') ?: die("Set KHQRPAY_API_KEY\n");

$ch = curl_init('https://khqrpay.site/api/v1/bakong/create');   // /api/v1/aba/create for ABA PayWay
curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER => [
        "Authorization: Bearer $key",
        'Content-Type: application/json',
        'Idempotency-Key: order-' . time(),   // use your real order id
    ],
    CURLOPT_POSTFIELDS => json_encode(['amount' => $amount /*, 'webhook' => 'https://your-site.com/khqr-webhook' */]),
]);
$data = json_decode(curl_exec($ch), true);
if (empty($data['ok'])) { fwrite(STDERR, "Failed: {$data['error']} {$data['msg']}\n"); exit(1); }
echo "Payment id:    {$data['id']}\n";
echo "Status:        {$data['status']}\n";
echo "Expires at:    {$data['expires_at']}\n";
echo "Checkout page: {$data['checkout_url']}\n";   // send the customer here

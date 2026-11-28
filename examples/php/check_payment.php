<?php
// Read one payment.  Usage: php check_payment.php 847291036184
$id = $argv[1] ?? die("Usage: php check_payment.php <payment id>\n");
$key = getenv('KHQRPAY_API_KEY') ?: die("Set KHQRPAY_API_KEY\n");
$ch = curl_init('https://khqrpay.site/api/v1/payment?id=' . urlencode($id));
curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_HTTPHEADER => ["Authorization: Bearer $key"]]);
$data = json_decode(curl_exec($ch), true);
if (empty($data['ok'])) { fwrite(STDERR, "Failed: {$data['error']} {$data['msg']}\n"); exit(1); }
echo $data['payment']['status'] . "\n";   // Pending | Paid | Expired | Failed | UnderPaid

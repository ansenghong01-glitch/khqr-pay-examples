<?php
// Receive and verify a KHQR PAY webhook. Put this behind a public https URL and pass it as "webhook" when creating a payment.
$secret = getenv('KHQRPAY_WEBHOOK_SECRET') ?: '';
$raw = file_get_contents('php://input');   // verify the RAW body, do not re-encode the JSON

if ($secret !== '') {
    $expect = 'sha256=' . hash_hmac('sha256', $raw, $secret);
    $got = $_SERVER['HTTP_X_WEBHOOK_SIGNATURE'] ?? '';
    if (!hash_equals($expect, $got)) { http_response_code(401); exit('bad signature'); }
}

$event = json_decode($raw, true);   // { event, id, type, status, amount, md5, time }
// Ignore duplicates with $_SERVER['HTTP_X_WEBHOOK_DELIVERY'] (store seen ids in your database).
if (($event['status'] ?? '') === 'Paid') {
    // credit the customer for payment $event['id'] here
}
http_response_code(200);   // any 2xx stops the retries
echo 'ok';

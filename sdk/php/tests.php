<?php
// php sdk/php/tests.php — no PHPUnit needed
require __DIR__ . '/src/KhqrPay.php';
$fail = 0;
function check(string $name, bool $ok): void { global $fail; echo ($ok ? "ok   " : "FAIL ") . $name . "\n"; if (!$ok) $fail++; }

$body = '{"event":"payment.update","id":1,"status":"Paid"}';
$sig = 'sha256=' . hash_hmac('sha256', $body, 's3cret');
check('good signature accepted', KhqrPay::verifyWebhook($body, $sig, 's3cret'));
check('wrong secret rejected', !KhqrPay::verifyWebhook($body, $sig, 'other'));
check('tampered body rejected', !KhqrPay::verifyWebhook($body . ' ', $sig, 's3cret'));
check('final statuses', KhqrPay::isFinal('Paid') && KhqrPay::isFinal('Expired') && !KhqrPay::isFinal('Pending'));
try { (new KhqrPay('k'))->createBakong(0); check('amount validated', false); } catch (RangeException $e) { check('amount validated', true); }
try { new KhqrPay(''); check('api key required', false); } catch (InvalidArgumentException $e) { check('api key required', true); }
exit($fail ? 1 : 0);

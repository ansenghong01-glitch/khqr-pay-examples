<?php
// One-file PHP checkout:  KHQRPAY_API_KEY=sk_... php -S localhost:8000 index.php
require __DIR__ . '/../../sdk/php/src/KhqrPay.php';
$khqr = new KhqrPay(getenv('KHQRPAY_API_KEY') ?: '');

if (isset($_GET['id'])) {                       // status polled by the page (every 3 s)
    header('Content-Type: application/json');
    try { echo json_encode(['status' => $khqr->getPayment($_GET['id'])['status']]); }
    catch (KhqrPayException $e) { http_response_code(502); echo json_encode(['error' => $e->errorCode]); }
    exit;
}
$pay = null; $error = null;
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    try { $pay = $khqr->createBakong((float)($_POST['amount'] ?? 1), null, 'php-' . bin2hex(random_bytes(6))); }
    catch (Throwable $e) { $error = $e->getMessage(); }
}
?>
<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pay by KHQR</title>
<body style="font:16px system-ui;max-width:420px;margin:40px auto;padding:0 16px">
<?php if ($pay): ?>
  <h2>Pay $<?= htmlspecialchars((string)$pay['amount']) ?></h2>
  <img src="<?= htmlspecialchars($pay['qr_image']) ?>" alt="KHQR" style="width:100%;max-width:320px">
  <p id="s">Waiting for payment… (expires <?= htmlspecialchars($pay['expires_at']) ?>)</p>
  <script>
    const t = setInterval(async () => {
      const r = await (await fetch('?id=<?= (int)$pay['id'] ?>')).json();
      if (r.status && r.status !== 'Pending') { clearInterval(t); document.getElementById('s').textContent = r.status === 'Paid' ? '✅ Paid — thank you!' : 'Payment ' + r.status; }
    }, 3000);
  </script>
<?php else: ?>
  <h2>Pay by KHQR</h2><?php if ($error) echo '<p style="color:#b00020">' . htmlspecialchars($error) . '</p>'; ?>
  <form method="post"><input name="amount" type="number" step="0.01" min="0.01" value="1" style="font:inherit;padding:10px;width:100%"><button style="font:inherit;padding:12px;width:100%;margin-top:8px">Create QR</button></form>
<?php endif; ?>

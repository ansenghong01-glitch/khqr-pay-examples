import hashlib, hmac, io, json, os, sys, unittest
from unittest import mock
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from khqrpay import KhqrPay, KhqrPayError, verify_webhook


class Resp(io.BytesIO):
    def __init__(self, data, status=200):
        super().__init__(json.dumps(data).encode()); self.status = status
    def __enter__(self): return self
    def __exit__(self, *a): return False


class SdkTests(unittest.TestCase):
    def test_create_sends_amount_auth_and_idempotency(self):
        with mock.patch("urllib.request.urlopen", return_value=Resp({"ok": True, "id": 1})) as m:
            out = KhqrPay("sk_test").create_bakong(12.5, idempotency_key="order-1", webhook="https://x.example/h")
        req = m.call_args[0][0]
        self.assertEqual(out["id"], 1)
        self.assertEqual(req.full_url, "https://khqrpay.site/api/v1/bakong/create")
        self.assertEqual(req.get_header("Authorization"), "Bearer sk_test")
        self.assertEqual(req.get_header("Idempotency-key"), "order-1")
        self.assertEqual(json.loads(req.data), {"amount": 12.5, "webhook": "https://x.example/h"})

    def test_amount_validated(self):
        with self.assertRaises(ValueError): KhqrPay("k").create_aba(0)
        with self.assertRaises(ValueError): KhqrPay("k").create_aba(10001)

    def test_error_mapping(self):
        import urllib.error
        err = urllib.error.HTTPError("u", 401, "x", {}, io.BytesIO(json.dumps({"ok": False, "error": "invalid_api_key", "msg": "bad"}).encode()))
        with mock.patch("urllib.request.urlopen", side_effect=err):
            with self.assertRaises(KhqrPayError) as c: KhqrPay("k").get_payment("1")
        self.assertEqual((c.exception.code, c.exception.status), ("invalid_api_key", 401))

    def test_wait_for_payment(self):
        seq = iter([{"ok": True, "payment": {"id": 9, "status": s}} for s in ("Pending", "Paid")])
        seen = []
        with mock.patch("urllib.request.urlopen", side_effect=lambda *a, **k: Resp(next(seq))), mock.patch("time.sleep"):
            p = KhqrPay("k").wait_for_payment(9, interval=1, on_update=lambda x: seen.append(x["status"]))
        self.assertEqual((p["status"], seen), ("Paid", ["Pending", "Paid"]))

    def test_verify_webhook(self):
        body = b'{"event":"payment.update","id":1,"status":"Paid"}'
        sig = "sha256=" + hmac.new(b"s3cret", body, hashlib.sha256).hexdigest()
        self.assertTrue(verify_webhook(body, sig, "s3cret"))
        self.assertFalse(verify_webhook(body, sig, "other"))
        self.assertFalse(verify_webhook(body + b" ", sig, "s3cret"))


if __name__ == "__main__":
    unittest.main()

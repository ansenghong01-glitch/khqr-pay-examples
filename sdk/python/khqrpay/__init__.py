"""khqrpay — tiny zero-dependency client for the KHQR PAY API (https://khqrpay.site/docs).

Create ABA PayWay / Bakong KHQR payments, read status, wait for payment, verify webhooks.
"""
import hashlib, hmac, json, time, urllib.error, urllib.parse, urllib.request

__all__ = ["KhqrPay", "KhqrPayError", "FINAL", "verify_webhook"]
FINAL = {"Paid", "Expired", "Failed", "UnderPaid"}


class KhqrPayError(Exception):
    def __init__(self, message, code="unknown_error", status=0, response=None):
        super().__init__(message)
        self.code, self.status, self.response = code, status, response


def verify_webhook(raw_body, signature_header, secret):
    """Verify X-Webhook-Signature against the RAW body (bytes or str). Constant-time."""
    if not secret:
        return True
    if isinstance(raw_body, str):
        raw_body = raw_body.encode()
    expect = "sha256=" + hmac.new(secret.encode(), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expect, signature_header or "")


class KhqrPay:
    def __init__(self, api_key, base_url="https://khqrpay.site", timeout=15, retries=2):
        if not api_key:
            raise ValueError("api_key is required")
        self.api_key, self.base_url, self.timeout, self.retries = api_key, base_url.rstrip("/"), timeout, retries

    def _request(self, method, path, body=None, headers=None, retryable=None):
        retryable = (method == "GET") if retryable is None else retryable
        attempts = 1 + (self.retries if retryable else 0)
        for i in range(attempts):
            if i:
                time.sleep(0.3 * 2 ** (i - 1))
            req = urllib.request.Request(
                self.base_url + path, method=method,
                data=json.dumps(body).encode() if body is not None else None,
                headers={"Authorization": f"Bearer {self.api_key}", "Accept": "application/json",
                         **({"Content-Type": "application/json"} if body is not None else {}), **(headers or {})})
            try:
                with urllib.request.urlopen(req, timeout=self.timeout) as r:
                    data, status = json.load(r), r.status
            except urllib.error.HTTPError as e:
                try:
                    data = json.load(e)
                except ValueError:
                    data = {}
                status = e.code
            except (urllib.error.URLError, TimeoutError) as e:
                if i == attempts - 1:
                    raise KhqrPayError(str(e), "network_error")
                continue
            if status < 400 and data.get("ok") is not False:
                return data
            if status in (502, 503) and i < attempts - 1:
                continue
            raise KhqrPayError(data.get("msg") or f"HTTP {status}", data.get("error"), status, data)

    def _create(self, path, amount, webhook=None, idempotency_key=None):
        if not 0.01 <= float(amount) <= 10000:
            raise ValueError("amount must be between 0.01 and 10000 (USD)")
        body = {"amount": float(amount), **({"webhook": webhook} if webhook else {})}
        return self._request("POST", path, body, {"Idempotency-Key": str(idempotency_key)} if idempotency_key else {},
                             retryable=bool(idempotency_key))

    def create_bakong(self, amount, webhook=None, idempotency_key=None):
        """Create a Bakong KHQR (fast). Needs a Bakong key."""
        return self._create("/api/v1/bakong/create", amount, webhook, idempotency_key)

    def create_aba(self, amount, webhook=None, idempotency_key=None):
        """Create an ABA PayWay KHQR. Needs an ABA key."""
        return self._create("/api/v1/aba/create", amount, webhook, idempotency_key)

    def get_payment(self, payment_id):
        return self._request("GET", "/api/v1/payment?id=" + urllib.parse.quote(str(payment_id)))["payment"]

    def list_payments(self, limit=50):
        return self._request("GET", f"/api/v1/payments?limit={max(1, min(200, int(limit)))}").get("payments", [])

    def wait_for_payment(self, payment_id, interval=3, timeout=660, on_update=None):
        """Poll until Paid / Expired / Failed / UnderPaid. Prefer webhooks in production."""
        deadline, last = time.time() + timeout, None
        while True:
            p = self.get_payment(payment_id)
            if p["status"] != last:
                last = p["status"]
                if on_update:
                    on_update(p)
            if p["status"] in FINAL:
                return p
            if time.time() + interval > deadline:
                raise KhqrPayError("timed out waiting for payment", "wait_timeout")
            time.sleep(max(1, interval))

    @staticmethod
    def is_final(status):
        return status in FINAL

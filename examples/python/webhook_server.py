"""Receive and verify a KHQR PAY webhook (standard library only).  KHQRPAY_WEBHOOK_SECRET=... python3 webhook_server.py"""
import hashlib, hmac, json, os
from http.server import BaseHTTPRequestHandler, HTTPServer

SECRET = os.environ.get("KHQRPAY_WEBHOOK_SECRET", "").encode()
SEEN = set()   # use a database in production


class Hook(BaseHTTPRequestHandler):
    def do_POST(self):
        raw = self.rfile.read(int(self.headers.get("Content-Length", 0)))   # verify the RAW body
        if SECRET:
            expect = "sha256=" + hmac.new(SECRET, raw, hashlib.sha256).hexdigest()
            if not hmac.compare_digest(expect, self.headers.get("X-Webhook-Signature", "")):
                self.send_response(401); self.end_headers(); return
        delivery = self.headers.get("X-Webhook-Delivery")
        if delivery in SEEN:
            self.send_response(200); self.end_headers(); return
        if delivery:
            SEEN.add(delivery)
        event = json.loads(raw)   # {event, id, type, status, amount, md5, time}
        if event.get("status") == "Paid":
            print(f"Payment {event['id']} PAID: ${event['amount']} ({event['type']})")   # credit your customer here
        else:
            print(f"Payment {event['id']} is {event.get('status')}")
        self.send_response(200); self.end_headers(); self.wfile.write(b"ok")   # any 2xx stops the retries


HTTPServer(("", 3000), Hook).serve_forever()

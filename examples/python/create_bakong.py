"""Create a Bakong KHQR (standard library only).  Usage: python3 create_bakong.py 12.50"""
import json, os, sys, time, urllib.request

amount = float(sys.argv[1]) if len(sys.argv) > 1 else 1.0
key = os.environ["KHQRPAY_API_KEY"]

req = urllib.request.Request(
    "https://khqrpay.site/api/v1/bakong/create",   # /api/v1/aba/create for ABA PayWay
    data=json.dumps({"amount": amount}).encode(),   # add "webhook": "https://your-site.com/khqr-webhook" to be notified
    headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json", "Idempotency-Key": f"order-{int(time.time())}"},
    method="POST",
)
try:
    data = json.load(urllib.request.urlopen(req))
except urllib.error.HTTPError as e:
    data = json.load(e)
if not data.get("ok"):
    sys.exit(f"Failed: {data.get('error')} {data.get('msg')}")
print("Payment id:   ", data["id"])
print("Status:       ", data["status"])
print("Expires at:   ", data["expires_at"])
print("Checkout page:", data["checkout_url"])   # send the customer here

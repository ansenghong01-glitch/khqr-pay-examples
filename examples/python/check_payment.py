"""Read one payment.  Usage: python3 check_payment.py 847291036184"""
import json, os, sys, urllib.request, urllib.parse

pid = sys.argv[1]
req = urllib.request.Request("https://khqrpay.site/api/v1/payment?id=" + urllib.parse.quote(pid), headers={"Authorization": "Bearer " + os.environ["KHQRPAY_API_KEY"]})
try:
    data = json.load(urllib.request.urlopen(req))
except urllib.error.HTTPError as e:
    data = json.load(e)
if not data.get("ok"):
    sys.exit(f"Failed: {data.get('error')} {data.get('msg')}")
print(data["payment"]["status"])   # Pending | Paid | Expired | Failed | UnderPaid

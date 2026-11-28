#!/bin/sh
# Create a Bakong KHQR.  Usage: KHQRPAY_API_KEY=sk_... ./create.sh 12.50
curl https://khqrpay.site/api/v1/bakong/create \
  -H "Authorization: Bearer $KHQRPAY_API_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: order-$(date +%s)" \
  -d "{\"amount\": ${1:-1}}"

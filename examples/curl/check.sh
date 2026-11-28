#!/bin/sh
# Read one payment.  Usage: KHQRPAY_API_KEY=sk_... ./check.sh 847291036184
curl "https://khqrpay.site/api/v1/payment?id=$1" -H "Authorization: Bearer $KHQRPAY_API_KEY"

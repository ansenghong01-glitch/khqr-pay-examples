# Security

- Never commit your API key or webhook secret. Use environment variables (see `.env.example`).
- Always verify the `X-Webhook-Signature` header on the **raw** body before trusting a webhook.
- Do not auto-credit payments with status `UnderPaid`.

Found a security problem in these examples or the SDKs? Open a private security advisory on this repository.

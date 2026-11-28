# KHQR PAY MCP server

Hosted at **https://khqrpay.site/mcp** (Streamable HTTP, JSON). Lets Claude, Cursor, VS Code and other MCP clients create and check ABA PayWay / Bakong KHQR payments.

Tools: `create_bakong_qr`, `create_aba_qr`, `get_payment`, `list_payments`, `check_health`.

```bash
# Claude Code
claude mcp add --transport http khqrpay https://khqrpay.site/mcp --header "Authorization: Bearer sk_live_YOUR_KEY"
```

```json
// Cursor / VS Code mcp.json
{ "mcpServers": { "khqrpay": { "url": "https://khqrpay.site/mcp", "headers": { "Authorization": "Bearer sk_live_YOUR_KEY" } } } }
```

The key is forwarded to the normal API, so plan limits, key type and IP allow-lists apply exactly as for direct calls. `server-reference.js` is the server's source for reference. Website instructions: https://khqrpay.site/examples#claude

# WhatsApp ordering bot

Independent service (Express + TypeScript). Customers message the market's WhatsApp Business
number (Meta **WhatsApp Cloud API**), the bot collects the order, and the backend creates it for the
customer who owns that WhatsApp number (new numbers are registered automatically,
`registeredVia: whatsapp`). Orders appear in the employee dashboard.

## Conversation

1. Customer sends free text ("2 milk, 1 kg tomatoes"), possibly over several messages, then `done` / `تم`.
2. Bot lists the customer's saved addresses (pick by number) or asks for a typed address.
3. Bot shows a summary; `yes` / `نعم` places the order and replies with the order code (`ORD-XXXXXX`).
4. `cancel` / `إلغاء` resets at any point. Replies are English or Arabic depending on the customer's message.

## Run

```bash
cp .env.example .env     # BOT_API_KEY must equal the backend's BOT_API_KEY
npm install
npm run dev              # :4100, dry-run by default (replies are logged, nothing is sent)
npm test && npm run typecheck && npm run lint
```

With Docker: `docker compose up --build` from the repo root starts it as `whatsapp-bot` (dry-run by default).

## Connect to Meta

1. Create a Meta app with the WhatsApp product; note the **Phone number ID**, a permanent
   **access token** (System User), and the **App secret**.
2. Put them in `.env` (`WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET`),
   choose a `WHATSAPP_VERIFY_TOKEN`, and set `WHATSAPP_DRY_RUN=false`.
3. Expose the bot over public HTTPS (e.g. `ngrok http 4100`) and in Meta → WhatsApp → Configuration set
   the callback URL to `https://<host>/webhook` with your verify token; subscribe to the `messages` field.
4. Message the business number.

## Test locally without Meta

```bash
curl -X POST localhost:4100/webhook -H 'content-type: application/json' -d '{"entry":[{"changes":[{"value":{
 "contacts":[{"wa_id":"201012345678","profile":{"name":"Mona"}}],
 "messages":[{"id":"wamid.1","from":"201012345678","type":"text","text":{"body":"2 milk"}}]}}]}]}'
docker compose logs whatsapp-bot --tail 5
```

Unsigned payloads are accepted **only** in dry-run with no `WHATSAPP_APP_SECRET`; otherwise the
`X-Hub-Signature-256` header is verified against the raw body.

## Limits

- Sessions are in memory (30 min TTL): run a single instance, or implement `SessionStore` with Redis.
- Meta only allows free-form replies within 24 h of the customer's last message (no templates are used).
- Items are free text; there is no catalogue or pricing yet. Only Egyptian numbers are supported.
- Duplicate webhook deliveries are ignored in memory, and order creation is idempotent in the backend by message id.

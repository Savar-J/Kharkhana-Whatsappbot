# Karkhana24 — WhatsApp AI Assistant for MSME Manufacturers

A real WhatsApp bot. Message it, it replies — powered by Meta's WhatsApp Cloud API on
the front end and Claude on the back end. Built for the pain points MSME
manufacturers actually deal with: payment delays, raw material price
uncertainty, and demand unpredictability.

This is an MVP, not the production version. See **What this is / isn't** at
the bottom before you show it to anyone as more than a working prototype.

---

## How it works

```
WhatsApp user  →  Meta WhatsApp Cloud API  →  your webhook (this server)  →  Claude API
                                                       ↓
WhatsApp user  ←  Meta WhatsApp Cloud API  ←──────────┘
```

Someone messages your WhatsApp test number → Meta forwards that message to
your server's `/webhook` endpoint → your server asks Claude for a reply →
your server sends that reply back through Meta → the user sees it in
WhatsApp, seconds later.

---

## Part 1 — Get WhatsApp API access (free, ~15 min)

1. **Create a Meta for Developers account** at [developers.facebook.com](https://developers.facebook.com) if you don't have one — use your regular Facebook login.
2. **Create an app**: My Apps → Create App → choose "Other" → "Business" as the type.
3. **Add the WhatsApp product** to the app from the dashboard (click "Set up" under WhatsApp).
4. Meta gives you a **free test phone number** automatically. On the WhatsApp → API Setup page, note down:
   - **Temporary access token** (valid 24 hours — good enough for testing, you'll swap this for a permanent one later)
   - **Phone number ID**
5. On that same page there's a field to **add a recipient number** — add your own personal WhatsApp number and verify it with the OTP. Meta test numbers can only message up to 5 verified numbers until you complete business verification, so this step is required to test at all.

## Part 2 — Get a Claude API key

Go to [console.anthropic.com](https://console.anthropic.com) → API Keys → Create Key.
You'll need billing set up on the account; this bot's usage cost is small
(a few hundred tokens per message).

## Part 3 — Run it locally first

```bash
npm install
cp .env.example .env
# now open .env and paste in: WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID, ANTHROPIC_API_KEY
# and make up any random string for VERIFY_TOKEN, e.g. "karkhana24secret"
npm start
```

You should see `Karkhana24 bot listening on port 3000`.

Meta needs a **public HTTPS URL** to send messages to — `localhost` won't
work. For a quick local test, use [ngrok](https://ngrok.com):

```bash
ngrok http 3000
```

This gives you a temporary public URL like `https://abcd1234.ngrok-free.app`.

## Part 4 — Connect the webhook

1. In your Meta app → WhatsApp → Configuration → Webhook → **Edit**.
2. **Callback URL**: `https://<your-ngrok-or-deployed-url>/webhook`
3. **Verify token**: the same string you put in `VERIFY_TOKEN` in `.env`.
4. Click **Verify and Save** — if your server is running, this should succeed instantly (it's hitting the `GET /webhook` route in `server.js`).
5. Under **Webhook fields**, click **Manage** and subscribe to `messages`.

## Part 5 — Test it

Open WhatsApp on the phone number you verified in Part 1, message your test
number, and you should get a Claude-generated reply within a couple of
seconds. Watch your terminal — every incoming message and any errors get
logged there.

## Part 6 — Deploy somewhere permanent (skip ngrok)

ngrok URLs expire when you close the terminal. For something people can
actually message anytime, deploy to a free host:

1. Push this folder to a new GitHub repo (same flow as your Karkhana24 demo repo).
2. Go to [render.com](https://render.com) → New → Web Service → connect your GitHub repo.
3. Build command: `npm install` · Start command: `npm start`
4. Add your four environment variables (from `.env`) under Render's Environment tab.
5. Deploy. Render gives you a permanent URL like `https://karkhana24-bot.onrender.com`.
6. Go back to Part 4 and update the Callback URL in Meta to this new permanent URL.

Free-tier Render services sleep after inactivity and take ~30s to wake on
the first message after a gap — fine for testing, worth upgrading off the
free tier before showing this to real users regularly.

---

## What this is / isn't

| This MVP has | Production would need |
|---|---|
| Text-only messages | Images, voice notes, buttons/lists |
| In-memory chat history (wiped on restart/redeploy) | A real database (Postgres/Redis) per user |
| A test WhatsApp number, 5 verified recipients max | Business verification + a real number, no recipient limit |
| Temporary 24-hour access token | A permanent System User token |
| No live commodity price data — the bot says so if asked | A real pricing feed (HRC/CRC/iron ore/coal/scrap) wired into the system prompt |
| Single server instance | Horizontal scaling, monitoring, error alerting |
| Free-form replies only | Meta's 24-hour customer service window rules + approved message templates for anything outside it |

## Costs once you're past testing

- Claude API: pay per token, a few hundred tokens per reply — cheap at low volume, worth tracking at scale.
- WhatsApp Cloud API: free for user-initiated conversations within Meta's free tier limits; business-initiated messages outside the 24-hour window require paid, pre-approved templates.
- Hosting: free tier works for testing; a real always-on service is a few dollars a month on Render/Railway.

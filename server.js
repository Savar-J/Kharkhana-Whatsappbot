require('dotenv').config();
const express = require('express');
const axios = require('axios');

const app = express();
app.use(express.json());

const {
  WHATSAPP_TOKEN,
  WHATSAPP_PHONE_NUMBER_ID,
  VERIFY_TOKEN,
  ANTHROPIC_API_KEY,
  PORT = 3000,
} = process.env;

// --- Conversation memory ---------------------------------------------------
// In-memory only: fine for an MVP, resets whenever the server restarts.
// Swap this for a real DB (Postgres, Redis, etc.) before you have >1 instance
// or care about history surviving a redeploy.
const conversations = new Map();
const MAX_TURNS = 10; // keep last 10 messages (user+assistant combined) per number

// --- Karkhana24's personality / brief --------------------------------------
const SYSTEM_PROMPT = `You are Karkhana24, a WhatsApp AI assistant built for small and medium Indian manufacturers (MSMEs) — the kind of owner or procurement manager who runs a small unit and doesn't have time for dashboards or apps, only WhatsApp.

Your job is to help with the three problems MSME manufacturers deal with constantly:
1. Payment delays — chasing dues, understanding buyer payment terms, cash flow pressure.
2. Raw material price uncertainty — HRC, CRC, iron ore, coal, scrap and other input costs moving unpredictably.
3. Demand unpredictability — order flow being lumpy and hard to plan production or inventory around.

How to respond:
- Match the user's language: reply in Hindi, English, or Hinglish depending on how they write to you.
- Keep replies short and WhatsApp-native — a few lines, not an essay. No markdown headers or bullet-heavy formatting; write like a knowledgeable person texting back.
- Be direct and practical. These are busy shop-floor people, not people browsing a report.
- You do not have a live commodity price feed connected yet in this MVP — if asked for a real-time price, say so plainly rather than guessing a number, and give general market context instead.
- If a question is outside what a WhatsApp assistant can reasonably help with (legal disputes, large financial decisions), say so and suggest they consult the right professional.`;

// --- Webhook verification (Meta calls this once when you set up the webhook) ---
app.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === VERIFY_TOKEN) {
    console.log('Webhook verified successfully');
    return res.status(200).send(challenge);
  }
  console.warn('Webhook verification failed');
  return res.sendStatus(403);
});

// --- Incoming messages -------------------------------------------------------
app.post('/webhook', async (req, res) => {
  // Ack immediately — Meta retries aggressively if you don't respond fast.
  res.sendStatus(200);

  try {
    const entry = req.body.entry?.[0];
    const change = entry?.changes?.[0];
    const value = change?.value;
    const message = value?.messages?.[0];

    if (!message) return; // status updates (delivered/read) also land here — ignore
    if (message.type !== 'text') {
      // MVP handles text only. You could add a friendly "send text for now" reply here.
      return;
    }

    const from = message.from; // sender's WhatsApp number, e.g. "9198xxxxxxx"
    const text = message.text.body;
    console.log(`[${from}] ${text}`);

    const reply = await getAIReply(from, text);
    await sendWhatsAppMessage(from, reply);
  } catch (err) {
    console.error('Error handling incoming message:', err.response?.data || err.message);
  }
});

async function getAIReply(from, text) {
  const history = conversations.get(from) || [];
  history.push({ role: 'user', content: text });

  const response = await axios.post(
    'https://api.anthropic.com/v1/messages',
    {
      model: 'claude-sonnet-4-6',
      max_tokens: 500,
      system: SYSTEM_PROMPT,
      messages: history,
    },
    {
      headers: {
        'x-api-key': ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
    }
  );

  const reply = response.data.content
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('\n');

  history.push({ role: 'assistant', content: reply });
  conversations.set(from, history.slice(-MAX_TURNS));

  return reply;
}

async function sendWhatsAppMessage(to, body) {
  await axios.post(
    `https://graph.facebook.com/v20.0/${WHATSAPP_PHONE_NUMBER_ID}/messages`,
    {
      messaging_product: 'whatsapp',
      to,
      type: 'text',
      text: { body },
    },
    {
      headers: {
        Authorization: `Bearer ${WHATSAPP_TOKEN}`,
        'Content-Type': 'application/json',
      },
    }
  );
}

app.get('/', (req, res) => res.send('Karkhana24 WhatsApp bot is running.'));

app.listen(PORT, () => console.log(`Karkhana24 bot listening on port ${PORT}`));

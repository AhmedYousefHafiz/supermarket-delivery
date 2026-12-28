import { loadConfig } from './config.js';
import { HttpBackendClient } from './backendClient.js';
import { Conversation } from './conversation.js';
import { MemorySessionStore } from './sessionStore.js';
import { createApp } from './webhook.js';
import { CloudApiSender, DryRunSender } from './whatsappClient.js';

const config = loadConfig();
const sender = config.WHATSAPP_DRY_RUN
  ? new DryRunSender()
  : new CloudApiSender(
      config.WHATSAPP_PHONE_NUMBER_ID!,
      config.WHATSAPP_ACCESS_TOKEN!,
      config.GRAPH_API_VERSION,
    );
const conversation = new Conversation(
  new HttpBackendClient(config.BACKEND_URL, config.BOT_API_KEY),
  new MemorySessionStore(config.SESSION_TTL_MINUTES * 60_000),
);

createApp({ config, conversation, sender }).listen(config.PORT, () => {
  console.log(
    `WhatsApp bot listening on :${config.PORT} (${config.WHATSAPP_DRY_RUN ? 'dry-run' : 'live'})`,
  );
});

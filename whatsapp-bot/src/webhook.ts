import { createHmac, timingSafeEqual } from 'node:crypto';
import express from 'express';
import type { Express, Request } from 'express';
import type { Config } from './config.js';
import type { Conversation, IncomingMessage } from './conversation.js';
import type { MessageSender } from './whatsappClient.js';

type RawRequest = Request & { rawBody?: Buffer };

export function verifySignature(
  secret: string,
  rawBody: Buffer,
  header: string | undefined,
): boolean {
  if (!header?.startsWith('sha256=')) return false;
  const expected = createHmac('sha256', secret).update(rawBody).digest();
  const provided = Buffer.from(header.slice('sha256='.length), 'hex');
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

interface WebhookPayload {
  entry?: {
    changes?: {
      value?: {
        contacts?: { wa_id?: string; profile?: { name?: string } }[];
        messages?: { id?: string; from?: string; type?: string; text?: { body?: string } }[];
      };
    }[];
  }[];
}

export function parseMessages(payload: WebhookPayload): IncomingMessage[] {
  const out: IncomingMessage[] = [];
  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value;
      for (const m of value?.messages ?? []) {
        if (!m.id || !m.from) continue;
        const contact = value?.contacts?.find((c) => c.wa_id === m.from);
        out.push({
          from: m.from,
          messageId: m.id,
          text: m.type === 'text' ? m.text?.body : undefined,
          profileName: contact?.profile?.name,
        });
      }
    }
  }
  return out;
}

export interface WebhookDeps {
  config: Pick<Config, 'WHATSAPP_VERIFY_TOKEN' | 'WHATSAPP_APP_SECRET' | 'WHATSAPP_DRY_RUN'>;
  conversation: Conversation;
  sender: MessageSender;
  /** Awaited per processed webhook; lets tests wait for the async work. */
  onProcessed?: () => void;
}

export function createApp(deps: WebhookDeps): Express {
  const { config, conversation, sender } = deps;
  const app = express();
  app.disable('x-powered-by');
  const seen = new Set<string>();
  const queues = new Map<string, Promise<void>>();

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Meta's one-time subscription handshake.
  app.get('/webhook', (req, res) => {
    if (
      req.query['hub.mode'] === 'subscribe' &&
      req.query['hub.verify_token'] === config.WHATSAPP_VERIFY_TOKEN
    ) {
      res.status(200).send(String(req.query['hub.challenge'] ?? ''));
      return;
    }
    res.sendStatus(403);
  });

  app.post(
    '/webhook',
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as RawRequest).rawBody = buf;
      },
    }),
    (req: RawRequest, res) => {
      const secret = config.WHATSAPP_APP_SECRET;
      if (secret) {
        if (
          !req.rawBody ||
          !verifySignature(secret, req.rawBody, req.header('x-hub-signature-256'))
        ) {
          res.sendStatus(401);
          return;
        }
      } else if (!config.WHATSAPP_DRY_RUN) {
        res.sendStatus(401);
        return;
      }

      // Acknowledge fast; Meta retries slow or failed webhooks.
      res.sendStatus(200);

      for (const message of parseMessages(req.body as WebhookPayload)) {
        if (seen.has(message.messageId)) continue;
        seen.add(message.messageId);
        if (seen.size > 5000) seen.delete(seen.values().next().value!);

        // Serialize per customer so rapid messages keep their order.
        const previous = queues.get(message.from) ?? Promise.resolve();
        const next = previous
          .then(async () => {
            const replies = await conversation.handle(message);
            for (const reply of replies) await sender.sendText(message.from, reply);
          })
          .catch((error: unknown) => {
            console.error(
              '[bot] failed to process message',
              error instanceof Error ? error.message : error,
            );
          })
          .finally(() => {
            if (queues.get(message.from) === next) queues.delete(message.from);
            deps.onProcessed?.();
          });
        queues.set(message.from, next);
      }
    },
  );

  return app;
}

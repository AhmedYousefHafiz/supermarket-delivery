import { createHmac } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { BackendError } from '../src/backendClient.js';
import type { BackendClient, CreateOrderInput } from '../src/backendClient.js';
import { loadConfig } from '../src/config.js';
import { Conversation } from '../src/conversation.js';
import { MemorySessionStore } from '../src/sessionStore.js';
import type { SavedAddress } from '../src/sessionStore.js';
import { createApp } from '../src/webhook.js';
import type { MessageSender } from '../src/whatsappClient.js';

const FROM = '201012345678';
const msg = (text: string, id = `m-${Math.random()}`) => ({ from: FROM, messageId: id, text });

function fakeBackend(addresses: SavedAddress[] = [], overrides: Partial<BackendClient> = {}) {
  const orders: CreateOrderInput[] = [];
  const backend: BackendClient = {
    lookup: async () => ({ blocked: false, addresses }),
    createOrder: async (input) => {
      orders.push(input);
      return { code: 'ORD-ABC123' };
    },
    ...overrides,
  };
  return { backend, orders };
}

const newConversation = (backend: BackendClient) =>
  new Conversation(backend, new MemorySessionStore(60_000));

describe('conversation', () => {
  it('collects items, takes a typed address and places the order on confirmation', async () => {
    const { backend, orders } = fakeBackend();
    const c = newConversation(backend);
    await c.handle(msg('2 milk'));
    await c.handle(msg('1 bread'));
    expect((await c.handle(msg('done')))[0]).toContain('delivery address');
    const confirm = await c.handle(msg('12 Nile St, Maadi, Cairo'));
    expect(confirm[0]).toContain('2 milk');
    const placed = await c.handle(msg('yes', 'wamid.yes'));
    expect(placed[0]).toContain('ORD-ABC123');
    expect(orders).toEqual([
      expect.objectContaining({
        mobile: FROM,
        itemsText: '2 milk\n1 bread',
        addressText: '12 Nile St, Maadi, Cairo',
        messageId: 'wamid.yes',
      }),
    ]);
  });

  it('offers saved addresses and sends the chosen id', async () => {
    const { backend, orders } = fakeBackend([
      { id: 'a1', text: 'Home, Maadi', isDefault: true },
      { id: 'a2', text: 'Work, Nasr City', isDefault: false },
    ]);
    const c = newConversation(backend);
    await c.handle(msg('eggs'));
    expect((await c.handle(msg('done')))[0]).toContain('2. Work, Nasr City');
    await c.handle(msg('2'));
    await c.handle(msg('yes'));
    expect(orders[0]).toMatchObject({ addressId: 'a2', addressText: undefined });
  });

  it('answers in Arabic and understands Arabic commands', async () => {
    const { backend, orders } = fakeBackend();
    const c = newConversation(backend);
    expect((await c.handle(msg('مرحبا')))[0]).toContain('أهلاً');
    await c.handle(msg('٢ لبن'));
    await c.handle(msg('تم'));
    await c.handle(msg('١٢ شارع النيل، المعادي'));
    const done = await c.handle(msg('نعم'));
    expect(done[0]).toContain('رقم الطلب');
    expect(orders).toHaveLength(1);
  });

  it('cancels at any step and declines on "no" without creating an order', async () => {
    const { backend, orders } = fakeBackend();
    const c = newConversation(backend);
    await c.handle(msg('milk'));
    await c.handle(msg('cancel'));
    await c.handle(msg('milk'));
    await c.handle(msg('done'));
    await c.handle(msg('5 Tahrir Square, Cairo'));
    await c.handle(msg('no'));
    expect(orders).toHaveLength(0);
  });

  it('rejects empty lists, short addresses and non-text messages', async () => {
    const c = newConversation(fakeBackend().backend);
    await c.handle(msg('hi'));
    expect((await c.handle(msg('done')))[0]).toContain('empty');
    await c.handle(msg('milk'));
    await c.handle(msg('done'));
    expect((await c.handle(msg('abc')))[0]).toContain('too short');
    expect((await c.handle({ from: FROM, messageId: 'img' }))[0]).toContain('text');
  });

  it('keeps the session on transient errors and stops on blocked customers', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    let fail = true;
    const { backend } = fakeBackend([], {
      createOrder: async () => {
        if (fail) throw new Error('down');
        return { code: 'ORD-OK' };
      },
    });
    const c = newConversation(backend);
    await c.handle(msg('milk'));
    await c.handle(msg('done'));
    await c.handle(msg('5 Tahrir Square, Cairo'));
    expect((await c.handle(msg('yes')))[0]).toContain('went wrong');
    fail = false;
    expect((await c.handle(msg('yes')))[0]).toContain('ORD-OK');
    err.mockRestore();

    const blocked = newConversation(
      fakeBackend([], { createOrder: async () => Promise.reject(new BackendError(403, 'x')) })
        .backend,
    );
    await blocked.handle(msg('milk'));
    await blocked.handle(msg('done'));
    await blocked.handle(msg('5 Tahrir Square, Cairo'));
    expect((await blocked.handle(msg('yes')))[0]).toContain('cannot take orders');
  });

  it('expires idle sessions', async () => {
    let now = 0;
    const store = new MemorySessionStore(1000, () => now);
    const c = new Conversation(fakeBackend().backend, store);
    await c.handle(msg('milk'));
    now = 2000;
    expect(store.get(FROM)).toBeUndefined();
  });
});

describe('webhook', () => {
  const config = {
    WHATSAPP_VERIFY_TOKEN: 'verify-token-123',
    WHATSAPP_APP_SECRET: 'app-secret',
    WHATSAPP_DRY_RUN: false,
  };
  const payload = (id: string, body: string) => ({
    entry: [
      {
        changes: [
          {
            value: {
              contacts: [{ wa_id: FROM, profile: { name: 'Mona' } }],
              messages: [{ id, from: FROM, type: 'text', text: { body } }],
            },
          },
        ],
      },
    ],
  });
  const sign = (body: object) =>
    `sha256=${createHmac('sha256', 'app-secret').update(JSON.stringify(body)).digest('hex')}`;

  function setup() {
    const sent: string[] = [];
    const sender: MessageSender = { sendText: async (_to, text) => void sent.push(text) };
    const { backend } = fakeBackend();
    let resolve!: () => void;
    let processed = new Promise<void>((r) => (resolve = r));
    const app = createApp({
      config,
      conversation: newConversation(backend),
      sender,
      onProcessed: () => {
        resolve();
        processed = new Promise<void>((r) => (resolve = r));
      },
    });
    return { app, sent, next: () => processed };
  }

  it('answers the verification handshake only with the right token', async () => {
    const { app } = setup();
    const ok = await request(app).get(
      '/webhook?hub.mode=subscribe&hub.verify_token=verify-token-123&hub.challenge=42',
    );
    expect(ok.status).toBe(200);
    expect(ok.text).toBe('42');
    await request(app)
      .get('/webhook?hub.mode=subscribe&hub.verify_token=bad&hub.challenge=1')
      .expect(403);
  });

  it('rejects unsigned or wrongly signed payloads', async () => {
    const { app, sent } = setup();
    const body = payload('w1', 'milk');
    await request(app).post('/webhook').send(body).expect(401);
    await request(app)
      .post('/webhook')
      .set('x-hub-signature-256', 'sha256=00')
      .send(body)
      .expect(401);
    expect(sent).toHaveLength(0);
  });

  it('processes signed messages once and replies', async () => {
    const { app, sent, next } = setup();
    const body = payload('w2', 'milk');
    const done = next();
    await request(app)
      .post('/webhook')
      .set('x-hub-signature-256', sign(body))
      .send(body)
      .expect(200);
    await done;
    expect(sent).toHaveLength(1);
    await request(app)
      .post('/webhook')
      .set('x-hub-signature-256', sign(body))
      .send(body)
      .expect(200);
    await new Promise((r) => setTimeout(r, 20));
    expect(sent).toHaveLength(1);
  });
});

describe('config', () => {
  const base = {
    WHATSAPP_VERIFY_TOKEN: 'verify-token-123',
    BACKEND_URL: 'http://backend:4000/api/v1',
    BOT_API_KEY: 'k'.repeat(32),
  };
  it('allows dry-run without Meta credentials but requires them for live mode', () => {
    expect(loadConfig(base).WHATSAPP_DRY_RUN).toBe(true);
    expect(() => loadConfig({ ...base, WHATSAPP_DRY_RUN: 'false' })).toThrow(
      /WHATSAPP_ACCESS_TOKEN/,
    );
  });
});

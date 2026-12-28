import { BackendError } from './backendClient.js';
import type { BackendClient } from './backendClient.js';
import {
  chooseAddress,
  confirmOrder,
  detectLang,
  isCancel,
  isDone,
  isGreeting,
  isNo,
  isYes,
  orderPlaced,
  t,
} from './messages.js';
import type { Lang } from './messages.js';
import type { Session, SessionStore } from './sessionStore.js';

export interface IncomingMessage {
  /** WhatsApp id of the sender (digits, e.g. 201012345678). */
  from: string;
  messageId: string;
  /** Undefined for media, locations, reactions, etc. */
  text?: string;
  profileName?: string;
}

const MAX_ITEMS_CHARS = 1800;
const MIN_ADDRESS_CHARS = 5;

export class Conversation {
  constructor(
    private readonly backend: BackendClient,
    private readonly store: SessionStore,
  ) {}

  /** Returns the replies to send for one incoming message. */
  async handle(msg: IncomingMessage): Promise<string[]> {
    const existing = this.store.get(msg.from);
    const lang: Lang = detectLang(msg.text ?? '', existing?.lang ?? 'en');

    if (msg.text === undefined) return [t('textOnly', lang)];
    const text = msg.text.trim();
    if (!text) return [t('textOnly', lang)];

    if (isCancel(text)) {
      this.store.delete(msg.from);
      return [t('cancelled', lang)];
    }

    if (!existing) {
      const session: Session = { state: 'items', lang, items: [], addresses: [] };
      if (isGreeting(text)) {
        this.store.set(msg.from, session);
        return [t('welcome', lang)];
      }
      return this.collectItems(msg, session, text);
    }

    existing.lang = lang;
    switch (existing.state) {
      case 'items':
        return isDone(text)
          ? this.finishItems(msg, existing)
          : this.collectItems(msg, existing, text);
      case 'address_choice':
        return this.pickAddress(msg, existing, text);
      case 'address_text':
        return this.typeAddress(msg, existing, text);
      case 'confirm':
        return this.confirm(msg, existing, text);
    }
  }

  private collectItems(msg: IncomingMessage, session: Session, text: string): string[] {
    const total = session.items.join('\n').length + text.length;
    if (isGreeting(text) || total > MAX_ITEMS_CHARS) {
      this.store.set(msg.from, session);
      return [t(isGreeting(text) ? 'welcome' : 'failed', session.lang)];
    }
    session.items.push(text);
    session.state = 'items';
    this.store.set(msg.from, session);
    return [t('itemsAdded', session.lang)];
  }

  private async finishItems(msg: IncomingMessage, session: Session): Promise<string[]> {
    if (session.items.length === 0) return [t('noItems', session.lang)];
    try {
      const { blocked, addresses } = await this.backend.lookup(msg.from);
      if (blocked) {
        this.store.delete(msg.from);
        return [t('blocked', session.lang)];
      }
      session.addresses = addresses;
    } catch (error) {
      return this.failure(msg, session, error);
    }
    if (session.addresses.length > 0) {
      session.state = 'address_choice';
      this.store.set(msg.from, session);
      return [chooseAddress(session.lang, session.addresses)];
    }
    session.state = 'address_text';
    this.store.set(msg.from, session);
    return [t('askAddressNew', session.lang)];
  }

  private pickAddress(msg: IncomingMessage, session: Session, text: string): string[] {
    const index = Number(text.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)));
    if (Number.isInteger(index) && index >= 1 && index <= session.addresses.length) {
      const saved = session.addresses[index - 1]!;
      return this.askConfirm(msg, session, { id: saved.id, text: saved.text });
    }
    return this.typeAddress(msg, session, text);
  }

  private typeAddress(msg: IncomingMessage, session: Session, text: string): string[] {
    if (text.length < MIN_ADDRESS_CHARS || /^\d+$/.test(text)) {
      return [t('addressShort', session.lang)];
    }
    return this.askConfirm(msg, session, { text: text.slice(0, 400) });
  }

  private askConfirm(
    msg: IncomingMessage,
    session: Session,
    address: { id?: string; text: string },
  ): string[] {
    session.address = address;
    session.state = 'confirm';
    this.store.set(msg.from, session);
    return [confirmOrder(session.lang, session.items, address.text)];
  }

  private async confirm(msg: IncomingMessage, session: Session, text: string): Promise<string[]> {
    if (isNo(text)) {
      this.store.delete(msg.from);
      return [t('declined', session.lang)];
    }
    if (!isYes(text) || !session.address) return [t('confirmYesNo', session.lang)];
    try {
      const { code } = await this.backend.createOrder({
        mobile: msg.from,
        profileName: msg.profileName,
        itemsText: session.items.join('\n'),
        addressId: session.address.id,
        addressText: session.address.id ? undefined : session.address.text,
        messageId: msg.messageId,
      });
      this.store.delete(msg.from);
      return [orderPlaced(session.lang, code)];
    } catch (error) {
      return this.failure(msg, session, error);
    }
  }

  private failure(msg: IncomingMessage, session: Session, error: unknown): string[] {
    if (error instanceof BackendError) {
      if (error.status === 403) {
        this.store.delete(msg.from);
        return [t('blocked', session.lang)];
      }
      if (error.status === 422) {
        this.store.delete(msg.from);
        return [t('unsupportedNumber', session.lang)];
      }
    }
    console.error('[bot] backend error', error instanceof Error ? error.message : error);
    return [t('failed', session.lang)];
  }
}

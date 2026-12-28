import type { Lang } from './messages.js';

export interface SavedAddress {
  id: string;
  text: string;
  isDefault: boolean;
}

export type ChatState = 'items' | 'address_choice' | 'address_text' | 'confirm';

export interface Session {
  state: ChatState;
  lang: Lang;
  items: string[];
  addresses: SavedAddress[];
  address?: { id?: string; text: string };
}

/** Swap this implementation (e.g. Redis) to run more than one bot instance. */
export interface SessionStore {
  get(key: string): Session | undefined;
  set(key: string, session: Session): void;
  delete(key: string): void;
}

export class MemorySessionStore implements SessionStore {
  private readonly entries = new Map<string, { session: Session; expiresAt: number }>();

  constructor(
    private readonly ttlMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  get(key: string): Session | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= this.now()) {
      this.entries.delete(key);
      return undefined;
    }
    return entry.session;
  }

  set(key: string, session: Session): void {
    this.entries.set(key, { session, expiresAt: this.now() + this.ttlMs });
    if (this.entries.size > 10_000) this.sweep();
  }

  delete(key: string): void {
    this.entries.delete(key);
  }

  private sweep(): void {
    const now = this.now();
    for (const [key, entry] of this.entries) if (entry.expiresAt <= now) this.entries.delete(key);
  }
}

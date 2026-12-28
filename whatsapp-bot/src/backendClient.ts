import type { SavedAddress } from './sessionStore.js';

export class BackendError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface CreateOrderInput {
  mobile: string;
  profileName?: string;
  itemsText: string;
  addressId?: string;
  addressText?: string;
  messageId: string;
}

export interface BackendClient {
  lookup(mobile: string): Promise<{ blocked: boolean; addresses: SavedAddress[] }>;
  createOrder(input: CreateOrderInput): Promise<{ code: string }>;
}

export class HttpBackendClient implements BackendClient {
  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
  ) {}

  private async post<T>(path: string, body: unknown): Promise<T> {
    const res = await fetch(`${this.baseUrl.replace(/\/$/, '')}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-bot-key': this.apiKey },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    const json = (await res.json().catch(() => ({}))) as {
      data?: T;
      error?: { message?: string };
    };
    if (!res.ok) throw new BackendError(res.status, json.error?.message ?? res.statusText);
    return json.data as T;
  }

  async lookup(mobile: string) {
    const data = await this.post<{
      customer: { status: string } | null;
      addresses: SavedAddress[];
    }>('/bot/lookup', { mobile });
    return {
      blocked: data.customer !== null && data.customer.status !== 'active',
      addresses: data.addresses,
    };
  }

  async createOrder(input: CreateOrderInput) {
    const data = await this.post<{ order: { code: string } }>('/bot/orders', input);
    return { code: data.order.code };
  }
}

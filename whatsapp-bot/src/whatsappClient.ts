export interface MessageSender {
  sendText(to: string, text: string): Promise<void>;
}

export class DryRunSender implements MessageSender {
  constructor(private readonly log: (line: string) => void = console.log) {}
  async sendText(to: string, text: string): Promise<void> {
    this.log(`[dry-run] -> ${to}: ${text.replace(/\n/g, ' | ')}`);
  }
}

export class CloudApiSender implements MessageSender {
  constructor(
    private readonly phoneNumberId: string,
    private readonly accessToken: string,
    private readonly apiVersion: string,
  ) {}

  async sendText(to: string, text: string): Promise<void> {
    const res = await fetch(
      `https://graph.facebook.com/${this.apiVersion}/${this.phoneNumberId}/messages`,
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${this.accessToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to,
          type: 'text',
          text: { body: text, preview_url: false },
        }),
        signal: AbortSignal.timeout(10_000),
      },
    );
    if (!res.ok) throw new Error(`WhatsApp send failed: HTTP ${res.status}`);
  }
}

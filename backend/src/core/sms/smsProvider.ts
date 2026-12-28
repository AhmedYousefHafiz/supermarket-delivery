import { env } from '../../config/env.js';
import { logger } from '../logger.js';
import { maskMobile } from '../utils/phone.js';

export interface SmsProvider {
  send(to: string, message: string): Promise<void>;
}

export interface SentSms {
  to: string;
  message: string;
  sentAt: Date;
}

/**
 * Development/test provider: delivers nothing. Outside production it keeps an in-memory outbox
 * (used by tests) and logs the message so developers can read the OTP. In production it never
 * stores or logs the message body.
 */
export class MockSmsProvider implements SmsProvider {
  readonly outbox: SentSms[] = [];

  async send(to: string, message: string): Promise<void> {
    if (env.NODE_ENV === 'production') {
      logger.warn('Mock SMS provider: message dropped', { to: maskMobile(to) });
      return;
    }
    this.outbox.push({ to, message, sentAt: new Date() });
    logger.info('[mock-sms]', { to, message });
  }

  lastTo(to: string): SentSms | undefined {
    return [...this.outbox].reverse().find((sms) => sms.to === to);
  }
}

export function createSmsProvider(): SmsProvider {
  switch (env.SMS_PROVIDER) {
    case 'mock':
      return new MockSmsProvider();
  }
}

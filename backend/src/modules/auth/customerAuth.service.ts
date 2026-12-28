import { randomInt } from 'node:crypto';
import { env } from '../../config/env.js';
import { AppError, ForbiddenError, TooManyRequestsError } from '../../core/errors/AppError.js';
import type { SmsProvider } from '../../core/sms/smsProvider.js';
import { hmacSha256, safeEqualHex } from '../../core/utils/crypto.js';
import type { AuditService, RequestContext } from '../audit/audit.service.js';
import type { CustomerDoc } from '../customers/customer.model.js';
import type { CustomerRepository } from '../customers/customer.repository.js';
import { toPublicCustomer } from '../customers/customer.service.js';
import { OtpChallengeModel } from './otpChallenge.model.js';
import type { SessionService } from './session.service.js';

const HOUR_MS = 60 * 60 * 1000;

const otpHash = (mobile: string, code: string): string =>
  hmacSha256(env.JWT_SECRET, `otp:${mobile}:${code}`);

const generateCode = (): string => randomInt(0, 1_000_000).toString().padStart(6, '0');

export class CustomerAuthService {
  constructor(
    private readonly customers: CustomerRepository,
    private readonly sessions: SessionService,
    private readonly sms: SmsProvider,
    private readonly audit: AuditService,
  ) {}

  /**
   * Always answers the same way for known/unknown/blocked numbers so the endpoint cannot be
   * used to discover which mobiles are registered.
   */
  async sendOtp(mobile: string) {
    const now = new Date();
    const response = {
      expiresInSeconds: env.OTP_TTL_SECONDS,
      resendAfterSeconds: env.OTP_RESEND_COOLDOWN_SECONDS,
    };

    const customer = await this.customers.findByMobile(mobile);
    if (customer && customer.status !== 'active') return response;

    const existing = await OtpChallengeModel.findOne({ mobile });
    let sendCount = 1;
    let windowStartedAt = now;
    if (existing) {
      const sinceLastMs = now.getTime() - existing.lastSentAt.getTime();
      const cooldownMs = env.OTP_RESEND_COOLDOWN_SECONDS * 1000;
      if (sinceLastMs < cooldownMs) {
        throw new TooManyRequestsError(
          'Please wait before requesting another code',
          Math.ceil((cooldownMs - sinceLastMs) / 1000),
          'OTP_RESEND_COOLDOWN',
        );
      }
      const windowAlive = now.getTime() - existing.sendWindowStartedAt.getTime() < HOUR_MS;
      if (windowAlive) {
        if (existing.sendCount >= env.OTP_MAX_SENDS_PER_HOUR) {
          throw new TooManyRequestsError(
            'Too many codes requested. Try again later',
            Math.ceil((HOUR_MS - (now.getTime() - existing.sendWindowStartedAt.getTime())) / 1000),
            'OTP_SEND_LIMIT',
          );
        }
        sendCount = existing.sendCount + 1;
        windowStartedAt = existing.sendWindowStartedAt;
      }
    }

    const code = generateCode();
    await OtpChallengeModel.updateOne(
      { mobile },
      {
        $set: {
          codeHash: otpHash(mobile, code),
          expiresAt: new Date(now.getTime() + env.OTP_TTL_SECONDS * 1000),
          attempts: 0,
          lastSentAt: now,
          sendWindowStartedAt: windowStartedAt,
          sendCount,
        },
      },
      { upsert: true },
    );

    try {
      await this.sms.send(
        mobile,
        `Your Supermarket verification code is ${code}. It expires in ${Math.ceil(env.OTP_TTL_SECONDS / 60)} minutes.`,
      );
    } catch {
      throw new AppError(502, 'SMS_DELIVERY_FAILED', 'Could not send the verification code');
    }
    return response;
  }

  async verifyOtp(mobile: string, code: string, fullName: string | undefined, ctx: RequestContext) {
    const fail = async (error: AppError): Promise<never> => {
      await this.audit.record({
        action: 'customer.otp_failed',
        outcome: 'failure',
        actorKind: 'anonymous',
        metadata: { reason: error.code },
        ...ctx,
      });
      throw error;
    };

    const challenge = await OtpChallengeModel.findOne({ mobile });
    if (!challenge) return fail(new AppError(400, 'OTP_INVALID', 'Invalid verification code'));
    if (challenge.expiresAt <= new Date()) {
      return fail(
        new AppError(400, 'OTP_EXPIRED', 'Verification code has expired. Request a new one'),
      );
    }

    // Atomic attempt accounting: concurrent guesses cannot exceed the limit.
    const counted = await OtpChallengeModel.findOneAndUpdate(
      { _id: challenge._id, attempts: { $lt: env.OTP_MAX_ATTEMPTS } },
      { $inc: { attempts: 1 } },
    );
    if (!counted) {
      return fail(
        new TooManyRequestsError(
          'Too many incorrect attempts. Request a new code',
          undefined,
          'OTP_ATTEMPTS_EXCEEDED',
        ),
      );
    }
    if (!safeEqualHex(challenge.codeHash, otpHash(mobile, code))) {
      return fail(new AppError(400, 'OTP_INVALID', 'Invalid verification code'));
    }

    let customer = await this.customers.findByMobile(mobile);
    if (customer && customer.status !== 'active') {
      await OtpChallengeModel.deleteOne({ _id: challenge._id });
      return fail(new ForbiddenError('This account is not active'));
    }
    if (!customer && !fullName) {
      // Code stays valid so the client can resubmit with a name.
      throw new AppError(
        422,
        'FULL_NAME_REQUIRED',
        'Full name is required to create your account',
        [{ field: 'fullName', message: 'Required for new customers' }],
      );
    }

    // Single use: only the request that deletes the challenge may continue.
    const consumed = await OtpChallengeModel.deleteOne({
      _id: challenge._id,
      codeHash: challenge.codeHash,
    });
    if (consumed.deletedCount !== 1)
      return fail(new AppError(400, 'OTP_INVALID', 'Invalid verification code'));

    const isNewCustomer = !customer;
    customer = customer ?? (await this.registerCustomer(mobile, fullName!));
    customer.isMobileVerified = true;
    customer.lastLoginAt = new Date();
    await customer.save();

    await this.audit.record({
      action: isNewCustomer ? 'customer.registered' : 'customer.login',
      actorKind: 'customer',
      actorId: customer._id,
      targetType: 'customer',
      targetId: customer._id,
      ...ctx,
    });
    const tokens = await this.sessions.startCustomerSession(customer, ctx);
    return { ...tokens, isNewCustomer, customer: toPublicCustomer(customer) };
  }

  /** Mobile-only sign-in; refused unless CUSTOMER_OTP_REQUIRED=false. Anyone knowing a number can use it. */
  async loginWithoutOtp(mobile: string, fullName: string | undefined, ctx: RequestContext) {
    if (env.CUSTOMER_OTP_REQUIRED) {
      throw new ForbiddenError('Sign-in without a verification code is disabled');
    }
    let customer = await this.customers.findByMobile(mobile);
    if (customer && customer.status !== 'active') {
      throw new ForbiddenError('This account is not active');
    }
    if (!customer && !fullName) {
      throw new AppError(
        422,
        'FULL_NAME_REQUIRED',
        'Full name is required to create your account',
        [{ field: 'fullName', message: 'Required for new customers' }],
      );
    }
    const isNewCustomer = !customer;
    customer = customer ?? (await this.registerCustomer(mobile, fullName!, 'mobile'));
    customer.lastLoginAt = new Date();
    await customer.save();
    await this.audit.record({
      action: isNewCustomer ? 'customer.registered' : 'customer.login',
      actorKind: 'customer',
      actorId: customer._id,
      targetType: 'customer',
      targetId: customer._id,
      metadata: { method: 'mobile_only' },
      ...ctx,
    });
    const tokens = await this.sessions.startCustomerSession(customer, ctx);
    return { ...tokens, isNewCustomer, customer: toPublicCustomer(customer) };
  }

  private async registerCustomer(
    mobile: string,
    fullName: string,
    via: 'otp' | 'mobile' = 'otp',
  ): Promise<CustomerDoc> {
    try {
      return await this.customers.create({
        mobile,
        fullName,
        registeredVia: via,
        isMobileVerified: via === 'otp',
      });
    } catch (error) {
      // Two verifications racing for the same new number: the loser reuses the winner's record.
      const existing = await this.customers.findByMobile(mobile);
      if (existing) return existing;
      throw error;
    }
  }
}

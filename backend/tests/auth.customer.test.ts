import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { env } from '../src/config/env.js';
import { AuditLogModel } from '../src/modules/audit/auditLog.model.js';
import { CustomerModel } from '../src/modules/customers/customer.model.js';
import { OtpChallengeModel } from '../src/modules/auth/otpChallenge.model.js';
import { useTestDatabase } from './helpers/db.js';
import {
  bearer,
  buildApp,
  createCustomerDoc,
  expireOtpCooldown,
  otpFrom,
} from './helpers/fixtures.js';

useTestDatabase();
const { app, sms } = buildApp();

const send = (mobile: string) =>
  request(app).post('/api/v1/auth/customer/send-otp').send({ mobile });
const verify = (body: Record<string, unknown>) =>
  request(app).post('/api/v1/auth/customer/verify-otp').send(body);

const MOBILE = '01012345678';
const E164 = '+201012345678';

describe('customer OTP authentication', () => {
  it('registers a new customer on successful verification', async () => {
    expect((await send(MOBILE)).status).toBe(200);
    const res = await verify({ mobile: MOBILE, code: otpFrom(sms, E164), fullName: 'Mona Hassan' });

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      isNewCustomer: true,
      customer: { mobile: E164, fullName: 'Mona Hassan', isMobileVerified: true, status: 'active' },
    });
    expect(res.body.data.customer.code).toMatch(/^CUS-[0-9A-Z]{8}$/);

    const me = await request(app).get('/api/v1/auth/me').set(bearer(res.body.data.accessToken));
    expect(me.body.data).toMatchObject({ kind: 'customer', role: 'customer', mobile: E164 });
    expect(await AuditLogModel.countDocuments({ action: 'customer.registered' })).toBe(1);
  });

  it('logs in an existing customer without creating a duplicate', async () => {
    await createCustomerDoc(E164, 'Existing');
    await send(MOBILE);
    const res = await verify({ mobile: MOBILE, code: otpFrom(sms, E164) });
    expect(res.status).toBe(200);
    expect(res.body.data.isNewCustomer).toBe(false);
    expect(await CustomerModel.countDocuments()).toBe(1);
  });

  it('asks for a name without consuming the code when registering', async () => {
    await send(MOBILE);
    const code = otpFrom(sms, E164);
    const first = await verify({ mobile: MOBILE, code });
    expect(first.status).toBe(422);
    expect(first.body.error.code).toBe('FULL_NAME_REQUIRED');
    expect((await verify({ mobile: MOBILE, code, fullName: 'Late Name' })).status).toBe(200);
  });

  it('stores only a keyed hash of the code', async () => {
    await send(MOBILE);
    const code = otpFrom(sms, E164);
    const stored = await OtpChallengeModel.findOne().lean();
    expect(JSON.stringify(stored)).not.toContain(code);
    expect(stored?.codeHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it('rejects an expired code', async () => {
    await send(MOBILE);
    const code = otpFrom(sms, E164);
    await OtpChallengeModel.updateOne({ mobile: E164 }, { expiresAt: new Date(Date.now() - 1000) });
    const res = await verify({ mobile: MOBILE, code, fullName: 'Late' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('OTP_EXPIRED');
    expect(await CustomerModel.countDocuments()).toBe(0);
  });

  it('rejects wrong codes and locks after the attempt limit, even for the right code', async () => {
    await send(MOBILE);
    const code = otpFrom(sms, E164);
    const wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 3; i++) {
      expect((await verify({ mobile: MOBILE, code: wrong, fullName: 'X Y' })).body.error.code).toBe(
        'OTP_INVALID',
      );
    }
    const locked = await verify({ mobile: MOBILE, code, fullName: 'X Y' });
    expect(locked.status).toBe(429);
    expect(locked.body.error.code).toBe('OTP_ATTEMPTS_EXCEEDED');
    expect(await CustomerModel.countDocuments()).toBe(0);
  });

  it('makes a code single-use', async () => {
    await send(MOBILE);
    const code = otpFrom(sms, E164);
    expect((await verify({ mobile: MOBILE, code, fullName: 'Once Only' })).status).toBe(200);
    expect((await verify({ mobile: MOBILE, code, fullName: 'Once Only' })).status).toBe(400);
  });

  it('enforces the resend cooldown and the hourly limit', async () => {
    expect((await send(MOBILE)).status).toBe(200);
    const cooldown = await send(MOBILE);
    expect(cooldown.status).toBe(429);
    expect(cooldown.body.error.code).toBe('OTP_RESEND_COOLDOWN');
    expect(Number(cooldown.headers['retry-after'])).toBeGreaterThan(0);

    for (let i = 0; i < 2; i++) {
      await expireOtpCooldown(E164);
      expect((await send(MOBILE)).status).toBe(200);
    }
    await expireOtpCooldown(E164);
    expect((await send(MOBILE)).body.error.code).toBe('OTP_SEND_LIMIT');
  });

  it('answers identically for blocked numbers and sends nothing', async () => {
    const customer = await createCustomerDoc(E164);
    await CustomerModel.updateOne({ _id: customer._id }, { status: 'blocked' });
    const before = sms.outbox.length;
    const res = await send(MOBILE);
    expect(res.status).toBe(200);
    expect(sms.outbox.length).toBe(before);
  });

  it('validates the mobile number format', async () => {
    const res = await send('12345');
    expect(res.status).toBe(422);
    expect(res.body.error.details[0].field).toBe('mobile');
  });
});

describe('customer sign-in without OTP', () => {
  const login = (body: Record<string, unknown>) =>
    request(app).post('/api/v1/auth/customer/login').send(body);
  afterEach(() => {
    env.CUSTOMER_OTP_REQUIRED = true;
  });

  it('is refused while OTP is required', async () => {
    await login({ mobile: MOBILE, fullName: 'Mona Hassan' }).expect(403);
    const cfg = await request(app).get('/api/v1/auth/config').expect(200);
    expect(cfg.body.data.customerOtpRequired).toBe(true);
  });

  it('registers new numbers and signs existing ones in when OTP is off', async () => {
    env.CUSTOMER_OTP_REQUIRED = false;
    const needName = await login({ mobile: MOBILE });
    expect(needName.status).toBe(422);
    expect(needName.body.error.code).toBe('FULL_NAME_REQUIRED');

    const created = await login({ mobile: MOBILE, fullName: 'Mona Hassan' }).expect(200);
    expect(created.body.data.isNewCustomer).toBe(true);
    await request(app)
      .get('/api/v1/auth/me')
      .set(bearer(created.body.data.accessToken))
      .expect(200);

    const again = await login({ mobile: MOBILE }).expect(200);
    expect(again.body.data.isNewCustomer).toBe(false);
  });

  it('rejects blocked customers', async () => {
    env.CUSTOMER_OTP_REQUIRED = false;
    await CustomerModel.updateOne(
      { _id: (await createCustomerDoc(E164))._id },
      { status: 'blocked' },
    );
    await login({ mobile: MOBILE }).expect(403);
  });
});

import type { Types } from 'mongoose';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { MockSmsProvider } from '../../src/core/sms/smsProvider.js';
import { normalizeEgyptianMobile } from '../../src/core/utils/phone.js';
import { hashPassword } from '../../src/core/utils/crypto.js';
import { BranchModel } from '../../src/modules/branches/branch.model.js';
import { CustomerModel } from '../../src/modules/customers/customer.model.js';
import { generateCustomerCode } from '../../src/modules/customers/customer.repository.js';
import { OtpChallengeModel } from '../../src/modules/auth/otpChallenge.model.js';
import { UserModel } from '../../src/modules/users/user.model.js';
import type { EmployeeRole } from '../../src/core/auth/roles.js';

export const PASSWORD = 'S3cure-passw0rd!';

export function buildApp() {
  const sms = new MockSmsProvider();
  const app = createApp({ isDatabaseUp: () => true, smsProvider: sms });
  return { app, sms };
}
export type TestApp = ReturnType<typeof buildApp>['app'];

export async function createBranch(code: string) {
  return BranchModel.create({
    code,
    name: `Branch ${code}`,
    address: { city: 'Cairo', area: 'Nasr City', street: 'Main St' },
  });
}

export async function createEmployee(
  role: EmployeeRole,
  email: string,
  branchIds: Types.ObjectId[] = [],
  extra: Partial<{ mobile: string; isActive: boolean }> = {},
) {
  return UserModel.create({
    email,
    fullName: `${role} user`,
    role,
    branchIds,
    passwordHash: await hashPassword(PASSWORD),
    ...extra,
  });
}

export async function createCustomerDoc(mobile: string, fullName = 'Test Customer') {
  return CustomerModel.create({
    code: generateCustomerCode(),
    mobile,
    fullName,
    registeredVia: 'employee',
  });
}

export async function loginEmployee(app: TestApp, identifier: string, password = PASSWORD) {
  const res = await request(app).post('/api/v1/auth/employee/login').send({ identifier, password });
  return res;
}

export async function tokenFor(app: TestApp, identifier: string): Promise<string> {
  const res = await loginEmployee(app, identifier);
  if (res.status !== 200) throw new Error(`login failed: ${JSON.stringify(res.body)}`);
  return res.body.data.accessToken as string;
}

/** Skips the resend cooldown by back-dating the last send. */
export async function expireOtpCooldown(mobile: string): Promise<void> {
  await OtpChallengeModel.updateOne(
    { mobile },
    { $set: { lastSentAt: new Date(Date.now() - 3600_000) } },
  );
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

export function otpFrom(sms: MockSmsProvider, mobile: string): string {
  const message = sms.lastTo(normalizeEgyptianMobile(mobile) ?? mobile)?.message ?? '';
  const match = /(\d{6})/.exec(message);
  if (!match) throw new Error('No OTP sent');
  return match[1]!;
}

/** Customer session via the real OTP flow. */
export async function customerSession(
  app: TestApp,
  sms: MockSmsProvider,
  mobile: string,
  fullName = 'Test Customer',
) {
  await request(app).post('/api/v1/auth/customer/send-otp').send({ mobile });
  const res = await request(app)
    .post('/api/v1/auth/customer/verify-otp')
    .send({ mobile, code: otpFrom(sms, mobile), fullName });
  if (res.status !== 200) throw new Error(`verify failed: ${JSON.stringify(res.body)}`);
  return res.body.data as { accessToken: string; refreshToken: string; customer: { id: string } };
}

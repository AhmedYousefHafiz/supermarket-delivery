import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { AuditLogModel } from '../src/modules/audit/auditLog.model.js';
import { RefreshTokenModel } from '../src/modules/auth/refreshToken.model.js';
import { UserModel } from '../src/modules/users/user.model.js';
import { useTestDatabase } from './helpers/db.js';
import {
  PASSWORD,
  bearer,
  buildApp,
  createBranch,
  createEmployee,
  loginEmployee,
} from './helpers/fixtures.js';

useTestDatabase();
const { app } = buildApp();

beforeEach(async () => {
  const branch = await createBranch('B1');
  await createEmployee('sales', 'sales@example.com', [branch._id], { mobile: '+201012345678' });
});

describe('employee login', () => {
  it('logs in with email and returns tokens without secrets', async () => {
    const res = await loginEmployee(app, 'Sales@Example.com');
    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toBeTruthy();
    expect(res.body.data.refreshToken).toBeTruthy();
    expect(res.body.data.user).toMatchObject({ email: 'sales@example.com', role: 'sales' });
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash/);
  });

  it('logs in with any accepted mobile format', async () => {
    for (const identifier of ['01012345678', '+20 101 234 5678']) {
      expect((await loginEmployee(app, identifier)).status).toBe(200);
    }
  });

  it('rejects an invalid password, unknown user and inactive user identically', async () => {
    await createEmployee('sales', 'off@example.com', [(await createBranch('B2'))._id], {
      isActive: false,
    });
    const responses = await Promise.all([
      loginEmployee(app, 'sales@example.com', 'wrong-password-1'),
      loginEmployee(app, 'ghost@example.com'),
      loginEmployee(app, 'off@example.com'),
    ]);
    for (const res of responses) {
      expect(res.status).toBe(401);
      expect(res.body.error.message).toBe('Invalid credentials');
    }
  });

  it('records audit entries and never stores passwords or tokens', async () => {
    await loginEmployee(app, 'sales@example.com', 'wrong-password-1');
    await loginEmployee(app, 'sales@example.com');
    const logs = await AuditLogModel.find().lean();
    expect(logs.map((l) => l.action).sort()).toEqual(['employee.login', 'employee.login_failed']);
    const serialized = JSON.stringify(logs);
    expect(serialized).not.toContain('wrong-password-1');
    expect(serialized).not.toContain(PASSWORD);
    expect(serialized).not.toMatch(/eyJ/);
  });

  it('locks the account after repeated failures, even with the right password', async () => {
    for (let i = 0; i < 3; i++) await loginEmployee(app, 'sales@example.com', 'wrong-password-1');
    expect((await loginEmployee(app, 'sales@example.com')).status).toBe(401);
    await UserModel.updateOne({ email: 'sales@example.com' }, { $unset: { lockedUntil: 1 } });
    expect((await loginEmployee(app, 'sales@example.com')).status).toBe(200);
  });

  it('validates input', async () => {
    const res = await request(app).post('/api/v1/auth/employee/login').send({ identifier: 'a' });
    expect(res.status).toBe(422);
    expect(res.body.error.details.map((d: { field: string }) => d.field).sort()).toEqual([
      'identifier',
      'password',
    ]);
  });

  it('keeps the Phase 1 login contract (coarse role) working', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'sales@example.com', password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({ email: 'sales@example.com', role: 'employee' });
  });

  it('accepts a mobile number on the legacy endpoint too', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: '010 1234 5678', password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe('sales@example.com');
  });
});

describe('/auth/me', () => {
  it('requires a valid token and returns the profile', async () => {
    expect((await request(app).get('/api/v1/auth/me')).status).toBe(401);
    expect((await request(app).get('/api/v1/auth/me').set(bearer('garbage'))).status).toBe(401);
    const login = await loginEmployee(app, 'sales@example.com');
    const me = await request(app).get('/api/v1/auth/me').set(bearer(login.body.data.accessToken));
    expect(me.status).toBe(200);
    expect(me.body.data).toMatchObject({
      kind: 'employee',
      role: 'sales',
      email: 'sales@example.com',
    });
  });
});

describe('refresh tokens', () => {
  it('rotates: the old token stops working and a new pair is issued', async () => {
    const login = await loginEmployee(app, 'sales@example.com');
    const first = login.body.data.refreshToken as string;

    const refreshed = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: first });
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.data.refreshToken).not.toBe(first);

    const me = await request(app)
      .get('/api/v1/auth/me')
      .set(bearer(refreshed.body.data.accessToken));
    expect(me.status).toBe(200);
    expect(
      (await request(app).post('/api/v1/auth/refresh').send({ refreshToken: first })).status,
    ).toBe(401);
  });

  it('revokes the whole family when a rotated token is reused', async () => {
    const login = await loginEmployee(app, 'sales@example.com');
    const first = login.body.data.refreshToken as string;
    const second = (await request(app).post('/api/v1/auth/refresh').send({ refreshToken: first }))
      .body.data.refreshToken as string;

    expect(
      (await request(app).post('/api/v1/auth/refresh').send({ refreshToken: first })).status,
    ).toBe(401);
    // The legitimate newest token is now revoked too.
    expect(
      (await request(app).post('/api/v1/auth/refresh').send({ refreshToken: second })).status,
    ).toBe(401);
    expect(
      await AuditLogModel.countDocuments({ action: 'token.reuse_detected' }),
    ).toBeGreaterThanOrEqual(1);
  });

  it('refuses refresh for a deactivated account', async () => {
    const login = await loginEmployee(app, 'sales@example.com');
    await UserModel.updateOne({ email: 'sales@example.com' }, { isActive: false });
    const res = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: login.body.data.refreshToken });
    expect(res.status).toBe(401);
  });

  it('stores only a hash of the refresh token', async () => {
    const login = await loginEmployee(app, 'sales@example.com');
    const stored = await RefreshTokenModel.findOne().lean();
    expect(stored?.tokenHash).not.toBe(login.body.data.refreshToken);
    expect(JSON.stringify(stored)).not.toContain(login.body.data.refreshToken);
  });
});

describe('logout', () => {
  it('revokes the refresh token and is idempotent', async () => {
    const login = await loginEmployee(app, 'sales@example.com');
    const { refreshToken } = login.body.data;

    expect((await request(app).post('/api/v1/auth/logout').send({ refreshToken })).status).toBe(
      200,
    );
    expect((await request(app).post('/api/v1/auth/refresh').send({ refreshToken })).status).toBe(
      401,
    );
    expect((await request(app).post('/api/v1/auth/logout').send({ refreshToken })).status).toBe(
      200,
    );
    expect(await AuditLogModel.countDocuments({ action: 'employee.logout' })).toBe(1);
  });
});

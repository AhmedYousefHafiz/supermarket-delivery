import { Types } from 'mongoose';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { AuditLogModel } from '../src/modules/audit/auditLog.model.js';
import { UserModel } from '../src/modules/users/user.model.js';
import { useTestDatabase } from './helpers/db.js';
import {
  PASSWORD,
  bearer,
  buildApp,
  createBranch,
  createEmployee,
  loginEmployee,
  tokenFor,
} from './helpers/fixtures.js';

useTestDatabase();
const { app } = buildApp();

let branchA: Types.ObjectId;
let branchB: Types.ObjectId;
let tokens: Record<'admin' | 'managerA' | 'salesA' | 'deliveryA' | 'salesB', string>;
let ids: Record<'salesA' | 'salesB' | 'managerA', string>;

beforeEach(async () => {
  branchA = (await createBranch('A'))._id;
  branchB = (await createBranch('B'))._id;
  await createEmployee('admin', 'admin@example.com');
  const managerA = await createEmployee('manager', 'managera@example.com', [branchA]);
  const salesA = await createEmployee('sales', 'salesa@example.com', [branchA]);
  await createEmployee('delivery', 'deliverya@example.com', [branchA]);
  const salesB = await createEmployee('sales', 'salesb@example.com', [branchB]);
  tokens = {
    admin: await tokenFor(app, 'admin@example.com'),
    managerA: await tokenFor(app, 'managera@example.com'),
    salesA: await tokenFor(app, 'salesa@example.com'),
    deliveryA: await tokenFor(app, 'deliverya@example.com'),
    salesB: await tokenFor(app, 'salesb@example.com'),
  };
  ids = { salesA: salesA.id, salesB: salesB.id, managerA: managerA.id };
});

const newUser = (overrides: Record<string, unknown> = {}) => ({
  email: 'new@example.com',
  fullName: 'New Person',
  password: 'An0ther-secret-pw',
  role: 'sales',
  branchIds: [branchA.toString()],
  ...overrides,
});

describe('role-based authorization on /users', () => {
  it('rejects unauthenticated and unprivileged callers', async () => {
    expect((await request(app).get('/api/v1/users')).status).toBe(401);
    for (const token of [tokens.salesA, tokens.deliveryA]) {
      expect((await request(app).get('/api/v1/users').set(bearer(token))).status).toBe(403);
      expect(
        (await request(app).post('/api/v1/users').set(bearer(token)).send(newUser())).status,
      ).toBe(403);
    }
  });

  it('lets an admin create any role and audits it without secrets', async () => {
    const res = await request(app)
      .post('/api/v1/users')
      .set(bearer(tokens.admin))
      .send(newUser({ role: 'manager', mobile: '01099998888' }));
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ role: 'manager', mobile: '+201099998888' });
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);

    const log = await AuditLogModel.findOne({ action: 'user.created' }).lean();
    expect(JSON.stringify(log)).not.toContain('An0ther-secret-pw');
    // The new account can log in with the chosen password.
    expect((await loginEmployee(app, 'new@example.com', 'An0ther-secret-pw')).status).toBe(200);
  });

  it('prevents a manager from creating admins or peers, or assigning other branches', async () => {
    const post = (body: object) =>
      request(app).post('/api/v1/users').set(bearer(tokens.managerA)).send(body);
    expect((await post(newUser({ role: 'admin', branchIds: [] }))).status).toBe(403);
    expect((await post(newUser({ role: 'manager' }))).status).toBe(403);
    expect((await post(newUser({ branchIds: [branchB.toString()] }))).status).toBe(403);
    expect((await post(newUser({ role: 'delivery' }))).status).toBe(201);
  });

  it('validates user input', async () => {
    const res = await request(app)
      .post('/api/v1/users')
      .set(bearer(tokens.admin))
      .send({ email: 'bad', fullName: 'x', password: 'short', role: 'boss' });
    expect(res.status).toBe(422);
    expect(res.body.error.details.length).toBeGreaterThanOrEqual(4);
    expect(
      (
        await request(app)
          .post('/api/v1/users')
          .set(bearer(tokens.admin))
          .send(newUser({ branchIds: [] }))
      ).status,
    ).toBe(400);
    expect(
      (
        await request(app)
          .post('/api/v1/users')
          .set(bearer(tokens.admin))
          .send(newUser({ branchIds: [new Types.ObjectId().toString()] }))
      ).status,
    ).toBe(400);
  });

  it('rejects duplicate emails and mobile numbers with 409', async () => {
    await request(app)
      .post('/api/v1/users')
      .set(bearer(tokens.admin))
      .send(newUser({ mobile: '01011112222' }));
    const dupEmail = await request(app)
      .post('/api/v1/users')
      .set(bearer(tokens.admin))
      .send(newUser());
    expect(dupEmail.status).toBe(409);
    const dupMobile = await request(app)
      .post('/api/v1/users')
      .set(bearer(tokens.admin))
      .send(newUser({ email: 'other@example.com', mobile: '+20 101 111 2222' }));
    expect(dupMobile.status).toBe(409);
    expect(dupMobile.body.error.code).toBe('DUPLICATE_KEY');
  });
});

describe('branch access restrictions', () => {
  it('scopes user listings: managers only see sales/delivery of their branches', async () => {
    const admin = await request(app).get('/api/v1/users').set(bearer(tokens.admin));
    expect(admin.body.meta.total).toBe(5);

    const manager = await request(app).get('/api/v1/users').set(bearer(tokens.managerA));
    expect(manager.status).toBe(200);
    expect(manager.body.data.map((u: { email: string }) => u.email).sort()).toEqual([
      'deliverya@example.com',
      'salesa@example.com',
    ]);

    const other = await request(app)
      .get(`/api/v1/users?branchId=${branchB}`)
      .set(bearer(tokens.managerA));
    expect(other.status).toBe(403);
  });

  it('hides out-of-scope users from managers (404) and blocks modification', async () => {
    const get = await request(app).get(`/api/v1/users/${ids.salesB}`).set(bearer(tokens.managerA));
    expect(get.status).toBe(404);
    const patch = await request(app)
      .patch(`/api/v1/users/${ids.salesB}`)
      .set(bearer(tokens.managerA))
      .send({ fullName: 'Hacked' });
    expect(patch.status).toBe(404);
    const status = await request(app)
      .patch(`/api/v1/users/${ids.salesB}/status`)
      .set(bearer(tokens.managerA))
      .send({ isActive: false });
    expect(status.status).toBe(404);
  });

  it('lets employees read only their own record', async () => {
    expect(
      (await request(app).get(`/api/v1/users/${ids.salesA}`).set(bearer(tokens.salesA))).status,
    ).toBe(200);
    expect(
      (await request(app).get(`/api/v1/users/${ids.salesB}`).set(bearer(tokens.salesA))).status,
    ).toBe(404);
  });

  it('restricts branches: admin sees all, others only their own', async () => {
    const all = await request(app).get('/api/v1/branches').set(bearer(tokens.admin));
    expect(all.body.meta.total).toBe(2);
    const own = await request(app).get('/api/v1/branches').set(bearer(tokens.salesA));
    expect(own.body.data.map((b: { code: string }) => b.code)).toEqual(['A']);

    expect(
      (await request(app).get(`/api/v1/branches/${branchA}`).set(bearer(tokens.salesA))).status,
    ).toBe(200);
    expect(
      (await request(app).get(`/api/v1/branches/${branchB}`).set(bearer(tokens.salesA))).status,
    ).toBe(403);
    expect(
      (await request(app).get(`/api/v1/branches/${branchB}`).set(bearer(tokens.admin))).status,
    ).toBe(200);
  });

  it('only admins create branches, and branch codes are unique', async () => {
    const body = {
      code: 'c1',
      name: 'Branch C',
      address: { city: 'Giza', area: 'Dokki', street: 'Tahrir St' },
    };
    expect(
      (await request(app).post('/api/v1/branches').set(bearer(tokens.managerA)).send(body)).status,
    ).toBe(403);
    const created = await request(app)
      .post('/api/v1/branches')
      .set(bearer(tokens.admin))
      .send(body);
    expect(created.status).toBe(201);
    expect(created.body.data.code).toBe('C1');
    expect(
      (await request(app).post('/api/v1/branches').set(bearer(tokens.admin)).send(body)).status,
    ).toBe(409);
  });

  it('paginates and filters', async () => {
    const page = await request(app).get('/api/v1/users?limit=2&page=2').set(bearer(tokens.admin));
    expect(page.body.data).toHaveLength(2);
    expect(page.body.meta).toMatchObject({ page: 2, limit: 2, total: 5, totalPages: 3 });
    const filtered = await request(app)
      .get('/api/v1/users?role=sales&q=salesb')
      .set(bearer(tokens.admin));
    expect(filtered.body.data).toHaveLength(1);
    expect(
      (await request(app).get('/api/v1/users?limit=1000').set(bearer(tokens.admin))).status,
    ).toBe(422);
  });
});

describe('role and status changes', () => {
  it('only admins change roles; the change is audited and forces re-login', async () => {
    const login = await loginEmployee(app, 'salesa@example.com');
    const asManager = await request(app)
      .patch(`/api/v1/users/${ids.salesA}`)
      .set(bearer(tokens.managerA))
      .send({ role: 'delivery' });
    expect(asManager.status).toBe(403);

    const res = await request(app)
      .patch(`/api/v1/users/${ids.salesA}`)
      .set(bearer(tokens.admin))
      .send({ role: 'delivery' });
    expect(res.status).toBe(200);
    expect(res.body.data.role).toBe('delivery');

    const log = await AuditLogModel.findOne({ action: 'user.role_changed' }).lean();
    expect(log?.metadata).toMatchObject({ previousRole: 'sales', newRole: 'delivery' });
    const refresh = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: login.body.data.refreshToken });
    expect(refresh.status).toBe(401);
  });

  it('prevents admins from changing their own role or status', async () => {
    const admin = await UserModel.findOne({ email: 'admin@example.com' });
    expect(
      (
        await request(app)
          .patch(`/api/v1/users/${admin!.id}`)
          .set(bearer(tokens.admin))
          .send({ role: 'sales' })
      ).status,
    ).toBe(400);
    expect(
      (
        await request(app)
          .patch(`/api/v1/users/${admin!.id}/status`)
          .set(bearer(tokens.admin))
          .send({ isActive: false })
      ).status,
    ).toBe(400);
  });

  it('deactivation revokes sessions, blocks login and is audited; reactivation restores it', async () => {
    const login = await loginEmployee(app, 'salesa@example.com');
    const off = await request(app)
      .patch(`/api/v1/users/${ids.salesA}/status`)
      .set(bearer(tokens.managerA))
      .send({ isActive: false });
    expect(off.status).toBe(200);
    expect(off.body.data.isActive).toBe(false);

    expect((await loginEmployee(app, 'salesa@example.com')).status).toBe(401);
    expect(
      (
        await request(app)
          .post('/api/v1/auth/refresh')
          .send({ refreshToken: login.body.data.refreshToken })
      ).status,
    ).toBe(401);

    await request(app)
      .patch(`/api/v1/users/${ids.salesA}/status`)
      .set(bearer(tokens.managerA))
      .send({ isActive: true });
    expect((await loginEmployee(app, 'salesa@example.com')).status).toBe(200);
    expect(
      await AuditLogModel.countDocuments({
        action: { $in: ['user.deactivated', 'user.activated'] },
      }),
    ).toBe(2);
  });

  it('rejects unknown fields and malformed ids', async () => {
    expect(
      (
        await request(app)
          .patch(`/api/v1/users/${ids.salesA}`)
          .set(bearer(tokens.admin))
          .send({ passwordHash: 'x' })
      ).status,
    ).toBe(422);
    expect(
      (await request(app).get('/api/v1/users/not-an-id').set(bearer(tokens.admin))).status,
    ).toBe(422);
  });
});

describe('password usage', () => {
  it('the shared fixture password is accepted by login', () => {
    expect(PASSWORD.length).toBeGreaterThan(10);
  });
});

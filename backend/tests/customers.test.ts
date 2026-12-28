import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { AuditLogModel } from '../src/modules/audit/auditLog.model.js';
import { CustomerModel } from '../src/modules/customers/customer.model.js';
import { useTestDatabase } from './helpers/db.js';
import {
  bearer,
  buildApp,
  createBranch,
  createCustomerDoc,
  createEmployee,
  customerSession,
  tokenFor,
} from './helpers/fixtures.js';

useTestDatabase();
const { app, sms } = buildApp();

let tokens: Record<'admin' | 'manager' | 'sales' | 'delivery', string>;

beforeEach(async () => {
  const branch = (await createBranch('A'))._id;
  await createEmployee('admin', 'admin@example.com');
  await createEmployee('manager', 'manager@example.com', [branch]);
  await createEmployee('sales', 'sales@example.com', [branch]);
  await createEmployee('delivery', 'delivery@example.com', [branch]);
  tokens = {
    admin: await tokenFor(app, 'admin@example.com'),
    manager: await tokenFor(app, 'manager@example.com'),
    sales: await tokenFor(app, 'sales@example.com'),
    delivery: await tokenFor(app, 'delivery@example.com'),
  };
});

const create = (body: object, token = tokens.sales) =>
  request(app).post('/api/v1/customers').set(bearer(token)).send(body);

describe('customer creation', () => {
  it('creates a customer with a normalized mobile and a generated code', async () => {
    const res = await create({
      mobile: '010 1234 5678',
      fullName: 'Mona Hassan',
      email: 'Mona@Example.com',
    });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      mobile: '+201012345678',
      fullName: 'Mona Hassan',
      email: 'mona@example.com',
      isMobileVerified: false,
      status: 'active',
    });
    expect(res.body.data.code).toMatch(/^CUS-/);
    expect(await AuditLogModel.countDocuments({ action: 'customer.created' })).toBe(1);
  });

  it('rejects duplicate mobiles written in any equivalent format', async () => {
    expect((await create({ mobile: '01012345678', fullName: 'First' })).status).toBe(201);
    for (const mobile of ['+201012345678', '201012345678', '0020 101 234 5678', '010-1234-5678']) {
      const res = await create({ mobile, fullName: 'Second' });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('DUPLICATE_KEY');
    }
    expect(await CustomerModel.countDocuments()).toBe(1);
  });

  it('rejects a duplicate email', async () => {
    await create({ mobile: '01012345678', fullName: 'First', email: 'a@example.com' });
    expect(
      (await create({ mobile: '01112345678', fullName: 'Second', email: 'a@example.com' })).status,
    ).toBe(409);
  });

  it('rejects invalid input with field-level errors', async () => {
    const res = await create({
      mobile: '12345',
      fullName: 'x',
      email: 'nope',
      alternativeMobile: '999',
    });
    expect(res.status).toBe(422);
    expect(res.body.error.details.map((d: { field: string }) => d.field).sort()).toEqual([
      'alternativeMobile',
      'email',
      'fullName',
      'mobile',
    ]);
  });

  it('enforces the unique index at the database level too', async () => {
    await createCustomerDoc('+201012345678');
    await expect(createCustomerDoc('+201012345678')).rejects.toMatchObject({ code: 11000 });
  });

  it('only sales, manager and admin can create customers', async () => {
    expect(
      (await create({ mobile: '01012345678', fullName: 'Mona' }, tokens.delivery)).status,
    ).toBe(403);
    expect((await request(app).post('/api/v1/customers').send({})).status).toBe(401);
    expect((await create({ mobile: '01012345678', fullName: 'Mona' }, tokens.manager)).status).toBe(
      201,
    );
  });
});

describe('customer search and access', () => {
  beforeEach(async () => {
    await createCustomerDoc('+201012345678', 'Mona Hassan');
    await createCustomerDoc('+201112345678', 'Omar Khaled');
  });

  it('searches by name, mobile (any format) and code, with pagination', async () => {
    const byName = await request(app)
      .get('/api/v1/customers/search?q=mona')
      .set(bearer(tokens.sales));
    expect(byName.body.data.map((c: { fullName: string }) => c.fullName)).toEqual(['Mona Hassan']);

    const byMobile = await request(app)
      .get('/api/v1/customers/search?q=0111234')
      .set(bearer(tokens.sales));
    expect(byMobile.body.data).toHaveLength(1);
    expect(byMobile.body.data[0].fullName).toBe('Omar Khaled');

    const all = await request(app)
      .get('/api/v1/customers/search?limit=1')
      .set(bearer(tokens.sales));
    expect(all.body.meta).toMatchObject({ total: 2, totalPages: 2, limit: 1 });

    const code = byName.body.data[0].code as string;
    const byCode = await request(app)
      .get(`/api/v1/customers/search?q=${code}`)
      .set(bearer(tokens.sales));
    expect(byCode.body.data).toHaveLength(1);
  });

  it('treats search input literally (no regex injection)', async () => {
    const res = await request(app).get('/api/v1/customers/search?q=.*').set(bearer(tokens.sales));
    expect(res.body.data).toHaveLength(0);
  });

  it('denies search to delivery staff and customers', async () => {
    expect(
      (await request(app).get('/api/v1/customers/search?q=a').set(bearer(tokens.delivery))).status,
    ).toBe(403);
    const session = await customerSession(app, sms, '01512345678');
    expect(
      (await request(app).get('/api/v1/customers/search?q=a').set(bearer(session.accessToken)))
        .status,
    ).toBe(403);
  });

  it('lets customers read and edit only themselves', async () => {
    const me = await customerSession(app, sms, '01512345678', 'Self Customer');
    const other = await CustomerModel.findOne({ mobile: '+201012345678' });

    expect(
      (await request(app).get(`/api/v1/customers/${me.customer.id}`).set(bearer(me.accessToken)))
        .status,
    ).toBe(200);
    expect(
      (await request(app).get(`/api/v1/customers/${other!.id}`).set(bearer(me.accessToken))).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .patch(`/api/v1/customers/${other!.id}`)
          .set(bearer(me.accessToken))
          .send({ fullName: 'Hacked' })
      ).status,
    ).toBe(403);

    const own = await request(app)
      .patch(`/api/v1/customers/${me.customer.id}`)
      .set(bearer(me.accessToken))
      .send({ fullName: 'Renamed Self' });
    expect(own.status).toBe(200);
    expect(own.body.data.fullName).toBe('Renamed Self');
  });

  it('stops customers from escalating (status/mobile are staff-only)', async () => {
    const me = await customerSession(app, sms, '01512345678');
    for (const body of [{ status: 'active' }, { mobile: '01099999999' }]) {
      const res = await request(app)
        .patch(`/api/v1/customers/${me.customer.id}`)
        .set(bearer(me.accessToken))
        .send(body);
      expect(res.status).toBe(403);
    }
  });

  it('applies role limits for staff edits and audits important changes', async () => {
    const target = await CustomerModel.findOne({ mobile: '+201012345678' });
    const patch = (token: string, body: object) =>
      request(app).patch(`/api/v1/customers/${target!.id}`).set(bearer(token)).send(body);

    expect((await patch(tokens.sales, { status: 'blocked' })).status).toBe(403);
    expect((await patch(tokens.sales, { fullName: 'Mona H.' })).status).toBe(200);
    const blocked = await patch(tokens.manager, { status: 'blocked' });
    expect(blocked.status).toBe(200);

    const actions = (await AuditLogModel.find({ action: /^customer\.(profile|status)/ }).lean())
      .map((l) => l.action)
      .sort();
    expect(actions).toEqual(['customer.profile_updated', 'customer.status_changed']);
  });

  it('blocking a customer revokes their sessions', async () => {
    const me = await customerSession(app, sms, '01512345678');
    await request(app)
      .patch(`/api/v1/customers/${me.customer.id}`)
      .set(bearer(tokens.admin))
      .send({ status: 'blocked' });
    const res = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: me.refreshToken });
    expect(res.status).toBe(401);
  });
});

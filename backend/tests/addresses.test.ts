import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { AddressModel } from '../src/modules/addresses/address.model.js';
import { useTestDatabase } from './helpers/db.js';
import {
  bearer,
  buildApp,
  createBranch,
  createEmployee,
  customerSession,
  tokenFor,
} from './helpers/fixtures.js';

useTestDatabase();
const { app, sms } = buildApp();

const address = (overrides: Record<string, unknown> = {}) => ({
  city: 'Cairo',
  area: 'Nasr City',
  street: 'Abbas El Akkad',
  building: '12',
  floor: '3',
  apartment: '5',
  location: { type: 'Point', coordinates: [31.3446, 30.0626] },
  ...overrides,
});

let alice: { accessToken: string; customer: { id: string } };
let bob: { accessToken: string; customer: { id: string } };
let salesToken: string;
let deliveryToken: string;

beforeEach(async () => {
  alice = await customerSession(app, sms, '01012345678', 'Alice');
  bob = await customerSession(app, sms, '01112345678', 'Bob');
  const branch = (await createBranch('A'))._id;
  await createEmployee('sales', 'sales@example.com', [branch]);
  await createEmployee('delivery', 'delivery@example.com', [branch]);
  salesToken = await tokenFor(app, 'sales@example.com');
  deliveryToken = await tokenFor(app, 'delivery@example.com');
});

const add = (customerId: string, token: string, body: object = address()) =>
  request(app).post(`/api/v1/customers/${customerId}/addresses`).set(bearer(token)).send(body);

describe('customer addresses', () => {
  it('creates addresses; the first becomes the default and GeoJSON is stored', async () => {
    const first = await add(alice.customer.id, alice.accessToken);
    expect(first.status).toBe(201);
    expect(first.body.data).toMatchObject({
      isDefault: true,
      country: 'Egypt',
      location: { type: 'Point', coordinates: [31.3446, 30.0626] },
    });
    const second = await add(
      alice.customer.id,
      alice.accessToken,
      address({ street: 'Second St' }),
    );
    expect(second.body.data.isDefault).toBe(false);
  });

  it('supports the default-address workflow (single default, promotion on delete)', async () => {
    const a = (await add(alice.customer.id, alice.accessToken)).body.data;
    const b = (await add(alice.customer.id, alice.accessToken, address({ street: 'B St' }))).body
      .data;

    const switched = await request(app)
      .patch(`/api/v1/addresses/${b.id}`)
      .set(bearer(alice.accessToken))
      .send({ isDefault: true });
    expect(switched.body.data.isDefault).toBe(true);
    expect(
      await AddressModel.countDocuments({ customerId: alice.customer.id, isDefault: true }),
    ).toBe(1);

    const unset = await request(app)
      .patch(`/api/v1/addresses/${b.id}`)
      .set(bearer(alice.accessToken))
      .send({ isDefault: false });
    expect(unset.status).toBe(400);

    await request(app).delete(`/api/v1/addresses/${b.id}`).set(bearer(alice.accessToken));
    const list = await request(app)
      .get(`/api/v1/customers/${alice.customer.id}/addresses`)
      .set(bearer(alice.accessToken));
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0]).toMatchObject({ id: a.id, isDefault: true });
  });

  it("prevents customers from reading or modifying other customers' addresses", async () => {
    const mine = (await add(alice.customer.id, alice.accessToken)).body.data;

    expect((await add(alice.customer.id, bob.accessToken)).status).toBe(403);
    expect(
      (
        await request(app)
          .get(`/api/v1/customers/${alice.customer.id}/addresses`)
          .set(bearer(bob.accessToken))
      ).status,
    ).toBe(403);
    // By address id: indistinguishable from "does not exist".
    expect(
      (
        await request(app)
          .patch(`/api/v1/addresses/${mine.id}`)
          .set(bearer(bob.accessToken))
          .send({ city: 'X' })
      ).status,
    ).toBe(404);
    expect(
      (await request(app).delete(`/api/v1/addresses/${mine.id}`).set(bearer(bob.accessToken)))
        .status,
    ).toBe(404);
    expect(await AddressModel.countDocuments({ _id: mine.id })).toBe(1);
  });

  it('lets sales staff act on behalf of customers but not delivery staff', async () => {
    const created = await add(alice.customer.id, salesToken);
    expect(created.status).toBe(201);
    const patched = await request(app)
      .patch(`/api/v1/addresses/${created.body.data.id}`)
      .set(bearer(salesToken))
      .send({ apartment: '9' });
    expect(patched.body.data.apartment).toBe('9');

    expect((await add(alice.customer.id, deliveryToken)).status).toBe(403);
    expect(
      (
        await request(app)
          .get(`/api/v1/customers/${alice.customer.id}/addresses`)
          .set(bearer(deliveryToken))
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .delete(`/api/v1/addresses/${created.body.data.id}`)
          .set(bearer(deliveryToken))
      ).status,
    ).toBe(403);
  });

  it('validates input and coordinates', async () => {
    expect((await add(alice.customer.id, alice.accessToken, { city: 'Cairo' })).status).toBe(422);
    const badGeo = await add(
      alice.customer.id,
      alice.accessToken,
      address({ location: { type: 'Point', coordinates: [200, 95] } }),
    );
    expect(badGeo.status).toBe(422);
    expect(
      (
        await request(app)
          .patch('/api/v1/addresses/not-an-id')
          .set(bearer(alice.accessToken))
          .send({ city: 'X' })
      ).status,
    ).toBe(422);
  });

  it('answers geospatial queries through the 2dsphere index', async () => {
    await add(alice.customer.id, alice.accessToken);
    await add(
      alice.customer.id,
      alice.accessToken,
      address({ street: 'Far', location: { type: 'Point', coordinates: [29.9187, 31.2001] } }),
    );
    const near = await AddressModel.find({
      location: {
        $near: { $geometry: { type: 'Point', coordinates: [31.34, 30.06] }, $maxDistance: 2000 },
      },
    });
    expect(near).toHaveLength(1);
    expect(near[0]!.street).toBe('Abbas El Akkad');
  });

  it('caps the number of addresses and returns 404 for unknown customers', async () => {
    for (let i = 0; i < 10; i++)
      await add(alice.customer.id, alice.accessToken, address({ street: `St ${i}` }));
    expect((await add(alice.customer.id, alice.accessToken)).status).toBe(400);
    expect((await add('64b64b64b64b64b64b64b64b', salesToken)).status).toBe(404);
  });
});

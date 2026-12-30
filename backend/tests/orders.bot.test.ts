import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { AddressModel } from '../src/modules/addresses/address.model.js';
import { AuditLogModel } from '../src/modules/audit/auditLog.model.js';
import { CustomerModel } from '../src/modules/customers/customer.model.js';
import {
  CategoryModel,
  ProductModel,
  seedDefaultCategories,
} from '../src/modules/catalog/catalog.model.js';
import { OrderModel } from '../src/modules/orders/order.model.js';
import { UserModel } from '../src/modules/users/user.model.js';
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
const KEY = { 'x-bot-key': process.env.BOT_API_KEY! };
const order = (over: Record<string, unknown> = {}) => ({
  mobile: '201012345678',
  profileName: 'Mona',
  itemsText: '2 milk, 1 bread',
  addressText: '12 Nile St, Maadi, Cairo',
  messageId: 'wamid.1',
  ...over,
});

describe('bot API', () => {
  it('requires the bot key', async () => {
    await request(app).post('/api/v1/bot/lookup').send({ mobile: '201012345678' }).expect(401);
    await request(app)
      .post('/api/v1/bot/lookup')
      .set('x-bot-key', 'x'.repeat(40))
      .send({ mobile: '201012345678' })
      .expect(401);
  });

  it('looks up unknown and known customers with addresses', async () => {
    const none = await request(app)
      .post('/api/v1/bot/lookup')
      .set(KEY)
      .send({ mobile: '01012345678' });
    expect(none.body.data.customer).toBeNull();

    const c = await createCustomerDoc('+201012345678');
    await AddressModel.create({
      customerId: c._id,
      city: 'Cairo',
      area: 'Maadi',
      street: 'Nile',
      isDefault: true,
    });
    const res = await request(app)
      .post('/api/v1/bot/lookup')
      .set(KEY)
      .send({ mobile: '201012345678' });
    expect(res.body.data.addresses).toHaveLength(1);
    expect(res.body.data.addresses[0].text).toContain('Maadi');
  });

  it('registers a new customer from the WhatsApp number and creates the order', async () => {
    const res = await request(app).post('/api/v1/bot/orders').set(KEY).send(order()).expect(201);
    expect(res.body.data.customerCreated).toBe(true);
    expect(res.body.data.order.code).toMatch(/^ORD-/);
    const customer = await CustomerModel.findOne({ mobile: '+201012345678' });
    expect(customer?.registeredVia).toBe('whatsapp');
    expect(customer?.fullName).toBe('Mona');
    expect(await AuditLogModel.countDocuments({ action: 'order.created' })).toBe(1);
  });

  it('is idempotent per message id and reuses existing customers', async () => {
    await createCustomerDoc('+201012345678');
    await request(app).post('/api/v1/bot/orders').set(KEY).send(order()).expect(201);
    const again = await request(app).post('/api/v1/bot/orders').set(KEY).send(order()).expect(200);
    expect(again.body.data.created).toBe(false);
    expect(await OrderModel.countDocuments()).toBe(1);
    expect(await CustomerModel.countDocuments()).toBe(1);
  });

  it('rejects blocked customers, foreign addresses and invalid input', async () => {
    const blocked = await createCustomerDoc('+201012345678');
    await CustomerModel.updateOne({ _id: blocked._id }, { status: 'blocked' });
    await request(app).post('/api/v1/bot/orders').set(KEY).send(order()).expect(403);

    const other = await createCustomerDoc('+201098765432');
    const addr = await AddressModel.create({
      customerId: other._id,
      city: 'Cairo',
      area: 'Nasr',
      street: 'X',
    });
    await createCustomerDoc('+201055555555');
    await request(app)
      .post('/api/v1/bot/orders')
      .set(KEY)
      .send(
        order({
          mobile: '01055555555',
          addressText: undefined,
          addressId: addr.id,
          messageId: 'm2',
        }),
      )
      .expect(404);
    await request(app)
      .post('/api/v1/bot/orders')
      .set(KEY)
      .send(order({ addressText: undefined, messageId: 'm3' }))
      .expect(422);
    await request(app)
      .post('/api/v1/bot/orders')
      .set(KEY)
      .send(order({ mobile: '+14155550123', messageId: 'm4' }))
      .expect(422);
  });
});

describe('staff orders API', () => {
  let tokens: Record<'sales' | 'delivery', string>;
  let orderId: string;

  beforeEach(async () => {
    const branch = (await createBranch('A'))._id;
    await createEmployee('sales', 'sales@example.com', [branch]);
    await createEmployee('delivery', 'delivery@example.com', [branch]);
    tokens = {
      sales: await tokenFor(app, 'sales@example.com'),
      delivery: await tokenFor(app, 'delivery@example.com'),
    };
    const res = await request(app).post('/api/v1/bot/orders').set(KEY).send(order());
    orderId = res.body.data.order.id;
  });

  it('requires authentication and lists with filters', async () => {
    await request(app).get('/api/v1/orders').expect(401);
    const all = await request(app).get('/api/v1/orders').set(bearer(tokens.sales)).expect(200);
    expect(all.body.data[0].customer.fullName).toBe('Mona');
    const byName = await request(app).get('/api/v1/orders?q=mona').set(bearer(tokens.sales));
    expect(byName.body.data).toHaveLength(1);
    const delivered = await request(app)
      .get('/api/v1/orders?status=delivered')
      .set(bearer(tokens.sales));
    expect(delivered.body.data).toHaveLength(0);
  });

  it('serves the admin overview from real orders and restricts it to admins/managers', async () => {
    const branch = (await createBranch('B'))._id;
    await createEmployee('admin', 'admin@example.com', [branch]);
    await request(app).get('/api/v1/orders/overview').set(bearer(tokens.sales)).expect(403);
    await OrderModel.updateOne(
      { _id: orderId },
      { items: [{ productId: new ProductModel()._id, nameAr: 'x', price: 10, quantity: 3 }] },
    );
    await ProductModel.create({
      nameAr: 'قليل',
      categoryId: new CategoryModel()._id,
      price: 5,
      stock: 2,
    });
    const res = await request(app)
      .get('/api/v1/orders/overview')
      .set(bearer(await tokenFor(app, 'admin@example.com')))
      .expect(200);
    const { kpis, weeklyOrders, lowStock, recentOrders } = res.body.data;
    expect(kpis).toMatchObject({ ordersToday: 1, revenueToday: 30, activeDrivers: 1 });
    expect(weeklyOrders).toHaveLength(7);
    expect(weeklyOrders[6].orders).toBe(1);
    expect(lowStock[0]).toMatchObject({ nameAr: 'قليل', remaining: 2 });
    expect(recentOrders[0].id).toBe(orderId);
  });

  it('lets admins place and edit orders for any customer, restocking changed lines', async () => {
    const branch = (await createBranch('C'))._id;
    await createEmployee('admin', 'boss@example.com', [branch]);
    const admin = await tokenFor(app, 'boss@example.com');
    await seedDefaultCategories();
    const categoryId = (await CategoryModel.findOne().lean())!._id;
    const milk = await ProductModel.create({ nameAr: 'لبن', categoryId, price: 10, stock: 5 });
    const bread = await ProductModel.create({ nameAr: 'عيش', categoryId, price: 4, stock: 5 });
    const customer = await createCustomerDoc('+201055555555');
    const body = { customerId: customer.id, items: [{ productId: milk.id, quantity: 2 }] };

    await request(app)
      .post('/api/v1/orders/staff')
      .set(bearer(tokens.sales))
      .send(body)
      .expect(403);
    await request(app).post('/api/v1/orders/staff').set(bearer(admin)).send(body).expect(422);
    const created = await request(app)
      .post('/api/v1/orders/staff')
      .set(bearer(admin))
      .send({ ...body, addressText: '5 Tahrir Sq, Cairo' })
      .expect(201);
    expect(created.body.data.source).toBe('staff');
    expect(created.body.data.itemsText).toContain('Total: 20 EGP');
    expect((await ProductModel.findById(milk.id))!.stock).toBe(3);

    const url = `/api/v1/orders/${created.body.data.id}`;
    const edited = await request(app)
      .patch(url)
      .set(bearer(admin))
      .send({ items: [{ productId: bread.id, quantity: 3 }], addressText: '9 Nile St, Giza' })
      .expect(200);
    expect(edited.body.data.itemsText).toContain('Total: 12 EGP');
    expect(edited.body.data.address.text).toBe('9 Nile St, Giza');
    expect((await ProductModel.findById(milk.id))!.stock).toBe(5);
    expect((await ProductModel.findById(bread.id))!.stock).toBe(2);

    await request(app)
      .patch(url)
      .set(bearer(admin))
      .send({ items: [{ productId: bread.id, quantity: 9 }] })
      .expect(409);
    expect((await ProductModel.findById(bread.id))!.stock).toBe(2);

    await request(app)
      .patch(`${url}/status`)
      .set(bearer(admin))
      .send({ status: 'cancelled' })
      .expect(200);
    await request(app)
      .patch(url)
      .set(bearer(admin))
      .send({ addressText: 'Somewhere else 1' })
      .expect(400);
  });

  it('lets delivery only deliver their own out-for-delivery orders', async () => {
    const url = `/api/v1/orders/${orderId}/status`;
    const driver = await UserModel.findOne({ email: 'delivery@example.com' });
    const deliver = () =>
      request(app).patch(url).set(bearer(tokens.delivery)).send({ status: 'delivered' });
    await deliver().expect(404);
    await OrderModel.updateOne({ _id: orderId }, { assignedTo: driver!._id });
    await deliver().expect(403);
    await OrderModel.updateOne({ _id: orderId }, { status: 'out_for_delivery' });
    await request(app)
      .patch(url)
      .set(bearer(tokens.delivery))
      .send({ status: 'cancelled' })
      .expect(403);
    const res = await deliver().expect(200);
    expect(res.body.data.status).toBe('delivered');
    expect(res.body.data.statusHistory.at(-1).status).toBe('delivered');
  });

  it('lets sales update status, and locks terminal states', async () => {
    const url = `/api/v1/orders/${orderId}/status`;
    await request(app).patch(url).set(bearer(tokens.sales)).send({ status: 'bogus' }).expect(422);
    const ok = await request(app)
      .patch(url)
      .set(bearer(tokens.sales))
      .send({ status: 'delivered' })
      .expect(200);
    expect(ok.body.data.status).toBe('delivered');
    await request(app).patch(url).set(bearer(tokens.sales)).send({ status: 'pending' }).expect(400);
    expect(await AuditLogModel.countDocuments({ action: 'order.status_changed' })).toBe(1);
  });
});

describe('customer orders', () => {
  it("returns only the signed-in customer's orders", async () => {
    await request(app).post('/api/v1/bot/orders').set(KEY).send(order()).expect(201);
    await request(app)
      .post('/api/v1/bot/orders')
      .set(KEY)
      .send(order({ mobile: '01098765432', messageId: 'other' }))
      .expect(201);

    const session = await customerSession(app, sms, '01012345678');
    const res = await request(app)
      .get('/api/v1/orders/mine')
      .set(bearer(session.accessToken))
      .expect(200);
    expect(res.body.data).toHaveLength(1);
    await request(app).get('/api/v1/orders/mine').expect(401);
  });

  describe('customer checkout', () => {
    const place = async (token: string, body: Record<string, unknown>) =>
      request(app).post('/api/v1/orders').set(bearer(token)).send(body);

    it('prices the basket server-side and rejects other customers addresses', async () => {
      await seedDefaultCategories();
      const category = await CategoryModel.findOne().lean();
      const product = await ProductModel.create({
        nameAr: 'سكر',
        categoryId: category!._id,
        price: 28,
        unit: '1 كجم',
        stock: 5,
      });
      const session = await customerSession(app, sms, '01012345678');
      const res = await place(session.accessToken, {
        items: [{ productId: product.id, quantity: 2 }],
        addressText: '12 Nile St, Maadi',
      }).then((r) => r);
      expect(res.status).toBe(201);
      expect(res.body.data.source).toBe('app');
      expect(res.body.data.itemsText).toContain('Total: 56 EGP');
      expect(res.body.data.items[0]).toMatchObject({
        productId: product.id,
        quantity: 2,
        price: 28,
      });
      expect((await ProductModel.findById(product.id))!.stock).toBe(3);

      const other = await createCustomerDoc('+201099999999');
      const foreign = await AddressModel.create({
        customerId: other._id,
        country: 'Egypt',
        city: 'Cairo',
        area: 'Maadi',
        street: 'x',
        isDefault: true,
      });
      const denied = await place(session.accessToken, {
        items: [{ productId: product.id, quantity: 1 }],
        addressId: foreign.id,
      });
      expect(denied.status).toBe(404);
    });

    it('stores a shared location, with or without a typed address', async () => {
      await seedDefaultCategories();
      const category = await CategoryModel.findOne().lean();
      const product = await ProductModel.create({
        nameAr: 'سكر',
        categoryId: category!._id,
        price: 28,
        stock: 5,
      });
      const session = await customerSession(app, sms, '01012345678');
      const items = [{ productId: product.id, quantity: 1 }];
      const res = await place(session.accessToken, { items, location: { lat: 30.05, lng: 31.23 } });
      expect(res.status).toBe(201);
      expect(res.body.data.address.location.coordinates).toEqual([31.23, 30.05]);
      expect(res.body.data.address.text).toContain('Shared location');
      const bad = await place(session.accessToken, { items, location: { lat: 99, lng: 0 } });
      expect(bad.status).toBe(422);
    });

    it('rejects oversells and restores stock when the order is cancelled', async () => {
      await seedDefaultCategories();
      const category = await CategoryModel.findOne().lean();
      const product = await ProductModel.create({
        nameAr: 'لبن',
        categoryId: category!._id,
        price: 10,
        stock: 3,
      });
      const session = await customerSession(app, sms, '01012345678');
      const body = (quantity: number) => ({
        items: [{ productId: product.id, quantity }],
        addressText: '12 Nile St, Maadi',
      });
      await place(session.accessToken, body(5)).then((r) => expect(r.status).toBe(409));
      expect((await ProductModel.findById(product.id))!.stock).toBe(3);

      const ok = await place(session.accessToken, body(3));
      expect(ok.status).toBe(201);
      expect((await ProductModel.findById(product.id))!.stock).toBe(0);
      await place(session.accessToken, body(1)).then((r) => expect(r.status).toBe(409));

      await createEmployee('manager', 'm@example.com', [(await createBranch('A'))._id]);
      const manager = await tokenFor(app, 'm@example.com');
      await request(app)
        .patch(`/api/v1/orders/${ok.body.data.id}/status`)
        .set(bearer(manager))
        .send({ status: 'cancelled' })
        .expect(200);
      expect((await ProductModel.findById(product.id))!.stock).toBe(3);

      await request(app)
        .delete(`/api/v1/catalog/products/${product.id}`)
        .set(bearer(manager))
        .expect(409);
    });

    it('validates the basket and requires a customer', async () => {
      const session = await customerSession(app, sms, '01012345678');
      expect(
        (await place(session.accessToken, { items: [], addressText: '12 Nile St' })).status,
      ).toBe(422);
      expect(
        (
          await place(session.accessToken, {
            items: [{ productId: 'a'.repeat(24), quantity: 1 }],
            addressText: '12 Nile St',
          })
        ).status,
      ).toBe(400);
      await request(app).post('/api/v1/orders').send({}).expect(401);
    });
  });
});

import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { seedDefaultCategories } from '../src/modules/catalog/catalog.model.js';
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

let manager: string;
let delivery: string;
let categoryId: string;

beforeEach(async () => {
  const branch = (await createBranch('A'))._id;
  await createEmployee('manager', 'manager@example.com', [branch]);
  await createEmployee('delivery', 'delivery@example.com', [branch]);
  manager = await tokenFor(app, 'manager@example.com');
  delivery = await tokenFor(app, 'delivery@example.com');
  await seedDefaultCategories();
  const res = await request(app).get('/api/v1/catalog/categories').set(bearer(manager));
  categoryId = res.body.data[0].id;
});

describe('catalog', () => {
  it('seeds the 10 site categories idempotently', async () => {
    expect(await seedDefaultCategories()).toBe(0);
    const res = await request(app).get('/api/v1/catalog/categories').set(bearer(delivery));
    expect(res.body.data).toHaveLength(10);
    await request(app).get('/api/v1/catalog/categories').expect(401);
  });

  it('lets managers create and update products; delivery cannot', async () => {
    const body = { nameAr: 'لبن', categoryId, price: 28, compareAtPrice: 30, unit: '1 L' };
    await request(app)
      .post('/api/v1/catalog/products')
      .set(bearer(delivery))
      .send(body)
      .expect(403);
    const created = await request(app)
      .post('/api/v1/catalog/products')
      .set(bearer(manager))
      .send(body)
      .expect(201);
    expect(created.body.data.onOffer).toBe(true);

    const patched = await request(app)
      .patch(`/api/v1/catalog/products/${created.body.data.id}`)
      .set(bearer(manager))
      .send({ compareAtPrice: null, price: 25 })
      .expect(200);
    expect(patched.body.data.onOffer).toBe(false);
    expect(patched.body.data.compareAtPrice).toBeUndefined();
  });

  it('supports offer expiry and reverts the price once it passes', async () => {
    const post = (b: object) =>
      request(app).post('/api/v1/catalog/products').set(bearer(manager)).send(b);
    const future = new Date(Date.now() + 2 * 86_400_000).toISOString();
    const live = await post({
      nameAr: 'عرض',
      categoryId,
      price: 28,
      compareAtPrice: 30,
      offerEndsAt: future,
    }).expect(201);
    expect(live.body.data.onOffer).toBe(true);
    expect(live.body.data.offerEndsAt).toBe(future);

    await post({ nameAr: 'x', categoryId, price: 28, offerEndsAt: future }).expect(422);

    const past = new Date(Date.now() - 1000).toISOString();
    const expired = await post({
      nameAr: 'منتهي',
      categoryId,
      price: 28,
      compareAtPrice: 30,
      offerEndsAt: past,
    }).expect(201);
    expect(expired.body.data).toMatchObject({ onOffer: false, price: 30 });
    expect(expired.body.data.offerEndsAt).toBeUndefined();

    const cleared = await request(app)
      .patch(`/api/v1/catalog/products/${live.body.data.id}`)
      .set(bearer(manager))
      .send({ compareAtPrice: null })
      .expect(200);
    expect(cleared.body.data.offerEndsAt).toBeUndefined();
  });

  it('validates products', async () => {
    const post = (b: object) =>
      request(app).post('/api/v1/catalog/products').set(bearer(manager)).send(b);
    await post({ nameAr: 'x', categoryId, price: -1 }).expect(422);
    await post({ nameAr: 'x', categoryId, price: 30, compareAtPrice: 20 }).expect(422);
    await post({ nameAr: 'x', categoryId: '0'.repeat(24), price: 5 }).expect(422);
    await post({ nameAr: 'x', categoryId, price: 5, imageUrl: 'javascript:alert(1)' }).expect(422);
  });

  it('hides inactive products from customers and filters offers', async () => {
    const make = (b: object) =>
      request(app)
        .post('/api/v1/catalog/products')
        .set(bearer(manager))
        .send({ categoryId, price: 10, ...b });
    await make({ nameAr: 'عرض', compareAtPrice: 12 });
    await make({ nameAr: 'عادي' });
    const hidden = (await make({ nameAr: 'مخفي', isActive: false })).body.data.id;

    const customer = (await customerSession(app, sms, '01012345678')).accessToken;
    const list = await request(app).get('/api/v1/catalog/products').set(bearer(customer));
    expect(list.body.data.map((p: { nameAr: string }) => p.nameAr).sort()).toEqual(['عادي', 'عرض']);
    await request(app).get(`/api/v1/catalog/products/${hidden}`).set(bearer(customer)).expect(404);

    const offers = await request(app)
      .get('/api/v1/catalog/products?offers=true')
      .set(bearer(manager));
    expect(offers.body.data).toHaveLength(1);
    const all = await request(app).get('/api/v1/catalog/products').set(bearer(manager));
    expect(all.body.data).toHaveLength(3);
  });

  it('rejects duplicate category slugs', async () => {
    await request(app)
      .post('/api/v1/catalog/categories')
      .set(bearer(manager))
      .send({ slug: 'bread', nameAr: 'خبز', nameEn: 'Bread' })
      .expect(409);
  });

  it('deletes empty categories and unused products, blocks non-empty categories', async () => {
    const product = await request(app)
      .post('/api/v1/catalog/products')
      .set(bearer(manager))
      .send({ nameAr: 'سكر', categoryId, price: 10, stock: 4 })
      .expect(201);
    expect(product.body.data.stock).toBe(4);
    await request(app)
      .delete(`/api/v1/catalog/categories/${categoryId}`)
      .set(bearer(manager))
      .expect(409);
    await request(app)
      .delete(`/api/v1/catalog/products/${product.body.data.id}`)
      .set(bearer(manager))
      .expect(204);
    await request(app)
      .delete(`/api/v1/catalog/categories/${categoryId}`)
      .set(bearer(manager))
      .expect(204);
    await request(app)
      .delete(`/api/v1/catalog/categories/${categoryId}`)
      .set(bearer(delivery))
      .expect(403);
  });
});

describe('product images', () => {
  const PNG = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.alloc(32),
  ]);

  it('stores a PNG, serves it publicly and accepts it as a product imageUrl', async () => {
    const up = await request(app)
      .post('/api/v1/catalog/images')
      .set(bearer(manager))
      .set('Content-Type', 'image/png')
      .send(PNG)
      .expect(201);
    const url: string = up.body.data.url;
    const served = await request(app).get(url).expect(200);
    expect(served.headers['content-type']).toContain('image/png');
    await request(app)
      .post('/api/v1/catalog/products')
      .set(bearer(manager))
      .send({ nameAr: 'صورة', categoryId, price: 5, imageUrl: url })
      .expect(201);
  });

  it('rejects non-images, wrong roles and path tricks', async () => {
    await request(app)
      .post('/api/v1/catalog/images')
      .set(bearer(manager))
      .set('Content-Type', 'image/png')
      .send(Buffer.from('<script>alert(1)</script>'))
      .expect(422);
    await request(app)
      .post('/api/v1/catalog/images')
      .set(bearer(delivery))
      .set('Content-Type', 'image/png')
      .send(PNG)
      .expect(403);
    await request(app).get('/api/v1/catalog/images/..%2F..%2Fetc%2Fpasswd').expect(404);
  });
});

import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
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

beforeEach(async () => {
  const branch = (await createBranch('A'))._id;
  await createEmployee('manager', 'manager@example.com', [branch]);
  manager = await tokenFor(app, 'manager@example.com');
});

describe('best offers', () => {
  it('lets staff manage offers while customers only see active, unexpired ones', async () => {
    const customer = (await customerSession(app, sms, '01012345678')).accessToken;
    const body = { titleAr: 'عرض اللبن', titleEn: 'Milk deal', imageUrl: 'https://x.test/a.png' };
    await request(app).post('/api/v1/offers').set(bearer(customer)).send(body).expect(403);
    const created = await request(app).post('/api/v1/offers').set(bearer(manager)).send(body);
    expect(created.status).toBe(201);
    const id = created.body.data.id as string;
    await request(app)
      .post('/api/v1/offers')
      .set(bearer(manager))
      .send({ titleAr: 'منتهي', titleEn: 'Expired', endsAt: '2020-01-01T00:00:00Z' })
      .expect(201);
    await request(app)
      .post('/api/v1/offers')
      .set(bearer(manager))
      .send({ titleAr: 'مخفي', titleEn: 'Hidden', isActive: false })
      .expect(201);

    const seen = await request(app).get('/api/v1/offers').set(bearer(customer)).expect(200);
    expect(seen.body.data.map((o: { titleEn: string }) => o.titleEn)).toEqual(['Milk deal']);
    const all = await request(app).get('/api/v1/offers').set(bearer(manager)).expect(200);
    expect(all.body.data).toHaveLength(3);

    const edited = await request(app)
      .patch(`/api/v1/offers/${id}`)
      .set(bearer(manager))
      .send({ titleEn: 'Big milk deal', imageUrl: null })
      .expect(200);
    expect(edited.body.data.titleEn).toBe('Big milk deal');
    expect(edited.body.data.imageUrl).toBeUndefined();
    await request(app).delete(`/api/v1/offers/${id}`).set(bearer(manager)).expect(204);
    await request(app).delete(`/api/v1/offers/${id}`).set(bearer(manager)).expect(404);
  });
});

import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  bearer,
  createProduct,
  createTestApp,
  loginAdmin,
  registerCustomer,
} from './helpers.js';

describe('Reviews (e2e)', () => {
  let app: INestApplication;
  let admin: string;
  let jane: string;
  let productId: number;

  beforeEach(async () => {
    app = await createTestApp();
    admin = await loginAdmin(app);
    jane = await registerCustomer(app);
    productId = (await createProduct(app, admin)).id;
  });

  afterEach(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const review = (token: string, body: unknown, id: number | string = productId) =>
    http().post(`/products/${id}/reviews`).set(bearer(token)).send(body as object);

  describe('POST /products/:id/reviews', () => {
    it('requires a token', async () => {
      await http().post(`/products/${productId}/reviews`).send({ rating: 5 }).expect(401);
    });

    it('creates a review and trims the comment', async () => {
      const res = await review(jane, { rating: 5, comment: '  Great  ' }).expect(201);

      expect(res.body).toMatchObject({ productId, rating: 5, comment: 'Great' });
      expect(res.body.id).toEqual(expect.any(Number));
      expect(res.body.createdAt).toEqual(expect.any(String));
      // only the review itself comes back, never the user
      expect(Object.keys(res.body).sort()).toEqual(
        ['comment', 'createdAt', 'id', 'productId', 'rating'],
      );
    });

    it('defaults the comment to an empty string', async () => {
      const res = await review(jane, { rating: 3 }).expect(201);
      expect(res.body.comment).toBe('');
    });

    it('rejects ratings outside 1-5, non-integers, and unknown fields', async () => {
      for (const body of [
        { rating: 0 },
        { rating: 6 },
        { rating: 2.5 },
        { rating: '5' },
        {},
        { rating: 4, extra: 1 },
        { rating: 4, comment: 'x'.repeat(1001) },
      ]) {
        const res = await review(jane, body).expect(400);
        expect(res.body.message).toBe('Validation failed');
      }
    });

    it('returns 404 for an unknown product and 400 for a bad id', async () => {
      await review(jane, { rating: 4 }, 9999).expect(404);
      const res = await review(jane, { rating: 4 }, 'abc').expect(400);
      expect(res.body.message).toBe('Invalid product ID');
    });

    it('returns 409 when the same user reviews a product twice', async () => {
      await review(jane, { rating: 4 }).expect(201);
      const res = await review(jane, { rating: 1 }).expect(409);
      expect(res.body.message).toBe('You have already reviewed this product');
    });

    it('lets different users review the same product, and one user review different products', async () => {
      const bob = await registerCustomer(app, 'bob@example.com');
      const other = (await createProduct(app, admin, { name: 'Keyboard' })).id;

      await review(jane, { rating: 5 }).expect(201);
      await review(bob, { rating: 2 }).expect(201);
      await review(jane, { rating: 4 }, other).expect(201);
    });
  });
});

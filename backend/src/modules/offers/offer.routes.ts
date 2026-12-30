import { Router } from 'express';
import { idParamsSchema } from '../../core/http/pagination.js';
import { authenticate, authorize } from '../../core/middleware/authenticate.js';
import { validate } from '../../core/middleware/validate.js';
import type { OfferController } from './offer.controller.js';
import { createOfferSchema, updateOfferSchema } from './offer.schema.js';

export function createOfferRouter(c: OfferController): Router {
  const router = Router();
  router.use(authenticate);
  const manage = authorize('admin', 'manager', 'sales');

  router.get('/', c.list);
  router.post('/', manage, validate({ body: createOfferSchema }), c.create);
  router.patch(
    '/:id',
    manage,
    validate({ params: idParamsSchema, body: updateOfferSchema }),
    c.update,
  );
  router.delete('/:id', manage, validate({ params: idParamsSchema }), c.remove);
  return router;
}

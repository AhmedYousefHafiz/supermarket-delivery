import { Router } from 'express';
import { idParamsSchema } from '../../core/http/pagination.js';
import { authenticate, authorize } from '../../core/middleware/authenticate.js';
import { validate } from '../../core/middleware/validate.js';
import type { OrderController } from './order.controller.js';
import {
  listOrdersQuerySchema,
  placeOrderSchema,
  updateOrderStatusSchema,
} from './order.schema.js';

export function createOrderRouter(controller: OrderController): Router {
  const router = Router();
  router.get('/mine', authenticate, authorize('customer'), controller.mine);
  router.post(
    '/',
    authenticate,
    authorize('customer'),
    validate({ body: placeOrderSchema }),
    controller.place,
  );
  router.use(authenticate, authorize('admin', 'manager', 'sales', 'delivery'));

  router.get('/', validate({ query: listOrdersQuerySchema }), controller.list);
  router.get('/:id', validate({ params: idParamsSchema }), controller.get);
  // Delivery staff can view the queue but not change order state.
  router.patch(
    '/:id/status',
    authorize('admin', 'manager', 'sales'),
    validate({ params: idParamsSchema, body: updateOrderStatusSchema }),
    controller.updateStatus,
  );
  return router;
}

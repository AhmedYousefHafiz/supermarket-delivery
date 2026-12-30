import { Router } from 'express';
import { idParamsSchema } from '../../core/http/pagination.js';
import { authenticate, authorize } from '../../core/middleware/authenticate.js';
import { validate } from '../../core/middleware/validate.js';
import type { OrderController } from './order.controller.js';
import {
  assignOrderSchema,
  editOrderSchema,
  listOrdersQuerySchema,
  placeOrderSchema,
  staffPlaceOrderSchema,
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

  router.get('/overview', authorize('admin', 'manager'), controller.overview);
  router.get('/', validate({ query: listOrdersQuerySchema }), controller.list);
  router.post(
    '/staff',
    authorize('admin', 'manager'),
    validate({ body: staffPlaceOrderSchema }),
    controller.placeForCustomer,
  );
  router.get('/:id', validate({ params: idParamsSchema }), controller.get);
  router.patch(
    '/:id',
    authorize('admin', 'manager'),
    validate({ params: idParamsSchema, body: editOrderSchema }),
    controller.edit,
  );
  router.patch(
    '/:id/assignment',
    authorize('admin', 'manager'),
    validate({ params: idParamsSchema, body: assignOrderSchema }),
    controller.assign,
  );
  // Delivery staff may only mark their own out-for-delivery orders as delivered (enforced in the service).
  router.patch(
    '/:id/status',
    validate({ params: idParamsSchema, body: updateOrderStatusSchema }),
    controller.updateStatus,
  );
  return router;
}

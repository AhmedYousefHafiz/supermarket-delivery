import { Router } from 'express';
import { authenticate, authorize } from '../../core/middleware/authenticate.js';
import { validate } from '../../core/middleware/validate.js';
import type { AddressController } from './address.controller.js';
import { addressIdParamsSchema, updateAddressSchema } from './address.schema.js';

/** Routes addressed by address id; ownership is enforced in the service. */
export function createAddressRouter(controller: AddressController): Router {
  const router = Router();
  router.use(authenticate, authorize('admin', 'manager', 'sales', 'customer'));
  router.patch(
    '/:addressId',
    validate({ params: addressIdParamsSchema, body: updateAddressSchema }),
    controller.update,
  );
  router.delete('/:addressId', validate({ params: addressIdParamsSchema }), controller.remove);
  return router;
}

import { Router } from 'express';
import { authenticate, authorize } from '../../core/middleware/authenticate.js';
import { validate } from '../../core/middleware/validate.js';
import type { AddressController } from '../addresses/address.controller.js';
import { createAddressSchema, listAddressesQuerySchema } from '../addresses/address.schema.js';
import type { CustomerController } from './customer.controller.js';
import {
  createCustomerSchema,
  customerIdParamsSchema,
  searchCustomersQuerySchema,
  updateCustomerSchema,
} from './customer.schema.js';

export function createCustomerRouter(
  controller: CustomerController,
  addressController: AddressController,
): Router {
  const router = Router();
  router.use(authenticate);

  const staff = authorize('admin', 'manager', 'sales');
  const staffOrCustomer = authorize('admin', 'manager', 'sales', 'customer');

  router.post('/', staff, validate({ body: createCustomerSchema }), controller.create);
  // Declared before '/:id' so "search" is not parsed as an id.
  router.get('/search', staff, validate({ query: searchCustomersQuerySchema }), controller.search);
  router.get('/:id', staffOrCustomer, validate({ params: customerIdParamsSchema }), controller.get);
  router.patch(
    '/:id',
    staffOrCustomer,
    validate({ params: customerIdParamsSchema, body: updateCustomerSchema }),
    controller.update,
  );

  router.post(
    '/:id/addresses',
    staffOrCustomer,
    validate({ params: customerIdParamsSchema, body: createAddressSchema }),
    addressController.create,
  );
  router.get(
    '/:id/addresses',
    staffOrCustomer,
    validate({ params: customerIdParamsSchema, query: listAddressesQuerySchema }),
    addressController.list,
  );
  return router;
}

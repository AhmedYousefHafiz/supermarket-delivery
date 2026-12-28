import { Router } from 'express';
import { authenticate, authorize } from '../../core/middleware/authenticate.js';
import { idParamsSchema } from '../../core/http/pagination.js';
import { validate } from '../../core/middleware/validate.js';
import type { UserController } from './user.controller.js';
import {
  createUserSchema,
  listUsersQuerySchema,
  updateUserSchema,
  updateUserStatusSchema,
} from './user.schema.js';

export function createUserRouter(controller: UserController): Router {
  const router = Router();
  router.use(authenticate);

  router.post(
    '/',
    authorize('admin', 'manager'),
    validate({ body: createUserSchema }),
    controller.create,
  );
  router.get(
    '/',
    authorize('admin', 'manager'),
    validate({ query: listUsersQuerySchema }),
    controller.list,
  );
  // Any employee may read their own record; the service hides everything else.
  router.get(
    '/:id',
    authorize('admin', 'manager', 'sales', 'delivery'),
    validate({ params: idParamsSchema }),
    controller.get,
  );
  router.patch(
    '/:id',
    authorize('admin', 'manager'),
    validate({ params: idParamsSchema, body: updateUserSchema }),
    controller.update,
  );
  router.patch(
    '/:id/status',
    authorize('admin', 'manager'),
    validate({ params: idParamsSchema, body: updateUserStatusSchema }),
    controller.setStatus,
  );
  return router;
}

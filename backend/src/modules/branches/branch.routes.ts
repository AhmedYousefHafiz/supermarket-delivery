import { Router } from 'express';
import { idParamsSchema } from '../../core/http/pagination.js';
import { authenticate, authorize, branchAccess } from '../../core/middleware/authenticate.js';
import { validate } from '../../core/middleware/validate.js';
import type { BranchController } from './branch.controller.js';
import { createBranchSchema, listBranchesQuerySchema } from './branch.schema.js';

export function createBranchRouter(controller: BranchController): Router {
  const router = Router();
  router.use(authenticate, authorize('admin', 'manager', 'sales', 'delivery'));

  router.post('/', authorize('admin'), validate({ body: createBranchSchema }), controller.create);
  router.get('/', validate({ query: listBranchesQuerySchema }), controller.list);
  router.get(
    '/:id',
    validate({ params: idParamsSchema }),
    branchAccess((req) => req.params.id as string),
    controller.get,
  );
  return router;
}

import { Router } from 'express';
import { idParamsSchema } from '../../core/http/pagination.js';
import { authenticate, authorize } from '../../core/middleware/authenticate.js';
import { validate } from '../../core/middleware/validate.js';
import { createImageRouter } from './catalog.images.js';
import type { CatalogController } from './catalog.controller.js';
import {
  createCategorySchema,
  createProductSchema,
  listProductsQuerySchema,
  updateCategorySchema,
  updateProductSchema,
} from './catalog.schema.js';

export function createCatalogRouter(c: CatalogController): Router {
  const router = Router();
  router.use('/images', createImageRouter());
  // Reading is open to any signed-in user; customers only ever see active items.
  router.use(authenticate);
  const manage = authorize('admin', 'manager', 'sales');

  router.get('/categories', c.listCategories);
  router.post('/categories', manage, validate({ body: createCategorySchema }), c.createCategory);
  router.patch(
    '/categories/:id',
    manage,
    validate({ params: idParamsSchema, body: updateCategorySchema }),
    c.updateCategory,
  );

  router.delete('/categories/:id', manage, validate({ params: idParamsSchema }), c.deleteCategory);
  router.delete('/products/:id', manage, validate({ params: idParamsSchema }), c.deleteProduct);

  router.get('/products', validate({ query: listProductsQuerySchema }), c.listProducts);
  router.get('/products/:id', validate({ params: idParamsSchema }), c.getProduct);
  router.post('/products', manage, validate({ body: createProductSchema }), c.createProduct);
  router.patch(
    '/products/:id',
    manage,
    validate({ params: idParamsSchema, body: updateProductSchema }),
    c.updateProduct,
  );
  return router;
}

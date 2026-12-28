import type { Request, Response } from 'express';
import { sendSuccess } from '../../core/http/apiResponse.js';
import { validated } from '../../core/middleware/validate.js';
import type {
  CreateCategoryInput,
  CreateProductInput,
  ListProductsQuery,
  UpdateCategoryInput,
  UpdateProductInput,
} from './catalog.schema.js';
import type { CatalogService } from './catalog.service.js';

type IdParams = { id: string };

export class CatalogController {
  constructor(private readonly service: CatalogService) {}

  listCategories = async (_req: Request, res: Response): Promise<void> => {
    sendSuccess(res, await this.service.listCategories(res.locals.auth!));
  };

  createCategory = async (_req: Request, res: Response): Promise<void> => {
    sendSuccess(res, await this.service.createCategory(validated<CreateCategoryInput>(res).body), {
      status: 201,
    });
  };

  updateCategory = async (_req: Request, res: Response): Promise<void> => {
    const { body, params } = validated<UpdateCategoryInput, unknown, IdParams>(res);
    sendSuccess(res, await this.service.updateCategory(params.id, body));
  };

  deleteCategory = async (_req: Request, res: Response): Promise<void> => {
    await this.service.deleteCategory(validated<unknown, unknown, IdParams>(res).params.id);
    res.status(204).end();
  };

  deleteProduct = async (_req: Request, res: Response): Promise<void> => {
    await this.service.deleteProduct(validated<unknown, unknown, IdParams>(res).params.id);
    res.status(204).end();
  };

  listProducts = async (_req: Request, res: Response): Promise<void> => {
    const { items, meta } = await this.service.listProducts(
      res.locals.auth!,
      validated<unknown, ListProductsQuery>(res).query,
    );
    sendSuccess(res, items, { meta });
  };

  getProduct = async (_req: Request, res: Response): Promise<void> => {
    const { params } = validated<unknown, unknown, IdParams>(res);
    sendSuccess(res, await this.service.getProduct(res.locals.auth!, params.id));
  };

  createProduct = async (_req: Request, res: Response): Promise<void> => {
    sendSuccess(res, await this.service.createProduct(validated<CreateProductInput>(res).body), {
      status: 201,
    });
  };

  updateProduct = async (_req: Request, res: Response): Promise<void> => {
    const { body, params } = validated<UpdateProductInput, unknown, IdParams>(res);
    sendSuccess(res, await this.service.updateProduct(params.id, body));
  };
}

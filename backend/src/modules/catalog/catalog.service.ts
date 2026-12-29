import type { QueryFilter } from 'mongoose';
import type { Actor } from '../../core/auth/actor.js';
import { ConflictError, NotFoundError, ValidationError } from '../../core/errors/AppError.js';
import { escapeRegex, paginationMeta, skipOf } from '../../core/http/pagination.js';
import { OrderModel } from '../orders/order.model.js';
import { CategoryModel, effectivePrice, isOfferActive, ProductModel } from './catalog.model.js';
import type { CategoryDoc, IProduct, ProductDoc } from './catalog.model.js';
import type {
  CreateCategoryInput,
  CreateProductInput,
  ListProductsQuery,
  UpdateCategoryInput,
  UpdateProductInput,
} from './catalog.schema.js';

const canManage = (actor: Actor): boolean =>
  actor.kind === 'employee' && ['admin', 'manager', 'sales'].includes(actor.role);

export const toPublicCategory = (c: CategoryDoc) => ({
  id: c.id,
  slug: c.slug,
  nameAr: c.nameAr,
  nameEn: c.nameEn,
  sortOrder: c.sortOrder,
  isActive: c.isActive,
});

export const toPublicProduct = (p: ProductDoc) => {
  const onOffer = isOfferActive(p);
  return {
    id: p.id,
    nameAr: p.nameAr,
    nameEn: p.nameEn,
    categoryId: p.categoryId.toString(),
    price: effectivePrice(p),
    compareAtPrice: onOffer ? p.compareAtPrice : undefined,
    offerEndsAt: onOffer ? p.offerEndsAt : undefined,
    onOffer,
    unit: p.unit,
    imageUrl: p.imageUrl,
    stock: p.stock ?? 0,
    isActive: p.isActive,
  };
};

const isDuplicate = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && (error as { code?: number }).code === 11000;

/** Applies `null` as "unset" so PATCH can clear optional fields. */
function splitUpdate<T extends object>(
  input: T,
): { $set: Record<string, unknown>; $unset: Record<string, 1> } {
  const $set: Record<string, unknown> = {};
  const $unset: Record<string, 1> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value === null) $unset[key] = 1;
    else if (value !== undefined) $set[key] = value;
  }
  return { $set, $unset };
}

export class CatalogService {
  async listCategories(actor: Actor) {
    const filter = canManage(actor) ? {} : { isActive: true };
    const items = await CategoryModel.find(filter).sort({ sortOrder: 1, nameEn: 1 }).exec();
    return items.map(toPublicCategory);
  }

  async createCategory(input: CreateCategoryInput) {
    try {
      return toPublicCategory(await CategoryModel.create(input));
    } catch (error) {
      if (isDuplicate(error)) throw new ConflictError('A category with this slug already exists');
      throw error;
    }
  }

  async updateCategory(id: string, input: UpdateCategoryInput) {
    const category = await CategoryModel.findByIdAndUpdate(id, input, {
      returnDocument: 'after',
      runValidators: true,
    }).exec();
    if (!category) throw new NotFoundError('Category not found');
    return toPublicCategory(category);
  }

  async deleteCategory(id: string) {
    if (await ProductModel.exists({ categoryId: id })) {
      throw new ConflictError('Move or delete this category’s products first');
    }
    const deleted = await CategoryModel.findByIdAndDelete(id).exec();
    if (!deleted) throw new NotFoundError('Category not found');
  }

  async deleteProduct(id: string) {
    if (await OrderModel.exists({ 'items.productId': id })) {
      throw new ConflictError('This product is in existing orders; deactivate it instead');
    }
    const deleted = await ProductModel.findByIdAndDelete(id).exec();
    if (!deleted) throw new NotFoundError('Product not found');
  }

  async listProducts(actor: Actor, query: ListProductsQuery) {
    const filter: QueryFilter<IProduct> = {};
    if (canManage(actor)) {
      if (query.isActive !== undefined) filter.isActive = query.isActive;
    } else {
      filter.isActive = true;
    }
    if (query.categoryId) filter.categoryId = query.categoryId;
    if (query.q) {
      const regex = new RegExp(escapeRegex(query.q), 'i');
      filter.$or = [{ nameAr: regex }, { nameEn: regex }];
    }
    if (query.offers) {
      filter.$expr = { $gt: ['$compareAtPrice', '$price'] };
      filter.$and = [{ $or: [{ offerEndsAt: null }, { offerEndsAt: { $gt: new Date() } }] }];
    }

    const [items, total] = await Promise.all([
      ProductModel.find(filter)
        .sort({ nameAr: 1, _id: 1 })
        .skip(skipOf(query))
        .limit(query.limit)
        .exec(),
      ProductModel.countDocuments(filter).exec(),
    ]);
    return { items: items.map(toPublicProduct), meta: paginationMeta(query, total) };
  }

  async getProduct(actor: Actor, id: string) {
    const product = await ProductModel.findById(id).exec();
    if (!product || (!product.isActive && !canManage(actor))) {
      throw new NotFoundError('Product not found');
    }
    return toPublicProduct(product);
  }

  async createProduct(input: CreateProductInput) {
    await this.assertCategory(input.categoryId);
    return toPublicProduct(await ProductModel.create(input));
  }

  async updateProduct(id: string, input: UpdateProductInput) {
    if (input.categoryId) await this.assertCategory(input.categoryId);
    const existing = await ProductModel.findById(id).exec();
    if (!existing) throw new NotFoundError('Product not found');
    const price = input.price ?? existing.price;
    const compare =
      input.compareAtPrice === undefined ? existing.compareAtPrice : input.compareAtPrice;
    if (compare !== null && compare !== undefined && compare < price) {
      throw new ValidationError([
        { field: 'compareAtPrice', message: 'compareAtPrice must not be lower than price' },
      ]);
    }
    if (input.offerEndsAt && (compare === null || compare === undefined)) {
      throw new ValidationError([
        { field: 'offerEndsAt', message: 'offerEndsAt requires compareAtPrice' },
      ]);
    }
    const { $set, $unset } = splitUpdate(input);
    // Removing the offer must not leave a dangling expiry behind.
    if (compare === null || compare === undefined) $unset.offerEndsAt = 1;
    const updated = await ProductModel.findByIdAndUpdate(
      id,
      {
        ...(Object.keys($set).length ? { $set } : {}),
        ...(Object.keys($unset).length ? { $unset } : {}),
      },
      { returnDocument: 'after', runValidators: true },
    ).exec();
    return toPublicProduct(updated!);
  }

  private async assertCategory(id: string): Promise<void> {
    if (!(await CategoryModel.exists({ _id: id }))) {
      throw new ValidationError([{ field: 'categoryId', message: 'Category does not exist' }]);
    }
  }
}

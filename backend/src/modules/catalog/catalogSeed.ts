import { CategoryModel, ProductModel } from './catalog.model.js';

/**
 * Products identifiable on the Makkah Market home page ("أقوى عروض الاسبوع"). The site lists no
 * per-category items and shows the same offer price on every card (30 EGP, now 28 EGP).
 */
const SITE_PRODUCTS = [
  {
    categorySlug: 'legumes-spices',
    nameAr: 'سكر الأسرة ناعم',
    nameEn: 'Alosra Fine Sugar',
    unit: '1 كجم',
    imageUrl:
      'https://sites.google.com/sitesv-images-rt/APXyLQcwFyhXzhsdB2KbgyUcBENEk8_TViv4-DnAW8MmZuG4prf6djWeTeoEFvnb2824vUJ3Zf0CwFc5QTO5cufAiEXNjmcQd8xGSWgjOxT0ZJsJzp1maF9Vsm_3K5uFTgFJCbiK-XttAX9t8PFEq6vDXBWivur8BA_M4gDyGXD3BljXiFoYpS83zo1KzT_hZq4=w600',
  },
  {
    categorySlug: 'legumes-spices',
    nameAr: 'سكر أبيض الضحى',
    nameEn: 'Aldoha Fine Sugar',
    unit: '1 كجم',
    imageUrl:
      'https://sites.google.com/sitesv-images-rt/APXyLQf-wRmW6Lw98Unvbx98iz1IzCNvaaZc_0v0FrP7LY0hXWMvJJ9Zn-EbsyG8wKpBSwVL19S96SnoA98Ii-0An-G_RpmCp4ORQLxoUKM0DrZ0Jt6cL6YY2cyNkmjSPZ-LJHyNfLfsgD94j0PFjBiGoj8BKwG639iXhDXXlpIcifkSaRYQvBqUG6FpfrIv=w600',
  },
  {
    categorySlug: 'cheese-dairy',
    nameAr: 'بيض أبيض (30 بيضة)',
    nameEn: 'White Eggs (tray of 30)',
    unit: 'كرتونة',
    imageUrl:
      'https://sites.google.com/sitesv-images-rt/APXyLQcWsZCw7QVUXVbJGSd1zS9YrhJM1J3BN3zuPiYgwWXQ8WpJ1dS8EOTZ5pLqahonMzApXyvw4v8UcmrIL7dPtWrQN9vYVD0vxM_S5c51t31OTwbiYWWp8K4L3_bNyRg3e_cOxLGV7BkLoB0zHt00eTIu26cfPqt2fcfgaW5yJwXWKxQRo8i1Ia8y1LXhI2o=w600',
  },
  {
    categorySlug: 'frozen-meals',
    nameAr: 'كوكي كرانشي تشيكن بانيه',
    nameEn: 'Koki Crunchy Chicken Pane',
    unit: '20 قطعة',
    imageUrl:
      'https://sites.google.com/sitesv-images-rt/APXyLQdOhkjgBupvXqepjqXrJi6H86t_Uu-vdIiEbOCZvd6CCJ6wbVNTIYMvk1B4DIlCilk_-9npURSNuJ3YglgPn15MAMw4DKVVhIprExk6-t4wUc1PDlJKlxud7HLgIwUsxS0UblpQ11cff6rx1n6abNmAs6k3JDeZbWP_HzBDqf90HZXFjClIzBovFLQ3WzKmneaZpA8zHWRJElUECJOTcdk-jRKOzFzOvMnvH6cUs3o=w600',
  },
];

const PRICE = 28;
const COMPARE_AT_PRICE = 30;

/** Idempotent: products are matched by Arabic name and never overwritten. */
export async function seedSiteProducts(): Promise<number> {
  const categories = await CategoryModel.find({}).select('slug').lean();
  const bySlug = new Map(categories.map((c) => [c.slug, c._id]));
  let added = 0;
  for (const { categorySlug, ...product } of SITE_PRODUCTS) {
    const categoryId = bySlug.get(categorySlug);
    if (!categoryId) continue;
    const result = await ProductModel.updateOne(
      { nameAr: product.nameAr },
      {
        $setOnInsert: {
          ...product,
          categoryId,
          price: PRICE,
          compareAtPrice: COMPARE_AT_PRICE,
          stock: 100,
          isActive: true,
        },
      },
      { upsert: true },
    );
    added += result.upsertedCount;
  }
  return added;
}

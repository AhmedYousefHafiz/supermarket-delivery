import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { env } from '../../../core/config/env';
import { pick } from '../../../core/i18n/languages';
import { useUiStore } from '../../../core/stores/uiStore';
import { QueryState, SampleDataNotice } from '../../../shared/components/QueryState';
import { fetchCategoryProducts } from '../api/customerApi';
import { useShopBase } from '../useShopBase';
import { ProductCard } from '../components/ProductCard';

export function CategoryProductsPage() {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const { categoryId = '' } = useParams();
  const { base } = useShopBase();
  const { data, isLoading, isError } = useQuery({
    queryKey: ['customer', 'category', categoryId],
    queryFn: () => fetchCategoryProducts(categoryId),
  });

  return (
    <div className="space-y-4">
      <Link to={base} className="text-sm font-medium text-brand-700 hover:underline">
        ← {t('customer.backToHome')}
      </Link>
      <h1 className="text-2xl font-bold">
        {data?.category ? `${data.category.icon} ${pick(data.category.name, language)}` : ''}
      </h1>
      {env.useMocks && <SampleDataNotice />}
      <QueryState isLoading={isLoading} isError={isError}>
        {data && data.products.length === 0 && (
          <p className="py-10 text-center text-slate-500">{t('customer.noProducts')}</p>
        )}
        {data && data.products.length > 0 && (
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
            {data.products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </ul>
        )}
      </QueryState>
    </div>
  );
}

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { pick } from '../../../core/i18n/languages';
import { useCartStore } from '../../../core/stores/cartStore';
import { useUiStore } from '../../../core/stores/uiStore';
import { formatCurrency } from '../../../shared/format';
import type { Product } from '../mock/customerMock';

export function ProductCard({ product }: { product: Product }) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const add = useCartStore((s) => s.add);
  const quantity = useCartStore(
    (s) => s.lines.find((l) => l.product.id === product.id)?.quantity ?? 0,
  );
  const [imageFailed, setImageFailed] = useState(false);
  const soldOut = product.stock !== undefined && product.stock <= 0;
  const name = pick(product.name, language);

  return (
    <li className="flex flex-col rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      {product.imageUrl && !imageFailed ? (
        <img
          src={product.imageUrl}
          alt=""
          loading="lazy"
          onError={() => setImageFailed(true)}
          className="h-28 w-full rounded-lg object-cover"
        />
      ) : (
        <span className="text-4xl" aria-hidden>
          {product.icon}
        </span>
      )}
      <span className="mt-2 text-sm font-medium">{name}</span>
      <span className="text-xs text-slate-500">
        {formatCurrency(product.price, language)} /{' '}
        {product.unitLabel ?? t(`common.units.${product.unit}`)}
      </span>
      <button
        type="button"
        onClick={() => add(product)}
        disabled={soldOut}
        aria-label={t('customer.addNamed', { name })}
        className="mt-3 rounded-lg bg-brand-100 py-1.5 text-sm font-semibold text-brand-700 hover:bg-brand-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
      >
        {soldOut
          ? t('customer.soldOut')
          : quantity > 0
            ? t('customer.inBasket', { count: quantity })
            : t('customer.add')}
      </button>
    </li>
  );
}

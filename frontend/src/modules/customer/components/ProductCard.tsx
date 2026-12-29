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
  const setQuantity = useCartStore((s) => s.setQuantity);
  const quantity = useCartStore(
    (s) => s.lines.find((l) => l.product.id === product.id)?.quantity ?? 0,
  );
  const [imageFailed, setImageFailed] = useState(false);
  const [now] = useState(() => Date.now());
  const soldOut = product.stock !== undefined && product.stock <= 0;
  const name = pick(product.name, language);

  const daysLeft = product.offerEndsAt
    ? Math.ceil((new Date(product.offerEndsAt).getTime() - now) / 86_400_000)
    : null;
  const onOffer =
    product.compareAtPrice !== undefined &&
    product.compareAtPrice > product.price &&
    (daysLeft === null || daysLeft > 0);
  const percentOff = onOffer
    ? Math.round(((product.compareAtPrice! - product.price) / product.compareAtPrice!) * 100)
    : 0;

  return (
    <li className="relative flex flex-col overflow-hidden rounded-2xl border border-brand-100 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      {onOffer && percentOff > 0 && (
        <span className="absolute end-0 top-0 z-10 rounded-es-lg bg-red-600 px-3 py-1 text-sm font-bold text-white">
          {t('customer.off', { percent: percentOff })}
        </span>
      )}
      <div className="relative flex aspect-square items-center justify-center bg-white p-3">
        {product.imageUrl && !imageFailed ? (
          <img
            src={product.imageUrl}
            alt=""
            loading="lazy"
            onError={() => setImageFailed(true)}
            className="h-full w-full object-contain"
          />
        ) : (
          <span className="text-6xl" aria-hidden>
            {product.icon}
          </span>
        )}
        {quantity > 0 ? (
          <div className="absolute bottom-2 start-2 flex h-10 items-center overflow-hidden rounded-md bg-brand-600 text-white shadow">
            <button
              type="button"
              onClick={() => setQuantity(product.id, quantity - 1)}
              aria-label={t('customer.decrease', { name })}
              className="h-full w-10 text-2xl leading-none hover:bg-brand-700"
            >
              −
            </button>
            <span className="min-w-6 text-center text-base font-semibold" aria-live="polite">
              {quantity}
            </span>
            <button
              type="button"
              onClick={() => add(product)}
              disabled={soldOut}
              aria-label={t('customer.increase', { name })}
              className="h-full w-10 text-2xl leading-none hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              +
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => add(product)}
            disabled={soldOut}
            aria-label={t('customer.addNamed', { name })}
            className="absolute bottom-2 start-2 flex h-10 w-10 items-center justify-center rounded-md bg-brand-600 text-2xl font-semibold leading-none text-white shadow hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            +
          </button>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3 pt-1">
        {onOffer && daysLeft !== null && (
          <span className="text-sm font-semibold text-red-600">
            {daysLeft <= 1
              ? t('customer.offerEndsToday')
              : t('customer.offerEndsDays', { count: daysLeft })}
          </span>
        )}
        {soldOut && (
          <span className="text-sm font-semibold text-red-600">{t('customer.soldOut')}</span>
        )}
        <span className="line-clamp-2 text-base text-slate-800">{name}</span>
        <div className="mt-auto flex flex-wrap items-baseline gap-x-2">
          <span className="text-lg font-extrabold text-slate-900">
            {formatCurrency(product.price, language)}
          </span>
          {onOffer && (
            <span className="text-sm text-slate-500 line-through">
              {formatCurrency(product.compareAtPrice!, language)}
            </span>
          )}
        </div>
        <span className="text-xs text-slate-500">
          {product.unitLabel ?? t(`common.units.${product.unit}`)}
        </span>
      </div>
    </li>
  );
}

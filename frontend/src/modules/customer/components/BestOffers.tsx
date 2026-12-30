import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { pick } from '../../../core/i18n/languages';
import { useUiStore } from '../../../core/stores/uiStore';
import { listOffers } from '../../admin/api/offersApi';

/** Promotional banners managed by admins; renders nothing when there are none. */
export function BestOffers() {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const { data } = useQuery({ queryKey: ['offers'], queryFn: listOffers });

  if (!data || data.length === 0) return null;
  return (
    <section aria-label={t('customer.bestOffers')}>
      <h2 className="mb-3 text-lg font-semibold">🔥 {t('customer.bestOffers')}</h2>
      <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2">
        {data.map((offer) => {
          const title = pick({ en: offer.titleEn, ar: offer.titleAr }, language);
          const description = language === 'ar' ? offer.descriptionAr : offer.descriptionEn;
          return (
            <li
              key={offer.id}
              className="relative h-32 w-56 shrink-0 snap-start overflow-hidden rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-md sm:w-72"
            >
              {offer.imageUrl && (
                <img
                  src={offer.imageUrl}
                  alt=""
                  loading="lazy"
                  className="absolute inset-0 block h-full w-full object-cover object-center"
                />
              )}
              <div className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-black/70 via-black/20 to-transparent p-3">
                <p className="text-base font-bold leading-tight">{title}</p>
                {offer.endsAt && (
                  <span className="mb-2 w-fit rounded-full bg-white/90 px-2.5 py-0.5 text-xs font-semibold text-brand-700">
                    ⏰{' '}
                    {t('customer.offerValidUntil', {
                      date: new Date(offer.endsAt).toLocaleDateString(
                        language === 'ar' ? 'ar-EG' : 'en-GB',
                        { day: 'numeric', month: 'short', year: 'numeric' },
                      ),
                    })}
                  </span>
                )}
                {description && <p className="line-clamp-2 text-xs text-white/90">{description}</p>}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

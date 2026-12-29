import { useTranslation } from 'react-i18next';
import type { OrderStatus } from '../types';

const STEPS = [
  { status: 'pending', icon: '🕒' },
  { status: 'preparing', icon: '📦' },
  { status: 'out_for_delivery', icon: '🛵' },
  { status: 'delivered', icon: '✅' },
] as const;

/** Start-to-end delivery path with the current step highlighted; direction follows the page. */
export function OrderTracker({ status }: { status: OrderStatus }) {
  const { t } = useTranslation();

  if (status === 'cancelled') {
    return (
      <p
        role="status"
        className="rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700"
      >
        ❌ {t('status.cancelled')}
      </p>
    );
  }

  const current = STEPS.findIndex((s) => s.status === status);

  return (
    <ol aria-label={t('customer.deliveryPath')} className="flex items-start">
      {STEPS.map((step, index) => {
        const done = index < current;
        const active = index === current;
        // A delivered order is finished, so its last step reads as completed rather than "in progress".
        const reached = done || active;
        return (
          <li
            key={step.status}
            aria-current={active ? 'step' : undefined}
            className="relative flex flex-1 flex-col items-center gap-1 text-center"
          >
            {index > 0 && (
              <span
                aria-hidden
                className={`absolute end-1/2 top-4 h-1 w-full -translate-y-1/2 rounded-full ${
                  reached ? 'bg-brand-500' : 'bg-slate-200'
                }`}
              />
            )}
            <span
              aria-hidden
              className={`relative z-10 flex size-8 items-center justify-center rounded-full text-base ${
                active
                  ? 'bg-brand-600 text-white shadow-md ring-4 ring-brand-200'
                  : done
                    ? 'bg-brand-500 text-white'
                    : 'bg-slate-100 text-slate-400'
              }`}
            >
              {done ? '✓' : step.icon}
            </span>
            <span
              className={`text-xs ${
                active ? 'font-bold text-brand-700' : done ? 'text-slate-700' : 'text-slate-400'
              }`}
            >
              {t(`status.${step.status}`)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

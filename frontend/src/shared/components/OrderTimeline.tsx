import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { OrderStatus } from '../types';

export interface StatusChange {
  status: OrderStatus;
  at: string;
}

/** Splits a millisecond span into the largest non-zero units, e.g. "1h 20m". */
function useDuration() {
  const { t } = useTranslation();
  return (ms: number): string => {
    const minutes = Math.max(0, Math.floor(ms / 60_000));
    if (minutes < 1) return t('timeline.lessThanMinute');
    const days = Math.floor(minutes / 1440);
    const hours = Math.floor((minutes % 1440) / 60);
    const mins = minutes % 60;
    return [
      days && t('timeline.days', { count: days }),
      hours && t('timeline.hours', { count: hours }),
      mins && t('timeline.minutes', { count: mins }),
    ]
      .filter(Boolean)
      .join(' ');
  };
}

/** When each status was entered, the time spent between steps, and the total start-to-end duration. */
export function OrderTimeline({ history }: { history: StatusChange[] }) {
  const { t, i18n } = useTranslation();
  const duration = useDuration();
  const [now] = useState(() => Date.now());
  if (history.length === 0) return null;

  const start = new Date(history[0]!.at).getTime();
  const last = history[history.length - 1]!;
  const finished = last.status === 'delivered' || last.status === 'cancelled';
  const end = finished ? new Date(last.at).getTime() : now;

  return (
    <div className="rounded-xl bg-slate-50 p-3 text-xs">
      <p className="mb-1 font-semibold text-slate-700">{t('timeline.title')}</p>
      <ol className="space-y-0.5">
        {history.map((entry, index) => {
          const previous = history[index - 1];
          return (
            <li key={`${entry.status}-${entry.at}`} className="flex flex-wrap gap-x-2">
              <span className="font-medium">{t(`status.${entry.status}`)}</span>
              <span className="text-slate-500">
                {new Date(entry.at).toLocaleString(i18n.language)}
              </span>
              {previous && (
                <span className="text-slate-400">
                  {t('timeline.sincePrevious', {
                    duration: duration(
                      new Date(entry.at).getTime() - new Date(previous.at).getTime(),
                    ),
                  })}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <p className="mt-1 font-semibold text-brand-700">
        {finished ? t('timeline.total') : t('timeline.elapsed')}: {duration(end - start)}
      </p>
    </div>
  );
}

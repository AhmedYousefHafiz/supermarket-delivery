import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useTranslation } from 'react-i18next';
import { getApiErrorMessage } from '../../../core/api/httpClient';
import { env } from '../../../core/config/env';
import { MapPicker } from '../../../shared/components/MapPicker';
import type { LatLng } from '../../../shared/components/MapPicker';
import { createAddress } from '../../admin/api/addressesApi';
import { useAuthStore } from '../../../core/stores/authStore';
import { getCustomerOtpRequired, loginCustomerByMobile, sendOtp, verifyOtp } from '../api/authApi';
import { MOCK_OTP } from '../mock/mockAuth';
import { HOME_BY_ROLE } from '../types';

const MOBILE_PATTERN = /^\+?[\d\s-]{10,16}$/;
const inputClass =
  'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100';

/** Best-effort city/area from the pin via Google's Geocoder; falls back to a placeholder. */
async function reverseGeocode(point: LatLng): Promise<{ city: string; area: string }> {
  const fallback = { city: 'N/A', area: 'N/A' };
  try {
    if (!window.google?.maps) return fallback;
    const { results } = await new google.maps.Geocoder().geocode({ location: point });
    const parts = results[0]?.address_components ?? [];
    const find = (...types: string[]) =>
      parts.find((c) => types.some((type) => c.types.includes(type)))?.long_name;
    const city = find('locality', 'administrative_area_level_2', 'administrative_area_level_1');
    const area = find('sublocality', 'sublocality_level_1', 'neighborhood') ?? city;
    return { city: city ?? fallback.city, area: area ?? fallback.area };
  } catch {
    return fallback;
  }
}

const errorCode = (error: unknown): string | undefined =>
  isAxiosError<{ error?: { code?: string } }>(error)
    ? error.response?.data?.error?.code
    : undefined;

export function CustomerLoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const setSession = useAuthStore((s) => s.setSession);
  const [step, setStep] = useState<'mobile' | 'code'>('mobile');
  const [mobile, setMobile] = useState('');
  const [code, setCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [needsName, setNeedsName] = useState(false);
  const [street, setStreet] = useState('');
  const [location, setLocation] = useState<LatLng | null>(null);
  const [fieldError, setFieldError] = useState<string>();
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const config = useQuery({ queryKey: ['auth', 'config'], queryFn: getCustomerOtpRequired });
  const otpRequired = config.data ?? true;

  /** New customers must register a delivery location; it is saved as their default address. */
  const finish = async (session: Awaited<ReturnType<typeof verifyOtp>>) => {
    setSession(session);
    if (needsName && location) {
      try {
        const place = await reverseGeocode(location);
        await createAddress(session.user.id, {
          city: place.city,
          area: place.area,
          street: street.trim(),
          location: { type: 'Point', coordinates: [location.lng, location.lat] },
          isDefault: true,
        });
      } catch {
        // The account exists; the customer can still add an address at checkout.
      }
    }
    navigate(HOME_BY_ROLE[session.user.role], { replace: true });
  };

  const direct = useMutation({
    mutationFn: () => loginCustomerByMobile(mobile.trim(), fullName.trim()),
    onSuccess: finish,
    onError: (error) => {
      if (errorCode(error) === 'FULL_NAME_REQUIRED') setNeedsName(true);
    },
  });

  const send = useMutation({
    mutationFn: () => sendOtp(mobile.trim()),
    onSuccess: (result) => {
      setCooldown(result.resendAfterSeconds);
      setStep('code');
      setCode('');
    },
  });

  const verify = useMutation({
    mutationFn: () => verifyOtp(mobile.trim(), code.trim(), fullName.trim()),
    onSuccess: finish,
    onError: (error) => {
      if (errorCode(error) === 'FULL_NAME_REQUIRED') setNeedsName(true);
    },
  });

  // A leftover staff session must not hide the customer login form.
  if (user?.role === 'customer') return <Navigate to={HOME_BY_ROLE[user.role]} replace />;

  const validateNewCustomer = (): boolean => {
    if (fullName.trim().length < 2) {
      setFieldError(t('customers.errors.name'));
      return false;
    }
    if (!street.trim() || !location) {
      setFieldError(t('customerLogin.locationRequired'));
      return false;
    }
    return true;
  };

  const submitMobile = (event: FormEvent) => {
    event.preventDefault();
    if (!MOBILE_PATTERN.test(mobile.trim())) {
      setFieldError(t('customers.errors.mobile'));
      return;
    }
    if (!otpRequired && needsName && !validateNewCustomer()) return;
    setFieldError(undefined);
    if (otpRequired) send.mutate();
    else direct.mutate();
  };

  const submitCode = (event: FormEvent) => {
    event.preventDefault();
    if (!/^\d{6}$/.test(code.trim())) {
      setFieldError(t('customerLogin.errors.code'));
      return;
    }
    if (needsName && !validateNewCustomer()) return;
    setFieldError(undefined);
    verify.mutate();
  };

  const locationSection = (
    <div className="space-y-3">
      <p className="text-sm font-medium text-slate-700">{t('customerLogin.deliveryLocation')}</p>
      <MapPicker value={location} onChange={setLocation} />
      <div>
        <label htmlFor="reg-street" className="text-sm font-medium text-slate-700">
          {t('customerLogin.addressDetails')}
        </label>
        <input
          id="reg-street"
          value={street}
          onChange={(e) => setStreet(e.target.value)}
          className={inputClass}
        />
      </div>
    </div>
  );

  const apiError = step === 'mobile' ? (direct.error ?? send.error) : (verify.error ?? send.error);
  const showApiError = apiError && errorCode(apiError) !== 'FULL_NAME_REQUIRED';

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold">{t('customerLogin.title')}</h2>
        <p className="text-sm text-slate-500">
          {step === 'mobile'
            ? t('customerLogin.subtitle')
            : t('customerLogin.codeSent', { mobile: mobile.trim() })}
        </p>
      </div>

      {step === 'mobile' ? (
        <form onSubmit={submitMobile} noValidate className="space-y-4">
          <div>
            <label htmlFor="mobile" className="text-sm font-medium text-slate-700">
              {t('customers.mobile')}
            </label>
            <input
              id="mobile"
              type="tel"
              autoComplete="tel"
              dir="ltr"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              aria-invalid={Boolean(fieldError)}
              className={`${inputClass} text-start`}
            />
          </div>
          {!otpRequired && needsName && (
            <div>
              <p className="mb-1 text-sm text-slate-600">{t('customerLogin.newHere')}</p>
              <label htmlFor="fullName" className="text-sm font-medium text-slate-700">
                {t('customers.fullName')}
              </label>
              <input
                id="fullName"
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className={inputClass}
              />
            </div>
          )}
          {!otpRequired && needsName && locationSection}
          {fieldError && <p className="text-xs text-red-600">{fieldError}</p>}
          {!otpRequired && (
            <button
              type="button"
              onClick={() => setNeedsName((v) => !v)}
              className="text-sm text-brand-700 underline"
            >
              {needsName ? t('customerLogin.haveAccount') : t('customerLogin.registerLink')}
            </button>
          )}
          <button
            type="submit"
            disabled={send.isPending || direct.isPending || config.isLoading}
            className="w-full rounded-lg bg-brand-600 py-2.5 font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {otpRequired
              ? send.isPending
                ? t('customerLogin.sending')
                : t('customerLogin.sendCode')
              : direct.isPending
                ? t('login.submitting')
                : t('login.submit')}
          </button>
        </form>
      ) : (
        <form onSubmit={submitCode} noValidate className="space-y-4">
          <div>
            <label htmlFor="code" className="text-sm font-medium text-slate-700">
              {t('customerLogin.code')}
            </label>
            <input
              id="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              dir="ltr"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              className={`${inputClass} text-start tracking-widest`}
            />
          </div>
          {needsName && (
            <div>
              <p className="mb-1 text-sm text-slate-600">{t('customerLogin.newHere')}</p>
              <label htmlFor="fullName" className="text-sm font-medium text-slate-700">
                {t('customers.fullName')}
              </label>
              <input
                id="fullName"
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className={inputClass}
              />
            </div>
          )}
          {needsName && locationSection}
          {fieldError && <p className="text-xs text-red-600">{fieldError}</p>}
          <button
            type="submit"
            disabled={verify.isPending}
            className="w-full rounded-lg bg-brand-600 py-2.5 font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {verify.isPending ? t('login.submitting') : t('customerLogin.verify')}
          </button>
          <div className="flex justify-between text-sm">
            <button
              type="button"
              onClick={() => {
                setStep('mobile');
                setNeedsName(false);
                verify.reset();
              }}
              className="text-slate-600 underline"
            >
              {t('customerLogin.changeNumber')}
            </button>
            <button
              type="button"
              disabled={cooldown > 0 || send.isPending}
              onClick={() => send.mutate()}
              className="text-brand-700 underline disabled:text-slate-400 disabled:no-underline"
            >
              {cooldown > 0
                ? t('customerLogin.resendIn', { seconds: cooldown })
                : t('customerLogin.resend')}
            </button>
          </div>
        </form>
      )}

      {showApiError && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {getApiErrorMessage(apiError, t('login.errors.failed'))}
        </p>
      )}

      {env.useMocks && (
        <p className="text-xs text-slate-500">{t('customerLogin.demoHint', { code: MOCK_OTP })}</p>
      )}

      <p className="text-center text-sm">
        <Link to="/login" className="text-slate-500 underline hover:text-brand-700">
          {t('customerLogin.staffLink')}
        </Link>
      </p>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { env } from '../../core/config/env';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface MapMarker extends LatLng {
  label: string;
}

interface Props {
  value: LatLng | null;
  onChange: (point: LatLng) => void;
  /** Other saved locations, shown for reference. */
  others?: MapMarker[];
}

const CAIRO: LatLng = { lat: 30.0444, lng: 31.2357 };
let loader: Promise<void> | null = null;

function loadGoogleMaps(key: string): Promise<void> {
  if (window.google?.maps) return Promise.resolve();
  loader ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly`;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      loader = null;
      reject(new Error('Google Maps failed to load'));
    };
    document.head.appendChild(script);
  });
  return loader;
}

/** Click the map or drag the pin to set a location; values are WGS84 latitude/longitude. */
export function MapPicker({ value, onChange, others = [] }: Props) {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const pinRef = useRef<google.maps.Marker | null>(null);
  const othersRef = useRef<google.maps.Marker[]>([]);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  });
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const hasKey = env.googleMapsApiKey !== '';
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState<string | null>(null);

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      setLocateError(t('map.locateUnsupported'));
      return;
    }
    setLocating(true);
    setLocateError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        onChange({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => {
        setLocating(false);
        setLocateError(t('map.locateDenied'));
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  useEffect(() => {
    if (!hasKey) return;
    let cancelled = false;
    loadGoogleMaps(env.googleMapsApiKey)
      .then(() => {
        if (cancelled || !containerRef.current) return;
        const map = new google.maps.Map(containerRef.current, {
          center: value ?? CAIRO,
          zoom: value ? 16 : 11,
          streetViewControl: false,
          mapTypeControl: false,
        });
        map.addListener('click', (e: google.maps.MapMouseEvent) => {
          if (e.latLng) onChangeRef.current({ lat: e.latLng.lat(), lng: e.latLng.lng() });
        });
        mapRef.current = map;
        setReady(true);
      })
      .catch(() => setFailed(true));
    return () => {
      cancelled = true;
    };
    // The map is created once; later value changes are handled by the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasKey]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    if (!value) {
      pinRef.current?.setMap(null);
      pinRef.current = null;
      return;
    }
    if (!pinRef.current) {
      const pin = new google.maps.Marker({ map, position: value, draggable: true });
      pin.addListener('dragend', () => {
        const pos = pin.getPosition();
        if (pos) onChangeRef.current({ lat: pos.lat(), lng: pos.lng() });
      });
      pinRef.current = pin;
    } else {
      pinRef.current.setPosition(value);
    }
    map.panTo(value);
  }, [ready, value?.lat, value?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    othersRef.current.forEach((m) => m.setMap(null));
    othersRef.current = others.map(
      (o) =>
        new google.maps.Marker({
          map,
          position: o,
          title: o.label,
          opacity: 0.6,
          icon: 'https://maps.google.com/mapfiles/ms/icons/blue-dot.png',
        }),
    );
  }, [ready, others]);

  const locateButton = (
    <div className="space-y-1">
      <button
        type="button"
        onClick={useMyLocation}
        disabled={locating}
        className="rounded-lg border border-brand-600 px-3 py-1.5 text-sm font-medium text-brand-700 hover:bg-brand-50 disabled:opacity-60"
      >
        {locating ? t('map.locating') : t('map.useMyLocation')}
      </button>
      {value && (
        <p className="text-xs text-green-700">
          {t('map.locationSet')}{' '}
          <a
            href={`https://www.google.com/maps?q=${value.lat},${value.lng}`}
            target="_blank"
            rel="noreferrer"
            className="underline"
          >
            {t('addresses.viewMap')}
          </a>
        </p>
      )}
      {locateError && <p className="text-xs text-red-600">{locateError}</p>}
    </div>
  );

  if (!hasKey) {
    return (
      <div className="space-y-2">
        {locateButton}
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{t('map.noKey')}</p>
      </div>
    );
  }
  if (failed) {
    return (
      <div className="space-y-2">
        {locateButton}
        <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{t('map.failed')}</p>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      {locateButton}
      <div
        ref={containerRef}
        role="application"
        aria-label={t('map.label')}
        className="h-72 w-full rounded-lg border border-slate-300 bg-slate-100"
      />
      <p className="text-xs text-slate-500">{t('map.hint')}</p>
    </div>
  );
}

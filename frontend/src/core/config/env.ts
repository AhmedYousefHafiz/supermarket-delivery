export const env = {
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL ?? '/api/v1',
  // Live by default; set VITE_USE_MOCKS=true to run the UI against bundled sample data.
  useMocks: import.meta.env.VITE_USE_MOCKS === 'true',
  // Browser key for the Google Maps JavaScript API (restrict it by HTTP referrer in Google Cloud).
  googleMapsApiKey: (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? '',
};

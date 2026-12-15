import { useRef, useState, useEffect } from 'react';
import { LocateFixed, MapPin } from 'lucide-react';
import { point, type Point } from '@underlocal/contracts/fynway';
import { useCopy } from './locale';
export const center = { lat: 50.25, lng: 28.65 };
export const prototype =
  import.meta.env.DEV && location.pathname === '/prototype';
function decimal(s: string) {
  return /^[-+]?(?:\d+([.,]\d+)?|[.,]\d+)$/.test(s.trim())
    ? Number(s.replace(',', '.'))
    : NaN;
}
export function PointPicker({
  value,
  choose,
  active,
}: {
  value: Point | null;
  choose: (p: Point) => void;
  active: boolean;
}) {
  const { t } = useCopy();
  const [lat, setLat] = useState(value?.lat.toString() ?? '');
  const [lng, setLng] = useState(value?.lng.toString() ?? '');
  const [status, set] = useState<
    'locating' | 'noGPS' | 'gpsTimeout' | 'gpsError' | 'wrongPoint' | null
  >(null);
  const version = useRef(0);
  useEffect(() => {
    return () => {
      version.current++;
    };
  }, [active]);
  function locate() {
    if (!navigator.geolocation) return set('gpsError');
    const id = ++version.current;
    set('locating');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (id === version.current)
          choose(point.parse({ lat: coords.latitude, lng: coords.longitude }));
      },
      (e) => {
        if (id === version.current)
          set(
            e.code === 1 ? 'noGPS' : e.code === 3 ? 'gpsTimeout' : 'gpsError',
          );
      },
      { timeout: 10000, maximumAge: 0 },
    );
  }
  function cancel() {
    version.current++;
    set(null);
  }
  return (
    <>
      <p>{t.privacy}</p>
      <button
        className="primary"
        disabled={status === 'locating'}
        onClick={locate}
      >
        <LocateFixed />
        {status === 'locating' ? t.locating : t.locate}
      </button>
      <form
        className="coordinates"
        onSubmit={(e) => {
          e.preventDefault();
          cancel();
          const result = point.safeParse({
            lat: decimal(lat),
            lng: decimal(lng),
          });
          if (result.success) choose(result.data);
          else set('wrongPoint');
        }}
      >
        <label>
          {t.lat}
          <input
            name="lat"
            inputMode="decimal"
            autoComplete="off"
            value={lat}
            onChange={(e) => {
              cancel();
              setLat(e.target.value);
            }}
          />
        </label>
        <label>
          {t.lng}
          <input
            name="lng"
            inputMode="decimal"
            autoComplete="off"
            value={lng}
            onChange={(e) => {
              cancel();
              setLng(e.target.value);
            }}
          />
        </label>
        <button className="secondary">
          <MapPin />
          {t.apply}
        </button>
      </form>
      {status && status !== 'locating' && (
        <p className="warn" role="alert">
          {t[status]}
        </p>
      )}
    </>
  );
}

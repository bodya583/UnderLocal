import { useEffect, useRef, useState } from 'react';
import { LocateFixed, LockKeyhole, Landmark } from 'lucide-react';
import { point, type Point } from '@underlocal/contracts/fynway';
import { multiCity, explicitCity } from '../city';
import { useCopy } from './locale';

type Status =
  'locating' | 'noGPS' | 'gpsTimeout' | 'gpsError' | 'gpsUnavailable' | null;
export function useLocationRequest(onEntry?: (p: Point) => void) {
  const [status, set] = useState<Status>(null);
  const version = useRef(0);
  function cancel() {
    version.current++;
    set(null);
  }
  function request(choose: (p: Point) => void) {
    const id = ++version.current;
    if (!window.isSecureContext || !navigator.geolocation) {
      set('gpsUnavailable');
      return;
    }
    set('locating');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (id !== version.current) return;
        const parsed = point.safeParse({
          lat: coords.latitude,
          lng: coords.longitude,
        });
        if (!parsed.success) {
          set('gpsError');
          return;
        }
        set(null);
        choose(parsed.data);
      },
      (e) => {
        if (id === version.current)
          set(
            e.code === 1 ? 'noGPS' : e.code === 3 ? 'gpsTimeout' : 'gpsError',
          );
      },
      { timeout: 10000, maximumAge: 60_000 },
    );
    return () => {
      if (version.current === id) cancel();
    };
  }
  useEffect(() => {
    if (!onEntry || explicitCity)
      return () => {
        version.current++;
      };
    // Defer to the end of mounting so StrictMode cannot prompt twice.
    const timer = setTimeout(() => request(onEntry), 0);
    return () => {
      clearTimeout(timer);
      version.current++;
    };
  }, []);
  return { request, cancel, status };
}

export function PointPicker({
  status,
  locate,
  cityCenter,
}: {
  status: Status;
  cityCenter: () => void;
  locate: () => void;
}) {
  const { t, lang } = useCopy();
  return (
    <>
      {window.isSecureContext && navigator.geolocation && (
        <button
          className="primary gps-request"
          disabled={status === 'locating'}
          onClick={locate}
        >
          <LocateFixed />
          {status === 'locating' ? t.locating : t.locate}
        </button>
      )}
      {(multiCity || (status && status !== 'locating')) && (
        <button className="secondary city-center" onClick={cityCenter}>
          <Landmark />
          {multiCity
            ? lang === 'uk'
              ? 'Шукати від центру міста'
              : 'Search from the city centre'
            : t.cityCenter}
        </button>
      )}
      {status && status !== 'locating' && (
        <p className="warn" role="alert">
          {t[status]}
        </p>
      )}
      <p className="location-privacy">
        <LockKeyhole aria-hidden="true" />
        {t.privacy}
      </p>
    </>
  );
}

import { ChefHat, Fuel } from 'lucide-react';
import {
  effectiveHours,
  freshness,
  kyivMinute,
  type PlaceDetail,
} from '@underlocal/contracts/fynway';
import { counterLabels } from './counterLabels';
import { useCopy } from './locale';
import './counterHours.css';

export function CounterHours({
  place,
  now,
}: {
  place: PlaceDetail;
  now: number;
}) {
  const { lang, t } = useCopy(),
    l = counterLabels[lang];
  const host = place.counter?.host;
  const current =
    host && freshness(host.checkedAt, now) === 'checked' ? host : undefined;
  const name = current?.name;
  const local =
    name &&
    (name.lang === lang ? name.original : (name.translation ?? name.original));
  const day = kyivMinute(now, place.zone)?.slice(0, 10);
  const hours =
    day &&
    effectiveHours(
      day,
      place.hours,
      place.calendar?.overrides ?? [],
      !!place.checks.hoursAt,
    );
  const times = place.temporaryClosed
    ? t.temporary
    : !hours || hours.state === 'unknown'
      ? t.hourShort
      : hours.intervals
          .map(
            (i) =>
              i.start +
              '–' +
              i.end +
              (i.endDayOffset ? ' (' + t.nextDay + ')' : ''),
          )
          .join(', ') || t.closed;
  return (
    <div className="counter-hours">
      <div className="counter-kitchen">
        <ChefHat aria-hidden="true" />
        <span>{l.today}</span>
        <b>{times}</b>
      </div>
      {current ? (
        <div className="counter-host">
          <Fuel aria-hidden="true" />
          <span>
            {l.station} · {local}
          </span>
          {current.nonstop && <span>{l.nonstop}</span>}
        </div>
      ) : (
        <small>{l.hours}</small>
      )}
    </div>
  );
}

import { localVenue } from '@underlocal/contracts/fynway';
import { Navigation, ArrowUpRight } from 'lucide-react';
import { recordActivity } from '../activity';
import { useCopy } from './locale';

export function RouteLink({
  id,
  name,
  url,
  mode,
  compact,
  showProvider,
}: {
  id: string;
  name: string;
  url: string;
  mode: 'demo' | 'live';
  compact?: boolean;
  showProvider?: boolean;
}) {
  const { t, lang } = useCopy();
  const label = compact ? t.routeLabel + ' · ' + name : t.routeLabel;
  return (
    <a
      className={compact ? 'reel-route' : 'secondary route-link'}
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      title={label}
      aria-label={label}
      aria-description={
        compact && mode === 'demo' && !localVenue(id) ? t.pinNote : undefined
      }
      onClick={(e) => {
        if (mode === 'demo' && e.isTrusted && !e.defaultPrevented)
          recordActivity(id, 'directions');
      }}
    >
      <Navigation aria-hidden="true" />
      {!compact && (
        <>
          {showProvider
            ? 'Google Maps'
            : lang === 'uk'
              ? 'Маршрут'
              : 'Directions'}
          <ArrowUpRight aria-hidden="true" />
        </>
      )}
    </a>
  );
}

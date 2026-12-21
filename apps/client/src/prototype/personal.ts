import { useEffect, useState } from 'react';
import type { Preferences } from '@underlocal/contracts/fynway';
import { guestRequest, session, useGuest } from './guest';
type FilterSet = Preferences['presets'][number]['filters'];

type Saved = { version: number; member: string; settings: Preferences };
const enabled = !!document.querySelector('meta[name="fynway-profile"]');
export function useQuickPreferences(home: boolean) {
  const { account } = useGuest();
  const member = enabled && home ? account?.member : undefined;
  const [value, set] = useState<Saved>();
  useEffect(() => {
    if (!member) return;
    let live = true;
    guestRequest<Saved>('preferences')
      .then((r) => {
        if (live) set(r);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [member]);
  if (!member || member !== value?.member) return;
  return value.settings.presets.find(
    (p) => p.name === value.settings.preferred,
  );
}

export function personalFilters(filters: FilterSet | undefined) {
  if (!filters) return {};
  const {
    include,
    exclude,
    amenities,
    dishRequirements,
    minRating,
    lateOpen,
    openAt,
    cityListings,
    itemPriceMaxMinor,
  } = filters;
  return {
    include,
    exclude,
    amenities,
    dishRequirements,
    minRating,
    lateOpen,
    openAt,
    cityListings,
    itemPriceMaxMinor,
  };
}

export async function remember(
  event: { query: string } | { place: string | null },
) {
  const user = session().account;
  if (!enabled || !user) return;
  try {
    const { settings, version, member } =
      await guestRequest<Saved>('preferences');
    if (
      member !== user.member ||
      !settings.history ||
      session().account?.member !== member
    )
      return;
    if ('query' in event) {
      const q = event.query.trim();
      if (!q || q.length > 80 || settings.searches?.[0] === q) return;
      settings.searches = [
        q,
        ...(settings.searches ?? []).filter((k) => k !== q),
      ].slice(0, 10);
    } else
      settings.reports = [
        { id: event.place, at: new Date().toISOString() },
        ...(settings.reports ?? []),
      ].slice(0, 20);
    const next = await guestRequest<Saved>(
      'preferences',
      { settings, version },
      user.csrf,
    );
    window.dispatchEvent(
      new CustomEvent('fynway:preferences', { detail: next }),
    );
  } catch {
    /* History is optional and never blocks search or a suggestion. */
  }
}

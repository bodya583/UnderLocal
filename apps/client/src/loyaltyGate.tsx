import { lazy, Suspense } from 'react';
import { pilotPlace, pilotPlaces } from '@underlocal/contracts/loyalty';
import type { Session } from './team/request';
import { useCopy } from './prototype/locale';
import { useGuest } from './prototype/guest';

export const hasLoyalty =
  import.meta.env.VITE_GUEST_ACCOUNTS !== '0' &&
  import.meta.env.VITE_FAVOURITES !== '0' &&
  !!document.querySelector('meta[name="fynway-loyalty"][content="1"]');
const Card = lazy(() => import('./Loyalty'));
type Outlet = { place: string; label: string };
export function GuestPass(props: Outlet) {
  return hasLoyalty && pilotPlace.safeParse(props.place).success ? (
    <Participant {...props} />
  ) : null;
}
function Participant({ place, label }: Outlet) {
  const { account } = useGuest();
  const { t } = useCopy();
  return (
    <Suspense fallback={<p role="status">{t.loading}</p>}>
      <Card
        key={place + (account?.member ?? '')}
        place={place}
        label={label}
        csrf={account?.csrf}
        owner={false}
      />
    </Suspense>
  );
}

export function PilotWallet() {
  if (!hasLoyalty) return null;
  // The two fixture names still identify a card if its public page disappears.
  return (
    <>
      {pilotPlaces.map((place, i) => (
        <Participant
          key={place}
          place={place}
          label={['Ранкова пошта', 'Ранок на Подолі'][i]}
        />
      ))}
    </>
  );
}
export function OperatorPass({
  place,
  label,
  session,
}: Outlet & { session: Session }) {
  const { t } = useCopy();
  if (!hasLoyalty || !pilotPlace.safeParse(place).success) return null;
  return (
    <Suspense fallback={<p role="status">{t.loading}</p>}>
      <Card
        key={place + session.user?.id}
        place={place}
        label={label}
        csrf={session.csrfToken}
        owner
      />
    </Suspense>
  );
}

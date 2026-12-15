import { demoVenues } from '@underlocal/contracts';
import { useParams } from 'react-router';

export function VenuePage() {
  const { slug } = useParams();
  const venue = demoVenues.find((item) => item.slug === slug);

  if (!venue) return <h1>Заклад не знайдено</h1>;

  return (
    <>
      <h1>{venue.name}</h1>
      <p>{venue.address}</p>
    </>
  );
}

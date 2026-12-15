import { demoVenues, type Venue } from '@underlocal/contracts';
import { Link } from 'react-router';
import {
  ArrowUpRight,
  MapPin,
  Coffee,
  Croissant,
  Utensils,
} from 'lucide-react';
export function CheckRange({ venue }: { venue: Venue }) {
  return (
    <span>
      {venue.checkMin !== null && venue.checkMax !== null
        ? venue.checkMin + '–' + venue.checkMax + ' грн'
        : 'Чек невідомий'}
    </span>
  );
}
export function CatalogPage() {
  return (
    <section>
      <p className="district-name">
        <MapPin />
        Київ · демонстраційні дані
      </p>
      <h1>
        Каталог <em>закладів</em>
      </h1>
      <ul className="venues">
        {demoVenues.map((venue, i) => {
          const Icon = [Coffee, Croissant, Utensils][i] ?? Utensils;
          return (
            <li key={venue.slug} style={{ animationDelay: i * 40 + 'ms' }}>
              <Link to={'/venues/' + venue.slug}>
                <Icon />
                <span>
                  <strong>{venue.name}</strong>
                  <small>{venue.address}</small>
                </span>
                <span>{venue.tags.join(' · ')}</span>
                <CheckRange venue={venue} />
                <ArrowUpRight />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

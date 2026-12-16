import coffee from './coffee.svg';
import pizza from './pizza.svg';
import lunch from './lunch.svg';
import dessert from './dessert.svg';

export function CategoryArt({ kind }: { kind: string }) {
  return (
    <span className={'food-art ' + kind} aria-hidden="true">
      <img
        draggable={false}
        alt=""
        src={
          kind === 'pizza'
            ? pizza
            : kind === 'coffee'
              ? coffee
              : kind === 'dessert'
                ? dessert
                : lunch
        }
      />
    </span>
  );
}

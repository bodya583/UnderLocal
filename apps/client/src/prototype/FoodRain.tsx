import {
  memo,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import './foodRain.css';

// Give each of four consecutive lanes its own row of the sprite.
// Offset the next use of that row so matching foods are further apart.
function position(lane: number, item: number, count: number) {
  const row = lane % 4;
  // Avoid identical neighbours where the last and first icons wrap.
  const wrap = item === count - 1 && item % 4 === 0 && item > 0;
  const column = (item + 2 * Math.floor(lane / 4) + (wrap ? 1 : 0)) % 4;
  return `${(column * 100) / 3}% ${(row * 100) / 3}%`;
}

// Parallel paths y = slope * x + intercept. Both ends are off screen,
// including on rotation. Stagger the icons along each path for a gapless loop.
function paths(width: number, height: number) {
  const slope = 0.8;
  const spacing = Math.min(200, (width <= 600 ? 133 : 114) + width * 0.055);
  const styles: CSSProperties[] = [];
  for (
    let lane = 0;
    lane * spacing < height + width * slope + spacing;
    lane++
  ) {
    const far = lane % 2 === 0;
    const b = lane * spacing - width * slope;
    const start = Math.max(-100, (-100 - b) / slope);
    const end = Math.min(width + 100, (height + 100 - b) / slope);
    const travel = end - start;
    const duration = travel / (far ? 9 : 16);
    const count = Math.max(1, Math.round(travel / (spacing * 1.16)));
    for (let j = 0; j < count; j++) {
      const seed = lane * 7 + j * 13;
      const size = Math.round(
        spacing * (far ? 0.39 : 0.62) * (0.9 + (seed % 5) * 0.05),
      );
      const phase = (j + ((lane * 0.618 + 0.23) % 1)) / count;
      styles.push({
        left: start - size / 2,
        top: start * slope + b - size / 2,
        width: size,
        opacity: far ? 0.17 : 0.26,
        backgroundPosition: position(lane, j, count),
        filter: width <= 600 ? undefined : far ? 'blur(1.3px)' : 'blur(.55px)',
        animationDuration: duration + 's',
        animationDelay: -duration * phase + 's',
        '--phase': phase,
        '--dx': travel + 'px',
        '--dy': travel * slope + 'px',
        '--angle': ((seed * 37) % 52) - 26 + 'deg',
        '--turn': (seed % 2 ? 1 : -1) * Math.min(120, duration * 2.4) + 'deg',
      } as CSSProperties);
    }
  }
  return styles;
}
export const FoodRain = memo(function FoodRain() {
  const root = useRef<HTMLDivElement>(null);
  const [icons, setIcons] = useState<CSSProperties[]>([]);
  useLayoutEffect(() => {
    const el = root.current!;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setIcons(paths(width, height));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={root} className="food-rain" aria-hidden="true">
      {icons.map((style, i) => (
        <i key={i} style={style} />
      ))}
    </div>
  );
});

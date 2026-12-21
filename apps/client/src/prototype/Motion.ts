import { useCallback, useLayoutEffect, useRef } from 'react';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const timing = { duration: 365, easing: 'cubic-bezier(.2,.8,.2,1)' };

// Measure the source before navigation. A temporary, inert shared image in
// the top layer can travel between the scrolling list and a modal sheet.
export function useHandoff(screen: string) {
  const pending = useRef<{
    from: DOMRect;
    target: string;
    image?: HTMLElement;
  } | null>(null);
  const take = useCallback((source: string, target: string) => {
    if (reduced()) return;
    const node = document.querySelector<HTMLElement>(source);
    const from = node?.getBoundingClientRect();
    if (!from?.width || !node) return;
    pending.current = {
      from,
      target,
      image: node.matches('.photo,.food-art')
        ? (node.cloneNode(true) as HTMLElement)
        : undefined,
    };
  }, []);
  useLayoutEffect(() => {
    const move = pending.current;
    pending.current = null;
    if (!move || reduced()) return;
    const { from, image } = move;
    const element =
      document.querySelector<HTMLElement>(move.target) ??
      document.querySelector<HTMLElement>('dialog[open] .panel-body .skeleton');
    if (!element) return;
    const dest = element.getBoundingClientRect();
    if (!dest.width) return;
    const dx = from.left + from.width / 2 - dest.left - dest.width / 2;
    const dy = from.top + from.height / 2 - dest.top - dest.height / 2;
    const size = from.width / dest.width;
    if (image && 'showPopover' in image) {
      image.popover = 'manual';
      image.inert = true;
      Object.assign(image.style, {
        position: 'fixed',
        inset: 'auto',
        top: from.top + 'px',
        left: from.left + 'px',
        width: from.width + 'px',
        height: from.height + 'px',
        padding: '0',
        margin: '0',
        pointerEvents: 'none',
        border: 'none',
        backgroundColor: 'transparent',
        maxWidth: 'none',
      });
      document.body.appendChild(image);
      image.showPopover();
      const flight = image.animate(
        [
          { transform: 'none', opacity: 1 },
          {
            transform:
              'translate(' + -dx + 'px,' + -dy + 'px) scale(' + 1 / size + ')',
            opacity: 0,
          },
        ],
        timing,
      );
      const remove = () => image.remove();
      flight.onfinish = remove;
      return () => {
        flight.cancel();
        remove();
      };
    }
    const animation = element.animate(
      [
        {
          transform:
            'translate(' +
            dx +
            'px,' +
            dy +
            'px) scale(' +
            Math.max(0.2, Math.min(size, 4)) +
            ')',
          opacity: 0.45,
        },
        { transform: 'none', opacity: 1 },
      ],
      timing,
    );
    return () => animation.cancel();
  }, [screen]);
  return take;
}

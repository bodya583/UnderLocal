import { useEffect, useLayoutEffect, useRef, useState } from 'react';

type Screen =
  | 'home'
  | 'results'
  | 'filters'
  | 'origin'
  | 'lab'
  | 'group'
  | 'preview'
  | 'detail'
  | 'menu';
type Frame = {
  screen: Screen;
  id?: string;
  focus?: HTMLElement;
  offset?: number;
  panelOffset?: number;
  action?: string;
};
const frameId = () => crypto.randomUUID();
export function useScreens() {
  const stack = useRef<Frame[]>([{ screen: 'home' }]);
  const session = useRef('');
  const [index, setIndex] = useState(0);
  const [, refresh] = useState(0);
  const current = stack.current[index];
  const restore = useRef(false);
  useEffect(() => {
    session.current = frameId();
    history.replaceState({ step: 0, flow: session.current }, '');
    const original = history.scrollRestoration;
    history.scrollRestoration = 'manual';
    function pop(e: PopStateEvent) {
      const step = e.state?.step;
      restore.current = true;
      setIndex(
        e.state?.flow === session.current && stack.current[step] ? step : 0,
      );
    }
    addEventListener('popstate', pop);
    return () => {
      removeEventListener('popstate', pop);
      history.scrollRestoration = original;
    };
  }, []);
  useLayoutEffect(() => {
    const dialog = document.querySelector('dialog');
    if (restore.current) {
      window.scrollTo(0, current.offset ?? 0);
      if (dialog) dialog.scrollTop = current.panelOffset ?? 0;
      const action = current.action
        ? document.querySelector<HTMLElement>(
            '[data-return="' + CSS.escape(current.action) + '"]',
          )
        : null;
      const target = current.focus?.isConnected ? current.focus : action;
      (
        target ??
        dialog?.querySelector('button') ??
        document.getElementById('screen-start')
      )?.focus({ preventScroll: true });
    } else if (!dialog) {
      window.scrollTo(0, 0);
      document.getElementById('screen-start')?.focus({ preventScroll: true });
    }
    restore.current = false;
  }, [current]);
  function open(screen: Screen, id?: string) {
    current.offset = scrollY;
    current.panelOffset = document.querySelector('dialog')?.scrollTop;
    if (document.activeElement instanceof HTMLElement) {
      current.focus = document.activeElement;
      current.action = current.focus.dataset.return;
    }
    const frame = { screen, id };
    if (
      (current.screen === 'preview' || current.screen === 'group') &&
      screen === 'preview'
    ) {
      stack.current[index] = frame;
      refresh((x) => x + 1);
      return;
    }
    stack.current.splice(index + 1, Infinity, frame);
    history.pushState({ step: index + 1, flow: session.current }, '');
    setIndex(index + 1);
  }
  return {
    current,
    open,
    back: () => history.back(),
    frames: stack.current.slice(0, index + 1),
  };
}

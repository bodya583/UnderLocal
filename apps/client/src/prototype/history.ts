import { useEffect, useLayoutEffect, useRef, useState } from 'react';

export type Screen =
  | 'saved'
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
const frameId = () => crypto.randomUUID?.() ?? String(Date.now());
import {
  parseRoute,
  serializeRoute,
  type Filters,
} from '@underlocal/contracts/fynway';

export const initial = parseRoute(
  location.pathname === '/explore' ? location.search : '',
);
import { favouritesEnabled, dismissNotice } from './favourites';
const entries: Frame[] = [{ screen: 'home' }];
if (favouritesEnabled && location.pathname === '/saved')
  entries.push({ screen: 'saved' });
if (location.pathname === '/explore') {
  entries.push({ screen: 'results' });
  if (initial.selected)
    entries.push({ screen: 'preview', id: initial.selected });
}
export function useScreens(filters: Filters, view: string, root = '/') {
  const stack = useRef<Frame[]>(entries);
  const session = useRef('');
  const base = useRef(entries.length - 1);
  const [index, setIndex] = useState(base.current);
  const [, refresh] = useState(0);
  const current = stack.current[index];
  const restore = useRef(false);
  const returning = useRef(false);
  function leave(steps: number) {
    if (returning.current || steps < 1) return;
    if (index - steps < base.current) {
      if (index > base.current) {
        location.replace(index === steps ? '/' : '/explore');
        return;
      }
      base.current = index - steps;
      restore.current = true;
      setIndex(base.current);
      return;
    }
    returning.current = true;
    history.go(-steps);
  }
  useEffect(() => {
    session.current = frameId();
    history.replaceState({ step: base.current, flow: session.current }, '');
    const original = history.scrollRestoration;
    history.scrollRestoration = 'manual';
    function pop(e: PopStateEvent) {
      const step = e.state?.step;
      returning.current = false;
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
    {
      const url =
        current.screen === 'saved'
          ? '/saved'
          : current.screen === 'menu' || current.screen === 'detail'
            ? '/places/' +
              current.id +
              (current.screen === 'menu' ? '/menu' : '')
            : stack.current[1]?.screen === 'results' && index > 0
              ? serializeRoute({
                  view: view === 'map' ? 'map' : 'list',
                  filters,
                  selected:
                    current.screen === 'preview' ? (current.id ?? null) : null,
                })
              : root;
      history.replaceState({ step: index, flow: session.current }, '', url);
    }
  }, [filters, index, view, current, root]);
  useLayoutEffect(() => {
    if (favouritesEnabled) dismissNotice();
  }, [current]);
  useLayoutEffect(() => {
    const dialog = document.querySelector('dialog[open]');
    if (restore.current) {
      window.scrollTo(0, current.offset ?? 0);
      const body = dialog?.querySelector('.panel-body');
      if (body) body.scrollTop = current.panelOffset ?? 0;
      const action = current.action
        ? document.querySelector<HTMLElement>(
            '[data-return="' + CSS.escape(current.action) + '"]',
          )
        : null;
      const target = current.focus?.isConnected ? current.focus : action;
      if (current.action && !target && dialog) {
        const expected = current.action;
        const observer = new MutationObserver(() => {
          const el = dialog.querySelector<HTMLElement>(
            '[data-return="' + CSS.escape(expected) + '"]',
          );
          if (el) {
            if (document.activeElement?.closest('.panel-bar'))
              el.focus({ preventScroll: true });
            observer.disconnect();
          }
        });
        observer.observe(dialog, { childList: true, subtree: true });
        setTimeout(() => observer.disconnect(), 3500);
      }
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
    if (stack.current[index] !== current || history.state?.step !== index)
      return;
    current.offset = scrollY;
    current.panelOffset = document.querySelector(
      'dialog[open] .panel-body',
    )?.scrollTop;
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
    back: () => leave(1),
    close: () =>
      leave(index - (stack.current[1]?.screen === 'results' ? 1 : 0)),
    home: () => leave(index),
    frames: stack.current.slice(0, index + 1),
  };
}

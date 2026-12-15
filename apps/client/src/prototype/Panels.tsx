import {
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type PointerEvent,
} from 'react';
import { ArrowLeft, X } from 'lucide-react';
import { SavedFeedback } from './Saved';
import { Switch, useCopy } from './locale';
type Props = {
  children: ReactNode;
  expand?: () => void;
  screen: string;
  title: string;
  back: () => void;
  close: () => void;
  nested: boolean;
  demo?: boolean;
};
export function Panel(props: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { t } = useCopy();
  const visible = props.screen !== 'results' && props.screen !== 'home';
  // Keep the outgoing content until the native dialog has finished sliding away.
  const [previous, retain] = useState<Props | null>(null);
  useLayoutEffect(() => {
    if (visible) retain(props);
  }, [props, visible]);
  useLayoutEffect(() => {
    if (visible) return;
    const timer = setTimeout(() => retain(null), 360);
    return () => clearTimeout(timer);
  }, [visible]);
  useLayoutEffect(() => {
    const el = dialog.current!;
    if (visible) {
      if (!el.open) el.showModal();
      else el.querySelector('button')?.focus({ preventScroll: true });
    } else el.close();
  }, [props.screen, visible]);
  const moved = useRef(false);
  const gesture = useRef<{ id: number; y: number; dy: number } | null>(null);
  const panel = visible ? props : previous;
  if (!panel && !visible) return <dialog ref={dialog} />;
  const { title, back, close, children, nested, screen } = panel ?? props;
  function end(e: PointerEvent, commit: boolean) {
    const drag = gesture.current;
    if (!drag || e.pointerId !== drag.id) return;
    gesture.current = null;
    const el = dialog.current!;
    el.removeAttribute('data-drag');
    el.style.removeProperty('transform');
    if (!commit) return;
    if (drag.dy > 68) back();
    else if (drag.dy < -42) props.expand?.();
  }
  return (
    <dialog
      className={
        screen === 'preview' || screen === 'group' ? 'bottom-sheet' : ''
      }
      ref={dialog}
      aria-label={title}
      inert={!visible}
      onCancel={(e) => {
        e.preventDefault();
        back();
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div className="panel">
        <header className="panel-bar">
          {screen === 'preview' && (
            <button
              className="grip"
              aria-label={t.swipe}
              onPointerDown={(e) => {
                if (e.button !== 0 || !e.isPrimary) return;
                moved.current = false;
                gesture.current = { id: e.pointerId, y: e.clientY, dy: 0 };
                e.currentTarget.setPointerCapture(e.pointerId);
                dialog.current!.dataset.drag = 'true';
              }}
              onPointerMove={(e) => {
                const drag = gesture.current;
                if (!drag || e.pointerId !== drag.id) return;
                drag.dy = e.clientY - drag.y;
                if (Math.abs(drag.dy) > 4) moved.current = true;
                dialog.current!.style.transform =
                  'translateY(' + Math.max(-56, drag.dy) + 'px)';
              }}
              onPointerUp={(e) => end(e, true)}
              onLostPointerCapture={(e) => end(e, false)}
              onPointerCancel={(e) => end(e, false)}
              onClick={(e) => {
                if (!moved.current || e.detail === 0) props.expand?.();
                moved.current = false;
              }}
            >
              <span />
            </button>
          )}
          {nested && (
            <button aria-label={t.back} className="icon" onClick={back}>
              <ArrowLeft />
            </button>
          )}
          <h2>{title}</h2>
          <button
            className="icon"
            aria-label={t.close}
            title={t.close}
            onClick={close}
          >
            <X />
          </button>
        </header>
        <div className={'panel-body ' + screen} key={screen}>
          {children}
          <footer>
            <span>{props.demo ? t.lab : 'Fynway'}</span>
            <Switch />
          </footer>
        </div>
        {visible && <SavedFeedback />}
      </div>
    </dialog>
  );
}

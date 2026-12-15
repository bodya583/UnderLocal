import {
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type PointerEvent,
} from 'react';
import {
  ArrowLeft,
  X,
  BookOpen,
  MapPin,
  ReceiptText,
  Clock3,
  ChevronRight,
  Navigation,
  TriangleAlert,
  BookOpenText,
  Utensils,
  CalendarCheck,
} from 'lucide-react';
import { freshness, type PlaceSummary } from '@underlocal/contracts/fynway';
import { Photo, CopyAddress } from './art';
import { Switch, useCopy } from './locale';
import { Bill, Status, Title } from './Results';
import { demo, story } from './guide';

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
      </div>
    </dialog>
  );
}

export function Place({
  p,
  long,
  full,
  details,
  menu,
}: {
  p: PlaceSummary;
  long: boolean;
  full: boolean;
  details: () => void;
  menu: () => void;
}) {
  const { t, length, date, lang } = useCopy();
  const response = demo.place(p.id);
  if ('error' in response) return <p role="alert">{t.failed}</p>;
  const record = response.data;
  const s = story(p);
  return (
    <>
      <Photo tile={full ? 5 : s.tile} />
      <div className="place-heading">
        <div>
          <span>{lang === 'uk' ? s.genre : s.en}</span>
          <Status p={p} />
        </div>
        <h3>
          <Title p={p} long={long} />
        </h3>
      </div>
      <div className="facts">
        <div>
          <MapPin />
          <div>
            {s.address}
            {p.distanceMeters !== null && (
              <small>
                <Navigation />
                {length(p.distanceMeters)} {t.distance}
              </small>
            )}
          </div>
          <CopyAddress address={s.address} />
        </div>
        <div>
          <ReceiptText />
          <div>
            {t.bill}
            {full && <small>{t.per}</small>}
            {full && record.checks.billAt && (
              <small>
                {t.checked} {date(record.checks.billAt)}
              </small>
            )}
          </div>
          <Bill p={p} />
        </div>
        {full && (
          <div>
            <Clock3 />
            <div>
              {record.checks.hoursAt
                ? t.hours + ' (' + t.zone + ')'
                : t.noHours}
              {record.checks.hoursAt && (
                <small>
                  {t.checked} {date(record.checks.hoursAt)}
                </small>
              )}
            </div>
          </div>
        )}
        {full && (
          <div>
            <Utensils />
            <div>
              {demo.categories
                .filter((c) => record.categoryKeys.includes(c.key))
                .map((c) => c.label[lang])
                .join(' · ')}
            </div>
          </div>
        )}
      </div>
      <div className="actions">
        {!full && (
          <button className="secondary" data-return="details" onClick={details}>
            {t.details}
            <ChevronRight />
          </button>
        )}
        <button className="primary" data-return="menu" onClick={menu}>
          <BookOpen />
          {full ? t.openMenu : t.menu}
        </button>
      </div>
    </>
  );
}

export function MenuView({ p }: { p: PlaceSummary }) {
  const { t, date, price, lang } = useCopy();
  const response = demo.menu(p.id);
  if ('error' in response) return <p role="alert">{t.failed}</p>;
  const m = response.data,
    s = story(p);
  return (
    <>
      <Photo tile={s.tile} />
      <h3>{s.title}</h3>
      {m.kind === 'none' ? (
        <div className="message">
          <BookOpenText />
          <h3>{t.noMenu}</h3>
          <p>{t.noMenuHelp}</p>
        </div>
      ) : (
        <>
          <p className="checked">
            <CalendarCheck />
            {m.verifiedAt ? t.checked + ' ' + date(m.verifiedAt) : t.unverified}
          </p>
          {freshness(m.verifiedAt, demo.now()) === 'stale' && (
            <p className="warn" role="status">
              <TriangleAlert />
              {t.stale}
            </p>
          )}
          {m.photo && (
            <figure>
              <figcaption>{t.image}</figcaption>
              <div
                className="paper-menu"
                role="img"
                aria-label={m.photo.alt.original}
                lang="uk"
              >
                <BookOpen />
                <b>Друга хвиля</b>
                <span>Тестове меню F6</span>
                <small>Демонстраційний зразок</small>
              </div>
            </figure>
          )}
          {m.sections.map((section) => (
            <section key={section.id} lang="uk">
              <h4>{s.section || section.title.original}</h4>
              {section.items.map((i) => (
                <div className="item" key={i.id}>
                  <span>{s.item || i.name.original}</span>
                  <strong lang={lang}>
                    {i.priceMinor === null ? t.noPrice : price(i.priceMinor)}
                  </strong>
                </div>
              ))}
            </section>
          ))}
          {lang === 'en' && <small>{t.original}</small>}
        </>
      )}
    </>
  );
}

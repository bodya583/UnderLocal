import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { publicDemo } from '@underlocal/contracts/demo';
import { freshness, type PlaceSummary } from '@underlocal/contracts/fynway';
import { Icon, Food } from './art';
import { Facts, PlaceName } from './Results';
import { LocalText, Switch, useCopy } from './locale';

export const demo = publicDemo();
export function Panel({
  children,
  title,
  back,
  compact = false,
}: {
  children: ReactNode;
  title: string;
  back: () => void;
  compact?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { t } = useCopy();
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        back();
      }}
      onClick={(e) => {
        if (e.target === ref.current) back();
      }}
    >
      <div className="panel">
        <div className="bar">
          <button className="icon" aria-label={t.back} onClick={back}>
            <Icon name="left" />
          </button>
          <Switch />
        </div>
        <small>{t.demo}</small>
        {!compact && <h2>{title}</h2>}
        {children}
      </div>
    </dialog>
  );
}

export function Preview({
  place: p,
  long,
  details,
  menu,
  category,
}: {
  category: string | null;
  place: PlaceSummary;
  long: boolean;
  details: () => void;
  menu: () => void;
}) {
  const { t } = useCopy();
  return (
    <>
      <div className="intro">
        <Food kind={category ?? p.categoryKeys[0]} />
        <div>
          <h2>
            <PlaceName place={p} long={long} />
          </h2>
          <p>
            <LocalText value={p.address} />
          </p>
        </div>
      </div>
      <Facts place={p} />
      <div className="actions">
        <button className="secondary" data-return="details" onClick={details}>
          {t.details}
        </button>
        <button className="primary" data-return="menu" onClick={menu}>
          <Icon name="menu" />
          {t.menu}
        </button>
      </div>
    </>
  );
}
export function Detail({ id, menu }: { id: string; menu: () => void }) {
  const { t, date, price, lang } = useCopy();
  const response = demo.place(id);
  if ('error' in response) return <p>{t.none}</p>;
  const p = response.data;
  return (
    <div className="detail">
      <p>
        {demo.categories
          .filter((c) => p.categoryKeys.includes(c.key))
          .map((c) => c.label[lang])
          .join(' · ')}
      </p>
      {p.temporaryClosed && <b className="warn">{t.temporary}</b>}
      <h3>{t.bill}</h3>
      <strong>
        {p.averageBillMinor === null
          ? t.unknownBill
          : price(p.averageBillMinor)}
      </strong>
      <p>{t.per}</p>
      {p.checks.billAt && (
        <small>
          {t.checked} {date(p.checks.billAt)}
        </small>
      )}
      <h3>
        <LocalText value={p.address} />
      </h3>
      <p>{p.checks.hoursAt ? t.hours + ' (' + t.zone + ')' : t.noHours}</p>
      {p.checks.hoursAt && (
        <small>
          {t.checked} {date(p.checks.hoursAt)}
        </small>
      )}
      <button className="primary" data-return="menu" onClick={menu}>
        <Icon name="menu" />
        {t.menu}
        <Icon name="right" />
      </button>
    </div>
  );
}

export function MenuView({ id }: { id: string }) {
  const { t, date, price, lang } = useCopy();
  const response = demo.menu(id);
  if ('error' in response) return <p>{t.none}</p>;
  const m = response.data;
  if (m.kind === 'none') return <p className="notice">{t.noMenu}</p>;
  return (
    <div className="detail">
      <p>
        {m.verifiedAt ? t.checked + ' ' + date(m.verifiedAt) : t.unverified}
      </p>
      {freshness(m.verifiedAt, demo.now()) === 'stale' && (
        <div className="warn" role="status">
          {t.stale}
        </div>
      )}
      {m.photo && (
        <>
          <h3>{t.image}</h3>
          <svg
            role="img"
            aria-label={m.photo.alt.original}
            viewBox="0 0 300 180"
          >
            <rect width="300" height="180" rx="12" fill="#ffebd7" />
            <g fill="#172539" fontWeight="800" textAnchor="middle" lang="uk">
              <text x="150" y="82" fontSize="24">
                Тестове меню F6
              </text>
              <text x="150" y="112">
                Демонстраційний зразок
              </text>
            </g>
          </svg>
        </>
      )}
      {m.sections.map((s) => (
        <section key={s.id}>
          <h3>
            <LocalText value={s.title} />
          </h3>
          {s.items.map((i) => (
            <div className="bar item" key={i.id}>
              <LocalText value={i.name} />
              <strong>
                {i.priceMinor === null ? t.noPrice : price(i.priceMinor)}
              </strong>
            </div>
          ))}
        </section>
      ))}
      {lang === 'en' && <small>{t.original}</small>}
    </div>
  );
}

export function Reveal({ done }: { done: () => void }) {
  useEffect(() => {
    const timer = setTimeout(done, 480);
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    media.addEventListener('change', done);
    window.addEventListener('resize', done);
    window.addEventListener('pointerdown', done);
    window.addEventListener('keydown', done);
    return () => {
      clearTimeout(timer);
      media.removeEventListener('change', done);
      window.removeEventListener('resize', done);
      window.removeEventListener('pointerdown', done);
      window.removeEventListener('keydown', done);
    };
  }, [done]);
  const seam = 'M500 -10C350 250 660 620 500 1010';
  return (
    <div className="reveal" aria-hidden="true" onAnimationEnd={done}>
      {['left', 'right'].map((side, i) => (
        <svg
          className={side}
          key={side}
          viewBox="0 0 1000 1000"
          preserveAspectRatio="none"
        >
          <path
            d={seam + (i ? 'H1010V-10Z' : 'H-10V-10Z')}
            fill="white"
            stroke="#2346dd"
            strokeWidth="22"
          />
        </svg>
      ))}
    </div>
  );
}

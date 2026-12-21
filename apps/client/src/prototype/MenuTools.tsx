import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUpRight,
  Bike,
  Check,
  Copy,
  Download,
  Printer,
  QrCode,
  ShoppingBag,
} from 'lucide-react';
import { placeResponse, type MenuAccess } from '@underlocal/contracts/fynway';
import { read } from './catalogue';
import { useCopy } from './locale';
import './menuTools.css';

const labels = {
  uk: {
    qr: 'QR-код меню',
    order: 'Замовити',
    pickup: 'Самовивіз',
    delivery: 'Доставка',
    copy: 'Копіювати посилання',
    copied: 'Скопійовано',
    manual: 'Виділіть і скопіюйте адресу вручну.',
    save: 'Зберегти SVG',
    print: 'Друкувати',
    missing: 'Не вдалося відкрити QR-код. Скористайтеся посиланням.',
    unavailable: 'Онлайн-замовлення недоступне',
    changed: 'Меню змінилося або недоступне. Відкрийте його ще раз.',
    external: 'Замовлення оформлюється на сайті сервісу в новій вкладці.',
    sample: 'Тестова адреса для локальної перевірки',
  },
  en: {
    qr: 'Menu QR code',
    order: 'Order',
    pickup: 'Pickup',
    delivery: 'Delivery',
    copy: 'Copy link',
    copied: 'Copied',
    manual: 'Select and copy the address manually.',
    save: 'Save SVG',
    print: 'Print',
    missing: 'Could not display the QR code. Use the link instead.',
    unavailable: 'Online ordering unavailable',
    changed: 'The menu has changed or is unavailable. Open it again.',
    external: 'Order on the provider’s website in a new tab.',
    sample: 'Test address for local verification',
  },
};

function QrPanel({ id, name, url }: { id: string; name: string; url: string }) {
  const { lang } = useCopy(),
    l = labels[lang];
  const [copy, setCopy] = useState<'copy' | 'copied' | 'manual'>('copy');
  const [image, setImage] = useState<'loading' | 'ready' | 'error'>('loading');
  const src = '/api/places/' + id + '/menu-qr.svg?lang=' + lang;
  const poster = (
    <img
      src={src + '#code'}
      alt={l.qr + ' · ' + name}
      onLoad={() => setImage('ready')}
      onError={() => setImage('error')}
    />
  );
  return (
    <div className="qr-panel">
      {image !== 'error' ? poster : <p role="status">{l.missing}</p>}
      <div className="qr-address">
        <a href={url} dir="ltr">
          {url}
        </a>
        <button
          type="button"
          aria-label={copy === 'copied' ? l.copied : l.copy}
          title={l.copy}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              setCopy('copied');
            } catch {
              setCopy('manual');
            }
          }}
        >
          {copy === 'copied' ? <Check /> : <Copy />}
        </button>
      </div>
      {copy !== 'copy' && <small role="status">{l[copy]}</small>}
      {image === 'ready' && (
        <>
          <div className="qr-output">
            <a href={src} download={'fynway-' + id + '.svg'}>
              <Download />
              {l.save}
            </a>
            <button type="button" onClick={() => window.print()}>
              <Printer />
              {l.print}
            </button>
          </div>
          {createPortal(
            <div aria-hidden="true" className="print-menu-qr">
              <img src={src} alt="" />
            </div>,
            document.body,
          )}
        </>
      )}
    </div>
  );
}

type Tool = 'qr' | 'order';
export function MenuTools({
  id,
  revision,
  name,
  access,
}: {
  id: string;
  revision: string;
  name: string;
  access: MenuAccess;
}) {
  const { lang, t } = useCopy(),
    l = labels[lang];
  const [tool, open] = useState<Tool>();
  const [current, show] = useState<MenuAccess | null>();
  const anchor = useRef<HTMLButtonElement | null>(null);
  const panel = useId();
  useEffect(() => {
    if (!tool) return;
    let controller: AbortController;
    function refresh() {
      if (document.hidden) return;
      controller?.abort();
      show(undefined);
      controller = new AbortController();
      const { signal } = controller;
      read('places/' + id, placeResponse, signal)
        .then(({ data }) => {
          if (!signal.aborted)
            show(
              data.id === id && data.revisionId === revision
                ? (data.menuAccess ?? null)
                : null,
            );
        })
        .catch(() => {
          if (!signal.aborted) show(null);
        });
    }
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => {
      controller?.abort();
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [tool, id, revision]);
  function button(which: Tool) {
    const Icon = which === 'qr' ? QrCode : ShoppingBag;
    return (
      <button
        type="button"
        aria-expanded={tool === which}
        aria-controls={panel}
        onClick={(e) => {
          anchor.current = e.currentTarget;
          show(undefined);
          open(tool === which ? undefined : which);
        }}
      >
        <Icon />
        {l[which]}
      </button>
    );
  }
  return (
    <div
      className="menu-tools"
      onKeyDown={(e) => {
        if (tool && e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          open(undefined);
          anchor.current?.focus();
        }
      }}
    >
      <div className="menu-triggers">
        {button('qr')}
        {access.orders.length ? (
          button('order')
        ) : (
          <small>{l.unavailable}</small>
        )}
      </div>
      <div id={panel} className="menu-tool-body" hidden={!tool}>
        {tool &&
          (current === undefined ? (
            <p role="status">{t.loading}</p>
          ) : !current ? (
            <p role="status">{l.changed}</p>
          ) : (
            <>
              {new URL(current.url).hostname.endsWith('.test') && (
                <small className="sample-link">{l.sample}</small>
              )}
              {tool === 'qr' ? (
                <QrPanel key={lang} id={id} name={name} url={current.url} />
              ) : current.orders.length ? (
                <div className="order-routes">
                  {current.orders.map(({ action, url, provider }) => {
                    const Icon = action === 'pickup' ? ShoppingBag : Bike;
                    return (
                      <a
                        key={action}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        referrerPolicy="no-referrer"
                      >
                        <Icon />
                        <span>
                          <strong>
                            {l[action]} · {provider}
                          </strong>
                          <small dir="ltr">{new URL(url).hostname}</small>
                        </span>
                        <ArrowUpRight />
                      </a>
                    );
                  })}
                  <small>{l.external}</small>
                </div>
              ) : (
                <p role="status">{l.unavailable}</p>
              )}
            </>
          ))}
      </div>
    </div>
  );
}

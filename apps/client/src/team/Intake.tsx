import { useState } from 'react';
import { ArrowUpRight, ChevronDown, MapPin, Plus } from 'lucide-react';
import type { IntakeRow } from '@underlocal/contracts/editor';
import { useCopy } from '../prototype/locale';
import { request, type Session } from './request';
import { useWords } from './fields';

export function Intake({
  session,
  execute,
  busy,
}: {
  session: Session;
  execute: (run: () => Promise<void>, write?: boolean) => Promise<void>;
  busy: boolean;
}) {
  const [rows, setRows] = useState<IntakeRow[]>();
  const [open, setOpen] = useState(false);
  const { lang, t } = useCopy(),
    w = useWords();
  const toggle = () => {
    if (open) {
      setOpen(false);
      return;
    }
    void execute(async () => {
      const result = await request<IntakeRow[]>('intake');
      setRows(result.data);
      setOpen(true);
    });
  };
  function prepare(id: string) {
    void execute(async () => {
      const result = await request<{ id: string }>('intake', session, { id });
      location.assign('/team/places/' + result.data.id);
    }, true);
  }
  return (
    <section className="intake">
      <button
        className="intake-toggle"
        aria-expanded={open}
        aria-controls="city-intake"
        onClick={toggle}
        disabled={busy}
      >
        <MapPin aria-hidden="true" />
        {busy && !open && !rows
          ? t.loading
          : w('Житомир · заклади для перевірки', 'Zhytomyr · places to review')}
        <ChevronDown aria-hidden="true" />
      </button>
      <div id="city-intake" hidden={!open}>
        <p>
          {w(
            'Звірте адресу, вхід і години роботи. Чернетку бачить лише команда. Після перевірки додайте джерела в редакторі.',
            'Check the address, entrance and hours. Only the team sees drafts. Record your sources in the editor after verification.',
          )}
        </p>
        <ul>
          {rows?.map((row) => (
            <li key={row.id}>
              <div>
                <h2>{row.name}</h2>
                <p>{row.address}</p>
                <small>
                  {row.hasPoint
                    ? w(
                        'Координати для звірки',
                        'Check the supplied coordinates',
                      )
                    : w('Потрібні координати', 'Coordinates needed')}
                </small>
                <p>{row.note[lang]}</p>
                <a href={row.website} target="_blank" rel="noreferrer">
                  {w('Сайт закладу', 'Venue website')}
                  <ArrowUpRight aria-hidden="true" />
                </a>
                {row.map && (
                  <a href={row.map} target="_blank" rel="noreferrer">
                    {w('Карта мережі', 'Branch map')}
                    <ArrowUpRight aria-hidden="true" />
                  </a>
                )}
              </div>
              {row.existingId ? (
                <a
                  className="secondary"
                  href={'/team/places/' + row.existingId}
                >
                  {w('Відкрити запис', 'Open record')}
                </a>
              ) : (
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => prepare(row.id)}
                >
                  <Plus aria-hidden="true" />
                  {w('Створити чернетку', 'Create draft')}
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

import { useState, useEffect, useRef } from 'react';
import { UsersRound, RefreshCw, X, Check, Link2 } from 'lucide-react';
import {
  type SharedAction,
  type SharedGroup,
} from '@underlocal/contracts/fynway';
import { guestRequest, guestView, useGuest, session } from './guest';
import { useCopy } from './locale';
import { inviteCode } from './history';
type Response = { member: string; groups: SharedGroup[]; invitation?: string };
let pending = inviteCode;
type Props = { place?: string; inbox?: boolean };
export function Shared(props: Props) {
  const { account } = useGuest();
  return <GroupPanel {...props} key={account?.member} />;
}
function GroupPanel({ place, inbox = false }: Props) {
  const { account } = useGuest();
  const { lang } = useCopy(),
    w = (uk: string, en: string) => (lang === 'uk' ? uk : en);
  const [groups, show] = useState<SharedGroup[]>([]);
  const [open, expand] = useState(false),
    [busy, lock] = useState(false),
    [error, fail] = useState('');
  const [link, setLink] = useState<{ id: string; url: string }>(),
    [copied, copy] = useState(false);
  const [invited, offer] = useState(!!pending);
  const [confirm, ask] = useState('');
  const request = useRef(0),
    inFlight = useRef(false);
  async function load(a?: SharedAction) {
    if (!account || inFlight.current) return false;
    inFlight.current = true;
    const serial = ++request.current;
    lock(true);
    fail('');
    try {
      const result = await guestRequest<Response>(
        'collections',
        a,
        account.csrf,
      );
      if (
        request.current !== serial ||
        session().account?.member !== result.member
      )
        return false;
      show(result.groups);
      ask('');
      if (a?.action === 'invite' && result.invitation) {
        copy(false);
        setLink({
          id: a.id,
          url: new URL(
            '/saved#join=' + result.invitation,
            document.querySelector<HTMLMetaElement>('meta[name=fynway-share]')
              ?.content || location.origin,
          ).href,
        });
      }
      if (a?.action === 'private' || a?.action === 'delete') setLink(undefined);
      if (a?.action === 'join') {
        pending = '';
        offer(false);
        expand(true);
      }
      return true;
    } catch (e) {
      if (serial === request.current)
        fail(
          (e as Error).message === 'NOT_FOUND'
            ? w(
                'Посилання застаріло або доступ закрито.',
                'Invitation expired or access revoked.',
              )
            : (e as Error).message === 'COLLECTION_LIMIT'
              ? w(
                  'Досягнуто ліміту добірок, місць або учасників.',
                  'Collection, venue or member limit reached.',
                )
              : w(
                  'Не вдалося оновити. Спробуйте ще раз.',
                  'Could not update. Try again.',
                ),
        );
      return false;
    } finally {
      inFlight.current = false;
      if (serial === request.current) lock(false);
    }
  }
  useEffect(() => {
    if (!open || !account) return;
    void load();
    const refresh = () => {
      if (!document.hidden) void load();
    };
    window.addEventListener('focus', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
    };
  }, [open, account?.member]);
  if (!document.querySelector('meta[name=fynway-profile]')) return null;
  if (inbox && !invited && !open) return null;
  if (!account && !inbox) return null;
  return (
    <section className="profile-tools shared">
      {inbox && invited && (
        <div className="join-box">
          <b>{w('Запрошення до спільної добірки', 'Collection invitation')}</b>
          <small>
            {w(
              'Учасники можуть змінювати список закладів. Особисте обране залишається приватним.',
              'Members can edit the list. Your favourites remain private.',
            )}
          </small>
          <button
            disabled={busy}
            className="primary"
            onClick={() =>
              account
                ? load({ action: 'join', token: pending })
                : guestView('login')
            }
          >
            {account
              ? w('Приєднатися', 'Join')
              : w('Увійти для участі', 'Sign in to join')}
          </button>
          <button
            disabled={busy}
            onClick={() => {
              pending = '';
              offer(false);
            }}
          >
            {w('Відхилити', 'Decline')}
          </button>
        </div>
      )}
      {error && <small role="alert">{error}</small>}
      {account && (!inbox || !invited) && (
        <details open={open} onToggle={(e) => expand(e.currentTarget.open)}>
          <summary>
            <UsersRound />
            {w('Спільні добірки', 'Shared collections')}
          </summary>
          <div className="pf-line">
            <span>
              {w(
                'До 12 учасників. Зміни бачать усі в добірці.',
                'Up to 12 members. Changes are visible to all members.',
              )}
            </span>
            <button
              disabled={busy}
              aria-label={w('Оновити', 'Refresh')}
              onClick={() => load()}
            >
              <RefreshCw />
            </button>
          </div>
          {busy && <small role="status">{w('Оновлюємо…', 'Updating…')}</small>}
          {groups.map((g) => {
            const has = place && g.venues.some((v) => v.id === place);
            if (place)
              return (
                <button
                  className="shared-add"
                  key={g.id}
                  disabled={busy}
                  aria-pressed={!!has}
                  onClick={() =>
                    load({ action: has ? 'remove' : 'add', id: g.id, place })
                  }
                >
                  {g.name} {has ? <Check /> : '+'}
                </button>
              );
            return (
              <details key={g.id}>
                <summary>
                  {g.name} · {g.venues.length}
                </summary>
                <small>
                  {w('Учасників', 'Members')} · {g.members}{' '}
                  {g.owner ? w('· Ви власник', '· You own this list') : ''}
                </small>
                {!g.venues.length && (
                  <small>
                    {w(
                      'Відкрийте заклад і натисніть «Спільні добірки».',
                      'Open a venue and choose Shared collections.',
                    )}
                  </small>
                )}
                {g.venues.map((v) => (
                  <div className="pf-line" key={v.id}>
                    <a href={'/places/' + v.id}>{v.name}</a>
                    <button
                      disabled={busy}
                      aria-label={w('Прибрати ', 'Remove ') + v.name}
                      onClick={() =>
                        load({ action: 'remove', id: g.id, place: v.id })
                      }
                    >
                      <X />
                    </button>
                  </div>
                ))}
                {g.owner && (
                  <>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const name = String(
                          new FormData(e.currentTarget).get('name'),
                        ).trim();
                        if (name)
                          void load({ action: 'rename', id: g.id, name });
                      }}
                    >
                      <input
                        required
                        maxLength={42}
                        name="name"
                        key={g.name}
                        defaultValue={g.name}
                        aria-label={w('Назва', 'Name')}
                      />
                      <button disabled={busy}>{w('Змінити', 'Rename')}</button>
                    </form>
                    <small>
                      {w(
                        'Нове посилання замінить попереднє. Усі, хто його має, можуть приєднатися впродовж 7 днів.',
                        'Anyone with the link can join for 7 days. New links replace old ones.',
                      )}
                    </small>
                    <button
                      className="secondary"
                      disabled={busy}
                      onClick={() => load({ action: 'invite', id: g.id })}
                    >
                      <Link2 />
                      {w('Створити запрошення', 'Create invitation')}
                    </button>
                    {link?.id === g.id && (
                      <>
                        <input
                          aria-label={w('Запрошення', 'Invitation')}
                          readOnly
                          onFocus={(e) => e.target.select()}
                          value={link.url}
                        />
                        <button
                          disabled={busy}
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(link.url);
                              copy(true);
                            } catch {
                              fail(
                                w(
                                  'Скопіюйте посилання з поля вище.',
                                  'Copy the link above.',
                                ),
                              );
                            }
                          }}
                        >
                          {copied
                            ? w('Скопійовано', 'Copied')
                            : w('Копіювати посилання', 'Copy link')}
                        </button>
                      </>
                    )}
                  </>
                )}
                {(g.owner
                  ? (['private', 'delete'] as const)
                  : (['leave'] as const)
                ).map((action) => {
                  const key = g.id + action;
                  return (
                    <div className="pf-line" key={action}>
                      <button
                        disabled={busy}
                        onClick={() =>
                          confirm === key
                            ? load({ action, id: g.id })
                            : ask(key)
                        }
                      >
                        {confirm === key
                          ? w('Підтвердити', 'Confirm')
                          : action === 'private'
                            ? w('Відкликати всі доступи', 'Revoke all access')
                            : action === 'delete'
                              ? w('Видалити для всіх', 'Delete for everyone')
                              : w('Вийти з добірки', 'Leave list')}
                      </button>
                      {confirm === key && (
                        <button onClick={() => ask('')}>
                          {w('Скасувати', 'Cancel')}
                        </button>
                      )}
                    </div>
                  );
                })}
              </details>
            );
          })}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const name = String(new FormData(form).get('name')).trim();
              if (
                name &&
                (await load({
                  action: 'create',
                  name,
                  ids: place ? [place] : [],
                }))
              )
                form.reset();
            }}
          >
            <input
              required
              maxLength={42}
              name="name"
              placeholder={w('Нова спільна добірка', 'New shared collection')}
              aria-label={w('Назва добірки', 'Collection name')}
            />
            <button className="secondary" disabled={busy}>
              {w('Створити', 'Create')}
            </button>
          </form>
        </details>
      )}
    </section>
  );
}

import { useState } from 'react';
import { RefreshCw, ChevronDown } from 'lucide-react';
import { kyivMinute } from '@underlocal/contracts/fynway';
import {
  campaignDesk,
  creatives,
  disclosure,
  type CampaignCommand,
  type CampaignDesk,
  type Slot,
} from '@underlocal/contracts/promotion';
import { adCopy } from '../promotion';
import { useWords } from './fields';
import { request, type Session, type Issue } from './request';

function Preview({
  creative,
  name,
}: {
  creative: Slot['creative'];
  name: string;
}) {
  return (
    <div className="campaign-preview">
      {(['uk', 'en'] as const).map((lang) => {
        const c = adCopy[lang];
        return (
          <div key={lang} lang={lang}>
            <div className="paid-caption">
              <span>{c.label}</span>
              {c.sample}
            </div>
            <strong>
              {name} · {c[creative]}
            </strong>
            <p>{c.why}</p>
          </div>
        );
      })}
    </div>
  );
}

export function PromotionEditor({
  place,
  session,
}: {
  place: string;
  session: Session;
}) {
  const w = useWords();
  const date = new Intl.DateTimeFormat(w('uk-UA', 'en-GB'), {
    timeZone: 'Europe/Kyiv',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const [desk, setDesk] = useState<CampaignDesk>();
  const [busy, wait] = useState(false);
  const [error, fail] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [creative, choose] = useState<Slot['creative']>('profile-v1');
  const campaign = desk?.campaign;
  const state = campaign?.state;
  const draft =
    !state || state === 'expired' || state === 'stale' || state === 'cancelled';
  const status = {
    pending: w('На розгляді', 'In review'),
    scheduled: w('Заплановано', 'Scheduled'),
    active: w('Показ дозволено', 'Eligible to appear'),
    suspended: w('На паузі', 'Paused'),
    expired: w('Строк минув', 'Expired'),
    cancelled: w('Скасовано', 'Cancelled'),
    stale: w('Потрібне нове погодження', 'New approval required'),
  };

  async function update(cmd?: CampaignCommand) {
    if (busy) return;
    wait(true);
    fail('');
    setConfirm(false);
    try {
      const r = await request<unknown>('promotions/' + place, session, cmd);
      const next = campaignDesk.parse(r.data);
      setDesk(next);
      choose(next.campaign?.creative ?? 'profile-v1');
    } catch (e) {
      const code = (e as Issue).code;
      if (code !== 'INVALID_PERIOD') setDesk(undefined);
      fail(
        code === 'INVALID_PERIOD'
          ? w(
              'Перевірте дати. Початок може бути щонайбільше 15 хв тому або через 30 днів. Завершення має бути в майбутньому, у межах 7 діб від початку.',
              'Check dates. Start between 15 minutes ago and 30 days from now. End in the future within 7 days of the start.',
            )
          : code === 'VERSION_CONFLICT'
            ? w(
                'Дані змінилися. Оновіть стан і перевірте оголошення.',
                'Something changed. Refresh the status and check the ad.',
              )
            : code === 'AUTH_REQUIRED' ||
                code === 'SESSION_EXPIRED' ||
                code === 'FORBIDDEN'
              ? w(
                  'Перевірте доступ і увійдіть знову.',
                  'Check access and sign in again.',
                )
              : w(
                  'Не вдалося підтвердити стан. Оновіть його перед наступною дією.',
                  'Could not confirm the status. Refresh before trying again.',
                ),
      );
    } finally {
      wait(false);
    }
  }
  const version = {
    expectedVersion: desk?.expectedVersion ?? 0,
    placeVersion: desk?.placeVersion ?? 0,
  };
  return (
    <details
      className="campaign-editor"
      onToggle={(e) => {
        if (e.currentTarget.open) void update();
      }}
    >
      <summary>
        {w('Пробне розміщення', 'Test placement')}
        <ChevronDown aria-hidden="true" />
      </summary>
      <div className="campaign-body" aria-busy={busy}>
        <div className="campaign-bar">
          <strong role="status">
            {busy
              ? w('Оновлення…', 'Updating…')
              : state
                ? status[state]
                : desk
                  ? w('Немає оголошення', 'No ad yet')
                  : ''}
          </strong>
          <button
            className="secondary"
            type="button"
            disabled={busy}
            onClick={() => void update()}
          >
            <RefreshCw aria-hidden="true" />
            {w('Оновити стан', 'Refresh status')}
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
        {desk && (
          <form
            key={desk.expectedVersion}
            onSubmit={(e) => {
              e.preventDefault();
              if (busy) return;
              if (draft) {
                const data = new FormData(e.currentTarget);
                void update({
                  ...version,
                  action: 'submit',
                  disclosure,
                  creative,
                  start: String(data.get('start')),
                  end: String(data.get('end')),
                });
              } else if (desk.canReview)
                void update({ ...version, action: 'approve', reviewed: true });
            }}
          >
            <fieldset disabled={busy}>
              <p>
                {w(
                  'Один рекламний блок над списком. Показуємо лише за збігу з фільтрами. Оплати немає.',
                  'One ad above the list, only when it matches the filters. No payment is taken.',
                )}
              </p>
              {draft ? (
                <div className="campaign-fields">
                  <label>
                    {w('Куди веде оголошення', 'Ad destination')}
                    <select
                      value={creative}
                      onChange={(e) =>
                        choose(e.target.value as Slot['creative'])
                      }
                    >
                      {creatives.map((c) => (
                        <option key={c} value={c}>
                          {w(adCopy.uk[c], adCopy.en[c])}
                        </option>
                      ))}
                    </select>
                  </label>
                  {(['start', 'end'] as const).map((key) => (
                    <label key={key}>
                      {key === 'start'
                        ? w('Початок, Київ', 'Start, Kyiv')
                        : w('Кінець, Київ', 'End, Kyiv')}
                      <input
                        name={key}
                        type="datetime-local"
                        required
                        defaultValue={
                          kyivMinute(
                            Date.parse(desk.serverNow) +
                              (key === 'start' ? 0 : 86400000),
                          ) ?? ''
                        }
                      />
                    </label>
                  ))}
                </div>
              ) : (
                campaign && (
                  <div className="campaign-period">
                    <strong>{w('За Києвом', 'Kyiv time')}</strong>
                    <time dateTime={campaign.start}>
                      {w('Від', 'From')}{' '}
                      {date.format(Date.parse(campaign.start))}
                    </time>
                    <time dateTime={campaign.end}>
                      {w('До', 'Until')} {date.format(Date.parse(campaign.end))}
                    </time>
                  </div>
                )
              )}
              <Preview creative={creative} name={desk.name} />
              {draft && (
                <p>
                  {w(
                    'До 7 діб. Для запуску потрібне погодження іншого учасника команди.',
                    'Up to 7 days. Another team member must approve before it can appear.',
                  )}
                </p>
              )}
              {state === 'pending' &&
                (desk.canReview ? (
                  <label className="tick">
                    <input type="checkbox" required />
                    {w(
                      'Підтверджую перевірку обох текстів, позначки реклами, закладу й дат.',
                      'I checked both texts, the ad label, place and dates.',
                    )}
                  </label>
                ) : (
                  <p>
                    {w(
                      'Запросіть іншого учасника команди перевірити оголошення в цій картці.',
                      'Ask another team member to review the ad on this page.',
                    )}
                  </p>
                ))}
              <div className="campaign-actions">
                {draft && (
                  <button type="submit" className="primary">
                    {w('На перевірку', 'Submit for review')}
                  </button>
                )}
                {desk.canReview && (
                  <button type="submit" className="primary">
                    {w('Погодити показ', 'Approve placement')}
                  </button>
                )}
                {(state === 'active' ||
                  state === 'scheduled' ||
                  state === 'suspended') && (
                  <button
                    type="button"
                    className="secondary"
                    onClick={() =>
                      void update({
                        ...version,
                        action: state === 'suspended' ? 'resume' : 'pause',
                      })
                    }
                  >
                    {state === 'suspended'
                      ? w('Відновити', 'Resume')
                      : w('Призупинити', 'Pause')}
                  </button>
                )}
                {!draft &&
                  (confirm ? (
                    <>
                      <button
                        className="secondary"
                        type="button"
                        autoFocus
                        onClick={() => setConfirm(false)}
                      >
                        {w('Залишити', 'Keep ad')}
                      </button>
                      <button
                        className="campaign-cancel"
                        type="button"
                        onClick={() =>
                          void update({ ...version, action: 'cancel' })
                        }
                      >
                        {w('Так, скасувати', 'Yes, cancel ad')}
                      </button>
                    </>
                  ) : (
                    <button
                      className="campaign-cancel"
                      type="button"
                      onClick={() => setConfirm(true)}
                    >
                      {w('Скасувати показ', 'Cancel placement')}
                    </button>
                  ))}
              </div>
            </fieldset>
          </form>
        )}
      </div>
    </details>
  );
}

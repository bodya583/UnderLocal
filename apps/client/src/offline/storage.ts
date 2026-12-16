import {
  offlineCard,
  type OfflineCard,
  uuid,
} from '@underlocal/contracts/fynway';

export const copyKey = 'fynway.offline.v1';
const max = 100;
const list = offlineCard.array().max(max);
let generation = 0;
const changed = () => window.dispatchEvent(new Event(copyKey));

export function clearCopies() {
  generation++;
  try {
    localStorage.removeItem(copyKey);
    changed();
    return true;
  } catch {
    return false;
  }
}

function store(cards: OfflineCard[]) {
  if (!cards.length) return clearCopies();
  try {
    localStorage.setItem(copyKey, JSON.stringify(cards));
    changed();
    return true;
  } catch {
    return false;
  }
}

export function readCopies() {
  const empty: OfflineCard[] = [];
  try {
    const raw = localStorage.getItem(copyKey);
    if (!raw) return empty;
    if (raw.length > 512000) throw Error();
    const parsed = list.parse(JSON.parse(raw));
    const now = Date.now();
    const live = parsed.filter(
      (c) =>
        Date.parse(c.expiresAt) > now && Date.parse(c.fetchedAt) <= now + 60000,
    );
    if (live.length !== parsed.length && !store(live)) clearCopies();
    return live;
  } catch {
    try {
      localStorage.removeItem(copyKey);
    } catch {
      /* Restricted storage. */
    }
    return empty;
  }
}
export function retainCopies(ids: readonly string[], initial = false) {
  const cards = readCopies();
  if (initial && cards.every((c) => ids.includes(c.id))) return;
  generation++;
  const keep = cards.filter((c) => ids.includes(c.id));
  if (keep.length !== cards.length && !store(keep)) clearCopies();
}

async function download(id: string, signal: AbortSignal) {
  const response = await fetch('/api/offline/places/' + uuid.parse(id), {
    credentials: 'omit',
    cache: 'no-store',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    signal,
  });
  if (response.status === 404 || response.status === 410) return null;
  if (!response.ok) throw Error();
  const card = offlineCard.parse((await response.json()).data);
  if (
    card.id !== id ||
    Date.parse(card.expiresAt) <= Date.now() ||
    Date.parse(card.fetchedAt) > Date.now() + 60000
  )
    throw Error();
  return card;
}

export type Result = 'done' | 'quota' | 'partial' | 'unavailable' | 'cancelled';
export async function refreshCopies(
  request?: readonly string[],
): Promise<Result> {
  const before = readCopies();
  const ids = request ?? before.map((card) => card.id);
  if (!ids.length) return 'done';
  const ticket = ++generation;
  let original;
  try {
    original = localStorage.getItem(copyKey);
  } catch {
    return 'quota';
  }
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 12000);
  let cursor = 0,
    failed = false,
    revoked = false;
  const copies = new Map(before.map((card) => [card.id, card]));
  async function next() {
    while (
      cursor < ids.length &&
      ticket === generation &&
      !controller.signal.aborted
    ) {
      const id = ids[cursor++];
      try {
        const data = await download(id, controller.signal);
        if (data) copies.set(id, data);
        else {
          revoked = true;
          copies.delete(id);
        }
      } catch {
        failed = true;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, ids.length) }, next));
  window.clearTimeout(timeout);
  try {
    if (ticket !== generation || original !== localStorage.getItem(copyKey))
      return 'cancelled';
  } catch {
    return 'quota';
  }
  const live = ids
    .flatMap((id) => copies.get(id) ?? [])
    .filter((c) => Date.parse(c.expiresAt) > Date.now());
  if (live.length > max || !store(live)) {
    if (revoked) clearCopies();
    return 'quota';
  }
  if (failed || controller.signal.aborted) return 'partial';
  return revoked ? 'unavailable' : 'done';
}

export function watchCopies(render: () => void) {
  function update() {
    if (!document.hidden) render();
  }
  window.addEventListener(copyKey, update);
  window.addEventListener('storage', update);
  window.addEventListener('pageshow', update);
  document.addEventListener('visibilitychange', update);
  const timer = window.setInterval(update, 30000);
  return () => {
    clearInterval(timer);
    window.removeEventListener(copyKey, update);
    window.removeEventListener('storage', update);
    window.removeEventListener('pageshow', update);
    document.removeEventListener('visibilitychange', update);
  };
}

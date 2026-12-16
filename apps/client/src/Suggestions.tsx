import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { Suggestion } from '@underlocal/contracts/suggestions';
export const staffPortals = !document.querySelector(
  'meta[name="fynway-sprint"]',
);
const Enabled = createContext(false);
export const useSuggestions = () => useContext(Enabled);
export function Suggestions({ children }: { children: ReactNode }) {
  const [enabled, set] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    void fetch('/api/suggestions/status', {
      cache: 'no-store',
      signal: ctrl.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((v) => {
        if (!ctrl.signal.aborted) set(v?.data?.enabled === true);
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, []);
  return <Enabled.Provider value={enabled}>{children}</Enabled.Provider>;
}
const labels = {
  place: ['Новий заклад', 'New place'],
  branch: ['Нова філія', 'New branch'],
  price: ['Ціна страви', 'Item price'],
  hours: ['Графік роботи', 'Opening hours'],
  address: ['Адреса', 'Address'],
  relocation: ['Заклад переїхав', 'Moved location'],
  closed: ['Заклад закрився', 'Permanently closed'],
  duplicate: ['Дублікат', 'Duplicate listing'],
  menu: ['Меню', 'Menu'],
  other: ['Інше', 'Other'],
};
export const label = (field: Suggestion['field'], lang: string) =>
  labels[field][lang === 'uk' ? 0 : 1];

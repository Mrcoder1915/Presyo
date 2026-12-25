import * as Crypto from 'expo-crypto';
import * as Network from 'expo-network';
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { api } from '../lib/api';
import { fill, strings, type Key } from '../lib/i18n';
import { flush, isPermanent } from '../lib/outbox';
import { load, save } from '../lib/storage';
import type { Lang, Place, ReportInput, SubmitResult } from '../lib/types';

type App = {
  ready: boolean;
  lang: Lang;
  setLang(lang: Lang): void;
  t(key: Key, values?: Record<string, string | number>): string;
  place: Place | null;
  setPlace(place: Place): void;
  /** Changes whenever prices should be read again. */
  version: number;
  refresh(): void;
  pending: number;
  sendPending(): Promise<void>;
  submit(input: Omit<ReportInput, 'clientId'>): Promise<SubmitResult | 'queued'>;
};

const Context = createContext<App | null>(null);
export const useApp = () => use(Context)!;

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [lang, setLangState] = useState<Lang>('tl');
  const [place, setPlaceState] = useState<Place | null>(null);
  const [version, setVersion] = useState(0);
  const [pending, setPending] = useState(0);
  const sending = useRef(false);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  const sendPending = useCallback(async () => {
    if (sending.current) return; // never send the same queue twice at once
    sending.current = true;
    try {
      const queue = await load<ReportInput[]>('outbox', []);
      if (!queue.length) return;
      const { remaining, sent, rejected } = await flush(queue, api.submit);
      // Keep anything queued while we were sending.
      const added = (await load<ReportInput[]>('outbox', [])).filter((r) => !queue.some((q) => q.clientId === r.clientId));
      await save('outbox', [...remaining, ...added]);
      setPending(remaining.length + added.length);
      if (sent + rejected) refresh();
    } finally {
      sending.current = false;
    }
  }, [refresh]);

  useEffect(() => {
    (async () => {
      setLangState(await load<Lang>('lang', 'tl'));
      setPlaceState(await load<Place | null>('place', null));
      setPending((await load<ReportInput[]>('outbox', [])).length);
      setReady(true);
      sendPending();
    })();
    const app = AppState.addEventListener('change', (s) => { if (s === 'active') sendPending(); });
    const network = Network.addNetworkStateListener((s) => { if (s.isInternetReachable) sendPending(); });
    return () => { app.remove(); network.remove(); };
  }, [sendPending]);

  const value = useMemo<App>(() => ({
    ready, lang, place, version, refresh, pending, sendPending,
    t: (key, values) => fill(strings[lang][key], values),
    setLang(next) {
      setLangState(next);
      save('lang', next);
      api.saveProfile({ language: next }).catch(() => {});
    },
    setPlace(next) {
      setPlaceState(next);
      save('place', next);
      api.saveProfile({ home_town: next.town }).catch(() => {});
    },
    async submit(input) {
      const report: ReportInput = { ...input, clientId: Crypto.randomUUID() };
      try {
        const result = await api.submit(report);
        refresh();
        return result;
      } catch (error) {
        if (isPermanent(error)) throw error;
        const queue = await load<ReportInput[]>('outbox', []);
        await save('outbox', [...queue, report]);
        setPending(queue.length + 1);
        return 'queued';
      }
    },
  }), [ready, lang, place, version, refresh, pending, sendPending]);

  return <Context value={value}>{children}</Context>;
}

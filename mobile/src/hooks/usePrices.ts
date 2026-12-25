import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { load, save } from '../lib/storage';
import type { Place, PriceRow } from '../lib/types';
import { useApp } from '../state/app';

type Saved = { rows: PriceRow[]; savedAt: string };
type State = { rows: PriceRow[] | null; offlineSince: string | null; failed: boolean };

/** Shows the saved copy at once, then replaces it with fresh prices if there is signal. */
export function usePrices(place: Place | null): State {
  const { version } = useApp();
  const key = place ? `prices:${place.town}:${place.market ?? 0}` : null;
  const [state, setState] = useState<State & { key: string | null }>({ key: null, rows: null, offlineSince: null, failed: false });

  useEffect(() => {
    if (!place || !key) return;
    let current = true;
    (async () => {
      const saved = await load<Saved | null>(key, null);
      if (!current) return;
      setState({ key, rows: saved?.rows ?? null, offlineSince: null, failed: false });
      try {
        const rows = await api.getPrices(place);
        await save(key, { rows, savedAt: new Date().toISOString() } satisfies Saved);
        if (current) setState({ key, rows, offlineSince: null, failed: false });
      } catch {
        if (current) setState({ key, rows: saved?.rows ?? null, offlineSince: saved?.savedAt ?? null, failed: !saved });
      }
    })();
    return () => { current = false; };
    // The key covers the town and market.
  }, [key, version]); // eslint-disable-line react-hooks/exhaustive-deps

  // Never show one town's prices under another town's name.
  return state.key === key ? state : { rows: null, offlineSince: null, failed: false };
}

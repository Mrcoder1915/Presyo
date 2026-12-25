export type Lang = 'en' | 'tl';
export type Category = 'meat' | 'seafood' | 'vegetables' | 'rice' | 'pantry';
export type Scope = 'market' | 'town' | 'province' | 'region';
export type Source = 'da' | 'community';

export type Town = { code: string; name: string; region: string; province: string | null; lat: number; lng: number };
export type Market = { id: number; town: string; name: string; lat: number; lng: number };

export type Commodity = {
  id: number; slug: string; category: Category; name_en: string; name_tl: string;
  unit: 'kg' | 'piece' | 'liter'; min_price: number; max_price: number; is_staple: boolean; sort_order: number;
};

/** Same columns as the get_prices database function. */
export type PriceRow = {
  commodity_id: number; slug: string; category: Category; name_en: string; name_tl: string; unit: string;
  price: number | null; source: Source | null; scope: Scope | null; is_verified: boolean | null;
  report_count: number | null; price_date: string | null; updated_at: string | null;
  trend: 'up' | 'down' | 'stable' | null; change_pct: number | null;
};

export type HistoryRow = {
  price_date: string; scope: Scope; source: Source; price: number; report_count: number; is_verified: boolean;
};

/** Where the user is looking. market is null in towns with no mapped market. */
export type Place = { town: string; market: number | null };

export type Coords = { lat: number; lng: number; accuracy: number | null };

export type ReportInput = {
  clientId: string; town: string; market: number | null; commodityId: number; price: number;
  coords: Coords | null; photoUri: string | null; observedAt: string;
};

export type SubmitResult = { atMarket: boolean; status: 'accepted' | 'held' };

export type Alert = { townCode: string; commodityId: number; thresholdPct: number };

export type HeldReport = {
  report_id: number; market_name: string; item: string; price: number; observed_on: string;
  at_market: boolean; photo_path: string | null;
};

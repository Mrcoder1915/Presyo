import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import type { Backend } from './backend';
import { readPhoto } from './photo';
import type { Alert, HeldReport, HistoryRow, PriceRow } from './types';

export function createRemote(url: string, anonKey: string): Backend {
  const db = createClient(url, anonKey, {
    auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
  });

  const unwrap = <T>({ data, error }: { data: T; error: { message: string } | null }): T => {
    if (error) throw new Error(error.message);
    return data;
  };

  /** Reading needs no account. The first write creates an anonymous one. */
  async function userId(): Promise<string> {
    const { data } = await db.auth.getSession();
    if (data.session) return data.session.user.id;
    const created = await db.auth.signInAnonymously();
    if (created.error) throw new Error(created.error.message);
    return created.data.user!.id;
  }
  const signedIn = async () => !!(await db.auth.getSession()).data.session;

  return {
    demo: false,
    async getPrices(place) {
      return unwrap(await db.rpc('get_prices', { p_town: place.town, p_market: place.market })) as PriceRow[];
    },
    async getHistory(place, commodityId) {
      return unwrap(await db.rpc('get_price_history',
        { p_town: place.town, p_commodity: commodityId, p_market: place.market })) as HistoryRow[];
    },
    async townAt(lat, lng) {
      return unwrap(await db.rpc('town_at', { p_lat: lat, p_lng: lng })) as string | null;
    },
    async submit(report) {
      const uid = await userId();
      let path: string | null = null;
      if (report.photoUri) {
        path = `${uid}/${report.clientId}.jpg`;
        const { error } = await db.storage.from('proofs')
          .upload(path, await readPhoto(report.photoUri), { contentType: 'image/jpeg' });
        // A retry after a dropped connection finds the photo already there.
        if (error && !/exists/i.test(error.message)) throw new Error(error.message);
      }
      const rows = unwrap(await db.rpc('submit_price_report', {
        p_town: report.town, p_commodity: report.commodityId, p_price: report.price, p_market: report.market,
        p_lat: report.coords?.lat ?? null, p_lng: report.coords?.lng ?? null,
        p_accuracy_m: report.coords?.accuracy ?? null, p_photo_path: path,
        p_observed_at: report.observedAt, p_client_id: report.clientId,
      })) as { at_market: boolean; status: 'accepted' | 'held' }[];
      return { atMarket: rows[0].at_market, status: rows[0].status };
    },
    async getAlerts() {
      if (!(await signedIn())) return [];
      const rows = unwrap(await db.from('price_alerts').select('town_code, commodity_id, threshold_pct'))!;
      return rows.map((r): Alert => ({ townCode: r.town_code, commodityId: r.commodity_id, thresholdPct: Number(r.threshold_pct) }));
    },
    async setAlert(a) {
      const uid = await userId();
      unwrap(await db.from('price_alerts').upsert(
        { user_id: uid, town_code: a.townCode, commodity_id: a.commodityId, threshold_pct: a.thresholdPct },
        { onConflict: 'user_id,town_code,commodity_id' }));
    },
    async removeAlert(townCode, commodityId) {
      unwrap(await db.from('price_alerts').delete().eq('town_code', townCode).eq('commodity_id', commodityId));
    },
    async saveProfile(profile) {
      // Do not create an account just to remember a language.
      if (!profile.push_token && !(await signedIn())) return;
      const uid = await userId();
      unwrap(await db.from('users').update(profile).eq('id', uid));
    },
    async isModerator() {
      if (!(await signedIn())) return false;
      const { data } = await db.from('users').select('role').eq('id', await userId()).maybeSingle();
      return data?.role === 'moderator';
    },
    async heldReports() {
      const rows = unwrap(await db.rpc('list_held_reports')) as HeldReport[];
      return Promise.all(rows.map(async (r) => ({
        ...r,
        photoUrl: r.photo_path
          ? (await db.storage.from('proofs').createSignedUrl(r.photo_path, 600)).data?.signedUrl ?? null
          : null,
      })));
    },
    async moderate(reportId, approve, ban) {
      unwrap(await db.rpc('moderate_report', { p_report: reportId, p_approve: approve, p_ban: ban }));
    },
    async deleteAccount() {
      if (!(await signedIn())) return;
      const uid = await userId();
      const files = unwrap(await db.storage.from('proofs').list(uid, { limit: 1000 }))!;
      if (files.length) unwrap(await db.storage.from('proofs').remove(files.map((f) => `${uid}/${f.name}`)));
      unwrap(await db.rpc('delete_my_account'));
      await db.auth.signOut({ scope: 'local' });
    },
  };
}

// Deletes proof photos older than 30 days (receipts can show personal details).
import { serviceClient, check } from './lib/supabase.mjs';

const db = serviceClient();
const cutoff = new Date(Date.now() - 30 * 86400000).toISOString();
for (;;) {
  const rows = check(await db.from('price_reports').select('id, photo_path')
    .not('photo_path', 'is', null).lt('created_at', cutoff).limit(100));
  if (!rows.length) break;
  check(await db.storage.from('proofs').remove(rows.map((r) => r.photo_path)));
  check(await db.from('price_reports').update({ photo_path: null }).in('id', rows.map((r) => r.id)));
  console.log(`removed ${rows.length}`);
}

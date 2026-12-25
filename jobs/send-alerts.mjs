// Sends price-alert notifications through Expo's push service.
import { serviceClient, check } from './lib/supabase.mjs';

const db = serviceClient();
const due = check(await db.rpc('due_alerts'));
const sent = [];

for (let i = 0; i < due.length; i += 100) {
  const batch = due.slice(i, i + 100);
  const messages = batch.map((a) => {
    const up = a.change_pct > 0;
    const pct = `${Math.abs(a.change_pct)}%`;
    const tl = a.language === 'tl';
    return {
      to: a.push_token,
      title: tl ? `${up ? 'Tumaas' : 'Bumaba'}: ${a.name_tl}` : `${a.name_en} ${up ? 'up' : 'down'} ${pct}`,
      body: tl ? `₱${a.price} sa ${a.town_name} (${up ? '+' : '-'}${pct})` : `₱${a.price} in ${a.town_name}`,
    };
  });
  const res = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(messages),
  });
  if (!res.ok) throw new Error(`Expo push ${res.status}`);
  const { data } = await res.json();
  data.forEach((ticket, j) => {
    if (ticket.status === 'ok') sent.push(batch[j].alert_id);
    else console.error(`alert ${batch[j].alert_id}: ${ticket.message}`);
  });
}

if (sent.length) check(await db.rpc('mark_alerts_sent', { p_ids: sent }));
console.log(`${sent.length} of ${due.length} alerts sent`);

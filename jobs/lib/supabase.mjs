import { createClient } from '@supabase/supabase-js';

export function serviceClient() {
  const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
  if (!url || !key) throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');
  return createClient(url, key, { auth: { persistSession: false } });
}

export function check({ data, error }) {
  if (error) throw new Error(error.message);
  return data;
}

import type { Backend } from './backend';
import { demo } from './demo';
import { createRemote } from './remote';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const api: Backend = url && key ? createRemote(url, key) : demo;

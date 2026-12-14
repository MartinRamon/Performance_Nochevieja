import { createDemoBackend } from './demo';
import { createSupabaseBackend } from './supabase';
import type { Backend } from './types';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Con las variables de Supabase definidas se usa Supabase; si no, modo demo local. */
export const backend: Backend = url && key ? createSupabaseBackend(url, key) : createDemoBackend();
export { BackendError, MAX_FILE_BYTES } from './types';
export type { Backend } from './types';

import { supabase } from './supabase';
import { liveOrigin } from './liveApi';

/** Calls a server function and returns its data, throwing on error (so TanStack Query sees failures). */
export async function rpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data as T;
}

/**
 * Calls a server function (supabase/functions/<name>) and returns its JSON body. They run on Circle's API
 * server (server/functions.js) when there is one, otherwise on Supabase Edge Functions.
 */
export async function invoke<T>(name: string, body: Record<string, unknown>): Promise<T> {
  if (liveOrigin !== null) {
    const { data: s } = await supabase.auth.getSession();
    const res = await fetch(`${liveOrigin}/api/fn/${name}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(s.session ? { Authorization: `Bearer ${s.session.access_token}` } : {}) },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
    if (!res.ok || data === null) throw new Error(data?.error ?? `${name} failed (${res.status})`);
    return data;
  }
  const { data, error } = await supabase.functions.invoke<T>(name, { body });
  if (error || data === null) throw error ?? new Error(`${name} failed`);
  return data;
}

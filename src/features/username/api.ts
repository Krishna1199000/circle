import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { rpc } from '@/lib/rpc';

export interface UsernameCheck {
  available: boolean;
  reason: string | null;
  suggestions: string[];
}

export interface UsernameMatch {
  user_id: string;
  username: string;
  initial: string;
  is_self: boolean;
}

/** Lowercase letters, numbers, dots and underscores, like Instagram. */
export const normaliseUsername = (v: string) => v.replace(/^@/, '').toLowerCase().replace(/[^a-z0-9._]/g, '');

function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** Live availability while typing (debounced so we don't query every keystroke). */
export function useUsernameCheck(value: string) {
  const debounced = useDebounced(value, 350);
  const query = useQuery({
    queryKey: ['username', 'check', debounced],
    enabled: debounced.length > 0,
    queryFn: () => rpc<UsernameCheck>('check_username', { username: debounced }),
    staleTime: 10_000,
  });
  return { ...query, settled: debounced === value };
}

export function useFindByUsername(value: string) {
  const debounced = useDebounced(normaliseUsername(value), 300);
  return useQuery({
    queryKey: ['username', 'find', debounced],
    enabled: debounced.length >= 3,
    queryFn: () => rpc<UsernameMatch | null>('find_by_username', { username: debounced }),
  });
}

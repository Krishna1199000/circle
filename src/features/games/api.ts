import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { rpc } from '@/lib/rpc';
import type { GameId, GameInfo, Opponent } from '@/types/explore';

export const useGames = () =>
  useQuery({
    queryKey: ['games'],
    queryFn: () => rpc<{ games: GameInfo[]; coming_soon: string[] }>('games'),
    refetchInterval: 15_000,
    staleTime: 10_000,
  });

// ── Matchmaking: a lobby of real people waiting for the same game ──

export interface Lobby {
  /** Someone asked you to play */
  incoming: { match_id: string; opponent: Opponent } | null;
  /** Someone else waiting right now you could ask */
  candidate: Opponent | null;
}

export interface MatchState {
  id: string;
  game: GameId;
  status: 'invited' | 'active' | 'declined' | 'cancelled' | 'done';
  /** a asked, b accepted. a moves first in even rounds. */
  role: 'a' | 'b';
  opponent: Opponent;
}

/** Marks you as waiting for `game` (call every few seconds) and returns who's around. */
export const pollLobby = (game: GameId, exclude?: string | null) => rpc<Lobby>('game_lobby', { game, exclude: exclude ?? null });
export const leaveLobby = () => rpc<null>('leave_game_lobby').catch(() => null);
export const challengePlayer = (game: GameId, opponent: string) => rpc<string>('challenge_player', { game, opponent });
export const answerChallenge = (matchId: string, accept: boolean) => rpc<string>('answer_challenge', { match_id: matchId, accept });
export const matchState = (matchId: string) => rpc<MatchState>('match_state', { match_id: matchId });
export const reportResult = (matchId: string, winner: string | null) =>
  rpc<null>('report_game_result', { match_id: matchId, winner }).catch(() => null);

export const useMatchState = (matchId: string | undefined) =>
  useQuery({ queryKey: ['games', 'match', matchId], enabled: !!matchId, queryFn: () => matchState(matchId as string) });

// ── The live match: moves, rematches and chat over a Realtime broadcast channel (nothing stored) ──

export interface GameChatMessage {
  id: string;
  from: 'me' | 'them';
  body: string;
}

const EMOJI_ONLY = /^(\p{Extended_Pictographic}|\p{Emoji_Component}|‍|️|\s)+$/u;
export const isEmojiOnly = (s: string) => EMOJI_ONLY.test(s.trim()) && /\p{Extended_Pictographic}/u.test(s);

export interface MovePayload {
  round: number;
  /** The whole board from the sender's side (1 = sender). Sending the board, not the move, heals a dropped message. */
  board: number[] | number[][];
  /** The sender moves again (closed a box in Dots & Boxes; the other side must pass in Reversi) */
  again?: boolean;
}

interface Handlers {
  move?: (p: MovePayload) => void;
  rematch?: (p: { round: number }) => void;
  /** The other player (re)joined: resend anything they may have missed */
  joined?: () => void;
  left?: () => void;
}

export function useMatchChannel(matchId: string | undefined, handlers: Handlers) {
  const ref = useRef(handlers);
  ref.current = handlers;
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const [peerHere, setPeerHere] = useState(false);
  const [peerLeft, setPeerLeft] = useState(false);
  const [messages, setMessages] = useState<GameChatMessage[]>([]);

  useEffect(() => {
    if (!matchId) return;
    const channel = supabase.channel(`game:${matchId}`, { config: { broadcast: { self: false } } });
    const hello = (reply: boolean) => channel.send({ type: 'broadcast', event: 'hello', payload: { reply } });
    channel
      .on('broadcast', { event: 'hello' }, ({ payload }) => {
        setPeerHere(true);
        setPeerLeft(false);
        if (!(payload as { reply?: boolean }).reply) hello(true);
        ref.current.joined?.();
      })
      .on('broadcast', { event: 'move' }, ({ payload }) => ref.current.move?.(payload as MovePayload))
      .on('broadcast', { event: 'rematch' }, ({ payload }) => ref.current.rematch?.(payload as { round: number }))
      .on('broadcast', { event: 'leave' }, () => {
        setPeerLeft(true);
        ref.current.left?.();
      })
      .on('broadcast', { event: 'chat' }, ({ payload }) => {
        const p = payload as { id: string; body: string };
        setMessages((prev) => [...prev, { id: p.id, from: 'them' as const, body: p.body }].slice(-40));
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') hello(false);
      });
    channelRef.current = channel;
    return () => {
      channel.send({ type: 'broadcast', event: 'leave', payload: {} });
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [matchId]);

  const send = useCallback((event: 'move' | 'rematch', payload: MovePayload | { round: number }) => {
    channelRef.current?.send({ type: 'broadcast', event, payload });
  }, []);

  const say = useCallback((body: string) => {
    const text = body.trim();
    if (!text) return;
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setMessages((prev) => [...prev, { id, from: 'me' as const, body: text }].slice(-40));
    channelRef.current?.send({ type: 'broadcast', event: 'chat', payload: { id, body: text } });
  }, []);

  return { peerHere, peerLeft, messages, send, say };
}

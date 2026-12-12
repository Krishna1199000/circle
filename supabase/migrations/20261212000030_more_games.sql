-- Three more 1 v 1 games: Dots & Boxes, Reversi, Five in a Row. Same lobby, same live channel;
-- the boards and rules live in the app (src/features/games/engine.ts).

alter table public.game_lobby drop constraint if exists game_lobby_game_check;
alter table public.game_lobby add constraint game_lobby_game_check
  check (game in ('tictactoe', 'connect4', 'dots', 'reversi', 'gomoku'));
alter table public.game_matches drop constraint if exists game_matches_game_check;
alter table public.game_matches add constraint game_matches_game_check
  check (game in ('tictactoe', 'connect4', 'dots', 'reversi', 'gomoku'));

create or replace function private.game_name(game text)
returns text language sql immutable as $$
  select case game
    when 'connect4' then 'Four in a Row'
    when 'dots' then 'Dots & Boxes'
    when 'reversi' then 'Reversi'
    when 'gomoku' then 'Five in a Row'
    else 'Noughts & Crosses'
  end
$$;

create or replace function private.game_online(game text)
returns bigint language sql stable security definer set search_path = public as $$
  select (select count(*) from public.game_lobby l where l.game = game_online.game and l.seen_at > now() - interval '20 seconds')
       + 2 * (select count(*) from public.game_matches m where m.game = game_online.game and m.status = 'active' and m.updated_at > now() - interval '10 minutes')
$$;

create or replace function public.games()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'games', jsonb_build_array(
      jsonb_build_object('id', 'tictactoe', 'name', 'Noughts & Crosses', 'tagline', 'Three in a row. Fast, a little cutthroat.',
        'players', '1 vs 1', 'minutes', '2 min', 'playable', true, 'online', private.game_online('tictactoe')),
      jsonb_build_object('id', 'connect4', 'name', 'Four in a Row', 'tagline', 'Drop discs, block, connect four.',
        'players', '1 vs 1', 'minutes', '5 min', 'playable', true, 'online', private.game_online('connect4')),
      jsonb_build_object('id', 'dots', 'name', 'Dots & Boxes', 'tagline', 'Draw lines, close boxes, steal the last chain.',
        'players', '1 vs 1', 'minutes', '5 min', 'playable', true, 'online', private.game_online('dots')),
      jsonb_build_object('id', 'reversi', 'name', 'Reversi', 'tagline', 'Trap their discs and turn them yours. Corners win.',
        'players', '1 vs 1', 'minutes', '8 min', 'playable', true, 'online', private.game_online('reversi')),
      jsonb_build_object('id', 'gomoku', 'name', 'Five in a Row', 'tagline', 'An open board. Five in a line before they do.',
        'players', '1 vs 1', 'minutes', '5 min', 'playable', true, 'online', private.game_online('gomoku'))
    ),
    'coming_soon', '["Ludo", "Word Duel", "8-Ball Pool"]'::jsonb
  )
$$;

create or replace function private.notify_challenge()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform private.notify(new.player_b, (select first_name from public.profiles where id = new.player_a) || ' wants to play',
    private.game_name(new.game) || '. Open Games to accept.',
    '/games/match?game=' || new.game, null, 'game');
  return new;
end $$;

revoke all on function private.game_online(text), private.notify_challenge() from public, anon, authenticated;

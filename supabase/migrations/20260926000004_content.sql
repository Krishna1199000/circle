-- Onboarding conversation (claude.md §5). Edit rows, not code, to change the conversation.
-- prompts: lines Circle says, one at a time ({first_name} is filled in by the app)
-- meta.reply: optional line Circle says right after the answer

insert into public.onboarding_questions (key, position, type, prompts, options, meta) values
(
  'first_name', 10, 'text',
  array['Welcome to Circle. Let''s keep this easy.', 'First, what should people call you?'],
  '[]',
  '{"profile_field": "first_name", "placeholder": "First name", "max_length": 40, "autocapitalize": "words"}'
),
(
  'full_name', 20, 'text',
  array['And your full name? Only people in your Circle will ever see it.'],
  '[]',
  '{"profile_field": "full_name", "placeholder": "Full name", "max_length": 80, "autocapitalize": "words"}'
),
(
  'dob', 30, 'date',
  array['Nice to meet you, {first_name}. When''s your birthday?'],
  '[]',
  '{"profile_field": "dob", "min_age": 18}'
),
(
  'gender', 40, 'single',
  array['How do you identify?'],
  '[{"value": "woman", "label": "Woman"}, {"value": "man", "label": "Man"}, {"value": "nonbinary", "label": "Non-binary"}]',
  '{"profile_field": "gender"}'
),
(
  'interested_in', 50, 'multi',
  array['And who would you like to meet?'],
  '[{"value": "women", "label": "Women"}, {"value": "men", "label": "Men"}, {"value": "everyone", "label": "Everyone"}]',
  '{"profile_field": "interested_in", "exclusive": ["everyone"]}'
),
(
  'city', 60, 'text',
  array['Which city are you in most of the time?'],
  '[]',
  '{"profile_field": "city", "placeholder": "City", "max_length": 80, "autocapitalize": "words"}'
),
(
  'friday_night', 70, 'single',
  array['Friday night. Where are we most likely to find you?'],
  '[{"value": "rooftop", "label": "Rooftop bar"}, {"value": "club", "label": "Club"}, {"value": "gig", "label": "Live gig"}, {"value": "dinner", "label": "Dinner somewhere quiet"}, {"value": "home", "label": "Home, honestly"}]',
  '{"reply": "Noted."}'
),
(
  'music', 80, 'multi',
  array['What''s playing while you get ready?'],
  '[{"value": "house", "label": "House"}, {"value": "techno", "label": "Techno"}, {"value": "hiphop", "label": "Hip-hop"}, {"value": "rnb", "label": "R&B"}, {"value": "bollywood", "label": "Bollywood"}, {"value": "indie", "label": "Indie"}, {"value": "pop", "label": "Pop"}, {"value": "jazz", "label": "Jazz"}, {"value": "rock", "label": "Rock"}, {"value": "classical", "label": "Classical"}]',
  '{}'
),
(
  'scenes', 90, 'multi',
  array['Which scenes feel like yours? Pick as many as you like.'],
  '[{"value": "clubbing", "label": "Clubbing"}, {"value": "fine_dining", "label": "Fine dining"}, {"value": "cafes", "label": "Cafés"}, {"value": "concerts", "label": "Concerts"}, {"value": "travel", "label": "Travel"}, {"value": "fitness", "label": "Fitness"}, {"value": "art", "label": "Art"}, {"value": "sports", "label": "Sports"}]',
  '{"reply": "Good taste."}'
),
(
  'drinking', 100, 'single',
  array['Do you drink?'],
  '[{"value": "often", "label": "Yes, happily"}, {"value": "socially", "label": "Socially"}, {"value": "rarely", "label": "Rarely"}, {"value": "never", "label": "Never"}]',
  '{}'
),
(
  'smoking', 110, 'single',
  array['And smoking?'],
  '[{"value": "never", "label": "Never"}, {"value": "socially", "label": "Socially"}, {"value": "regularly", "label": "Regularly"}]',
  '{}'
),
(
  'intent', 120, 'single',
  array['What brings you to Circle?'],
  '[{"value": "dating", "label": "Dating"}, {"value": "friends", "label": "Friends"}, {"value": "networking", "label": "Networking"}, {"value": "open", "label": "See where it goes"}]',
  '{}'
),
(
  'pace', 130, 'slider',
  array['Calm or wild — where''s your life at right now?'],
  '[]',
  '{"min": 1, "max": 5, "min_label": "Calm", "max_label": "Wild", "labels": ["Slow evenings", "Mostly calm", "A bit of both", "Out often", "Always out"]}'
),
(
  'budget', 140, 'single',
  array['A good night out usually looks like…'],
  '[{"value": "easy", "label": "Keep it easy"}, {"value": "nice", "label": "Nice, not crazy"}, {"value": "all_out", "label": "Go all out"}]',
  '{}'
),
(
  'photos', 150, 'photos',
  array['Last thing. Add at least two photos — recent, and actually you.'],
  '[]',
  '{"min_count": 2, "max_count": 6, "reply": "You look great. Seriously."}'
),
(
  'instagram', 160, 'text',
  array['Want people in your Circle to be able to follow you on Instagram? Add your username, or skip it.'],
  '[]',
  '{"profile_field": "instagram_handle", "placeholder": "username", "prefix": "@", "max_length": 30, "autocapitalize": "none", "optional": true, "skip_label": "Skip"}'
)
on conflict (key) do nothing;

insert into public.compatibility_weights (key, weight) values
  ('scenes', 0.30), ('music', 0.20), ('pace', 0.15), ('intent', 0.15), ('habits', 0.10), ('badges', 0.10)
on conflict (key) do nothing;

-- ─────────────────────────────────────────────────────────────
-- Scheduled housekeeping (pg_cron — enable under Database → Extensions if this fails)
-- ─────────────────────────────────────────────────────────────
create extension if not exists pg_cron;

-- Location pings: 7-day retention (§14)
select cron.schedule('circle-prune-location-pings', '17 3 * * *',
  $$ delete from public.location_pings where recorded_at < now() - interval '7 days' $$);

-- Requests expire after 7 days (§9)
select cron.schedule('circle-expire-requests', '*/30 * * * *',
  $$ update public.requests set status = 'expired'
     where status = 'pending' and created_at < now() - interval '7 days' $$);

-- Venue presence ends after 15 min without a ping, or at the 3h cap (§7.4)
select cron.schedule('circle-end-presence', '*/5 * * * *',
  $$ update public.venue_presence set status = 'left'
     where status = 'here' and (last_seen_at < now() - interval '15 minutes' or expires_at < now()) $$);

-- Snap / story expiry (files + rows) is handled by the media-cleanup function, scheduled in 0005.

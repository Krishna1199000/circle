# CIRCLE — Project Context for Claude Code

> Read this whole file before writing any code. It is the source of truth for what Circle is, how it should look, and how it is built. If something here conflicts with a quick instinct, follow this file. If something is missing, ask before inventing it.

---

## 0. Current state of the codebase

- Signup / signin and the base app shell are already built.
- **Before changing anything, inspect the existing code** and note the framework, folder structure, auth method and database setup. Keep what exists unless this doc says otherwise. Extend it; don't rewrite it.
- If the existing stack differs from Section 3, keep the existing stack and adapt the approach. Tell me what differs.

---

## 1. What Circle is

Circle is a premium social + dating app for **Android and iOS** where people **show their real lifestyle** (concerts, clubs, cafes, trips, events) and connect with people who are **physically near them or at the same place right now**.

It is **not** a swipe app. There is no left/right swiping anywhere.

Core loop:

1. User signs up through a **conversation** (the app talks, the user answers). Those answers power matching.
2. User verifies their **Instagram** handle and turns on **location**.
3. User sees **people nearby**, shown only as a **first initial + badges** (no name, no photos yet).
4. When the user is **inside a venue** (club, restaurant, cafe, concert), they see who else is there, with **first name** + badges.
5. User sends a **request**. Only when it's **accepted** can the two people chat and see each other's full profile. Accepted people join each other's **Circle**.
6. Users earn **verified badges** for places they've really been (e.g., "Was at Coldplay, Mumbai"). Badges are the flex; they're what others see before connecting.
7. Users post **photos and reels** to their Circle, and send **one-time-view snaps** to people in their Circle.

The product's emotional core: *show your lifestyle, attract people who match it.* Everything should feel **exclusive, calm, expensive**, not loud or cluttered.

---

## 2. Non-negotiable product rules

1. **No swiping.** Discovery is by proximity, venue presence and badges.
2. **Privacy before connection.** Before a request is accepted, others see only: first initial (or first name inside a venue), age, badges, compatibility %, and a distance band. **Never** exact location, photos, full name, or Instagram.
3. **Chat only after acceptance.** No messaging, no snaps, no reel DMs between non-connected users.
4. **Badges must be earned and verified.** No self-declared badges.
5. **18+ only.** Date of birth is collected at signup, users under 18 are blocked.
6. **Every screen must look intentional and premium.** See Section 4. If a screen looks like a generic template, it is not done.

---

## 3. Tech stack (default. Adapt to existing code if different)

### Mobile
- **React Native + Expo (dev client, not Expo Go)**, TypeScript strict
- **Expo Router** for navigation
- **react-native-reanimated** + **react-native-gesture-handler** for all motion
- **expo-haptics** for tactile feedback on key actions
- **expo-blur**, **expo-linear-gradient** (use gradients sparingly, see Section 4)
- **expo-location** (foreground + optional background), **expo-task-manager**
- **expo-camera** / **react-native-vision-camera** for in-app capture (snaps, badge proof, reels)
- **expo-video** for reels playback (HLS)
- **@shopify/flash-list** for all feeds/lists
- **TanStack Query** for server state, **Zustand** for local UI state
- **socket.io-client** for realtime (chat, presence, requests)
- **expo-image** for all images (caching + blurhash placeholders)
- Maps (if used): **react-native-maps** with a custom dark map style

### Backend
- **Node.js + TypeScript + NestJS** (or Fastify if the existing backend uses it)
- **PostgreSQL 16 + PostGIS** (geography types for all location work)
- **Drizzle ORM** (or Prisma, if already used; raw SQL for PostGIS queries is fine)
- **Redis**: live presence, rate limits, socket adapter, short-lived location cache
- **Socket.IO** with Redis adapter: chat, typing, request notifications, venue presence
- **BullMQ** (Redis) for background jobs: badge verification, media processing, snap expiry
- **Object storage:** S3 or Cloudflare R2, private buckets, **signed URLs only**
- **Video:** Mux or Cloudflare Stream for reels (upload → transcode → HLS)
- **Moderation:** AWS Rekognition (or equivalent) for nudity/violence checks on uploads
- **Push:** Expo Notifications (FCM + APNs)
- **Venues/places data:** Google Places API or Foursquare Places API
- **Auth:** JWT access token (short) + refresh token (rotating), stored in expo-secure-store

---

## 4. Design system: THE most important section

### 4.1 The feeling we want
Think **members-only club**, not **consumer app**. References to study (for feel, not to copy): **Raya, The League, Hinge, Feeld**, and luxury brand apps like **Aesop, Mr Porter, Rimowa**. Quiet confidence. Lots of space. Beautiful type. Real photography. Smooth, weighted motion.

### 4.2 Things that make an app look "AI-generated". NEVER do these
- Purple/blue/pink gradients, glowing neon, gradient text
- Emoji used as icons
- Every element in a rounded card with a drop shadow
- Default system fonts or Inter-everywhere
- Random spacing values, inconsistent corner radii
- Generic illustrations, stock 3D blobs, sparkles, "✨ AI vibes"
- Centered-everything layouts, heavy bold headings everywhere
- Too many colors, too many buttons per screen
- Loading spinners (use skeletons/blurhash instead)
- Bouncy, cartoonish animations

### 4.3 Color tokens (dark-first; the app is dark by default)
```
bg.base        #0A0A0B   // near-black, never pure #000
bg.raised      #141416   // sheets, inputs
bg.elevated    #1C1C1F   // modals, menus
line.subtle    #26262A   // hairline dividers (0.5–1px)
text.primary   #F5F2EC   // warm off-white, never pure #FFF
text.secondary #A09C94
text.tertiary  #5E5B56
accent.gold    #C8A96A   // champagne gold, USE SPARINGLY (badges, primary CTA, verified marks)
accent.goldDim #8C7648
state.live     #7FB685   // muted green for "here now"
state.danger   #C2554D
```
Rule: **at most one gold element per screen** besides badges. Gold is precious; overuse cheapens it.

A light theme can come later; build with tokens so it's possible.

### 4.4 Typography
- **Display / headings:** a refined serif. Free option **Fraunces** or **Cormorant Garamond**; premium option **Canela** / **GT Super** if licensed.
- **UI / body:** a clean geometric sans. Free option **Satoshi** or **General Sans** (Fontshare).
- Scale (pt): 40 display · 28 h1 · 22 h2 · 17 body · 15 secondary · 13 caption · 11 overline (uppercase, letter-spacing +1.5)
- Headings in serif, light/regular weight (not bold). Let size do the work.
- Line height ~1.3 for headings, ~1.5 for body.

### 4.5 Spacing, shape, icons
- **8pt grid**, only: 4, 8, 12, 16, 24, 32, 48, 64. Screen side padding: 24.
- Corner radius: 12 (inputs, small), 20 (cards/sheets), full (avatars/pills). Nothing else.
- Icons: **Phosphor (thin/light weight)** or a custom set. One stroke weight across the app.
- Hairline dividers instead of boxes where possible.
- Photos are the hero: full-bleed, edge-to-edge, subtle dark gradient at the bottom only for text legibility.

### 4.6 Motion
- Use Reanimated spring: `damping: 20, stiffness: 180` as the default feel (smooth, weighted, no bounce).
- Screen transitions: shared-element transitions for profile/badge opening.
- Micro-interactions: haptic `light` on taps of primary actions, `success` on request accepted / badge earned.
- Badge earned = a slow, elegant reveal (gold shimmer sweep once, ~900ms), not confetti.
- Respect "Reduce Motion" OS setting.

### 4.7 Components to build first (in `/src/ui`)
`Screen`, `Text` (variants from the type scale), `Button` (primary gold, secondary outline, ghost), `Input`, `Chip`, `Avatar` (supports **Initial avatar**: serif letter on a subtle textured dark disc), `Badge` (the lifestyle badge, see 7.4), `Sheet` (bottom sheet with blur backdrop), `Skeleton`, `Toast`, `Divider`, `IconButton`.
**All screens use only these primitives + tokens.** No inline hex colors or magic numbers.

### 4.8 Navigation
Bottom tab bar (minimal, icons only, active icon in text.primary with a small gold dot below):
1. **Nearby** (discovery: people around + venue mode)
2. **Reels**
3. **Snap** (camera, center)
4. **Circle** (connections + chats + requests)
5. **Profile**

---

## 5. Onboarding: conversational signup

The existing signup/signin stays. After account creation, onboarding continues as a **chat-style conversation**:

- Full-screen dark background. Circle's messages appear on the left in serif type, **one at a time**, with a short typing indicator (600–900ms) before each.
- User answers appear on the right. Answers are **tappable chips**, sliders, or short text, never long forms.
- A thin progress line at the top (no step numbers).
- The user can go back and edit a previous answer by tapping it.
- Tone: warm, confident, slightly witty. Short sentences. Example:
  > "Welcome to Circle. Let's keep this easy."
  > "First, what should people call you?"
  > "Nice to meet you, Aarav. When's your birthday?"
  > "Friday night. Where are we most likely to find you?" → [Rooftop bar] [Club] [Live gig] [Dinner somewhere quiet] [Home, honestly]

### Question set (store in DB as data, not hardcoded, so we can change it)
1. First name, full name (full name hidden until connection)
2. Date of birth (18+ gate)
3. Gender, and who they want to meet
4. City
5. Friday night vibe (single choice)
6. Music taste (multi-select)
7. Scenes they love: clubbing, fine dining, cafes, concerts, travel, fitness, art, sports (multi)
8. Drinking / smoking (single)
9. What they're here for: dating, friends, networking, see where it goes (single)
10. Lifestyle pace: calm ↔ wild (slider 1–5)
11. Budget style for a night out (single)
12. Photos (min 2, in-app upload), with a quick "you look great" style response
13. Instagram handle → verification (Section 6)
14. Location permission (Section 7), asked **last**, with a clear reason:
    > "Circle works best when it knows where you are. We never show your exact location, only roughly how far away you are."

Each answer is saved as it's given (resume if the app is closed mid-onboarding).

---

## 6. Instagram verification

Goal: confirm the user owns the Instagram handle they enter.

Note: Meta shut down the Instagram Basic Display API (Dec 2024). The official "Instagram API with Instagram Login" works only for **professional (business/creator) accounts**. Check Meta's current docs before implementing.

Implement **two methods**:
1. **OAuth (preferred when possible):** "Instagram Login" for professional accounts; read the username from the API and mark verified.
2. **Bio-code method (works for personal accounts):**
   - Backend generates a short code, e.g. `circle-7K2Q`.
   - User adds it to their Instagram bio temporarily and taps "Verify".
   - Backend job checks the public profile bio for the code (via a compliant method / third-party lookup service; retry for up to 10 min).
   - On success: mark `instagram_verified = true`, tell the user they can remove the code.
   - Fallback: manual review queue.

Instagram handle is **only visible to connected users**.

---

## 7. Location, nearby and venues: how it works

### 7.1 Permissions
- Ask for **foreground ("while using")** first. That powers Nearby and Venue mode.
- Ask for **background** later and only if the user opts into "Auto check-in at venues" (needed for automatic badges). Explain why on a custom screen before the OS prompt.
- Android: request `ACCESS_FINE_LOCATION`, then background separately. iOS: `NSLocationWhenInUseUsageDescription` + `NSLocationAlwaysAndWhenInUseUsageDescription`.
- Detect mock/spoofed locations on Android (`location.mocked`) and reject them for check-ins/badges.

### 7.2 Sending location
- App sends location to `POST /location` when open: on launch, when moved > 100m, and at most every 60s. In background (opt-in), use significant-location changes / geofences only, to save battery.
- Server stores:
  - `user_locations` (latest only, one row per user): PostGIS `geography(Point,4326)`, accuracy, updated_at.
  - Live copy in Redis (`GEOADD`) with TTL for fast nearby lookups.
- Users not updated in **30 min** drop out of "Nearby".
- A **Ghost mode** toggle hides the user from Nearby and venues entirely.

### 7.3 Nearby (discovery feed)
- Query: users within **radius R** (default 5 km, adjustable 1–25 km), matching gender preferences, not blocked, not already connected, active in last 30 min.
- Sort by: compatibility score (Section 8), then distance, then badge count.
- **Privacy:** never return coordinates to clients. Return a **distance band** only: "< 1 km", "1–3 km", "3–5 km", "5+ km". Compute on raw location, but round and add jitter before banding so nobody can triangulate someone by moving around.
- Card shows: initial avatar, age, top 3 badges, compatibility %, distance band, "active now" dot.

### 7.4 Venue mode ("Who's here")
- `venues` table: synced from Places API (name, category, center point, **geofence polygon or radius**, city). Categories: club, bar, restaurant, cafe, concert_venue, lounge, event.
- `events` table: time-bound happenings at a venue (e.g., concert: venue_id, name, starts_at, ends_at, category).
- **Check-in logic (server-side):**
  - User location is inside the venue geofence, accuracy ≤ 50m, not mocked.
  - They've been inside for a **dwell time** ≥ 10 min (two location pings at least 10 min apart inside the geofence).
  - Then create a `venue_presence` row (`status = here`, `expires_at = now + 3h`, refreshed while inside).
  - Leaving the geofence for > 15 min ends presence.
- The app shows a subtle banner when the user is at a venue: *"You're at Soho House. 12 people on Circle are here."* → opens Venue view.
- **Venue view:** people currently present, shown with **first name** + age + badges + compatibility. Same request flow.
- User can turn off "Show me at venues" at any time.

### 7.5 Realtime presence
- Socket room per venue: `venue:{id}`. Joins/leaves broadcast so the list updates live.
- Nearby list refreshes via pull-to-refresh + every 60s while on screen (not realtime; cheaper).

---

## 8. Matching / compatibility

No swiping, so matching = **ranking** people the user sees in Nearby and Venue view.

- Onboarding answers are stored per user in `user_answers`.
- Compute a **compatibility score (0–100)** for pairs:
  - Hard filters: gender preference both ways, age range, not blocked.
  - Weighted similarity: scenes (Jaccard, weight 0.30), music (Jaccard, 0.20), lifestyle pace (distance on 1–5, 0.15), intent match (0.15), drinking/smoking compatibility (0.10), shared badges/venues (0.10).
- Keep weights in a config table so they're tunable.
- Compute on the fly for the candidate set (it's small after the geo filter). Cache pair scores in Redis for 1h.
- Show score as a subtle "87% vibe" label, not a big number.

---

## 9. Requests, Circle and chat

- **Request:** user taps "Send request" (optionally with a short note ≤ 140 chars). Rate limit: 20 requests/day, 5/hour (prevents spam; also a future subscription lever).
- Receiver sees it in **Circle → Requests** with the sender's initial/first name, badges, note, compatibility. Actions: **Accept** / **Decline** (silent, the sender is never told "declined").
- Requests expire after 7 days.
- **On accept:** a `connection` is created (both are in each other's Circle), full profiles unlock (full name, photos, Instagram), and chat opens. Haptic success + an elegant reveal of the other person's profile photo.
- **Circle tab:** top segment "Chats | Requests | People". People = all connections in a clean grid of photos.
- **Chat:** text, images, reactions, typing indicator, read receipts, via Socket.IO; messages persisted in Postgres. Push notification when offline.
- **Safety in every chat and profile:** Block, Report, Remove from Circle.

---

## 10. Profile and badges

### 10.1 Profile (as seen by connected users)
Full-bleed photo carousel, serif name, age, city, badge shelf, posts/reels grid, Instagram link.

### 10.2 Profile (as seen by non-connected users)
Large initial avatar, age, **badge shelf**, compatibility, distance band, "Send request" button. That's it. The badges must look desirable, as they're the reason to connect.

### 10.3 Badges
Each badge = a place/event the user has **verifiably** attended. Examples: "Coldplay · Mumbai · Jan 2026", "Tomorrowland 2026", "Regular at Bastian", "10 rooftop bars".

Types:
- **Event badge:** a specific event (concert, festival, match).
- **Venue badge:** visited a venue (and **tiers**: visited → regular (5 visits) → insider (15 visits)).
- **Collection badge:** e.g., "5 concerts this year".

Visual: small, elegant medallion (thin gold ring, category glyph inside, serif label below). Not cartoonish. Gold only when verified; pending badges shown in grey outline.

### 10.4 Badge verification (anti-fake)
A badge is granted when enough signals agree. Build as a BullMQ job that produces a `confidence` score:

| Signal | How | Weight |
|---|---|---|
| **Location at the time** | User had a `venue_presence` (or location pings) inside the venue geofence during the event window | Strong. Required for event badges |
| **In-app live photo** | Photo captured **with the in-app camera only** (no gallery upload), server records capture time + GPS from the device at capture | Strong |
| **Photo content check** | Moderation + labeling (Rekognition labels like stage, crowd, concert, restaurant interior) | Medium |
| **Duplicate check** | Perceptual hash (pHash) vs. existing uploads + reverse-search-style checks to block reused/internet images | Required |
| **Ticket (optional)** | User uploads ticket/QR screenshot; OCR the event name/date | Medium |

Rules:
- Location match + live photo + passes duplicate check → **auto-approve**.
- Photo only (no location match) → **reject** with a friendly message.
- Borderline → **manual review queue** (admin panel, simple web page).
- Users can also claim a badge after the fact within 24h, but only if location pings prove they were there.

---

## 11. Content: posts, reels and snaps

### 11.1 Posts & reels
- Visible to the user's **Circle** only (connected users). (Later: an optional "public to nearby" setting.)
- **Reels:** vertical video up to 60s, recorded in-app or from gallery. Upload directly to Mux/Stream via a signed upload URL → webhook marks ready → HLS playback.
- **Posts:** 1–10 photos, captions, optional tagged venue/badge.
- **Reels tab:** full-screen vertical feed (FlashList, one item per screen, snap paging), preload next 2, autoplay muted-by-default with a tap to unmute. Actions on the right edge: like, comment, share (to someone in your Circle via chat), in thin icons.
- Comments in a blurred bottom sheet.
- All uploads go through moderation before being visible.

### 11.2 Snaps (one-time view)
- Center tab opens the camera immediately (in-app capture only, photo or ≤ 10s video).
- Send to one or more people in the Circle, or post as a **Story** to the whole Circle (visible 24h).
- One-time snaps: the recipient opens once, it disappears. Server deletes the media file right after it's viewed (or after 24h if unopened).
- Media fetched via **short-lived signed URL** (60s).
- **Screenshots:** on Android, set `FLAG_SECURE` on the snap viewer (blocks screenshots). On iOS, detect the screenshot event and notify the sender ("Aarav took a screenshot").
- Snap viewer: full screen, hold-to-view, thin progress bar at the top.

---

## 12. Database schema (PostgreSQL + PostGIS)

Starting point. Adapt to existing tables from the auth work.

```sql
CREATE EXTENSION IF NOT EXISTS postgis;

users (id uuid pk, email, phone, password_hash, created_at, status)  -- existing auth
profiles (user_id pk fk, first_name, full_name, dob, gender, interested_in text[],
          city, bio, ghost_mode bool default false, show_at_venues bool default true,
          instagram_handle, instagram_verified bool default false,
          onboarding_completed bool, updated_at)
profile_photos (id, user_id, url, position, moderation_status, created_at)

onboarding_questions (id, key, prompt, type /*single|multi|slider|text*/, options jsonb, position, active)
user_answers (user_id, question_id, answer jsonb, updated_at, pk(user_id, question_id))

user_locations (user_id pk, geog geography(Point,4326), accuracy_m, is_mocked bool, updated_at)
  -- GIST index on geog
location_pings (id, user_id, geog, accuracy_m, recorded_at)   -- short retention (e.g., 7 days), for badge proof

venues (id, place_provider_id, name, category, geog geography(Point,4326),
        geofence geography(Polygon,4326) null, radius_m int, city, created_at)
events (id, venue_id fk, name, category, starts_at, ends_at)
venue_presence (id, user_id, venue_id, entered_at, last_seen_at, expires_at, status)

badges (id, type /*event|venue|collection*/, venue_id null, event_id null, name, tier, icon_key)
user_badges (id, user_id, badge_id, status /*pending|verified|rejected*/, confidence numeric,
             proof_media_url, proof_captured_at, proof_geog, verified_at)

requests (id, from_user, to_user, note, status /*pending|accepted|declined|expired*/,
          created_at, responded_at, unique(from_user,to_user))
connections (id, user_a, user_b, created_at)   -- store with user_a < user_b
blocks (blocker_id, blocked_id, created_at)
reports (id, reporter_id, target_user_id, target_content_id, reason, status, created_at)

conversations (id, connection_id, created_at)
messages (id, conversation_id, sender_id, type /*text|image|share*/, body, media_url,
          created_at, read_at)

posts (id, user_id, type /*photo|reel*/, caption, venue_id null, badge_id null,
       moderation_status, created_at)
post_media (id, post_id, url_or_playback_id, width, height, duration_s, position)
likes (user_id, post_id, created_at)
comments (id, post_id, user_id, body, created_at)

snaps (id, sender_id, media_key, media_type, created_at, expires_at)
snap_recipients (snap_id, recipient_id, viewed_at, screenshot_at)
stories (id, user_id, media_key, created_at, expires_at)

compatibility_weights (key, weight)
```

Key query (nearby):
```sql
SELECT p.user_id, p.first_name, ST_Distance(l.geog, :me) AS dist_m
FROM user_locations l
JOIN profiles p ON p.user_id = l.user_id
WHERE ST_DWithin(l.geog, :me, :radius_m)
  AND l.updated_at > now() - interval '30 minutes'
  AND p.ghost_mode = false
  AND l.user_id <> :me_id
  -- + gender pref both ways, not blocked either way, not connected
LIMIT 200;
-- dist_m is converted to a band server-side and NEVER returned raw
```

---

## 13. API outline (REST + sockets)

```
Auth (existing)      POST /auth/signup, /auth/signin, /auth/refresh
Onboarding           GET /onboarding/questions · PUT /onboarding/answers/:questionId · POST /onboarding/complete
Instagram            POST /instagram/start (returns code or oauth url) · POST /instagram/verify
Profile              GET /me · PATCH /me · GET /users/:id (returns limited or full view based on connection)
Photos               POST /uploads/sign · POST /me/photos · DELETE /me/photos/:id
Location             POST /location · PATCH /me/privacy (ghost_mode, show_at_venues)
Discovery            GET /nearby?radius=5000 · GET /venues/current · GET /venues/:id/people
Badges               GET /users/:id/badges · POST /badges/claim (with proof) · GET /badges/:id
Requests             POST /requests · GET /requests/incoming · POST /requests/:id/accept · POST /requests/:id/decline
Circle               GET /circle · DELETE /circle/:userId
Chat                 GET /conversations · GET /conversations/:id/messages?cursor=
Posts & reels        POST /posts · GET /feed/circle · GET /feed/reels · POST /posts/:id/like · POST /posts/:id/comments
Snaps                POST /snaps · GET /snaps/inbox · POST /snaps/:id/view (returns 60s signed URL) · POST /snaps/:id/screenshot
Stories              POST /stories · GET /stories/circle
Safety               POST /blocks · POST /reports

Socket events        message:new, message:read, typing, request:new, request:accepted,
                     venue:join, venue:leave, venue:presence_update, snap:new
```

Every endpoint that returns another user's data must go through **one** serializer that decides `limited` vs `full` view based on connection status. Never leak fields by accident.

---

## 14. Privacy, safety and store compliance

- Exact coordinates are never sent to other clients. Distance bands only, with jitter.
- `location_pings` auto-deleted after 7 days (keep only what badge proof needs).
- Ghost mode, hide-at-venues, block, report and delete account are all available from Settings.
- Account deletion deletes media from storage too (App Store requires in-app deletion).
- All uploads moderated before becoming visible.
- Rate limits on requests, messages to new connections, and uploads.
- Age gate 18+. App Store/Play Store rating: 17+/Mature.
- Clear privacy policy explaining location use (required for store review of background location).

---

## 15. Screen list (build in this order)

**Phase 1: Foundation & look**
1. Design system primitives + tokens + fonts (Section 4)
2. Splash: black screen, "Circle" in serif, slow fade. Then conversational onboarding (Section 5)
3. Instagram verification screens
4. Location permission explainer screen

**Phase 2: Discovery & connection**
5. Nearby screen (list of initial cards; optional map toggle with dark style)
6. Venue view + "You're at X" banner
7. Limited profile view + Send request sheet
8. Circle tab: Requests, Chats, People
9. Chat screen
10. Full profile (own + connected)

**Phase 3: Lifestyle & content**
11. Badge claim flow (in-app camera → proof → pending → verified reveal)
12. Badge shelf + badge detail
13. Posts & Reels (create, feed, comments, share to chat)
14. Snap camera, send sheet, snap viewer, Stories

**Phase 4: Hardening**
15. Settings (privacy toggles, blocked users, delete account), notifications, admin review page, analytics, crash reporting (Sentry)

**Later (not now):** Subscription (Circle Black: larger radius, see who viewed you, more requests/day, incognito venue mode, priority in lists). Design the rate limits and feature checks so a `plan` field on the user can unlock them later.

---

## 16. How Claude Code should work on this project

- Inspect existing code first; follow existing patterns and naming.
- TypeScript strict everywhere. No `any` without a comment explaining why.
- Every new screen: uses only `/src/ui` primitives + tokens; has loading (skeleton), empty, and error states designed, not default.
- Test on both iOS and Android sizes (small: iPhone SE / 360dp Android; large: Pro Max).
- Keep features in folders: `/src/features/{onboarding,nearby,venues,badges,requests,circle,chat,reels,snaps,profile}`.
- Backend: one NestJS module per feature, DTO validation on every endpoint, DB migrations for every schema change (never edit the DB by hand).
- Write secrets only to `.env` (never commit). Add `.env.example`.
- Before calling a feature done: does it look premium per Section 4? Does it respect the privacy rules in Section 2?
- When unsure about a product decision, ask. Don't guess.
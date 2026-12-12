# Circle design rules

These rules come from Apple's Human Interface Guidelines and from Emil Kowalski's interface engineering notes. Each rule has its reason, so you can judge cases the list doesn't cover. If a screen breaks a rule, it should be on purpose.

All of it is built into `src/ui`. Use the primitives and tokens there and most of these rules come for free.

---

## 1. Surfaces: two layers

**Content is solid. Glass is only for the layer that floats above content.**

| Layer | What's on it | Surface |
|---|---|---|
| Content | Cards, rows, list items, inputs, chips | Solid: `GlassFill` (non-strong), `GlassCard`, `bg.raised` / `glassCard` with a `line.subtle` border |
| Functional | Tab bar, sheets, toasts, sticky footers, scrolling headers | Frosted glass: `GlassFill strong`, `BlurView`, `glassLine` rim |
| Over photos/video | Buttons and labels on media | Clear glass with a 35% dim (`GlassSurface`, `media.dim`), with light text |

*Why:* glass is for controls that float over content and need to show it moving underneath. When every card is glass, nothing reads as floating, and text sits on an unknown background.

- Use hairlines and spacing instead of boxes. At scroll edges, fade the content (`EasedGradient`) instead of drawing a divider.
- **Reduce Transparency** (iOS) and **Increase Contrast** (iOS/Android) are honoured automatically: glass becomes solid and lines get stronger. Don't add a `BlurView` without checking `isSolidGlass()`.

## 2. Contrast and type

- Every text colour in `tokens.ts` is at least **4.5:1** against every surface it sits on, in both themes. If you add a colour, check it before using it for text.
- Body text is **17pt**. Nothing readable goes below **11pt** (a few purely graphic marks are the exception and carry an accessibility label).
- Text scales with the system text size (Dynamic Type). `Text` limits growth per variant so headings don't break layouts. If you set a custom `fontSize`, growth is capped at 1.4×. Test at the largest size.
- Numbers that change or sit in columns (counts, timers, prices) use `<Text numeric>` so digits don't jiggle.
- Plurals go through `count()` / `noun()` in `src/lib/plural.ts`, never `n + ' people'`.

## 3. Touch

- Every tap target is at least **44×44pt**. Small controls get `hitSlop` (already set on `Tap`, `Button sm`, `Chip`).
- Press feedback: scale to **0.97 over 120ms**, with `usePressScale()`. Under Reduce Motion it becomes an opacity dim.
- Every icon-only button has an `accessibilityLabel`.
- Long-press on a row opens an `ActionSheet`. Destructive actions go last in red, and there's always a Cancel. Ask for confirmation before anything destructive.
- No horizontal swipe gestures inside the tab pager. They fight the pager. Use long-press instead.

## 4. Colour

Circle follows Apple's colour model (HIG › Color, Dark Mode):

- **Day is the default look** (the founder's reference): warm cream page `#F7F3EE`, white cards with a soft warm shadow (`lift()`), near-black text. Night keeps the iOS neutrals (black / `#1C1C1E` / `#2C2C2E`).
- **Peach is the app accent** (terracotta `#AD5F36` in Day, peach `#E8A07A` in Night), **and only for things you can act on or that are selected**: primary buttons, links ("See all"), selected options and tabs, toggles, the text cursor. *Why:* if the accent also colours plain labels, people can't tell what's tappable.
- Tab bar: Home · Discover · (+) · Inbox · Profile, pinned to the bottom; the + opens the create sheet.
- Status words and icons (verified, "you're here", counts, vibe %) are white/grey. Use `mint` for "you're in / going", `state.live` for "here now", and `state.danger` for errors. Each colour means one thing.
- **Never rely on colour alone.** Every coloured dot has a word next to it ("Live", "You're here"), or the same meaning in its accessibility label (the avatar's active dot says "active now").
- Every colour has dark, light and Increase Contrast versions in `tokens.ts`. Add new colours there, never inline.
- **One or two violet primary buttons per view, never a row of them.** Repeated per-row actions ("Join", "Accept", "Pick") are `secondary`.
- No emoji used as icons in the interface. Use `Icon`. Emoji the user picks (reactions, meme captions, the chat emoji keyboard) are content and stay.

## 5. Copy

- Errors say what happened and how to fix it: "That didn't go through. Check your connection and try again." Not "Something went wrong."
- Short sentences. No exclamation marks on errors.

## 6. Motion

**Speed.** Interface motion stays **under 300ms**. Exits are faster than entrances.

**Easing.** Use the curves in `src/ui/motion.ts`, never the defaults:
- `ease.out` for things appearing (fast start, gentle settle)
- `ease.inOut` for things moving from one place to another
- `ease.sheet` for sheets

*Why:* built-in ease-in makes things feel slow to respond, and linear motion feels mechanical.

**Springs** use `{ duration, dampingRatio }` (`spring`, `momentum`, `soft` in tokens). Use them for anything the finger drags or flicks. A drag that is let go keeps its speed: `project()` picks the resting point and `rubberband()` resists past the edges.

**Frequency gate: how often does someone see this?**

| How often | What to do | Example |
|---|---|---|
| Tens of times a day | **No entrance animation** | Home places, chat rows, requests, squad, Explore lists |
| Sometimes | A quick fade or rise: `enter.fade`, `enter.rise`, staggered with `riseAt(i)` (30–80ms apart, capped) | Detail screens, panels, empty states |
| Rarely, and it matters | A considered moment, a spring is fine | Badge earned, request accepted, onboarding |

*Why:* an animation that charmed on the first view gets in the way on the fiftieth.

- Lists that reorder use `layout={reflow}` so items glide into place instead of jumping.
- Build layout animations at **module level** (as in `motion.ts`), never inline in render.
- Every animation respects **Reduce Motion** (`.reduceMotion(ReduceMotion.System)` is already on the presets; screen pushes become fades).
- Fades over photos use `EasedGradient` (13 stops on an eased curve) instead of a 2-stop gradient, which shows a visible band.

**Animate transform and opacity only.** The one exception is a progress fill: it may animate `width` because it is absolutely positioned and has no children, so nothing else is laid out again. Every progress bar (stories, highlights, snaps, montage, onboarding, password meter) is built that way. Page dots move one pill with `translateX` instead of growing a dot.

**Interruptions.** Anything in motion can be grabbed, tapped again or cancelled:
- Animate from the current value, never from a fixed start. `Sheet` reverses from wherever it is if it's reopened while closing.
- A "finished" callback only acts if the animation really finished (`if (finished)`), so a cancelled animation never fires its follow-up.
- Change state on the tap, not after an animation. If something must wait a beat (a chip filling before onboarding moves on), keep the timer in a ref and **cancel it on the next tap and on unmount**.
- Timers belong to the screen they affect. A share sheet that waits for a screen to settle runs from that screen, so leaving first cancels it.
- Timed things pause when held. Stories and highlights pause on press-and-hold and while you type a reply. One clock drives both the bar and the advance, and a resume runs only the time that was left.
- Anything that can end in more than one way (a timer, a swipe, a tap) ends exactly once. `InAppBanner` guards its hand-off so a late timer can't skip the next banner.

## 6b. Layout stability

Nothing on screen should jump once it has appeared.
- **Skeletons are the size of what replaces them**: same row padding (`SkeletonPersonRow dense` for chat rows), same tile height, same text-line boxes.
- **`Button` keeps its width while loading**: the label stays (invisible) and the spinner sits on top.
- **`Input validates`** reserves the error line before there's an error, so typing a bad email doesn't push the form down.
- **Late banners float.** The "You're at…" and "Who's here" banners float over the list (with matching bottom padding) instead of pushing the list down when location resolves.
- **Filter and radius changes keep the old results** (`placeholderData: (prev) => prev`) until the new ones arrive, instead of blanking to a skeleton.

## 6c. Worst-case data

Layouts are checked against the worst real data, not the nicest:
- **Names in rows, tiles and headers have `numberOfLines`**, and their column has `flexShrink: 1` / `minWidth: 0`, so a long name truncates instead of pushing buttons off screen. The age after a name is a separate text that never shrinks. Detail-screen titles and prose wrap instead.
- **Initials are whole characters.** Use `firstGrapheme` / `initialOf` from `src/lib/initial.ts`, never `slice(0, 1)`, which cuts an emoji or accented letter in half. An avatar with no name shows a person glyph, not an empty disc.
- **Developer switch:** in a development build, Settings › Developer › *Worst-case data* triples every text and hides every photo across the app (`src/ui/stress.ts`). Turn it on and walk through a screen before calling it done. Release builds never read it.

## 7. Keyboard

- Screens with an input at the bottom use `KeyboardAvoidingView` from **react-native-keyboard-controller** (`behavior="padding"`), so the input moves with the keyboard frame by frame.
- `Sheet` keeps React Native's own `KeyboardAvoidingView`, because keyboard-controller is unreliable inside a `Modal` on Android.

---

### Checklist before calling a screen done

1. Content solid, glass only on bars, sheets and media?
2. Text 11pt or larger, contrast checked, still OK at the largest text size?
3. Every target 44pt or larger, every icon button labelled?
4. Violet only on things you can tap or that are selected, and at most two violet buttons? No meaning carried by colour alone?
5. Lists seen daily have no entrance animation? Motion under 300ms with the shared curves?
6. Loading, empty and error states designed, errors saying how to fix?
7. Nothing jumps when data, errors or banners arrive? Skeletons the same size as the content?
8. Still holds with *Worst-case data* on (long names, no photos, huge counts)?
9. Every timer and animation can be interrupted: tapped again, held, or left mid-way?

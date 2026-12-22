# Sign-in Page Hero Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the library-photo hero on the sign-in page with the owner's calm hero: text, then a quiz phone mockup with a streak card and a wallet card. The sign-in card stays on the right.

**Architecture:**
- Two new components hold the hero, in `src/components/auth/`. `AuthShell` renders them in its left column, or below the form under 1024px.
- Sizing uses CSS container queries, so the headline fits its column and the phone scene scales as one unit.
- One headless-Chrome script checks the result by measuring the rendered page at seven sizes, in light, dark, reduced-motion and fonts-blocked modes.

**Tech Stack:**
- TanStack Start/Router and React 19.
- Tailwind v4 (`dark` variant is `.dark *`), plus a small block in `src/styles.css`.
- `lucide-react` icons.
- Node 26, using the Chrome DevTools Protocol over the global `WebSocket`.

**Spec:** `docs/superpowers/specs/2026-12-19-sign-in-hero-design.md`. Executors read both documents.

## Global Constraints

**Copy and colours**
- Copy is used verbatim from the spec, including "ተማር፣ ተለማመድ፣ አትርፍ።".
- The spec's colours are written as literal hex in Tailwind arbitrary values (`bg-[#F6F8F4]`). Never use palette classes such as `emerald-600` in the hero: the theme engine rewrites `--color-*` variables.

**Fonts**
- Headings use `"Space Grotesk"`; body text uses `Inter`; Amharic uses `"Noto Sans Ethiopic"` with `lang="am"`.
- Space Grotesk loads only through the `/login` and `/register` route `head().links`.

**Content rules**
- Wallet: 1,240 XP and 155 ETB. Derive ETB as `WALLET_XP / XP_PER_ETB`, with `XP_PER_ETB` from `src/lib/withdrawal-data.ts`.
- Format numbers with `Intl.NumberFormat("en-US")` so the server and the browser render the same text.
- Icons are SVG only (lucide). No emoji anywhere in the hero.
- The phone scene is decorative: one `role="img"` with an `aria-label`, and nothing in it is focusable.

**Code and process**
- Keep each file's existing line endings: check CRLF/LF before editing.
- Do not commit; the owner hasn't asked.
- Never start a second dev server (PGlite lock). Tests use the running one on `http://localhost:3002`, overridable with `S2E_BASE_URL`.

## Review Focus

Each item below has a check in Task 1's script.

1. **Google Fonts blocked or slow**, which is common on weak connections. Fallback fonts must not push the answers under the streak card or cause sideways scroll.
2. **Smallest phones (320×640).** No sideways scroll, the cards stay clear of the quiz, and the 3-step row wraps with each arrow kept next to its pill.
3. **The owner's own link and the special panels.**
   - `/login?redirect=/profile` shows the new hero.
   - `/login?redirect=/leaderboard` still shows the leaderboard panel, not the hero.
4. **Server and browser render identical text** ("1,240", "155"). The console shows no hydration warning.
5. **Reduced motion leaves everything visible.** `animation-name: none` and `opacity: 1`, so nothing is left stuck at the first animation frame.

---

### Task 1: The hero on the sign-in page

**Files:**
- Create:
  - `scripts/lib/headless-chrome.mjs`
  - `scripts/test-sign-in-hero.mjs`
  - `src/components/auth/quiz-phone-mockup.tsx`
  - `src/components/auth/sign-in-hero.tsx`
- Modify:
  - `src/components/auth-shell.tsx`, which covers the background, `SpatialHeroShowcase` (L187-425), the left section (L821-953) and the compact banner (L957-1011);
  - `src/styles.css`, at the `s2e-auth-*` block (L2732-2820);
  - `src/routes/login.tsx` and `src/routes/register.tsx`, in `head()`;
  - `package.json`, in `scripts`.

**Interfaces:**
- **Produces in `scripts/lib/headless-chrome.mjs`:**
  - `launchHeadlessChrome({ width, height }): Promise<{ cdp, close }>`
  - `cdp.send(method, params)`, `cdp.eval(expr)` and `cdp.on(event, fn)`, the same shapes as the `CdpClient` in `scripts/test-mobile-e2e.mjs`.
  - It uses a temporary profile and `CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"`.
- **Produces in `quiz-phone-mockup.tsx`:** `export const WALLET_XP = 1240` and `export function QuizPhoneMockup(): JSX.Element`.
- **Produces in `sign-in-hero.tsx`:**
  - `export function SignInHero(): JSX.Element`
  - `export const heroFontLinks = [{ rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&display=swap" }]`
- **DOM hooks the test reads:**
  - On the hero section: `data-hero="root"`.
  - On the text column: `headline` (an `h2`), `headline-accent` (the "Get paid for studying." span), `badge`, `amharic`, `paragraph` and `steps`.
  - On the phone: `phone` (the 280×560 frame), `question`, `answer` ×4 (with `data-selected="true"` on Mitochondria), `progress-track`, `progress-fill` and `xp-pill`.
  - On the cards: `card-streak` and `card-wallet`.
  - Every fading element also carries `data-hero-anim`.
  - In `AuthShell`: `data-auth="form-column"` on the form section, and `data-auth="redirect-panel"` on the Leaderboard/Rewards panel.

- [ ] **Step 1: Write the failing check `scripts/test-sign-in-hero.mjs`**

Setup:
- Use `makeHarness()` from `scripts/lib/test-kit.mjs`.
- If `fetch(BASE + "/login")` is not 200, exit 1 with "start npm run dev first".
- Sizes: `[[1201,743],[1440,900],[1024,768],[768,1024],[390,844],[360,740],[320,640]]`.
- `rect(sel)` is `getBoundingClientRect` and `hit(a,b)` is a rectangle intersection test.

At every size on `/login?redirect=%2Fprofile`, after `document.fonts.ready` and a 900 ms wait for the fade-up:
- **`no side scroll`:** `scrollWidth <= innerWidth`.
- **`old hero gone`:** no `img[src*="ethiopian-campus-library"]` and no text "Verified Settlement".
- **`cards clear`:**
  - neither card hits `question`, any `answer`, or `xp-pill`;
  - the two cards don't hit each other.
- **`order`:**
  - At 1024 and wider: the hero is left of the form column, and the form column's top is at most 140.
  - Below 1024: the form column's top is above the hero's top.
- **`headline one line`:** at 1024 and wider, the accent's height is at most 1.2 × its computed `line-height`.

Once, at 1201×743:
- **`sign in visible`:** the `button[type=submit]` "Sign in" has `bottom <= 743` with no scroll.
- **`copy`:** the hero's `innerText` contains each of these strings:
  - "For Ethiopian high school & university students"
  - "Pass your exams."
  - "Get paid for studying."
  - "ተማር፣ ተለማመድ፣ አትርፍ።"
  - "Practice mock exams and flashcards, earn XP for every lesson you finish, and turn your XP into real money."
  - "Study", "Earn XP" and "Cash out to Telebirr or CBE"
  - "Biology · Mock 3" and "7 / 20"
  - "Which organelle makes most of the cell's energy (ATP)?"
  - "Nucleus", "Mitochondria", "Ribosome" and "Golgi body"
  - "+20 XP", "14-day streak" and "Mock score 94%"
  - "YOUR WALLET", "155 ETB" and "1,240 XP"
  - "Cash out · 0% fee" and "8 XP = 1 ETB · Example account"

  It must not contain "Start studying free".
- **`no emoji`:** the hero's `innerText` doesn't match `/\p{Extended_Pictographic}/u`.
- **`exact colours (light)`:** computed values equal:

  | Element | Property | Value |
  |---|---|---|
  | page root | `background-color` | `rgb(246, 248, 244)` |
  | `headline` | `color` | `rgb(18, 32, 26)` |
  | `headline-accent` | `color` | `rgb(11, 107, 69)` |
  | `badge` | `background-color` | `rgb(227, 241, 233)` |
  | `badge` | `color` | `rgb(11, 90, 58)` |
  | `amharic` | `color` | `rgb(59, 74, 67)` |
  | `paragraph` | `color` | `rgb(74, 88, 82)` |

- **`fonts`:**
  - `headline` font-family starts with `"Space Grotesk"`, `amharic` contains `Noto Sans Ethiopic`, and `paragraph` starts with `Inter`.
  - `document.fonts.check('700 60px "Space Grotesk"')` is true.
- **`sizes`:**
  - `phone` measures 280×560, within ±1.
  - `headline` font-size is at most 60px.
  - `amharic` is 20px; `paragraph` is 18px with a 28.8px line-height.
- **`quiz`:**
  - `progress-fill` width divided by `progress-track` width is 0.35, within ±0.01.
  - Exactly one `answer[data-selected="true"]`; its text is "Mitochondria" and it contains an `svg`.
- **`contrast (light)` and `contrast (dark)`:** every text node in the hero has a ratio of at least 4.5. The `headline` needs at least 3. The effective background is found by compositing `background-color` up the ancestors. For dark mode, add `dark` to `<html>`.
- **`cards clear (dark)`:** the same test as `cards clear`, with `.dark` set.
- **`motion on`:** `headline` has an `animation-name` other than `none`.
- **`no hydration errors`:** console and `Log.entryAdded` messages collected from the first load don't match `/hydrat|did not match/i`.

Separate runs:
- **`reduced motion`:**
  - Run `Emulation.setEmulatedMedia({ features: [{ name: "prefers-reduced-motion", value: "reduce" }] })`, then reload.
  - Every `[data-hero-anim]` has `animation-name` `none` and opacity `"1"`.
- **`fonts blocked`:**
  - Run `Network.setBlockedURLs({ urls: ["*fonts.googleapis.com*", "*fonts.gstatic.com*"] })`.
  - At 1201×743 and 320×640, `cards clear` and `no side scroll` still pass.
- **`redirect panels`:**
  - `/login?redirect=%2Fleaderboard` has `[data-auth="redirect-panel"]` containing "See where you rank nationally".
  - That page has no `[data-hero="root"]` at 1201 wide.
- **`register`:** `/register` has `[data-hero="root"]`.
- **`demo sign-in`:** on `/login?redirect=%2Fprofile`, clicking the button whose text starts "Abebe" leads to `location.pathname === "/profile"` within 5 s.

Also add `"test:sign-in-hero": "node scripts/test-sign-in-hero.mjs"` to `package.json`.

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm run test:sign-in-hero`
Expected: the `old hero gone`, `copy` and hook-based checks FAIL; `register` and `demo sign-in` may pass.

- [ ] **Step 3: Build `QuizPhoneMockup` in `src/components/auth/quiz-phone-mockup.tsx`**

**Geometry (em at 16px, so scale 1):**
- Scene: 27em × 38em, `.s2e-phone-scene`.
- Phone: left 3.5em, top 0, 17.5em × 35em, radius 2.5em, `#12201A`, 0.625em bezel, soft shadow.
- Green shape: `#E3F1E9`, radius 3em, behind the phone and a little larger than it.
- Screen layout, top to bottom:
  - notch;
  - header at 2.5em;
  - progress bar at 4em, 35% `#0B6B45`;
  - question at 5.5em: 17px, weight 600, clamped to 3 lines with a fixed height;
  - answers in fixed slots from 10.75em: 2.875em tall with 0.625em gaps;
  - "+20 XP" pill (`#FBF0D4` / `#7A4F00`) at bottom-left, 2em above the bottom.
- `card-streak`: left 0, top 26.125em, 11.25em × 3.75em, radius 1.125em, with a lucide `Flame`.
- `card-wallet`: right 0, top 27.5em, 12.5em × 10.5em. Its "Cash out · 0% fee" bar is 2.75em tall, `#0B6B45` with white text.

These fixed slots keep the cards clear of the content at any scale and with any font.

**Dark mode:** use `dark:` hex variants: screen `#0F1914`, cards `#16221C`, selected answer border `#5ED29C`. The contrast check decides the final values.

**Screen-reader label:** `aria-label="Example: a Biology mock exam on Study2Earn, question 7 of 20, Mitochondria selected; a 14-day streak and a wallet with 1,240 XP worth 155 ETB"`.

- [ ] **Step 4: Build `SignInHero` and `heroFontLinks` in `src/components/auth/sign-in-hero.tsx`**

- **Structure:** a `<section data-hero="root" aria-labelledby="sign-in-hero-title" className="s2e-hero …">` holding the items in the spec's order with a 24px gap. The steps are an `<ol>`, and each arrow (lucide `ArrowRight`, `aria-hidden`) sits inside the `li` before pills 2 and 3.
- **Dark mode** (page `#0E1512`):

  | Element | Dark value |
  |---|---|
  | headline | `#EEF4F0` |
  | accent | `#5ED29C` |
  | badge | `#173326` / `#9BE3BE` |
  | Amharic | `#C8D5CD` |
  | paragraph | `#AEBDB5` |
  | step pills | `#15201A` / `#26352D` |

- **Fade-up:** put `data-hero-anim` and the class `s2e-hero-rise` with `style={{ "--rise-i": n }}` on each item, then the phone.
- **Fonts:** in `login.tsx` and `register.tsx`, add `links: heroFontLinks` to `head()`.

- [ ] **Step 5: Add the CSS block to `src/styles.css`, replacing the dead `s2e-auth-*` rules**

- **Container sizing:** `.s2e-hero` and `.s2e-phone-stage` each get `container-type: inline-size`.
- **Headline:** `.s2e-hero-title { font-size: clamp(40px, calc(100cqw / var(--fit, 10)), 60px); line-height: 1.05 }`. Calibrate `--fit` in the browser until `headline one line` passes at 1024 with no more than 4% spare.
- **Phone scene:** `.s2e-phone-scene { font-size: clamp(10px, calc(100cqw / 27), 16px) }`.
- **Fade-up:** `@keyframes s2e-hero-rise` animates from `opacity: 0; translateY(14px)`. `.s2e-hero-rise` runs it for 640ms with `cubic-bezier(.22,1,.36,1) both` and a delay of `var(--rise-i)` × 70ms.
- **Reduced motion:** inside `@media (prefers-reduced-motion: reduce)`, `.s2e-hero-rise { animation: none }`.
- **Dead rules:** delete `s2e-auth-ken-burns`, `s2e-auth-aurora` and `s2e-auth-float-a/-b`, together with their reduced-motion entries. Keep `s2e-auth-ticker-enter`: the header strip uses it.

- [ ] **Step 6: Rework `AuthShell` in `src/components/auth-shell.tsx`**

**Page frame**
- Set the root background to `bg-[#F6F8F4] dark:bg-[#0E1512]`.
- Delete the pattern div and both aurora divs.
- Set the header, main and footer widths to `max-w-[1160px]`.

**Grid**
- `grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,492px)] lg:gap-14`.
- Hero cell: `order-2 lg:order-1`. When `redirectContext` is set, render the existing redirect markup unchanged, wrapped in `hidden lg:block` with `data-auth="redirect-panel"`. Otherwise render `<SignInHero />`.
- Form section: `order-1 lg:order-2` with `data-auth="form-column"`.

**Removals**
- Delete `SpatialHeroShowcase`, `AUTH_PAYOUT_FEED`, `BANK_STRIP`, the payout timer and state, `compactPayout`, the compact banner, the trust line and the photo import.
- Remove any imports this leaves unused; eslint will list them.

- [ ] **Step 7: Run the check until it passes**

Run: `npm run test:sign-in-hero`
Expected: every check `ok`, and exit code 0. Fix the code, not the test. A check changes only if it contradicts the spec, and then say so in the report.

### Task 2: Whole-page verification

**Files:** none new. This task fixes only what it finds.

- [ ] **Step 1:** Run `npx eslint <changed files>`. Expected: 0 errors and no new warnings.
- [ ] **Step 2:** Run `npx tsc --noEmit -p .`. Expected: no errors in the changed files. Report any errors elsewhere as pre-existing.
- [ ] **Step 3:** Run `npm run test:platform-auth` and `npm run test:themes`. Expected: both pass, as before.
- [ ] **Step 4:** Run `npm run build`. Expected: exit 0. This also covers the container-query CSS in the production bundle.
- [ ] **Step 5:** In the owner's Chrome, open `localhost:3002/login?redirect=%2Fprofile` at their window size (1201×743).
  - Take a light screenshot at the top of the page and a second after scrolling to the phone. Then do the same in dark mode with the header toggle, and set it back afterwards.
  - Check the console for errors.
  - Close the tab.

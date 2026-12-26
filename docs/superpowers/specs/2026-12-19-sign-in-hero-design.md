# Sign-in page hero redesign: design

Date: 2026-12-19. Status: waiting for approval. Size: small change (one section of one page).

## Intent

The owner wants the hero on the sign-in page to look clean, calm and modern. The library photo, its
floating cards, the payout ticker and the stat pills go. In their place comes the design in the spec
below: a badge, a two-line headline, an Amharic line, a paragraph, a 3-step row, and a phone mockup
showing a Biology quiz, with a streak card and a wallet card.

The sign-in page is `AuthShell` in `src/components/auth-shell.tsx`. `/login` and `/register` both
use it. The spec was written as a landing-page hero, and the owner chose to put it on the sign-in
page instead of the home page (`/`).

## Decided by the owner

- **Page:** the sign-in page (the `AuthShell` behind `/login` and `/register`), not the home page.
- **Layout ("Text, then phone"):**
  - Left half, in the spec's order: badge, headline, Amharic line, paragraph, 3 steps, then the phone
    with its two cards.
  - Right half: the sign-in card, at the top where it is now.
  - On a 1201×743 window (the owner's), the phone's lower half and its two cards need one scroll.
- **Spec as written:** content, copy, colours, sizes, fonts and rules come from the spec below. That
  includes the 1160px content width and the 56px column gap.
- **Buttons dropped:** the spec's two buttons ("Start studying free", "See how it works") are not on
  this page, because the sign-in form is right beside the hero.

## Approaches considered

1. **Text, then phone on the left; form on the right. PICKED.**
   - Gain: every element stays full size and in the spec's order, and the sign-in card does not move.
   - Cost: on short laptop windows the lower half of the phone needs a scroll.
2. **Phone on the left; badge, headline and Amharic line above the form.**
   - Gain: the whole phone is visible at once.
   - Cost: the headline shrinks to about 40px, and the Sign in button drops about 180px, below the
     bottom of a 743px-tall window.
3. **The spec's hero exactly, on top, with the sign-in card below it.**
   - Gain: closest to the spec's look.
   - Cost: returning students have to scroll down to sign in.

## Builder's calls (the owner can correct any)

**Which views get the hero**
- **Same hero on all three views:** Create account and Forgot password get the same hero, because
  they share the shell.
- **Leaderboard and Rewards panels unchanged:** these special panels appear instead of the hero when
  `redirect` is `/leaderboard` or `/rewards`. They are rarely seen. `/profile` and every other
  redirect get the new hero.

**What goes and what stays**
- **Page background:** it becomes #F6F8F4. The sky gradient, dotted pattern and drifting colour
  blobs go.
- **Unchanged:** the header, the sign-in, sign-up and forgot-password forms, and the footer.
- **Also removed:**
  - the "Trusted by 14,800+ … Scrypt & HttpOnly" line;
  - the phone/tablet banner above the form, which also shows the library photo;
  - the CSS and timers that only these pieces used.
- **Photo file:** `src/assets/ethiopian-campus-library.jpg` stays in the repo. Nothing imports it any
  more, so it is no longer shipped.

**Layout and type**
- **Phones and tablets (under 1024px):** the sign-in card comes first, under the top bar. The whole
  hero follows below it in the spec's order, text then phone. Sign-in stays one tap away on small
  screens.
- **Headline size:** 60px on desktop and 40px on phones. Where the laptop column is narrower, it
  scales down only enough to keep "Get paid for studying." on one line.
- **Headline tag:** it looks exactly like the spec's H1 but is an `h2` in the markup. "Welcome back"
  on the card stays the page's main heading for screen readers.
- **Column alignment:** the columns are top-aligned, not centred. Otherwise the taller left column
  would push the form down.

**The phone mockup**
- **One picture:** the phone and both cards scale together as a unit, so the cards keep their exact
  positions at every width.
- **Not interactive:** none of it is clickable, so the "Cash out" button in the picture is not a
  real button. Screen readers get a one-line description of the picture.
- **Wallet maths:** ETB is worked out from the app's own rate (`XP_PER_ETB = 8` in
  `src/lib/withdrawal-data.ts`), so the card can't drift from 1,240 XP = 155 ETB.

**Colours, dark mode and fonts**
- **Colours:** the hero uses the spec's exact hex colours, so it stays green whatever theme is
  chosen in Admin → Appearance. The theme engine recolours palette classes such as `sky-600`, not
  literal hex values. The sign-in card keeps following the theme.
- **Dark mode:** the page has a toggle, and the spec gives no dark colours. Dark mode gets matching
  dark tones for the background, text, pills, cards and phone screen, with the same layout.
- **Fonts:**
  - Space Grotesk loads only on `/login` and `/register`, through the route `head()` links.
  - Inter and Noto Sans Ethiopic already load site-wide (`__root.tsx`).
  - The hero sets Inter explicitly, so a theme font cannot replace it.

## Non-goals

- No change to the home page (`/`) hero.
- No change to sign-in behaviour, validation, the forms, the header or the footer.
- No restyle of the sign-in card.

## Done when (checked in the browser, not assumed)

- **Sizes checked:** at 1201×743, 1440×900, 1024×768, 768×1024, 390×844 and 360×740:
  - the layout is as described above;
  - there is no sideways scroll;
  - neither card overlaps the question, the answers or the "+20 XP" pill. This is checked by
    measuring element boxes, not by eye.
- **Screenshots:** light and dark, at the owner's window size.
- **Contrast:** every text and background pair in the hero is at least 4.5:1 (3:1 for the large
  headline), in both modes.
- **Reduced motion:** with prefers-reduced-motion forced on, nothing animates.
- **Sign-in still works:** a demo sign-in lands on `/profile`.
- **Code checks:** eslint and tsc are clean on the changed files, and the existing auth tests pass.

## Left to the builder

- Exact card offsets within the rules.
- Spacing details.
- Dark-mode hex values.
- Fade-up timing and stagger.
- File split: a new hero component next to `auth-shell.tsx`, plus a small CSS block in
  `src/styles.css`.

## The spec (owner's text, verbatim)

> Redesign the hero section of my Study2Earn landing page. Make it clean, calm and modern. Remove the
> old background photo of the library and the 3 floating cards.
>
> LAYOUT
> - Full-width section, soft light background #F6F8F4, min-height ~760px, content centered with
>   max-width 1160px.
> - Two columns on desktop (left: text, right: phone mockup), gap 56px. On mobile, stack them (text
>   first, phone below).
>
> LEFT COLUMN (top to bottom, 24px gap)
> 1. Small pill badge: green dot + "For Ethiopian high school & university students" (bg #E3F1E9,
>    text #0B5A3A, 14px, semibold, fully rounded).
> 2. H1, font "Space Grotesk", 60px desktop / 40px mobile, line-height 1.05, color #12201A: "Pass
>    your exams." then on a new line in brand green #0B6B45: "Get paid for studying."
> 3. Amharic line, font "Noto Sans Ethiopic", 20px, semibold, #3B4A43: "ተማር፣ ተለማመድ፣ አትርፍ።"
> 4. Paragraph, 18px, line-height 1.6, #4A5852, max-width 500px: "Practice mock exams and
>    flashcards, earn XP for every lesson you finish, and turn your XP into real money."
> 5. Two buttons (52px tall, 14px radius):
>    - Primary: "Start studying free" (bg #0B6B45, white text)
>    - Secondary: "See how it works" (white bg, 1.5px border #CBD7D0, dark text)
> 6. A 3-step row of small white pills with arrows between them: [1] Study → [2] Earn XP → [3] Cash
>    out to Telebirr or CBE. Each pill: white bg, 1px border #E1E8E3, 12px radius, a small numbered
>    square (green tint for 1 and 3, gold tint #FBF0D4 with #7A4F00 text for 2).
>
> RIGHT COLUMN – PHONE MOCKUP
> - A soft green rounded shape (#E3F1E9, 48px radius) behind the phone.
> - Phone: 280×560px, dark frame #12201A, 40px radius, soft shadow. Inside a white screen showing a
>   quiz:
>   - Header: "Biology · Mock 3" (left) and "7 / 20" (right, green)
>   - Thin progress bar, 35% filled in green
>   - Question: "Which organelle makes most of the cell's energy (ATP)?"
>   - 4 answer options as bordered rounded boxes: Nucleus, Mitochondria (selected: green border,
>     light green bg, check icon), Ribosome, Golgi body
>   - At the bottom left: a gold pill "+20 XP" (bg #FBF0D4, text #7A4F00)
> - Floating card 1 (left side, lower part of the phone, must NOT cover the question or the
>   answers): flame icon + "14-day streak" / "Mock score 94%". White, 18px radius, soft shadow.
> - Floating card 2 (bottom right, overlapping the phone edge, must NOT cover the +20 XP pill): "YOUR
>   WALLET" label, big "155 ETB" with small "1,240 XP" next to it, a green button "Cash out · 0%
>   fee", and small text "8 XP = 1 ETB · Example account".
>
> RULES
> - Numbers must be consistent: 1,240 XP ÷ 8 = 155 ETB.
> - Use SVG icons, no emojis.
> - Fonts: Inter for body text, Space Grotesk for headings, Noto Sans Ethiopic for Amharic (load from
>   Google Fonts).
> - Make sure all text has good contrast and buttons are at least 44px tall.
> - Fully responsive, and keep the floating cards from overlapping important text on any screen
>   size.
> - Add a subtle fade-up animation on load, and turn it off when prefers-reduced-motion is set.

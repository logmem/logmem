# Dashboard theme: Horizon + Trail

Date: 2026-12-26. Status: direction chosen by the operator ("use horizons + trail"). Then: "finish the entire app in that theme, inbox, activities, all dashboard pages".

Mock: https://claude.ai/artifact/Ctu1dw8dA44bWxApPvt3eh (page "Whole app"). The mock uses sample data. It is a picture of the result, not code to copy.

## Goal

Every Next.js dashboard page looks like it belongs to the homepage: landscape, serif titles, soft cards. The Brief opens with what needs the person and shows how that work reached them.

## Approaches

- **Horizon.** The landscape opens the Brief. Same order as the old Brief.
- **Desk.** The queue leads. Fast, but plain.
- **Trail.** A handoff line leads. Distinctive, but it needs new data.

Chosen: Horizon, with the handoff line of Trail inside its hero.

## Not in scope

- No feature, permission, URL, stored data or price changes.
- No feature is removed. The movable chart cards stay.
- No new paid service and no new font or picture library.
- The vanilla dashboard does not change.

## Theme rules for all pages

1. **Tokens first.** Use the variables in `public/ds/tokens/logmem.css`. Card corners use `--radius-pane` (28px), nested cards 20 to 24px, controls `--radius-control` (12px), chips `--radius-pill`. Add a missing value as a token, not in a page.
2. **Cards.** `--surface`, a soft shadow, no outline. Rows inside a card use one hairline between them. Do not put an outlined box in a card.
3. **Page band.** Each page opens with a short landscape band: the page name as the only h1 in Newsreader, one plain sentence with live counts, and the page actions at the right. The first card overlaps the band by about 54px. The page name matches the menu label.
4. **Band picture.** Reuse `/home-assets/ridges-morning.svg`. Add one night version for the dark theme. One still file each, no drawing code. A light veil keeps the text readable. Text contrast is at least 4.5:1.
5. **Menu.** The side menu has no box or border and sits on the page background. The current page uses the teal tint. All current links stay in reach on desktop: the mock shows "More" only to save space. The phone tabs stay as they are.
6. **Buttons.** One near-black main button for each view. Others are outlined. Links and selected items are teal.
7. **Type.** Newsreader for the h1, card titles and large numbers. Inter for the rest. JetBrains Mono only for ids and code. Nothing under 12px.
8. **Agents.** Show the agent's logo where the app has one, on a light tile in both themes.
9. **States.** Loading, empty, error, partial and no-access states use the same band and cards. Unavailable data says so. It never shows as zero. A loading page keeps the band size, so nothing jumps.
10. **Motion.** Short and optional. Nothing starts hidden. Respect reduced motion.
11. **Sizes.** Check 390, 768, 1024 and 1440px. Touch targets are at least 44px on a phone. Dense views (board, tables, schedule) may use smaller padding, but not smaller text.

## Brief

Order: hero with the next item, the handoff line, four tiles, notices (import banner, approval receipt, partial-data notice, setup and seed card), Needs your attention, Agents beside Oldest open request and Recent, three chart cards, Waiting on your team, About these numbers.

- **Title.** "Four things need you." from the count. "Nothing needs you now." at zero. The page still has the name "Brief" in the document title and above the title.
- **Sum.** Decisions + Tasks + Reviews = total. The total is always the sum.
- **Next item.** Oldest decision, then oldest task, then oldest review, as in `topNeed` of `public/app/brief-model.js`. Its button opens the existing page. An answer is never saved from the hero.
- **Tiles.** Needs you, Overdue, Agents active, Next milestone, as in `briefTiles`. Reuse those rules. Do not write new ones.
- **Oldest open request.** As in `handoffInFlight`, with due state.
- **Charts.** Plan completion, 7-day activity, Event mix or Clients. Cards can be reordered by mouse and keyboard, and the order is saved as before. Each chart has labels and a text form.
- **Phone.** The handoff line is vertical. Attention cards come before the charts.

### Handoff line data

Show it only for the next item, and only from its own log.

- Read the log of the job of the next item, newest first, limit 50. This is one extra read. It must not delay the page: stream it or leave it out if it fails.
- Take entries before the ask. Join entries in a row by the same author. Show the last three authors, each with its latest entry summary and time.
- Then show "You" with how long it has waited. Then the asker with "Gets your answer".
- Do not guess what comes later. Do not call a step a handoff unless the entry kind is a handoff.
- With no job, or no earlier author, show only asker, You, asker.
- Summaries are written by agents. Show them as text, shorten them, and never render them as markup.

### 7-day activity data

The old chart counts only the 12 latest updates, so it is wrong for a busy space. Count `lm:{space}:activity` (a sorted set by time) for each of seven days through the viewer's read-only runner. If the index is missing or not complete, say "partial". Event mix must use the same seven days, or say which entries it counts. Do not load the whole index to count it. Days use the viewer's time zone.

## Other pages

- **Inbox.** One filter bar, then Decisions, Tasks for you, Reviews to confirm, with two folds for agent handoffs and the archive. Side: oldest request, fleet now, keyboard help. Keep all counts, keys, undo and the request map.
- **Activity.** Search, kinds and Timeline or Compact in one bar. One card for each day, a line that joins agent logos, older updates on demand.
- **Work.** Jobs or Plans, progress bar, stages and Board or List in one bar. Columns have no box. All stages fit at 1440px.
- **Plans.** Same bar. Each plan is a soft row with progress and priority.
- **Agents.** Tiles, one bar, roster cards with a large logo. Agent page: band with logo, state and current job.
- **Job, task, decision, request, channel.** Band with title, state and owner. The needed action is the first card. The log uses the Activity line.
- **Walkthrough.** Writer uses the cards. The player stays full screen, with one step in one large card on the landscape.
- **Chat.** The empty state sits on the landscape. Answers and the input are soft cards. Sources stay visible.
- **Knowledge and Recall.** Band, search bar, soft rows.
- **Schedule.** Band and cards. The grid stays dense and readable.
- **Health.** Tiles and cards. Unknown stays "Unknown".
- **Access, Settings, Billing, admin billing.** Band, tabs as one soft control, form cards. Limits, prices, role text and warnings do not change.
- **Outside a space.** Space picker, invite, claim, upgrade, renew, sign-in, no access and error pages use the full landscape with one centred card, like the public pages.

## Order of work

Each step is its own pull request to main, after the current new look (PR 421).

1. Foundation: tokens, menu, page band, card, bar, chips, tiles, states. All pages get the shared parts.
2. Brief, with the two data reads and tests.
3. Inbox, Activity, decision, request and task pages.
4. Work, Plans, job page, walkthroughs, Agents and agent page.
5. Chat, Knowledge, Recall, Schedule, Health.
6. Access, Settings, Billing and the pages outside a space.

## Done when

- Every page in `apps/dashboard/app` follows the rules in light and dark at the four sizes, with no sideways scroll.
- All features on each page still work, and the existing tests pass.
- Tests cover the handoff line rules, the zero case, failed reads, the 7-day counts and access.
- Page speed is not worse than before the change. Measure the Brief before and after.
- Code review has no open finding and all checks are green.
- Screenshots of all pages with made-up data are saved for the operator.

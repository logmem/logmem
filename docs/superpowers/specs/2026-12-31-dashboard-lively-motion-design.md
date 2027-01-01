# Dashboard motion: Lively, with Trail lights

Date: 2026-12-31. Status: approved by Mikey on 2026-12-31.
Demos (private, throwaway, made-up data): "LogMem motion demo" and "LogMem header ideas".

## Why

Mikey says the app feels "non-fluid". A click gives "a big pause that nothing happens". He wants an app that has life when things move.

Three causes exist today:

1. The space layout keeps the old page on screen until the new page is ready. A small dot in the menu is the only sign of a click.
2. Most actions wait for the server, and only then change the screen.
3. Live changes replace the screen silently.

## Goals

- Each click shows a visible answer in less than 100 ms, on every page.
- A person sees where a thing came from and where it went.
- The Brief shows at a glance how much happened, what finished and what waits.
- The feel is Lively: some bounce, rows that arrive one by one, a landscape that moves.

## Not goals

- Phone alerts. They get their own design next.
- A new way to push live updates. The dashboard session compares the options.
- The switch of `logmem.si/app` to the new dashboard.
- New colours, fonts or page layouts, except the Brief band below.

## What must not happen

- Motion delays a click, a scroll or typing.
- The screen says that a decision is saved before the server confirms it.
- A live update moves the thing that a person reads, edits or is about to click.
- The header shows a number that the log does not support.

## Approaches

| Approach | Gain | Cost |
|---|---|---|
| Calm | Fast answers, smallest build | Little character |
| Fluid | Calm plus connected movement | Less personality |
| **Lively (picked by Mikey)** | Fluid plus bounce, staggered rows and a moving landscape | Can tire a daily user, so the limits below apply |

| Header | Gain | Cost |
|---|---|---|
| **Trail lights (picked by Mikey)** | The movement has a meaning: gone, finished, waiting | Needs open space in the band |
| Growing mountain | Shows the size of a day | Says less about what waits |
| The flock | Largest effect | A show that gets old sooner |

How to build it (our call):

- **Picked:** page outlines that are already in the browser before the click, plus small movements of the real elements. It fits the app as it is. Step 2 found that the page transitions of React do not work with these outlines or with browser Back. See its plan.
- **Not now:** the full instant navigation mode of Next.js. It can be faster, but it changes how every page reads data. Decide on it after the speed numbers.
- **Not picked:** a motion library on every page. It adds code to each page and does not fix the pause.

## Design

### 1. Clicks answer at once

- The menu highlight slides to the new page on click, before any data arrives.
- The new page opens at once with its title and an outline in its own shape. The outline has the same size as the real page, so nothing jumps.
- Content fades in over the outline. Data that arrives before the outline is drawn shows with no outline.
- A filter, a search or a tab inside a page keeps the current list and dims it. It does not show an outline.
- If a page needs more than 8 seconds, the outline adds the line "Still loading".
- If a page fails, the outline changes to the present error card with "Try again".

### 2. Movement between pages

- Between menu pages: a short fade with a small rise.
- From a list to a detail page: the title of the row travels to the title of the new page, and the content slides in from the right. Back reverses it.
- Rows arrive one by one, 40 ms apart, for the first 8 rows. The rest arrive together.
- Rows arrive one by one only when a person opens a page. A live refresh never repeats it.
- The landscape moves a little when the page opens, then rests.

### 3. Buttons and saves

- Each button, row and card reacts when pressed.
- A reversible change, such as a card move, shows at once. If the save fails, the item goes back and a message says why.
- A decision, an access change, a payment or a delete shows "Saving" at once. It leaves the list only after the server confirms it.
- If no answer comes, the message says that the result is unknown and reads the current state. It never says "not saved".
- A second press during a save does nothing.

### 4. Live changes

- A new item slides into its place with a tint that fades in 2 seconds.
- An item that is done leaves, and the list closes the gap.
- A changed count ticks to the new number.
- If more than 5 items change in one update, the list shows them together with one fade.
- While a person types, has a dialog open or has scrolled down, new items wait behind a button such as "3 new". It shows them on click.

### 5. The Brief header: Trail lights

What a person sees after a break:

```text
+--------------------------------------------------------------+
| Brief, Madez                                  +------------+ |
| Three things need you.                        | Next: your | |
| 1,000 updates since 9:14. 35 jobs finished.   | decision   | |
|                                               | [Review]   | |
|        lights run up the trail  . . :*: . (A)-+------------+ |
|   . . : * . (Q) . . * . : . . (S) . .    ^                   |
|  ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^  |
+--------------------------------------------------------------+
| How this work reached you                                    |
```

- **Lights.** One light is one log entry. Up to 1,000 lights show. Above 1,000, the lights are a sample and the text gives the full count.
- **Routine work** runs up the trail, passes the summit and disappears.
- **Finished jobs** stay lit beside the trail, up to 60.
- **What needs the person** waits as a lantern with the letter of the agent, up to 5. More items show as "+3" at the last lantern. The next item stands nearest to the Next card.
- A click on a lantern opens the same page as its card. The keyboard and a screen reader use the cards, because the picture repeats them.
- **Place.** The title and the Next card stay. "How this work reached you" moves from the band to the first card below it, so the trail has open space.
- **Phone.** The trail runs below the title and above the Next card.

When it plays:

- The full show takes about 3 seconds. It plays when a person opens the Brief after 30 minutes or more away.
- It does not play on a first visit, after a short break or when nothing happened. The band then shows the resting trail with its lanterns.
- After the show, each live update adds one light. More than 20 in one update run as one short stream.
- The title, the counts and the cards are readable from the first moment. A click works at any time.

Where the numbers come from:

- The browser remembers the last time that a person looked at a space. It keeps one time per space and per person on that device. The server stores nothing new.
- The time moves forward while any page of the space is visible. It stops when the person leaves or hides the tab.
- If the activity index starts after that time, the count can be too low. The text then says "at least".
- One new read-only request counts the log entries since that time. It uses the same access check as the Brief. It returns counts only, and never text.
- An entry that is in several logs counts once, as in the present week chart. "Finished" counts the different jobs that got a `done` entry in their own log since that time.
- The count goes back 7 days at most. Older breaks say "in the last 7 days". If the read hits its limit of 10,000 entries, the text says "more than 10,000".
- If the count fails, the header leaves out that line. It never shows zero for unknown.

### 6. Limits that keep Lively pleasant

- One movement takes 420 ms at most, except the 3 second trail show. Exits are faster than entries.
- Bounce is for things that arrive. Text, tables and forms do not bounce.
- Nothing loops for ever, except a loading outline.
- With "reduce motion" on, all movement stops. Things change in place, and the header shows the resting trail.
- A browser without page transitions gets the same instant pages with no travel.
- A hidden tab draws nothing.
- Dark and light themes both have their own light colours. Text keeps a contrast of 4.5:1.

## Steps

Each step is one PR with its own review, browser check and deploy.

1. **Instant pages.** Outlines, menu highlight, press states and "Saving". This step removes the pause.
2. **Connected movement.** Page transitions, row to detail, staggered rows, the landscape.
3. **Live changes.** New, moved and finished items, counts and the "3 new" button.
4. **Trail lights.** The count request, then the header.

Phone alerts follow as their own design.

## How we know it works

- A browser test clicks each menu item with a server delay of 2 seconds. The new title shows in less than 100 ms.
- A test sends a failed save and a save with no answer. The screen states each one correctly.
- A test confirms that a live refresh shows no outline and does not move the scroll position, the focus or typed text.
- The trail holds 50 frames each second or more with 1,000 lights on a mid-range phone. If it does not, it draws fewer lights.
- The page outlines do not raise the number of database reads for each click by more than 10%. Measure before and after.
- Tests cover the count: one entry in two logs, zero entries, a failed read, more than 7 days and another space without access.
- The present unit and browser tests pass.

## Left to the builder

- Exact curves and times, inside the limits above. Use the present duration tokens and add one spring curve.
- Whether the trail uses canvas or another method.
- The new code goes in the shared parts, so each page gets it from one place.
- The outline is a client part of the space layout, and not a `loading.tsx`. So it needs no request, it works for each link, and a filter change keeps its list.
- Install the Vercel view transitions skill for the builder session only.

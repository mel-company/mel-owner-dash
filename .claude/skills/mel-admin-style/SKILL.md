---
name: mel-admin-style
description: Build or restyle admin.mel.iq (mel-owner-dash) screens - Warid ops style plus Mel's own rules for tables, toolbars, money, empty states, loading, avatars and drawers.
---

# Mel admin style (Warid ops + Mel rules)

Base: Warid ops dashboard style. The full spec is in `warid-ops-style.md` next to this file. It means calm, dense, zinc neutrals, hairline panels, small titles, big numbers and Arabic RTL. Below is what Mel added or changed on top of it. **Where the two differ, this file wins.** The app is Arabic only (no i18n). Reach for the shared parts in `src/components/dashboard/index.tsx` before writing new markup.

## 1. Frame and tokens (same as Warid)
- Zinc neutrals only. `ink` #111827 for primary buttons. brand-600 only for count badges and switches.
- Fonts: Inter + IBM Plex Sans Arabic. Never bold: `font-semibold` at most. Lucide outlined icons, size-4, stroke 1.75.
- The page is a floating white sheet on zinc-50.
- The sidebar is sticky and has 5 groups: home / المتاجر / الاشتراكات والمال / الذكاء الاصطناعي / الفريق والشركاء. The logo sits in a white tile, the badge says `ADMIN`, and the app title is «منصة ميل».
- html and body use `overflow-x: clip`, never `hidden` (`hidden` breaks sticky).

## 2. Colour
- Never use purple, pink, violet or black fills, gradients, glow, dark hero panels or coloured shadows.
- A destructive final confirm is a solid `bg-red-600` button.
- Brand colours are the one exception: ZainCash violet and Qi Card amber, and only on their own marks.
- Charts:
  - One series, #2a78d6, where possible.
  - No gridlines. Axis labels 10px zinc-400. The chart box is `dir=ltr`.
  - Prefer a ranked list (`RankedShares`, `ShareRow`) to a donut.

## 3. Money
Always show money through `Figure`:
- The amount comes first. The currency follows it, small and grey (it sits on the amount's left in RTL).
- Set the tone arrow chip: green for money in, amber for pending, red for money out or cost.

## 4. People, stores and marks
Never use letters as an avatar or logo placeholder.
- People: `UserAvatar` (pass `team` for staff).
- Stores: `StoreLogo`.
- Anything else: `IconMark` with an outlined icon.

## 5. Pages
- A page is never only numbers. Pair the stat tiles with a chart, a ranked list or an action list (`Panel`, `ShareRow`).
- Stat tiles go in one hairline panel (`StatStrip`, or `.stat-grid` for StatCard grids). Tiles have no icons or tints.
- Tabs use `Segmented`.
- Status uses `StatusPill` or `StatusDot`: a dot plus a word, never a coloured fill.

## 6. Toolbar (`SearchFiltersBar`)
- Page tabs or the title go at the start. The filter button and the search box are grouped at the end. Both are 36px tall (h-9); this replaces Warid's h-10 inputs inside toolbars.
- Extra selects go inside the الفلاتر popover (`filterPanel`).
- No decorative controls. The filter button appears only when it opens real controls.
- Filters that change the data are sent to the server.
- Every `<select>` uses the one CSS chevron, which sits on the left in RTL.

## 7. Tables
This replaces Warid's rows-only rule: dense tables are fine.
- Wrap every table in `TableShell`. Below 1280px the rows turn into cards, two per row from 768px. No table may ever scroll sideways.
- For a cell's place on the card, use `data-card="title|media|hide"`.
- Use `table-fixed` with set widths for short columns. Names truncate. Buttons inside rows need `text-start`.
- Header text 11px zinc-400, row text 13px, cell padding 12px.
- Show at least 20 rows: default 20, options 20/50/100.
- `Pagination` runs RTL (page 1 on the right) and is hidden when there is only one page.

## 8. Actions
- Hide what can't or shouldn't be done.
- Fixed lists (payment gateways, shipping companies) have no add button and no create drawer, only edit.
- No dead icons and no disabled placeholder selects.

## 9. Empty and loading
**Empty.** This replaces Warid's "one quiet line".
- Every empty section uses `EmptyState`, which draws `EmptyArt`.
- Pick `kind` from what the section holds: list, bars, trend, ranked, people, ledger, chat, files or clear.
- Pass `icon` when the route's own icon doesn't fit.
- Use `compact` inside panels, chart boxes and side cards.
- On a page with several sections, each section gets its own kind or icon.
- Never show plain grey «لا توجد…» text.

**Loading.** Never show «جاري التحميل…» text, and never use a spinner for a page or section load.
- A whole page uses `LoadingState`.
- A table uses `TableSkeleton`, with `bare` when it sits inside a `TableShell`.
- Panels and charts use `SectionSkeleton` (`stats`, `panels`, `rows`).
- A drawer list uses `TableSkeleton rows={4}`.
- A spinner is only for a busy button.

## 10. Drawers and modals
- Drawers and dialogs are `rounded-3xl` on a `zinc-900/30` blur scrim.
- Put a drawer's form in `DrawerForm`, and make onSubmit return the promise (`return submit()`). The `DrawerFooter` save button then spins and locks on its own.
- Close buttons use `useModalClose()` or `ModalCancelButton`, so the exit animation plays.
- `.page-enter` uses fill-mode `backwards`. With `both`, fixed modals cover only the content column.
- Chat views such as the support ticket:
  - The chat is the main column.
  - Each group of messages gets a `UserAvatar`. Consecutive messages are grouped, and a chip marks each new day.
  - The background is the faint `.chat-wallpaper`.
  - Facts go in soft side cards.

## 11. RTL
- Use logical utilities (`start-3`, `ps-`, `text-start`), not `right-3` or `left-3`.
- Use `dir=ltr` for emails, phones, ids, charts and deltas.
- Directional icons get `rtl:-scale-x-100`.

## 12. Checking your work
- Screenshot with vite + Playwright:
  - Mock `**/api/v1/**`.
  - Put a fake OWNER JWT in localStorage `token`.
  - Routes live under `/dashboard/...`.
- Check at widths 390, 768, 1280 and 1440.
- Check every section both empty and loading (delay the mocked responses).
- Lint already has 8 errors on main. They are not yours.

## Checklist
- Zinc only. Brand colours appear only on ZainCash and Qi Card marks.
- Money goes through `Figure`.
- No letter avatars.
- The page is not only numbers.
- The toolbar is 36px, and the filter button opens real controls.
- Tables fit without sideways scroll and show 20 rows. Pagination is hidden when there is one page.
- Impossible actions are hidden.
- Each section has an `EmptyState` with the right kind and a skeleton while loading.
- Drawer submit returns its promise.

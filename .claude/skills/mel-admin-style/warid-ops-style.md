---
name: warid-ops-style
description: Build admin dashboards and internal tools in Warid's ops dashboard style - quiet zinc neutrals, compact one-line rows, hairline panels, small charts, full Arabic RTL.
---

# Warid ops dashboard style

(Shared by Ali on 2026-12-13 as the target design system for admin.mel.iq.)

Use this when building an admin panel, internal tool, back office or data-heavy dashboard that should look like Warid's ops dashboard (ops.warid.chat). The goal: calm, dense, modern and plainly worded. No template look or "AI" look: no gradients on surfaces, no glow, no emoji headings, no big hero cards, no colored icon tiles, no decorative illustrations.

Stack: React + Tailwind v4 (`@theme` tokens), lucide-react icons, i18next (EN + AR).

## 1. Principles
1. Compact rows, not cards. Lists are rows split by hairlines inside one panel. One line per row: mark, name + one short detail line, values pinned to the end.
2. Numbers do the talking. Big type only for numbers (stat tiles). Titles stay small.
3. Color means state, never the only signal. Neutral zinc; green/amber/red only on a status dot, a delta or a money value, always next to a word.
4. Prevent mistakes in the UI (hide actions people can't take, disable instead of warn).
5. Natural, short copy. One-sentence subtitles. Arabic in MSA.
6. Filters at the top of the page (Segmented control next to the title), applying to the whole page.

## 2. Tokens
- Font: Inter (Latin) + IBM Plex Sans Arabic (Arabic first under :lang(ar)).
- ink #111827 (main text, primary button). brand-50 #eff6ff, 100 #dbeafe, 500 #3b82f6, 600 #2563eb (count badges, switches on), 700 #1d4ed8.
- ease-out cubic-bezier(0.22,1,0.36,1); ease-spring cubic-bezier(0.34,1.4,0.64,1).
- Neutrals zinc: ground zinc-50; panels white; borders zinc-200/80, row dividers zinc-100; text ink / zinc-500 labels / zinc-400 details+axis+empty / zinc-300 zero values; row hover zinc-50, ghost hover zinc-100.
- State: good emerald-500 dot / emerald-600 text; warn amber-500/600; bad red-500/600; idle zinc-300 dot.
- Chart series in order: #2a78d6 blue, #eb6834 orange, #1baf7a green; max three per chart.
- Mono only for ids, model names, errors, code.

## 3. Type scale
- Page title `text-xl font-semibold tracking-tight`; subtitle `mt-1 text-sm text-zinc-500`.
- Section title `text-sm font-semibold text-zinc-900` + hint `mt-0.5 text-xs text-zinc-500`.
- Stat value `text-2xl font-semibold tracking-tight tabular-nums`; label `text-xs text-zinc-500`; sub `text-xs text-zinc-400`.
- Row name `text-sm font-medium` (secondary columns `text-[13px]`); row detail `text-xs text-zinc-400`.
- Table header `text-[11px] font-medium uppercase tracking-wide text-zinc-400`.
- Nav item `text-[13px] font-medium`. Tiny pills/deltas `text-[11px] font-medium`.
- All numbers `tabular-nums`.

## 4. Layout
- Frame `flex h-dvh bg-zinc-50 md:flex-row md:p-3`; sidebar `md:w-56` transparent; main is a floating white sheet `flex-1 overflow-hidden bg-white md:rounded-2xl md:border md:border-zinc-200/80 md:shadow-sm`.
- Page `mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-8`; header `mb-6 flex flex-wrap items-end justify-between gap-4` (title+subtitle start, actions end).
- Sections `mt-8`, title row `mb-3`, then one Panel. Two columns `grid gap-4 lg:grid-cols-2` (or `[1.4fr_1fr]`).
- Back link above title: `mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500`, arrow `rtl:-scale-x-100`.

## 5. Components
- Sidebar: logo size-7 + name `text-[15px] font-semibold` + OPS badge (`rounded-md bg-ink px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white`). Items `rounded-xl px-3 py-2 gap-2.5`, lucide `size-4 strokeWidth={1.75}`, inactive `text-zinc-500 hover:text-zinc-900`, active on a gliding white pill (`bg-white shadow-sm ring-1 ring-zinc-200/70 rounded-xl`). Counts `ms-auto min-w-5 rounded-full bg-brand-600 px-1.5 text-[11px] font-semibold leading-5 text-white`. Bottom: language switch, hairline, avatar + name + email (ltr). Phones: nav becomes a horizontal scroll row.
- Panel `rounded-2xl border border-zinc-200/80 bg-white`, no shadow, no nesting.
- Stat row: one panel, 2-5 tiles split by hairlines (`grid grid-cols-2 sm:grid-cols-N`, tile `px-5 py-4 border-e border-b border-zinc-100`). Label, big number + delta, one sub line. Delta arrow + % `text-[11px]` emerald/red, `dir=ltr`.
- List rows: `ul.divide-y.divide-zinc-100`, row `flex items-center gap-3 px-5 py-3 hover:bg-zinc-50`, mark `size-8 rounded-lg` (or zinc-100 placeholder), name + detail truncate, values `text-end text-[13px] tabular-nums`. Settings lists `px-5 py-2.5 text-[13px]`.
- Status dot: `inline-flex items-center gap-1.5 text-xs text-zinc-600` + `size-1.5 rounded-full` dot before a word. Never a dot without a word.
- Pills: `rounded-md bg-zinc-100 px-1.5 py-0.5 text-[11px] font-medium text-zinc-600`. No coloured status pills.
- Buttons `rounded-xl font-medium`; md `h-10 px-4 text-sm`, sm `h-8 px-3 text-xs` + size-3.5 icon. Primary `bg-ink text-white`; secondary `border border-zinc-200 bg-white`; ghost `text-zinc-600 hover:bg-zinc-100`; danger = secondary + `text-red-600 hover:bg-red-50`. `active:scale-[0.97]`, disabled `opacity-40`.
- Inputs `h-10 rounded-xl border border-zinc-200 px-3 text-sm`, focus `border-zinc-300 ring-4 ring-zinc-100`. Search icon at `start-3`. Compact select `h-8 rounded-lg text-xs font-medium`.
- Segmented `inline-flex rounded-xl bg-zinc-100 p-1`, options `rounded-lg px-3 py-1.5 text-xs font-medium`, selected white thumb `shadow-sm`.
- Switch `h-6 w-11 rounded-full`, on brand-600, off zinc-200.
- Charts in a Panel `p-5`: title start, legend end (`size-2 rounded-[3px]` + `text-xs text-zinc-500`). Bars `rounded-t-[4px]`, baseline `border-b border-zinc-200`, no gridlines (one dashed mid line on line charts). Lines strokeWidth 2. Axis `text-[10px] text-zinc-400`, ~6 labels. Tooltip `rounded-xl border border-zinc-200 bg-white/95 px-3 py-2 text-xs shadow-lg`. Ranked lists: thin share bar `h-1.5 rounded-full bg-zinc-100`. Charts always `dir=ltr`.
- Dialogs: centered `rounded-3xl p-8 shadow-2xl` on `bg-zinc-900/30 backdrop-blur-[2px]`; phones: bottom sheet `rounded-t-3xl`.
- Empty: one centered line `px-5 py-8 text-sm text-zinc-400`. Loading: shaped skeletons, never a centred spinner.

## 6. Motion
Page change fade up 8px + slight blur, 0.45s ease-out; sections stagger 40ms; pills glide; bars grow from baseline. Respect prefers-reduced-motion.

## 7. RTL
Logical utilities only (ms/me, ps/pe, start/end, text-start/end, border-e). `bdi` for user names; `dir=ltr` for emails, URLs, phones, ids, charts, deltas. Directional icons `rtl:-scale-x-100`. Latin digits. Check EN, AR and 390px phone.

## 8. Checklist
Title small, numbers big, one subtitle sentence · hairline rows in one panel · only zinc + one brand blue, state colours only with a word · filters at the top · hide impossible actions · skeletons + one quiet empty line · logical spacing, bdi, ltr for ids/charts · checked on phone.

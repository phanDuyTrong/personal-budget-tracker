# HeroUI → shadcn/ui Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace HeroUI v2 in `web/` with shadcn/ui (Radix + Tailwind v4), TanStack Table and shadcn Charts (Recharts), page by page, so every screen reads from one token set and the app ships without HeroUI or framer-motion.

**Architecture:** One CSS-variable token layer in `web/src/index.css` feeds Tailwind v4 (`@theme inline`) and charts. shadcn primitives live in `web/src/components/ui/shadcn/` (generated, owned code). The existing bridge `web/src/components/ui/index.jsx` keeps its public API (`Button`, `Input`, `Modal`, `ConfirmModal`, `Field`, `AmountInput`, `Badge`, `Skeleton`, `EmptyState`, `GlassCard`, `PageHeader`, `CardTitle`, `CategoryBadge`, `AmountDisplay`) and is re-implemented on shadcn, so pages that only use the bridge migrate for free. HeroUI and shadcn coexist until the last task removes HeroUI.

**Tech Stack:** React 19, Vite 7, Tailwind v4, shadcn/ui (Radix), @tanstack/react-table v8, Recharts 3 (already installed), Vitest + @testing-library/react + jsdom (already installed), @heroicons/react (kept as the only icon set).

**Spec:** No separate doc. The design-system audit in the 2026-12-10 session, summarised here:
1. Three parallel token systems (`hero.ts`, `@theme` in `index.css`, hex literals in JSX) → one.
2. Ad-hoc values (`text-[10px]` ×52, `font-black` ×140, radii `[1.5rem]/[1.75rem]/[2rem]/[2.5rem]/3xl`) → a fixed scale.
3. `applyAccentColor` only changes `primary-500` → accent must recolor every primary usage.
4. HeroUI Table lacks column sizing/sticky header → TanStack DataTable.
5. Charts styled by hand, not themed → shadcn `ChartContainer` with token colors.
6. Dashboard, Transactions, Settings strings move into `src/lib/i18n.js` (en + vi) while those files are rewritten.
7. End state: no `@heroui/*`, no `framer-motion` in `package.json`.

## Global Constraints

- Icons: `@heroicons/react/24/outline` only. When a shadcn generator emits `lucide-react` imports, replace them (Check→`CheckIcon`, ChevronDown→`ChevronDownIcon`, ChevronUp→`ChevronUpIcon`, X→`XMarkIcon`, Circle→ a `span` dot) and do not add `lucide-react` to dependencies.
- Type scale only: `text-xs` (12px) `text-sm` (14) `text-base` (16) `text-lg` (20 via token) `text-2xl` (24) `text-3xl` (32). No `text-[Npx]`. Minimum visible text 12px.
- Weights: `font-medium`, `font-semibold`, `font-bold`. No new `font-black`; replace it in any file you touch.
- Radius tokens only: `rounded-sm|md|lg|xl` mapped from `--radius` (`0.75rem`). No `rounded-[…rem]` in touched files.
- Colors only through tokens (`bg-background`, `text-foreground`, `text-muted-foreground`, `bg-card`, `border-border`, `bg-primary`, `text-destructive`, `text-success`, `--chart-1..5`). No hex literals in JSX in touched files.
- Brand primary default `#FF5722`; income `success` `#22C55E`; expense `destructive` `#EF4444`.
- Every user-visible string in a touched page goes through `useT()` with keys in both `en` and `vi` of `src/lib/i18n.js`.
- Public API of `src/components/ui/index.jsx` exports must not change names or props during Tasks 1–6.
- Each task leaves `npm run lint`, `npm test`, `npx vite build` green (run inside `web/`).
- Component tests start with `// @vitest-environment jsdom` (no global vitest config exists).
- Pagination and sorting of transactions stay server-side (`useTransactions({ page, limit, sortDate })`); the table never sorts or pages client-side.

## Review Focus

- VND `AmountInput`: typing `0`, clearing the field, and pasting `1.234.567` must give raw `"0"`, `""`, `"1234567"` → test in Task 4.
- Accent change: after `applyAccentColor('#6366f1')` every primary consumer (buttons, focus ring, chart-1, active nav) uses the new color, not orange → test in Task 1.
- `hideBalances`: chart tooltips and axis ticks show `***`, never a number → test in Task 3.
- Vietnamese search in the Combobox: typing `dien` finds `Điện nước` (reuse `viFilter`) → test in Task 5.
- DataTable with 0 rows while loading shows skeleton, with 0 rows after loading shows the empty state, never both → test in Task 2.

---

### Task 1: Token layer, shadcn scaffold, accent fix

**Files:**
- Create: `web/components.json`, `web/src/lib/utils.ts`, `web/src/lib/__tests__/accent.test.js`
- Modify: `web/src/index.css`, `web/src/stores/settingsStore.js:44-50`, `web/package.json`

**Interfaces:**
- Produces: `cn(...inputs: ClassValue[]): string` in `@/lib/utils`; CSS variables `--background --foreground --card --card-foreground --popover --popover-foreground --primary --primary-foreground --secondary --secondary-foreground --muted --muted-foreground --accent --accent-foreground --destructive --destructive-foreground --success --success-foreground --border --input --ring --radius --chart-1..--chart-5` for `:root` and `.dark`, exposed to Tailwind via `@theme inline` as `--color-*`; `components.json` with `"aliases": { "ui": "@/components/ui/shadcn", "utils": "@/lib/utils" }`, `"tsx": true`, `"iconLibrary": "heroicons"` (ignored by CLI, documents intent).
- `applyAccentColor(hex: string): void` sets `--primary`, `--ring`, `--chart-1` to `hex` and `--primary-foreground` to `#FFFFFF`, plus the existing HeroUI vars until Task 7.

- [ ] **Step 1: Write the failing test** `accent.test.js` (`// @vitest-environment jsdom`): `applyAccentColor('#6366f1')` then `getComputedStyle(document.documentElement).getPropertyValue('--primary').trim()` equals `'#6366f1'`, same for `--ring` and `--chart-1`.
- [ ] **Step 2: Run** `npx vitest run src/lib/__tests__/accent.test.js` — expect FAIL (`--primary` empty).
- [ ] **Step 3:** `npm i clsx tailwind-merge class-variance-authority tw-animate-css @radix-ui/react-slot`; write `components.json` and `cn`; add tokens to `index.css` (light: background `#FAFAFA`, card `#FFFFFF`, foreground `#171717`, muted-foreground `#525252`, border `#E5E5E5`; dark: background `#0A0A0A`, card `#171717`, foreground `#FAFAFA`, muted-foreground `#A3A3A3`, border `#262626`; `--chart-1` = primary, `--chart-2` success, `--chart-3` destructive, `--chart-4` `#3B82F6`, `--chart-5` `#A855F7`). Fold the old `--chart-grid/tick/tooltip-*` into `--border`/`--muted-foreground`/`--popover`. Keep `@plugin "./hero.ts"` for now. Update `applyAccentColor`.
- [ ] **Step 4: Run** the test, then `npm run lint && npm test && npx vite build` — all PASS.
- [ ] **Step 5: Commit** `feat(ui): add shadcn token layer and fix accent color propagation`

### Task 2: DataTable on TanStack, used by Transactions

**Files:**
- Create: `web/src/components/ui/shadcn/table.tsx` (shadcn `table`), `web/src/components/ui/DataTable.jsx`, `web/src/components/ui/__tests__/DataTable.test.jsx`
- Modify: `web/src/pages/Transactions.jsx` (table section ~L1650–1715, `columns`/`renderCell`), `web/package.json`

**Interfaces:**
- Produces: `DataTable({ columns: ColumnDef[], data: any[], isLoading: boolean, empty: ReactNode, getRowId: (row) => string, rowSelection?: Record<string, boolean>, onRowSelectionChange?: (updater) => void, minWidth?: number, onRowClick?: (row) => void })`. Header is sticky (`sticky top-0`), wrapper scrolls horizontally, loading renders `TableSkeleton`-equivalent rows (8 rows), `getCoreRowModel` only (no client sort/pagination).

- [ ] **Step 1: Write failing tests** in `DataTable.test.jsx`: (a) `isLoading` + `data=[]` renders 8 skeleton rows and no empty text; (b) `isLoading=false` + `data=[]` renders the `empty` node; (c) 2 rows render 2 `<tr>` in tbody with cell text from `accessorKey: 'description'`; (d) clicking a row's checkbox calls `onRowSelectionChange`.
- [ ] **Step 2: Run** `npx vitest run src/components/ui/__tests__/DataTable.test.jsx` — FAIL (module missing).
- [ ] **Step 3:** `npm i @tanstack/react-table @radix-ui/react-checkbox`, `npx shadcn@latest add table checkbox` (fix icon imports per Global Constraints), implement `DataTable`. In Transactions, convert `columns` + `renderCell` into `ColumnDef[]` (select column uses shadcn `Checkbox`, replaces `SelectionBox`); wire existing `selectedRowKeys` Set ↔ `rowSelection` object; `minWidth={980}`.
- [ ] **Step 4: Run** tests + lint + build — PASS. Manually open `/transactions`: select-all, bulk bar, pagination, quick-edit still work.
- [ ] **Step 5: Commit** `feat(transactions): move table to TanStack DataTable`

### Task 3: Charts on shadcn ChartContainer

**Files:**
- Create: `web/src/components/ui/shadcn/chart.tsx` (shadcn `chart`), `web/src/components/dashboard/__tests__/TrendChart.test.jsx`
- Modify: `web/src/components/dashboard/TrendChart.jsx`, `web/src/pages/Budgets.jsx` (pie ~L342), `web/src/pages/Dashboard.jsx` (any Recharts usage)

**Interfaces:**
- Consumes: `--chart-1..5` (Task 1).
- Produces: chart configs `{ income: { label: t('…'), color: 'var(--chart-2)' }, expense: { label, color: 'var(--chart-3)' }, net: { label, color: 'var(--chart-1)' } }`; tooltips via `ChartTooltipContent` with a `formatter` that calls `fmtMasked`.

- [ ] **Step 1: Write failing test**: render `TrendChart` with `hideBalances=true` in the settings store and 2 data points; trigger tooltip (`fireEvent.mouseMove` on the chart surface) and assert tooltip text contains `***` and no digit.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3:** `npx shadcn@latest add chart`; rewrite `TrendChart` and the Budgets pie on `ChartContainer`/`ChartTooltip`; remove gradient `<defs>` hex colors; axis ticks use `fmtMasked`.
- [ ] **Step 4: Run** tests + lint + build — PASS; toggle dark mode and accent color, check chart recolors.
- [ ] **Step 5: Commit** `feat(charts): theme charts through shadcn ChartContainer`

### Task 4: Re-implement the bridge primitives on shadcn

**Files:**
- Create via CLI: `shadcn/button.tsx input.tsx textarea.tsx dialog.tsx badge.tsx skeleton.tsx label.tsx card.tsx`
- Modify: `web/src/components/ui/index.jsx`, `web/src/components/ui/Toast.jsx` (tokens only)
- Test: `web/src/components/ui/__tests__/primitives.test.jsx`

**Interfaces:**
- Consumes: `cn`, tokens.
- Produces: same exports and props as today. Mapping: `Button variant` primary→`default`, destructive→`destructive`, outline→`outline`, ghost→`ghost`, secondary→`secondary`, success→`default` + `bg-success`; `loading` shows a spinner and sets `disabled`; `onClick` stays the prop name (also accept `onPress` for un-migrated callers until Task 6). `Modal({open,onClose,title,size})` → `Dialog`; `size` map `sm→max-w-sm md→max-w-lg lg→max-w-2xl 5xl→max-w-6xl`. `Input`/`AmountInput` keep the `onChange({ target: { value } })` contract.

- [ ] **Step 1: Write failing tests**: `AmountInput` (VND) — typing `"0"` emits `"0"`, clearing emits `""`, pasting `"1.234.567"` emits `"1234567"`; `ConfirmModal` — while `onConfirm` promise pending, confirm button is disabled and a second click does not call `onConfirm` again; Escape does not close while busy; `Modal` renders `title` in a `role="dialog"` with accessible name.
- [ ] **Step 2: Run** — FAIL on the new implementation imports.
- [ ] **Step 3:** Generate components, rewrite `index.jsx` internals; `GlassCard` becomes `Card` with `bg-card border-border`; delete `.glass-card/.glass-modal` CSS once no file uses them (`grep -r glass- src` empty).
- [ ] **Step 4: Run** tests + lint + build — PASS; click through each page's create/edit/delete modal.
- [ ] **Step 5: Commit** `refactor(ui): rebuild shared primitives on shadcn`

### Task 5: Transactions page — Select, Combobox, DatePicker, i18n

**Files:**
- Create via CLI: `shadcn/select.tsx popover.tsx command.tsx calendar.tsx tooltip.tsx`; create `web/src/components/ui/Combobox.jsx`, test `web/src/components/ui/__tests__/Combobox.test.jsx`
- Modify: `web/src/pages/Transactions.jsx`, `web/src/components/ui/DatePicker.jsx`, `web/src/lib/i18n.js`

**Interfaces:**
- Produces: `Combobox({ items: {value: string, label: string}[], value: string|null, onChange: (value: string) => void, placeholder: string, filter?: (label, query) => boolean = viFilter, ariaLabel: string })` — replaces every `Autocomplete`. `DatePicker` keeps its `{ value: 'yyyy-MM-dd', onChange }` API on shadcn `Popover` + `Calendar` (react-day-picker already installed).

- [ ] **Step 1: Write failing test**: `Combobox` with items `['Điện nước','Ăn uống']`, type `dien`, assert only `Điện nước` option visible; Enter selects it and calls `onChange` with its value.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3:** Implement; replace HeroUI `Select`, `Autocomplete`, `Tooltip`, `Chip`, `Pagination` in Transactions (pagination: shadcn `pagination` or two Buttons + "page x / y"); move all Transactions strings to `i18n.js` under `transactions.*` (en + vi).
- [ ] **Step 4: Run** tests + lint + build — PASS; `grep -n "@heroui" src/pages/Transactions.jsx` empty.
- [ ] **Step 5: Commit** `refactor(transactions): migrate controls to shadcn and localize`

### Task 6: Remaining pages

**Files:**
- Modify: `web/src/pages/{Dashboard,Settings,Budgets,Categories,Goals,Wallets,TravelTracker,Debts,Auth,Contacts}.jsx`, `web/src/lib/i18n.js`
- Create via CLI: `shadcn/tabs.tsx progress.tsx accordion.tsx`

**Interfaces:**
- Consumes: Combobox, DatePicker (Task 5), DataTable (Task 2), bridge (Task 4).
- Produces: zero `@heroui/*` imports under `src/pages` and `src/components`; `useDisclosure` replaced by `useState`; Dashboard `Motion.div` replaced by the `animate-in fade-in` utilities from `tw-animate-css`; Dashboard budget-health table and Debts table use `DataTable`; Dashboard and Settings strings in `i18n.js` (`dashboard.*`, `settings.*`).

- [ ] **Step 1:** Migrate Dashboard (+ i18n); run lint/test/build; manual check month/year switch, budget health modal. Commit `refactor(dashboard): shadcn + i18n`.
- [ ] **Step 2:** Migrate Settings (+ i18n); manual check Telegram link/unlink confirm, accent picker, language switch. Commit.
- [ ] **Step 3:** Migrate Budgets, Categories (Accordion), Goals, Wallets, TravelTracker, Debts, Auth, Contacts; replace touched `font-black`/`text-[Npx]`/`rounded-[…]`. Commit per two or three pages.
- [ ] **Step 4: Verify** `grep -rn "@heroui\|framer-motion" src` returns only `src/App.jsx` and `src/hero.ts`.

### Task 7: Remove HeroUI and framer-motion

**Files:**
- Delete: `web/src/hero.ts`
- Modify: `web/src/App.jsx` (drop `HeroUIProvider`), `web/src/index.css` (drop `@plugin "./hero.ts"`, `@source …heroui…`), `web/src/stores/settingsStore.js` (drop `--heroui-*` writes and `hexToHsl` if unused), `web/vite.config.js` (drop `motion-vendor` chunk rule), `web/package.json`

- [ ] **Step 1:** `npm uninstall @heroui/react @heroui/system @heroui/theme @heroui/use-disclosure framer-motion` plus every remaining `@heroui/*` listed in `package.json`.
- [ ] **Step 2: Verify** `grep -rn "heroui\|framer-motion" src package.json` empty; `npm run lint && npm test && npx vite build` PASS; record gzip size of `dist/assets` largest 5 chunks in the commit message (baseline: charts 110KB, HeroUI chunk 64KB, data-vendor 57KB, motion 40KB, CSS 34KB).
- [ ] **Step 3:** Manual pass in light + dark, desktop + 375px width: every nav route, one create/edit/delete per entity, toasts.
- [ ] **Step 4: Commit** `chore(ui): remove HeroUI and framer-motion`

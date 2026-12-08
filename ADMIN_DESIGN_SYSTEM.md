# Bear Café Admin Design System

> Scope: Applies exclusively to `/admin`, `/admin/:section`, `src/pages/AdminPage.tsx`, and `src/components/admin/**`. Public/root Bear Café routes remain untouched.

---

## 1. Design Principles
- **Warm Café Identity:** Preserve Bear Café's cozy, friendly amber / brown / cream aesthetic in both Light and Dark modes — never flatten into a cold grey/blue enterprise SaaS template.
- **Readable Density:** Support information-dense admin workflows (tables, multi-filter bars, modals) without shrinking body or metadata text below `12px`.
- **Token-Driven & Scoped:** Every Admin surface, border, text color, radius, control height, and status color is driven by scoped `--admin-*` CSS variables inside `.admin-theme`, with zero global `!important` overrides.
- **Incremental Compatibility:** Unmigrated modules continue operating cleanly inside `.admin-theme` while Pilot and subsequent modules adopt explicit `Admin*` shared components.

---

## 2. Color Tokens (`src/styles/admin-tokens.css`)

Mapped directly from Bear Café's existing observed Light & Dark palettes:

| Token | Light Mode | Dark Mode | Role |
|---|---|---|---|
| `--admin-bg-canvas` | `#FAF6F0` | `#14110F` | Admin workspace background |
| `--admin-surface-section` | `#FDFBF7` | `#1E1B18` | Primary section container (`AdminPageSection`) |
| `--admin-surface-card` | `#FFFFFF` | `#221D1A` | Inner item cards, KPI cards, table surfaces |
| `--admin-surface-subtle` | `#EFE7DC` / 55% | `#2A231F` | Filter bars, table headers, subtle badges |
| `--admin-border-default` | `#EAD8C8` | `#382F28` | Card, section, input, and modal borders |
| `--admin-border-subtle` | `#F0E8DC` | `#2D2520` | Internal dividers and subtle row separators |
| `--admin-text-heading` | `#8C6239` | `#EAD8C8` | Section headings, emphasized brown/cream titles |
| `--admin-text-body` | `#4E3F30` | `#E8E1D9` | Primary readable text |
| `--admin-text-muted` | `#827160` | `#A89889` | Secondary labels, helper text, metadata |
| `--admin-accent-amber` | `#D97706` | `#F59E0B` | Primary Admin accent & active indicators |
| `--admin-status-success` | `#059669` | `#34D399` | Approved, active, purchasable, resolved |
| `--admin-status-warning` | `#D97706` | `#FBBF24` | Pending, investigating, caution, Owner tag |
| `--admin-status-danger` | `#E11D48` | `#FB7185` | Rejected, banned, destructive actions |
| `--admin-status-info` | `#0284C7` | `#38BDF8` | Informational status & neutral highlights |

---

## 3. Typography Scale
Minimum readable text size for Admin UI copy is **12px** (`text-xs`):
- **Page title:** `24px` (`text-2xl font-bold tracking-tight`)
- **Section title:** `18px` (`text-lg font-bold`)
- **Card title:** `16px` (`text-base font-semibold`)
- **Body / Table cell:** `14px` (`text-sm`)
- **Secondary / Table head / Label / Metadata / Badge:** `12px` (`text-xs`)
*(Avoid `text-[8px]`–`text-[11px]` for standard Admin labels and controls.)*

---

## 4. Spacing
Built on the 4px scale:
- **Page container:** `max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6`
- **Section Card internal padding:** `20px–24px` (`p-5 sm:p-6`)
- **Content / Stat Card padding:** `16px` (`p-4`)
- **Filter bar padding:** `14px–16px` (`p-3.5 sm:p-4`)
- **Grid & toolbar gaps:** `12px` (`gap-3`) / `16px` (`gap-4`)
- **Button & inline icon gaps:** `6px` (`gap-1.5`) compact / `8px` (`gap-2`) default

---

## 5. Radius
Explicit Admin pixel tokens (`--admin-radius-*`), decoupled from Tailwind's `--radius: 1.25rem` (`20px`) shift:
- **Control (`--admin-radius-control`):** `12px` (Buttons, Inputs, Selects, Search)
- **Card (`--admin-radius-card`):** `16px` (Content cards, Stat cards, Filter bars, Table wrappers)
- **Section (`--admin-radius-section`):** `20px` (`AdminPageSection` outer cards)
- **Modal (`--admin-radius-modal`):** `20px` (Dialogs, Confirm modals)
- **Pill (`--admin-radius-pill`):** `9999px` (`AdminStatusBadge`, Avatars)

---

## 6. Control Sizes
- **Default (`--admin-control-h-md`):** `36px` (`h-9`), `14px` (`text-sm`), `rounded-[12px]` — standard buttons, inputs, selects, search bars.
- **Compact (`--admin-control-h-sm`):** `32px` (`h-8`), `12px–14px`, `rounded-[12px]` — table row actions, pagination buttons, compact inline buttons.
- **Micro (`28px` / `h-7`):** Reserved strictly for inline clear `X` buttons (`AdminSearch`) and tight icon-only utility buttons inside table cells.

---

## 7. Button Variants
- **Primary:** Warm primary / amber CTA (`h-9 px-3.5 rounded-[12px] text-sm font-medium`)
- **Secondary / Outline:** `--admin-surface-card` + `--admin-border-default` hover tint (`h-9 px-3.5 rounded-[12px]`)
- **Ghost / Compact Icon:** Subtle hover background (`h-8 w-8 rounded-[12px]`)
- **Destructive:** Danger semantic fill (`h-9 px-3.5 rounded-[12px]`)

---

## 8. Card Variants
- **Section Card (`AdminPageSection`):** `rounded-[20px] p-5 sm:p-6 bg-[var(--admin-surface-section)] border-[var(--admin-border-default)] shadow-sm`
- **Content / Item Card:** `rounded-[16px] p-4 bg-[var(--admin-surface-card)] border-[var(--admin-border-default)] shadow-xs hover:shadow-sm`
- **Stat / KPI Card:** `rounded-[16px] p-4 bg-[var(--admin-surface-card)] border-[var(--admin-border-default)]`

---

## 9. Badge Variants (`AdminStatusBadge`)
Unified **pill** (`rounded-full px-2.5 py-0.5 text-xs font-semibold`) with semantic soft borders:
- `success` / `approved` / `resolved` → Emerald soft tint
- `warning` / `pending` / `investigating` / `owner` → Amber soft tint
- `danger` / `rejected` → Rose soft tint
- `info` / `open` → Sky/Blue soft tint
- `neutral` → Muted café subtle tint

---

## 10. Table (`AdminDataTable`)
- Scoped inside `AdminDataTable` (never global `table !important`):
- Outer container: `rounded-[16px] border border-[var(--admin-border-default)] bg-[var(--admin-surface-card)] overflow-hidden` with `overflow-x-auto`
- Header (`thead`): `bg-[var(--admin-surface-subtle)] text-[var(--admin-text-heading)] text-xs font-semibold`
- Cells (`td`): `py-3 px-4 text-sm text-[var(--admin-text-body)]`, row hover `hover:bg-[var(--admin-surface-subtle)]/50`

---

## 11. Dialog & Confirmation (`Dialog` / `AdminConfirmDialog`)
- `rounded-[var(--admin-radius-modal)]` (`20px`), border `var(--admin-border-default)`, surface `var(--admin-surface-section)`.
- Destructive confirmations (delete, ban, reject) standardize on `AdminConfirmDialog` (`max-w-md`) with clear icon header, description, loading spinner, and `h-9 rounded-[12px]` buttons.

---

## 12. Empty State (`AdminEmptyState`)
- Unified pattern: `py-12 px-6 text-center`, `w-12 h-12 rounded-[16px] bg-amber-500/10 text-[var(--admin-accent-amber)]` with `24px` (`w-6 h-6`) Lucide icon, `14px` title, `12px` description, and optional CTA action button.

---

## 13. Loading State (`AdminSkeleton`)
- **Card grids & tables:** Use `AdminSkeletonCards` / `AdminSkeletonRows` / `AdminSkeletonTable` (`animate-pulse bg-[var(--admin-surface-subtle)]`).
- **Inline buttons / background sync:** Use `Loader2` (`w-4 h-4 animate-spin`).
- **Batch workers:** Use `Progress` bar + live counters.

---

## 14. Responsive Rules
- **Desktop (`≥1024px`):** Sticky header with `DropdownNavigation` mega-menu, multi-column filter grids, full data tables or 3-col cozy card grids.
- **Tablet (`640–1023px`):** Mobile `Sheet` drawer trigger, 2-column filters/cards, horizontally scrollable tables.
- **Mobile (`<640px`):** Single-column stacked filters/cards, compact header actions, `overflow-x-auto` tables (or cozy card toggle where available).

---

## 15. Motion
- **Micro-interaction (buttons, rows, icons):** `duration-150` (`150ms`)
- **Normal interaction (cards, dropdowns, modals):** `duration-200` (`200ms`)
- **Page entrance:** `animate-fade-in` (`300ms ease-out`)
- Keep transitions crisp and functional without heavy decorative bounce.

---

## 16. Page Archetypes
1. **Dashboard:** `Page Header → Welcome Hero → KPI Stat Cards → Grouped Module Cards`
2. **Table Management:** `Page Header → AdminToolbar → AdminFilterBar → Optional Bulk Actions → AdminDataTable → AdminPagination → Dialog / AdminConfirmDialog`
3. **Tabbed Management:** `Page Header → Action Strip → Tabs → AdminFilterBar → Card Grid / Table → Modals`
4. **Workflow / Wizard:** `Page Header → Active Job Card → Step 1 → Step 2 → Step 3`
5. **Configuration List:** `Page Header → Add Form Card → AdminFilterBar → List / Matrix`

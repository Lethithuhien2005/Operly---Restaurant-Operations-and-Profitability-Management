# Operly – Consolidated Frontend Improvements Audit
**Document:** `docs/operly-unified-frontend-improvements-audit.md`  
**Date:** 2026-11-29  
**Audit Scope:** Strictly Read-Only  
**Workstreams Covered:**
1. **Workstream 1:** Revenue Analytics – Custom Start/End Date Filters & Time Granularity (Daily / Weekly / Monthly).
2. **Workstream 2:** Menu Profitability – Replacement of the Comparative Bar Chart with a Scalable Data Table.
3. **Workstream 3:** Full-System Localization – English / Vietnamese Language Switching across all Roles & Screens.

---

## 1. Executive Summary & Audit Verdict

This audit reviews the technical feasibility, component dependencies, and regression surface for implementing three unified frontend enhancements in the Operly Restaurant Management System.

### Audit Verdict: **READY FOR IMPLEMENTATION UPON APPROVAL**
- **Zero Backend Changes Required:** The accepted NestJS Backend API already supports arbitrary calendar date ranges (`startDate`, `endDate`), time-series intervals (`day`, `week`, `month`), and sorting/filtering.
- **Zero Database / Schema Changes Required:** Database schema, Prisma migrations, and seed data remain untouched and strictly read-only.
- **Zero New NPM Dependencies Required:** The localization architecture uses a native React Context + dictionary lookup pattern, introducing 0 KB of third-party bundle overhead and maintaining zero installation risks.
- **Protected Areas Preserved:** Checkpoint 4 (Revenue Analytics) financial formulas, Checkpoint 5 (Dish Profitability) BOM LPP costing calculations, JWT authentication, and RBAC guards remain 100% compliant.

---

## 2. Workstream 1: Revenue Analytics Findings

### 2.1 Current State Analysis
- **Target File:** `prototype/src/components/admin/financial/RevenueAnalyticsView.jsx` (1,589 lines)
- **Target API Service:** `prototype/src/api/revenueAnalytics.ts` (289 lines)
- **Current Filter Architecture:**
  - Date ranges are strictly bound to 5 hardcoded preset keys: `october2026`, `last7days`, `firstHalfOct`, `secondHalfOct`, `september2026`.
  - The UI uses a single `<select value={dateRangeKey}>` dropdown.
  - Users cannot enter arbitrary start or end calendar dates.
  - Time granularity toggle buttons (`Daily`, `Weekly`, `Monthly`) exist in the UI and update state `timeGranularity`, but when switching to Weekly (4–5 buckets) or Monthly (1–2 buckets), the fixed bucket width styling (`minWidth: 28px, maxWidth: 48px`) produces compressed, misaligned bar visuals.

### 2.2 Backend API Contract Compatibility
The NestJS Backend endpoints already fully support custom parameters without any modifications:
1. `GET /api/v1/analytics/revenue/overview?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD&timezone=Asia/Ho_Chi_Minh`
2. `GET /api/v1/analytics/revenue/trends?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD&interval=day|week|month&timezone=Asia/Ho_Chi_Minh`
3. `GET /api/v1/analytics/revenue/sales-breakdown?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD&limit=50&categoryId=...`

Backend validation in `backend/src/modules/analytics/dto/date-range-query.dto.ts` enforces:
- Format: `YYYY-MM-DD`
- Calendar validity: checks actual days in month and leap years via `isValidCalendarDate()`.
- Chronological constraint: `startDate <= endDate`.

### 2.3 Required Frontend Enhancements
1. **Custom Date Range Mode:**
   - Add a `"custom"` option to the Period preset selector (`dateRangeKey === 'custom'`).
   - Render inline Start Date (`<input type="date">`) and End Date (`<input type="date">`) pickers.
   - Initialize custom dates to current period boundaries (`2026-10-01` to `2026-10-31`).
   - Validate chronological integrity: enforce `startDate <= endDate`. Display clear inline warning if start date exceeds end date.
   - Maintain seamless one-click switching back to the verified benchmark presets (`October 2026`).
2. **Granularity & Bucket Visualization:**
   - Retain `Daily`, `Weekly`, `Monthly` toggle buttons.
   - Adapt trend chart bar widths:
     - `Daily` (28–31 buckets): `minWidth: 24px`, `maxWidth: 40px` (horizontal scrolling).
     - `Weekly` (4–6 buckets): `minWidth: 60px`, `maxWidth: 90px`.
     - `Monthly` (1–3 buckets): `minWidth: 90px`, `maxWidth: 140px`.
   - Localize and format timeline bucket labels:
     - Daily: `DD/MM` (e.g. `01/10`, `15/10`).
     - Weekly: `Tuần W` (VI) / `Week W` (EN).
     - Monthly: `MM/YYYY` (e.g. `10/2026`).

---

## 3. Workstream 2: Menu Profitability Chart-to-Table Findings

### 3.1 Current State & Scalability Bottleneck
- **Target File:** `prototype/src/components/admin/financial/MenuProfitabilityView.jsx` (1,119 lines)
- **Current Chart Section:** Lines 620–785 (*REVENUE VS. INGREDIENT COST (COGS) VS. EST. GROSS PROFIT BY DISH*).
- **Identified Bottlenecks:**
  - The chart places all dishes horizontally inside a single flex container (`display: flex, height: 210px, gap: 14px`).
  - Each dish column is capped at `maxWidth: 48px`, and labels are truncated at `75px` with text ellipsis.
  - While functional for the 11 seeded dishes, it breaks completely when scaling to 20, 50, or 100 menu items (horizontal overflow, invisible bars for low-revenue dishes, inaccessible hover tooltips).
  - Vertical bar heights are normalized to `maxDishRevenue`, making low-selling dishes have micro-bars (< 3px tall) that convey no actionable information.

### 3.2 Proposed Scalable Data Table Architecture
Replace the unscalable vertical bar chart with a **Dish Contribution & Margin Spread Ranking Table**:

1. **Columns & Metrics:**
   - **Rank / Item:** Rank badge (#1, #2...), Dish Name, Category pill.
   - **Units Sold:** Portion count served.
   - **Dish Gross Revenue:** Pre-discount gross sales in VND.
   - **Estimated BOM COGS:** Raw ingredient cost in VND (highlighted red).
   - **COGS Ratio:** COGS as a percentage of dish revenue (`COGS / Revenue`).
   - **Estimated Gross Profit:** Net contribution spread in VND (highlighted teal/green).
   - **Margin %:** Percentage margin with color-coded threshold badge (`>= 65%` green, `< 60%` red, between amber).
   - **Visual Contribution Share:** Inline horizontal dual-progress bar showing the visual proportion of COGS (red) vs Gross Profit (teal) out of 100% dish revenue.
   - **Revenue Share %:** Percentage of total menu revenue generated by this dish.
2. **Scalability Features:**
   - Vertical scrolling with sticky table header.
   - Column-level sorting (click header to sort by Revenue, COGS, Profit, Margin %, or Units).
   - Category filtering and search input.
   - Responsive horizontal scroll on mobile/tablet viewports.
3. **Preserved Governance & Disclosures:**
   - The **Costing Methodology Disclosure Banner** (`metadata.calculationNote`, `BOM_BASED`, `LATEST_PURCHASE_PRICE`) remains prominently displayed at the top.
   - The **Menu Matrix Classification Guide Box** (Star, Plowhorse, Puzzle, Underperformer counts) remains intact.
   - The detailed **Profitability & Unit Economics Comparison Table** remains intact at the bottom, creating a clean two-tier analysis:
     - *Top Table:* Macro Revenue & Contribution Spread (replacing the chart).
     - *Bottom Table:* Unit Economics & Matrix Role Classification.
   - **Zero-Sales Handling:** `Goi Du Du Tom` (0 units) displays `—`, `N/A`, and `No Sales` without distorting margin averages.

---

## 4. Workstream 3: Full-System Localization Findings

### 4.1 Current State Analysis
- The entire prototype is currently hardcoded in English, with dish names retaining their Vietnamese titles (e.g. *Pho Bo Dac Biet*, *Ca Phe Sua Da*).
- There is zero existing internationalization (i18n) infrastructure.
- Date, currency, and time formatting is fragmented across files using varied `Intl.NumberFormat` and `toLocaleString()` calls.

### 4.2 Localization Architecture Design (Zero External Dependencies)
To comply with the strict restriction against installing new npm packages without approval, we design a lightweight, high-performance native React localization engine:

1. **Dictionary Modules:**
   - `prototype/src/locales/en.ts` — Comprehensive English translation dictionary.
   - `prototype/src/locales/vi.ts` — Comprehensive Vietnamese translation dictionary.
   - `prototype/src/locales/index.ts` — Exporting `translations`, type-safe key lookup `t(key, params)`, and locale-aware formatters (`formatCurrency`, `formatDate`, `formatNumber`).
2. **Store Integration:**
   - Integrate language state into `prototype/src/store/mockStore.jsx`:
     ```js
     const [language, setLanguageState] = useState(() => localStorage.getItem('operly_lang') || 'en');
     const setLanguage = (lang) => {
       setLanguageState(lang);
       localStorage.setItem('operly_lang', lang);
     };
     ```
   - Expose `language`, `setLanguage`, and `t` directly through `useMockStore()`.
   - Update `prototype/src/types/store.ts` for full TypeScript compatibility.
3. **Language Switcher UI:**
   - Add a clean language toggle button in `prototype/src/components/RoleSwitcherBar.jsx` (`🇻🇳 VI` | `🇬🇧 EN`), ensuring language switching is accessible on every screen across all 6 roles.
   - Instant live language toggling without page reloads or loss of form state.

### 4.3 Screen & Component Localization Coverage
Every existing screen and component will be localized across both English and Vietnamese:

| Module / Screen | File Path | Key Text Domains Localized |
|---|---|---|
| **Harness / Shell** | `src/components/RoleSwitcherBar.jsx` | Role tabs, evaluation badges, user info, sign-out, session alerts, lang toggle |
| **Authentication** | `src/screens/LoginScreen.tsx`<br>`src/screens/SignUpScreen.tsx`<br>`src/components/auth/*` | Sign in, sign up, demo accounts, remember me, validations, terms modal |
| **Admin Console** | `src/screens/AdminConsoleScreen.jsx` | Sidebar navigation, security & governance, user management, audit logs, suspension modal |
| **Financial Intelligence** | `src/components/admin/financial/*` | Revenue Analytics, Menu Profitability, Forecasting, Executive Dashboard, cards, tables, tooltips, costing disclosures |
| **Manager Portal** | `src/screens/ManagerPortalScreen.jsx`<br>`src/components/manager/*` | Operations KPI cards, staff approval drawer, duty roster, BOM editor, waste forecasts |
| **Cashier POS** | `src/screens/CashierPOSScreen.jsx`<br>`src/components/cashier/*` | Active bills, bill splitting, discounts, cash/card/QR payment methods, receipt modal, settlement history |
| **Kitchen KDS** | `src/screens/KitchenKDSScreen.jsx`<br>`src/components/kitchen/*` | Ticket swimlanes (New, In Prep, Ready, Served), timers, 86 modal, spoilage logger |
| **Waiter Floor** | `src/screens/WaiterFloorScreen.jsx` | Table map, table statuses (Available, Occupied, Reserved, Dirty), order entry, bill request, service calls |
| **Customer App** | `src/screens/CustomerQRMenuScreen.jsx`<br>`src/screens/CustomerProgressScreen.jsx`<br>`src/screens/CustomerReservationScreen.jsx`<br>`src/screens/CustomerProfileScreen.jsx` | Menu categories, dish details, cart, order tracking timeline, table reservations, loyalty tier & points |

---

## 5. Shared Component Dependencies & Impact Analysis

```mermaid
flowchart TD
    Store["prototype/src/store/mockStore.jsx<br/>(Global State & Language Context)"]
    RoleBar["prototype/src/components/RoleSwitcherBar.jsx<br/>(Evaluation Harness & Language Toggle)"]
    RevView["RevenueAnalyticsView.jsx<br/>(Workstream 1 & 3)"]
    MenuProfitView["MenuProfitabilityView.jsx<br/>(Workstream 2 & 3)"]
    OtherScreens["All Other 9 Screens & Roles<br/>(Workstream 3 Localization)"]
    Backend["NestJS Backend (port 3000)<br/>(Unmodified Live API)"]

    Store -->|language, setLanguage, t| RoleBar
    Store -->|language, t| RevView
    Store -->|language, t| MenuProfitView
    Store -->|language, t| OtherScreens
    RevView -->|GET /api/v1/analytics/revenue/*| Backend
    MenuProfitView -->|GET /api/v1/analytics/dish-profitability| Backend
```

### Shared Dependencies Analysis:
1. `mockStore.jsx` is the central dependency for all screens. Adding `language` and `t()` here provides immediate, seamless access to every component without altering prop hierarchies.
2. `RoleSwitcherBar.jsx` sits at the top viewport and wraps all screen routes. Placing the language switch control here guarantees universal availability.
3. `RevenueAnalyticsView.jsx` and `MenuProfitabilityView.jsx` both consume `useMockStore()` for notifications and session events. Their enhancements remain strictly isolated to their own presentation logic and do not cross-contaminate each other.

---

## 6. Exact Proposed Frontend File Changes

| Change Type | File Path | Workstream | Specific Modifications |
|:---:|---|:---:|---|
| **CREATE** | `prototype/src/locales/en.ts` | WS-3 | English translation keys for all roles, navigation, financial metrics, and dialogs. |
| **CREATE** | `prototype/src/locales/vi.ts` | WS-3 | Vietnamese translation keys matching `en.ts` 1:1. |
| **CREATE** | `prototype/src/locales/index.ts` | WS-3 | Helper functions `t()`, `formatCurrency(val, lang)`, `formatDate(date, lang)`. |
| **MODIFY** | `prototype/src/store/mockStore.jsx` | WS-3 | Add `language` state with localStorage persistence; expose `setLanguage` and `t`. |
| **MODIFY** | `prototype/src/types/store.ts` | WS-3 | Add TypeScript type signatures for language methods in `MockStoreHook`. |
| **MODIFY** | `prototype/src/components/RoleSwitcherBar.jsx` | WS-3 | Add `EN / VI` language toggle button; localize role tab labels. |
| **MODIFY** | `prototype/src/components/admin/financial/RevenueAnalyticsView.jsx` | WS-1, WS-3 | Add Custom Start/End date inputs, validate dates, improve granularity bucket widths & labels, apply `t()` translations. |
| **MODIFY** | `prototype/src/components/admin/financial/MenuProfitabilityView.jsx` | WS-2, WS-3 | Replace unscalable bar chart with scalable Contribution Breakdown Table with inline visual bars; apply `t()` translations. |
| **MODIFY** | `prototype/src/screens/LoginScreen.tsx` | WS-3 | Apply `t()` localization to labels, placeholders, buttons, demo accounts. |
| **MODIFY** | `prototype/src/screens/SignUpScreen.tsx` | WS-3 | Apply `t()` localization to form fields and validation prompts. |
| **MODIFY** | `prototype/src/screens/AdminConsoleScreen.jsx` | WS-3 | Apply `t()` localization to sidebar items, governance headers, audit log tables. |
| **MODIFY** | `prototype/src/screens/ManagerPortalScreen.jsx` | WS-3 | Apply `t()` localization to KPI cards, approval drawers, team roster tabs. |
| **MODIFY** | `prototype/src/screens/CashierPOSScreen.jsx` | WS-3 | Apply `t()` localization to bill queue, payment methods, change calculator, receipts. |
| **MODIFY** | `prototype/src/screens/KitchenKDSScreen.jsx` | WS-3 | Apply `t()` localization to ticket status headers, timers, 86 modal, waste logger. |
| **MODIFY** | `prototype/src/screens/WaiterFloorScreen.jsx` | WS-3 | Apply `t()` localization to table statuses, floor plan legend, order modals. |
| **MODIFY** | `prototype/src/screens/CustomerQRMenuScreen.jsx` | WS-3 | Apply `t()` localization to category tabs, item actions, cart drawer, checkout. |
| **MODIFY** | `prototype/src/screens/CustomerProgressScreen.jsx` | WS-3 | Apply `t()` localization to order timeline steps, call waiter button, bill request. |
| **MODIFY** | `prototype/src/screens/CustomerReservationScreen.jsx` | WS-3 | Apply `t()` localization to reservation form, date/time pickers, party size. |
| **MODIFY** | `prototype/src/screens/CustomerProfileScreen.jsx` | WS-3 | Apply `t()` localization to loyalty tier, points, vouchers, dining history. |

---

## 7. Potential Conflicts and Regression Risks

| Risk Scenario | Severity | Mitigation Strategy |
|---|:---:|---|
| **Date Range Validation Failure:** User enters `startDate > endDate` in custom picker, causing Backend API 400 Bad Request. | Medium | Client-side validation prevents API dispatch if `startDate > endDate`; highlights invalid input in red and surfaces friendly validation message. |
| **Financial Reconciliation Drift:** Custom date range or localization modifies financial formulas or hardcodes figures. | High | Strict adherence to Backend API response figures. Zero client-side recalculation of backend summary metrics. Preset benchmark dates preserved verbatim. |
| **Layout Truncation in Vietnamese:** Vietnamese text strings are typically 15–30% longer than English (e.g. *Gross Invoiced Sales* → *Doanh số hóa đơn gộp*). | Medium | Ensure flexible container widths, flex wrapping, explicit minimum column widths in tables, and avoid fixed-width containers. |
| **Localization Key Missing:** Missing translation key causes `undefined` or runtime crash. | Low | The `t(key)` helper returns the fallback key string or English equivalent if a translation is missing, preventing crashes. |
| **Chunk Size Advisory Warning:** Adding translation dictionaries increases JavaScript bundle size. | Low | Dictionaries contain clean text mappings without heavy libraries (< 25 KB uncompressed). Vite production build will be verified. |

---

## 8. Recommended Implementation Order

To ensure zero regressions and safe, verified progression, implementation will be executed in **5 distinct phases**:

```mermaid
flowchart LR
    P1["Phase 1:<br/>Localization Foundation<br/>(locales, store, toggle)"] --> P2["Phase 2:<br/>Workstream 1<br/>(Revenue Dates & Granularity)"]
    P2 --> P3["Phase 3:<br/>Workstream 2<br/>(Menu Profitability Table)"]
    P3 --> P4["Phase 4:<br/>Workstream 3 Rollout<br/>(All Screens Localized)"]
    P4 --> P5["Phase 5:<br/>Verification Gate<br/>(Build, Tests, Browser)"]
```

1. **Phase 1 – Localization Foundation:**
   - Create `prototype/src/locales/en.ts`, `vi.ts`, and `index.ts`.
   - Update `mockStore.jsx` and `store.ts` to manage and expose language state.
   - Add language toggle in `RoleSwitcherBar.jsx`.
2. **Phase 2 – Workstream 1 Execution (Revenue Analytics):**
   - Add custom start/end date input UI and chronological validation to `RevenueAnalyticsView.jsx`.
   - Enhance time granularity bar scaling and localized bucket labels.
   - Apply translation keys to Revenue Analytics.
3. **Phase 3 – Workstream 2 Execution (Menu Profitability):**
   - Replace the horizontal bar chart in `MenuProfitabilityView.jsx` with the scalable Contribution Breakdown Table.
   - Implement inline dual visual bars (COGS % vs Profit %), column sorting, and responsive layout.
   - Preserve costing disclosure, dynamic matrix guide box, zero-sales handling, and unit economics table.
   - Apply translation keys to Menu Profitability.
4. **Phase 4 – Workstream 3 Rollout (Full-System Localization):**
   - Progressively apply translation keys to Admin, Manager, Cashier, Kitchen, Waiter, Customer, and Auth screens.
5. **Phase 5 – Final Verification & Quality Gates:**
   - Run `npm run build` in `prototype/` (verify 0 TypeScript / bundling errors).
   - Run `npm test` in `backend/` (verify 145/145 backend tests pass).
   - Perform browser-level verification of language switching, custom date filtering, and scalable table rendering.

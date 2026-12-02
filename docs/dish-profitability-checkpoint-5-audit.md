# Operly – Checkpoint 5, Stage 1: Dish Profitability Backend Data & Business Logic Audit

**Audit Status:** Completed (Strictly Read-Only)  
**Date:** 2026-11-28  
**Scope:** Backend Prisma Schema, PostgreSQL Database (`operly_db`), Seed Data, and Prototype Frontend (`prototype/src/components/admin/financial/MenuProfitabilityView.jsx`)  
**Target Module:** Dish Profitability & Recipe BOM Costing (Checkpoint 5)  
**Target Document:** `docs/dish-profitability-checkpoint-5-audit.md`

---

## 1. Executive Summary & Confirmed Business Decisions

With the formal acceptance of Checkpoint 4 (Revenue Analytics Frontend Live API Integration), the Operly platform now advances to **Checkpoint 5 – Dish Profitability & Menu Engineering**.

This audit evaluates the technical feasibility of calculating dish-level profitability using Bill of Materials (BOM) recipe costing and Latest Purchase Price (LPP) inventory valuation within the current PostgreSQL schema and seed dataset.

### Confirmed Business Decisions:
1. **Dish Costing Method:** BOM-based Costing (`SUM(Recipe Ingredient Quantity × Ingredient Unit Cost)`).
2. **Ingredient Pricing Method:** Latest Purchase Price (LPP).
3. **LPP Source:** The latest `stock_receipt_details.unit_price` from `stock_receipts` ordered by `created_at DESC`.
4. **Academic/Simulation Context:** Recipe ingredient quantities and inventory purchase prices are simulated academic seed data designed for demonstration and algorithmic validation. They must never be represented as actual vendor supplier contracts.
5. **Architectural Separation:** Dish Profitability is strictly separated from Revenue Analytics. Revenue Analytics handles cash drawer collections, invoices, discounts, and customer bill settlements. Dish Profitability handles unit economics, raw ingredient consumption, recipe BOM margins, and Menu Engineering Matrix classifications.

---

## 2. Existing Architecture and Data Flow

```mermaid
erDiagram
    CATEGORIES ||--|{ MENU_ITEMS : categorizes
    MENU_ITEMS ||--|{ RECIPES : specifies
    INVENTORY_ITEMS ||--|{ RECIPES : consumed_by
    INVENTORY_ITEMS ||--|{ STOCK_RECEIPT_DETAILS : purchased_in
    STOCK_RECEIPTS ||--|{ STOCK_RECEIPT_DETAILS : contains
    MENU_ITEMS ||--|{ ORDER_ITEMS : ordered_as
    ORDERS ||--|{ ORDER_ITEMS : lists
    DINING_SESSIONS ||--|{ ORDERS : hosts
    DINING_SESSIONS ||--|{ BILLS : settles
    MENU_ITEMS ||--o{ DISH_PROFITABILITY : historical_snapshots

    MENU_ITEMS {
        uuid id PK
        uuid category_id FK
        string name
        decimal price
        decimal cost_price
        boolean is_available
    }

    RECIPES {
        uuid id PK
        uuid menu_item_id FK
        uuid inventory_item_id FK
        decimal quantity_required
    }

    INVENTORY_ITEMS {
        uuid id PK
        string item_name
        string unit
        decimal current_stock
    }

    STOCK_RECEIPT_DETAILS {
        uuid id PK
        uuid stock_receipt_id FK
        uuid inventory_item_id FK
        decimal quantity
        decimal unit_price
    }

    STOCK_RECEIPTS {
        uuid id PK
        string receipt_code
        timestamp created_at
    }

    ORDER_ITEMS {
        uuid id PK
        uuid order_id FK
        uuid menu_item_id FK
        int quantity
        decimal unit_price
        string item_status
    }
```

---

## 3. Schema and Relationship Findings

### 3.1 Recipe-to-Menu-Item Relationships (BOM Coverage)
- **Table:** `recipes` (Module 4: Inventory & BOM).
- **Composite Unique Constraint:** `@@unique([menuItemId, inventoryItemId])` ensures no duplicate ingredients exist for a single dish.
- **Foreign Key Actions:** `menuItem` uses `onDelete: Cascade`; `inventoryItem` uses restrict.
- **Coverage Audit Finding:**
  - Total Menu Items in Database: **11 dishes** across 6 categories.
  - Menu Items with BOM Recipes: **11 dishes (100% coverage)**.
  - Menu Items Missing BOM: **0 dishes**.
  - Total Recipe Rows: **31 recipe ingredient lines**.
  - Ingredients per dish range from **1 to 5 items**.

### 3.2 Unit Consistency Analysis
A critical risk in BOM costing is unit mismatch between recipes (e.g. grams vs kilograms) and inventory purchases.
- **Inventory Units:** All 14 inventory items declare standard metric or piece units: `kg`, `liter`, `piece`, `can`, `bottle`.
- **Recipe Units:** Every single recipe line in `recipes.quantity_required` matches the exact unit of `inventory_items.unit`:
  - Pork Belly: `kg` in recipe (e.g. `0.250 kg`) = `kg` in inventory = `kg` in stock receipts.
  - Cooking Oil: `liter` in recipe (`0.010 liter`) = `liter` in inventory = `liter` in stock receipts.
  - Chicken Eggs: `piece` in recipe (`1.000 piece`) = `piece` in inventory = `piece` in stock receipts.
  - Condensed Milk: `can` in recipe (`0.100 can`) = `can` in inventory = `can` in stock receipts.
  - Coffee Beans: `kg` in recipe (`0.030 kg`) = `kg` in inventory = `kg` in stock receipts.
- **Unit Conversion Risk:** **ZERO.** No secondary unit conversion factors (e.g. g -> kg) are needed because seed data was authored in base inventory measurement units.

---

## 4. Latest Purchase Price (LPP) Calculation Feasibility

### 4.1 SQL Formulation for LPP
To extract the Latest Purchase Price per ingredient without ambiguity, PostgreSQL's `DISTINCT ON` pattern ordered by `created_at DESC, id DESC` is used:

```sql
SELECT DISTINCT ON (srd.inventory_item_id)
    srd.inventory_item_id,
    ii.item_name,
    ii.unit,
    srd.unit_price AS latest_purchase_price,
    sr.receipt_code,
    sr.created_at AS receipt_date
FROM stock_receipt_details srd
JOIN stock_receipts sr ON srd.stock_receipt_id = sr.id
JOIN inventory_items ii ON srd.inventory_item_id = ii.id
ORDER BY srd.inventory_item_id, sr.created_at DESC, srd.id DESC;
```

### 4.2 LPP Audit Results for All 14 Inventory Items:
All 14 inventory items have valid purchase receipts in the database:

| # | Inventory Item Name | Unit | Latest Purchase Price (LPP) | Originating Receipt | Receipt Date |
| :-: | :--- | :---: | :---: | :---: | :---: |
| 1 | Beef Brisket & Sirloin | kg | **210,000.00 ₫** | REC-202611-001 | 2026-11-24 |
| 2 | Condensed Milk (Can 380g) | can | **24,000.00 ₫** | REC-202611-002 | 2026-11-24 |
| 3 | Cooking Oil | liter | **42,000.00 ₫** | REC-202611-001 | 2026-11-24 |
| 4 | Dalat Limes & Herbs | kg | **45,000.00 ₫** | REC-202611-002 | 2026-11-24 |
| 5 | Fish Sauce 40°N | liter | **90,000.00 ₫** | REC-202611-002 | 2026-11-24 |
| 6 | Fresh Chicken Eggs | piece | **3,500.00 ₫** | REC-202611-002 | 2026-11-24 |
| 7 | Garlic & Shallots | kg | **60,000.00 ₫** | REC-202611-002 | 2026-11-24 |
| 8 | Jasmine Rice ST25 | kg | **20,000.00 ₫** | REC-202611-001 | 2026-11-24 |
| 9 | Morning Glory Greens | kg | **20,000.00 ₫** | REC-202611-002 | 2026-11-24 |
| 10 | Pho Rice Noodles | kg | **25,000.00 ₫** | REC-202611-002 | 2026-11-24 |
| 11 | Pork Belly | kg | **130,000.00 ₫** | REC-202611-002 | 2026-11-24 |
| 12 | Robusta Coffee Beans | kg | **180,000.00 ₫** | REC-202611-002 | 2026-11-24 |
| 13 | Tiger Prawns | kg | **260,000.00 ₫** | REC-202611-002 | 2026-11-24 |
| 14 | Truffle Finishing Oil | bottle | **350,000.00 ₫** | REC-202611-002 | 2026-11-24 |

**Feasibility Verdict:** **100% FEASIBLE**. 0 missing prices, 0 NULLs, 0 unpriced ingredients.

---

## 5. Dish Cost (COGS) Calculation Feasibility

### 5.1 Exact Formula
For each dish \(d\):
\[
\text{Unit COGS}_d = \sum_{i \in \text{BOM}(d)} \left( \text{Quantity Required}_{d,i} \times \text{LPP}_i \right)
\]
\[
\text{Unit Gross Profit}_d = \text{Selling Price}_d - \text{Unit COGS}_d
\]
\[
\text{Gross Margin \%}_d = \frac{\text{Selling Price}_d - \text{Unit COGS}_d}{\text{Selling Price}_d} \times 100
\]

### 5.2 Dish COGS & Margin Benchmark Verification (All 11 Dishes):

| # | Menu Item Name | Category | Selling Price | Calculated BOM COGS | Unit Gross Profit | Gross Margin % | Recipe Items | Static Cost (`cost_price`) |
| :-: | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| 1 | **Fresh Lime Juice with Mint** *(Nuoc Chanh Tuoi)* | Beverages | 35,000 ₫ | **4,500.00 ₫** | 30,500.00 ₫ | **87.14%** | 1 | 10,000 ₫ |
| 2 | **Steamed Fragrant Jasmine Rice** *(Com Trang)* | Side Dishes & Rice | 20,000 ₫ | **3,000.00 ₫** | 17,000.00 ₫ | **85.00%** | 1 | 5,000 ₫ |
| 3 | **Morning Glory Stir-fried with Garlic** *(Rau Muong Xao Toi)* | Side Dishes & Rice | 55,000 ₫ | **8,640.00 ₫** | 46,360.00 ₫ | **84.29%** | 3 | 18,000 ₫ |
| 4 | **Vietnamese Iced Coffee with Milk** *(Ca Phe Sua Da)* | Beverages | 40,000 ₫ | **7,800.00 ₫** | 32,200.00 ₫ | **80.50%** | 2 | 12,000 ₫ |
| 5 | **Vietnamese Caramel Flan** *(Banh Flan)* | Desserts | 45,000 ₫ | **10,600.00 ₫** | 34,400.00 ₫ | **76.44%** | 2 | 15,000 ₫ |
| 6 | **Hanoi Grilled Pork with Vermicelli** *(Bun Cha Ha Noi)* | Main Courses | 105,000 ₫ | **32,300.00 ₫** | 72,700.00 ₫ | **69.24%** | 3 | 40,000 ₫ |
| 7 | **Caramelized Pork Belly in Claypot** *(Thit Kho To)* | Main Courses | 125,000 ₫ | **40,320.00 ₫** | 84,680.00 ₫ | **67.74%** | 5 | 48,000 ₫ |
| 8 | **Crispy Vietnamese Spring Rolls** *(Nem Ran)* | Appetizers | 85,000 ₫ | **27,860.00 ₫** | 57,140.00 ₫ | **67.22%** | 4 | 32,000 ₫ |
| 9 | **Special Traditional Beef Pho** *(Pho Bo Dac Biet)* | Main Courses | 110,000 ₫ | **38,300.00 ₫** | 71,700.00 ₫ | **65.18%** | 3 | 42,000 ₫ |
| 10 | **Garlic Butter Tiger Prawns** *(Tom Sot Bo Toi)* | Seafood Specialties | 185,000 ₫ | **68,660.00 ₫** | 116,340.00 ₫ | **62.89%** | 3 | 78,000 ₫ |
| 11 | **Fresh Green Papaya Salad with Prawns** *(Goi Du Du Tom)* | Appetizers | 95,000 ₫ | **41,750.00 ₫** | 53,250.00 ₫ | **56.05%** | 4 | 38,000 ₫ |

**Observation:**
- All 11 dishes yield positive gross margins ranging from **56.05% to 87.14%**.
- 9 out of 11 dishes achieve the restaurant industry benchmark margin target of \(\ge 65.0\%\).
- The dynamic BOM COGS differs appropriately from the legacy static `cost_price` column in `menu_items`, validating that BOM costing reflects dynamic ingredient receipts rather than static placeholder values.

---

## 6. Profitability Business Rules & Metric Gaps

### 6.1 Volume and Revenue Recognition Rules
- **Eligible Items for Sales Volume:**
  - An `order_item` is counted as sold if and only if:
    1. `order_items.item_status = 'SERVED'`.
    2. `orders.status IN ('SERVED', 'COMPLETED')`.
    3. `orders.created_at` falls within the half-open period interval \([\text{startDate}, \text{endDate})\) in `Asia/Ho_Chi_Minh` timezone.
- **Handling of Special Order States:**
  - `REJECTED` items: Excluded from units sold and dish revenue (tracked as kitchen waste/rejection in operational loss).
  - `CANCELLED` orders: Entire order is excluded from sold volume and revenue.
  - `REFUNDED` bills: In Operly, refunds are issued against payment records at the bill level. Menu item demand was physically served and ingredients consumed; hence, BOM COGS was expended.
  - `DISCOUNTS`: In Operly's relational schema, promotional discounts (`bills.discount_amount`) apply to the overall dining session, not individual order items. Dish gross revenue is strictly computed as \(\sum (\text{quantity} \times \text{unitPrice})\).

### 6.2 Period Profitability Aggregations
For a given reporting window:
- \(\text{Dish Units Sold} = \sum \text{quantity}\)
- \(\text{Dish Total Revenue} = \sum (\text{quantity} \times \text{unitPrice})\)
- \(\text{Dish Total COGS} = \text{Dish Units Sold} \times \text{Dish Unit BOM Cost}\)
- \(\text{Dish Total Gross Profit} = \text{Dish Total Revenue} - \text{Dish Total COGS}\)
- \(\text{Dish Margin \%} = \frac{\text{Dish Total Gross Profit}}{\text{Dish Total Revenue}} \times 100\)

### 6.3 Actual October 2026 Sales & Profitability Benchmark:

| Menu Item | Units Sold (Oct 2026) | Dish Revenue (₫) | Unit BOM Cost (₫) | Total COGS (₫) | Gross Profit (₫) | Margin % | Matrix Role |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Ca Phe Sua Da** | 182 | 7,280,000 | 7,800.00 | 1,419,600 | 5,860,400 | 80.50% | **STAR** |
| **Nem Ran** | 115 | 9,775,000 | 27,860.00 | 3,203,900 | 6,571,100 | 67.22% | **STAR** |
| **Pho Bo Dac Biet** | 115 | 12,650,000 | 38,300.00 | 4,404,500 | 8,245,500 | 65.18% | **STAR** |
| **Bun Cha Ha Noi** | 107 | 11,235,000 | 32,300.00 | 3,456,100 | 7,778,900 | 69.24% | **STAR** |
| **Com Trang** | 54 | 1,080,000 | 3,000.00 | 162,000 | 918,000 | 85.00% | **PLOWHORSE / CORE** |
| **Nuoc Chanh Tuoi**| 42 | 1,470,000 | 4,500.00 | 189,000 | 1,281,000 | 87.14% | **PUZZLE** |
| **Rau Muong Xao Toi** | 27 | 1,485,000 | 8,640.00 | 233,280 | 1,251,720 | 84.29% | **PUZZLE** |
| **Banh Flan** | 8 | 360,000 | 10,600.00 | 84,800 | 275,200 | 76.44% | **PUZZLE** |
| **Tom Sot Bo Toi** | 7 | 1,295,000 | 68,660.00 | 480,620 | 814,380 | 62.89% | **UNDERPERFORMER** |
| **Thit Kho To** | 4 | 500,000 | 40,320.00 | 161,280 | 338,720 | 67.74% | **UNDERPERFORMER** |
| **Goi Du Du Tom** | 0 | 0 | 41,750.00 | 0 | 0 | 56.05% | **DORMANT / PUZZLE** |
| **TOTALS** | **661** | **47,130,000 ₫** | — | **13,795,080 ₫** | **33,334,920 ₫** | **70.73%** | — |

**Reconciliation with Revenue Analytics:**
- Total October 2026 Served Revenue: **47,130,000 ₫** (Matches `operations.realizedGrossSales` in Revenue Analytics Checkpoints 2, 3, & 4 exactly).
- Total October 2026 Served Volume: **661 items** across **88 valid served orders**.
- Total Period COGS: **13,795,080 ₫** (29.27% Food Cost).
- Realized Restaurant Gross Profit: **33,334,920 ₫** (70.73% Gross Margin).

---

## 7. Audit of Existing `dish_profitability` Table

- **Schema Definition:** `dish_profitability` table with fields `(id, menu_item_id, period_start, period_end, total_quantity_sold, total_revenue, total_cost, gross_profit, profit_margin, created_at)`.
- **Database Status:**
  - Row Count: **1 row**.
  - Dish: `Special Traditional Beef Pho (Pho Bo Dac Biet)`.
  - Period: `2026-10-31` to `2026-11-19`.
  - Values: `totalQuantitySold: 420`, `totalRevenue: 46,200,000`, `totalCost: 17,640,000`, `grossProfit: 28,560,000`, `profitMargin: 61.82`.
- **Evaluation:**
  - This single record was inserted by the initial seed script (`backend/src/prisma/seed.ts:1152`) as an early demonstration artifact.
  - It is **static** and **does not update** dynamically with new orders or receipts.
  - It does not cover the 10 other menu items or custom query periods (e.g. October 2026).
- **Architectural Recommendation:**
  - **Do NOT query `dish_profitability` directly as the primary API data source.**
  - Instead, the Backend `DishProfitabilityService` must dynamically compute profitability from `order_items` + `recipes` + `stock_receipt_details` (LPP) based on the user-selected date range.
  - If a snapshot cache is desired in the future, a dedicated background aggregation job can upsert into `dish_profitability`, but runtime on-demand calculation is required for date-range filter reactivity.

---

## 8. Frontend Audit (`MenuProfitabilityView.jsx`)

### 8.1 Current Implementation State
- **File:** `prototype/src/components/admin/financial/MenuProfitabilityView.jsx` (414 lines).
- **Current Data Source:** Solely in-memory mock array `MOCK_MENU_ITEMS_PERFORMANCE` imported from `prototype/src/mock/adminFinancialData.js`.
- **Mock Entities vs. Live Database Discrepancy:**
  - Mock dishes: *"Seafood Spicy Hotpot"*, *"Grilled Ribeye Steak"*, *"Grilled Wagyu Skewers"*, *"US Beef Slices"*, *"Spring Rolls Platter"*, *"Iced Herbal Tea"*, *"Fresh Atlantic Salmon Fillet"*. None of these exist in `operly_db`.
  - Mock categories: *"Hotpot"*, *"BBQ / Grill"*, *"Appetizers"*, *"Drinks"*. These do not match database categories (*"Main Courses"*, *"Seafood Specialties"*, *"Side Dishes & Rice"*, *"Desserts"*, *"Beverages"*, *"Appetizers"*).
- **Missing Features in Current UI:**
  - **No Date Range Filter:** Unlike `RevenueAnalyticsView.jsx`, `MenuProfitabilityView.jsx` currently has no date picker or period selector. It must be upgraded to support period selection (e.g. October 2026 benchmark).
  - **No Loading/Error States:** The component has zero loading skeletons and zero error alert banners.
  - **No Empty State Handling:** Does not handle zero-sale scenarios cleanly.
  - **Static Matrix Classification:** Uses hardcoded mock string tags instead of dynamically determining Star/Plowhorse/Puzzle/Underperformer from actual sales volume and margin thresholds.

### 8.2 Frontend Upgrade Requirements for Stage 2:
1. Create typed API service `prototype/src/api/dishProfitability.ts` calling the new backend endpoint.
2. Introduce date filter dropdown matching `RevenueAnalyticsView.jsx` (defaulting to October 2026).
3. Replace `MOCK_MENU_ITEMS_PERFORMANCE` with live API data.
4. Support dynamic Category tabs based on live backend categories.
5. Add loading skeletons, error retry banners, and empty state cards.
6. Display live 3-bar comparative chart (Revenue vs COGS vs Profit) using real numbers.
7. Retain the BCG Matrix Guide Box with dynamic counts.

---

## 9. Relevant File Paths and Database Tables

### Backend Files:
- Schema: `backend/prisma/schema.prisma`
- Module directory to create: `backend/src/modules/profitability/` (or under `backend/src/modules/analytics/`)
- Existing seed script: `backend/src/prisma/seed.ts`
- Validation SQL: `backend/docs/bom-costing-seed-validation.sql`

### Frontend Files:
- Target View: `prototype/src/components/admin/financial/MenuProfitabilityView.jsx`
- API Client to extend/create: `prototype/src/api/dishProfitability.ts` & `prototype/src/api/client.ts`
- Store Hook: `prototype/src/store/mockStore.jsx`

### Database Tables Involved:
1. `menu_items`: Selling prices, dish names, categories.
2. `recipes`: Ingredient requirements per dish.
3. `inventory_items`: Ingredient catalog and stock units.
4. `stock_receipts` & `stock_receipt_details`: Purchase unit prices (LPP source).
5. `orders` & `order_items`: Sales volume and gross revenue.
6. `categories`: Dish categorization.

---

## 10. Implementation Sequence and Risk Matrix

```mermaid
flowchart TD
    subgraph Phase1["Backend Implementation"]
        B1["Create DTOs: DishProfitabilityQueryDto, DishProfitabilityResponseDto"] --> B2["Implement DishProfitabilityService (LPP + BOM COGS + Volume aggregation)"]
        B2 --> B3["Expose GET /api/v1/analytics/profitability/dishes in DishProfitabilityController"]
        B3 --> B4["Write Unit Tests (Service & Controller Spec)"]
    end

    subgraph Phase2["Backend Verification"]
        B4 --> V1["Build Backend (npm run build) & Vitest Suite"]
        V1 --> V2["Runtime API Verification against SQL Benchmark (Oct 2026)"]
    end

    subgraph Phase3["Frontend Integration"]
        V2 --> F1["Create prototype/src/api/dishProfitability.ts"]
        F1 --> F2["Refactor MenuProfitabilityView.jsx with Live API & Date Filters"]
        F2 --> F3["Verify Prototype Build & Runtime Experience"]
    end
```

| Risk | Impact | Likelihood | Mitigation Strategy |
| :--- | :---: | :---: | :--- |
| **Division by Zero on Unsold Dishes** | Medium | Medium | Dishes with 0 units sold (e.g. Papaya Salad in Oct) must return 0 revenue, 0 total COGS, and 0 gross profit, while retaining their unit BOM margin based on menu price. |
| **LPP Performance on Large Receipts** | Low | Low | In current schema, indexed lookup on `stock_receipt_details(inventory_item_id)` via Prisma/SQL is sub-millisecond. |
| **Menu Matrix Classification Skew** | Low | Low | Define objective dynamic thresholds: High Volume = \(>\) Average sold units per dish; High Margin = \(\ge 65\%\). |

---

## 11. Completion Gate Verdict

### **VERDICT: READY FOR IMPLEMENTATION**

**Justification:**
1. All 11 menu items have 100% valid BOM recipes in `recipes`.
2. All 14 inventory items have valid purchase receipts with unit prices in `stock_receipt_details`.
3. Unit conversions between recipes and inventory items are 100% consistent (1:1 unit matching).
4. Latest Purchase Price (LPP) algorithm is verified and yields precise, positive gross margins (56.05% - 87.14%) across all dishes.
5. Actual October 2026 sales data in `order_items` provides rich, realistic volume (661 served units, 47,130,000 ₫ revenue) perfectly reconciling with Revenue Analytics.
6. Zero schema changes or migrations are needed. The existing database structure completely supports dynamic BOM-based Dish Profitability.

---

## 12. Stage 2A Implementation & Formal Acceptance Record

**Acceptance Status:** **FORMALLY ACCEPTED**  
**Date:** 2026-11-29  
**Scope Delivered:** Dedicated Dish Profitability Backend API (`GET /api/v1/analytics/dish-profitability`)  
**Artifacts Implemented:**
- `backend/src/modules/analytics/dto/dish-profitability-query.dto.ts`
- `backend/src/modules/analytics/dto/dish-profitability.dto.ts`
- `backend/src/modules/analytics/dish-profitability.service.ts`
- `backend/src/modules/analytics/dish-profitability.controller.ts`
- `backend/src/modules/analytics/analytics.module.ts`
- `backend/src/modules/analytics/tests/dish-profitability.service.spec.ts`
- `backend/src/modules/analytics/tests/dish-profitability.controller.spec.ts`

### 12.1 Acceptance Verification Summary

| Gate Criteria | Requirement | Result | Status |
|---|---|---|:---:|
| **TypeScript Build** | `npm run build` | 0 errors (Exit code: 0) | **PASS** |
| **Unit Test Suite** | Controller & Service Spec | 11/11 tests passed (3 controller + 8 service) | **PASS** |
| **Full Backend Tests** | Complete Vitest test suite | 145/145 tests passed across 20 files | **PASS** |
| **RBAC Authorization** | ADMIN & MANAGER: 200 OK | Both returned 200 OK | **PASS** |
| **RBAC Authorization** | CASHIER & WAITER: 403 Forbidden | Both returned 403 Forbidden | **PASS** |
| **RBAC Authorization** | No Token: 401 Unauthorized | Returned 401 Unauthorized | **PASS** |
| **Business Reconciliation** | Valid Served Units: 661 | 661 units (exact match with SQL) | **PASS** |
| **Business Reconciliation** | Gross Dish Revenue: 47,130,000 ₫ | 47,130,000 ₫ (exact match with SQL & Revenue Analytics) | **PASS** |
| **Costing Reconciliation** | Estimated BOM COGS: 13,795,080 ₫ | 13,795,080 ₫ (exact match with SQL) | **PASS** |
| **Costing Reconciliation** | Estimated Gross Profit: 33,334,920 ₫ | 33,334,920 ₫ (exact match with SQL) | **PASS** |
| **Costing Reconciliation** | Gross Profit Margin: 70.73% | 70.73% (exact match with SQL) | **PASS** |
| **Costing Disclosure** | Disclosure note returned in `metadata.calculationNote` | Returned mandatory disclaimer verbatim | **PASS** |
| **Costing Separation** | No bill discount/refund allocation to dishes | Verified pre-discount gross dish sales isolation | **PASS** |

### 12.2 Actual Reconciled October 2026 Dish Performance Table

| Menu Item | Category | Units Sold | Gross Revenue (₫) | Unit BOM Cost (₫) | Total BOM COGS (₫) | Gross Profit (₫) | Margin % | Costing Status |
|:---|:---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| **Ca Phe Sua Da** | Beverages | 182 | 7,280,000 | 7,800 | 1,419,600 | 5,860,400 | 80.50% | COMPLETE |
| **Nem Ran** | Appetizers | 115 | 9,775,000 | 27,860 | 3,203,900 | 6,571,100 | 67.22% | COMPLETE |
| **Pho Bo Dac Biet** | Main Courses | 115 | 12,650,000 | 38,300 | 4,404,500 | 8,245,500 | 65.18% | COMPLETE |
| **Bun Cha Ha Noi** | Main Courses | 107 | 11,235,000 | 32,300 | 3,456,100 | 7,778,900 | 69.24% | COMPLETE |
| **Com Trang** | Side Dishes & Rice | 54 | 1,080,000 | 3,000 | 162,000 | 918,000 | 85.00% | COMPLETE |
| **Nuoc Chanh Tuoi** | Beverages | 42 | 1,470,000 | 4,500 | 189,000 | 1,281,000 | 87.14% | COMPLETE |
| **Rau Muong Xao Toi** | Side Dishes & Rice | 27 | 1,485,000 | 8,640 | 233,280 | 1,251,720 | 84.29% | COMPLETE |
| **Tom Sot Bo Toi** | Seafood Specialties | 7 | 1,295,000 | 68,660 | 480,620 | 814,380 | 62.89% | COMPLETE |
| **Banh Flan** | Desserts | 8 | 360,000 | 10,600 | 84,800 | 275,200 | 76.44% | COMPLETE |
| **Thit Kho To** | Main Courses | 4 | 500,000 | 40,320 | 161,280 | 338,720 | 67.74% | COMPLETE |
| **Goi Du Du Tom** | Appetizers | 0 | 0 | 41,750 | 0 | 0 | 56.05% | COMPLETE |
| **TOTALS** | — | **661** | **47,130,000 ₫** | — | **13,795,080 ₫** | **33,334,920 ₫** | **70.73%** | **11/11 Included** |

---

## 13. Next Phase Readiness: Stage 2B (Frontend Integration)

With Stage 2A formally accepted, the system is ready to proceed to:
**Checkpoint 5 – Stage 2B: Dish Profitability Frontend Live API Integration**
- Target Component: `prototype/src/components/admin/financial/MenuProfitabilityView.jsx`
- Target API Client: `prototype/src/api/dishProfitability.ts`
- Live Endpoint: `GET /api/v1/analytics/dish-profitability`


---

## 14. Checkpoint 5 – Stage 2B: Frontend Live API Integration

**Status:** COMPLETE  
**Date:** 2026-11-29  
**Author:** AI Implementation Agent (resumed from two prior quota-interrupted sessions)

### 14.1 Scope

Connect the existing Dish Profitability frontend screen to the live Backend API, replacing all mock data with real API-driven data while preserving visual structure, enforcing RBAC, and surfacing costing disclosures.

### 14.2 Files Created

#### `prototype/src/api/dishProfitability.ts` (new – 111 lines)

Typed API service for `GET /api/v1/analytics/dish-profitability`. Contains:

- `DishProfitabilityQueryParams` interface (startDate, endDate, timezone, categoryId, limit, sortBy, sortOrder)
- `DishProfitabilityPeriodDto` interface
- `DishProfitabilityMetadataDto` interface
- `DishProfitabilitySummaryDto` interface
- `DishCostingStatus` union type (`'COMPLETE' | 'MISSING_BOM' | 'MISSING_LPP' | 'PARTIAL_PRICING'`)
- `DishProfitItemDto` interface (all 13 fields from backend DTO)
- `DishProfitabilityResponseDto` interface
- `fetchDishProfitability(params)` async function using `apiFetch` from `./client`

All types mirror the backend DTO contracts exactly (no invented aliases or renamed fields).

### 14.3 Files Modified

#### `prototype/src/components/admin/financial/MenuProfitabilityView.jsx` (~1119 lines, fully rewritten)

**Removed:**
- `import { MOCK_MENU_ITEMS_PERFORMANCE }` from mock data
- Hardcoded category list (`['All', 'Hotpot', 'BBQ / Grill', 'Appetizers', 'Drinks']`)
- Hardcoded `performanceCategory` from mock data
- All mock field name references (`dish.totalRevenue`, `dish.totalCost`, `dish.grossProfit`, `dish.marginPct`, `dish.unitCost`, `dish.name`, `dish.dishId`, `dish.performanceCategory`)
- BCG Matrix guide with hardcoded dish name examples

**Added / Changed:**
- `import { fetchDishProfitability }` from new API service
- `import { useMockStore }` from store (for `showToast` on session expiry)
- `DATE_RANGE_PRESETS` constant matching `RevenueAnalyticsView` pattern (5 presets: `october2026`, `last7days`, `firstHalfOct`, `secondHalfOct`, `september2026`)
- `dateRangeKey` / `activeDateRange` state with period selector dropdown
- `[profitData, setProfitData]`, `[loading, setLoading]`, `[error, setError]` state
- `loadData` as `useCallback` → `fetchDishProfitability` → `setProfitData`
- `useEffect(() => loadData(), [loadData])` triggering on date range or sort change
- `dishes`, `summary`, `metadata` derived from `profitData` via `useMemo`
- `categories` list derived dynamically from `dishes.map(d => d.categoryName)`
- `avgUnitsSold` computed across dishes with `unitsSold > 0` for matrix threshold
- `dishesWithClass` adding `matrixClass` property (Star / Plowhorse / Puzzle / Underperformer / No Sales)
- `matrixCounts` object for the guide box count badges
- `filteredDishes` applying category + classification frontend filters
- `maxDishRevenue` for bar chart scaling
- `isAccessDenied` guard on 403/Access denied error messages
- **Loading state:** spinner + three skeleton rectangles
- **Error state:** red banner with Retry button calling `loadData()`
- **Access denied state:** lock icon banner (no retry)
- **Empty state:** empty icon + message when `dishes.length === 0`
- **Costing Disclosure Banner:** amber warning box showing `metadata.calculationNote`, costingMethod, ingredientPricingMethod, calculatedAt timestamp
- **Dishes Excluded Warning:** red banner when `summary.dishesExcludedCount > 0`
- **KPI Cards (4):** Total Dish Revenue · Est. Food Cost (BOM COGS) · Estimated Gross Profit · Est. Gross Profit Margin — all from `summary.*`, labelled "Estimated" (never "Realized")
- **Bar Chart:** mapped to `d.dishRevenue`, `d.estimatedTotalBomCogs`, `d.estimatedGrossProfit`; keyed on `d.menuItemId`; label `d.dishName`; zero-sales shows "No Sales"
- **Matrix Guide Box:** 4 cards (Star/Plowhorse/Puzzle/Underperformer) with live count badges from `matrixCounts`, no hardcoded dish names
- **Profitability Table:** 10 columns using live API field names; zero-sales rows show "—" in Units Sold / Dish Revenue / Est. Gross Profit / Margin %; partial-costing rows show amber warning sub-label; Matrix Role column uses `matrixStyle` lookup

### 14.4 Build Result

| Check | Result |
|---|---|
| `npm run build` (Vite 5.4.21) | ✅ Exit 0 |
| TypeScript errors | 0 |
| Modules transformed | 1,959 |
| Output | `dist/assets/index-UHtIoisr.js` 622 kB (gzip 143 kB) |
| Chunk-size advisory | Pre-existing (not introduced by Stage 2B) |

### 14.5 Regression Check

| Component | Status |
|---|---|
| `RevenueAnalyticsView.jsx` | ✅ Unmodified — no cross-reference to `dishProfitability` or mock data |
| `revenueAnalytics.ts` | ✅ Unmodified |
| `MenuProfitabilityView.jsx` | ✅ No `MOCK_MENU_ITEMS_PERFORMANCE` or `adminFinancialData` import remaining |

### 14.6 Runtime Verification Status

**At time of completion (2026-11-29):** Backend (port 3000) and PostgreSQL (port 5433) are **not running**. Docker Desktop was not started. Live API test was not executed.

**Reason:** Per scope rules, runtime services must not be started without explicit user approval. The backend was running at time of Stage 2A acceptance. It has since been stopped (likely host restart).

**Pending user approval to:**
1. Start Docker Desktop
2. Start `operly_postgres_container` (existing container, no volume changes)
3. Start NestJS backend (`node dist/main.js` on port 3000)
4. Execute live curl test of `GET /api/v1/analytics/dish-profitability` with ADMIN JWT

### 14.7 Protected Scope Confirmation

| Protected Area | Status |
|---|---|
| Backend source code | ✅ Not modified |
| Prisma schema / migrations | ✅ Not modified |
| Seed data / DB records | ✅ Not modified |
| Revenue Analytics (Checkpoint 4) | ✅ Not modified |
| Authentication behavior | ✅ Not modified |
| Git operations (add/commit/push) | ✅ None performed |
| npm dependencies | ✅ No new packages installed |
| DB backup / dump files | ✅ Not modified |

### 14.8 Implementation Compliance

| Requirement | Compliant |
|---|---|
| Uses `apiFetch` from `./client` | ✅ |
| JWT auth preserved (inherits from client.ts) | ✅ |
| Session expiry handled (client.ts fires `operly:session-expired`) | ✅ |
| No mock data fallback | ✅ |
| No hardcoded October 2026 audit figures | ✅ |
| Loading / error / retry / empty states | ✅ |
| Date filter via presets | ✅ |
| Frontend-side category filter from live data | ✅ |
| Frontend-side matrix filter | ✅ |
| Backend sort params passed on sort change | ✅ |
| "Estimated Gross Profit" label (not "Realized") | ✅ |
| Zero-sales dishes show "—" / "No Sales" | ✅ |
| Partial-costing warning per dish row | ✅ |
| Matrix classification computed dynamically (avg threshold) | ✅ |
| Costing disclosure banner from `metadata.calculationNote` | ✅ |
| RBAC access denied state (403) | ✅ |
| UI text in English | ✅ |

---

## 15. Checkpoint 5 – Stage 2B: Runtime Verification & Integration Sign-off

**Status:** VERIFIED & COMPLETE  
**Date:** 2026-11-29  
**Execution Mode:** Read-only live verification with explicit user authorization  

### 15.1 Runtime Services Status

Under explicit user authorization, runtime services were inspected and brought online without modifying containers, schemas, volumes, or data:

| Service | Target Port / Container | Action Taken | Status |
|---|---|---|:---:|
| **Docker Desktop** | `com.docker.backend.exe` | Launched daemon outside sandbox | **ONLINE** |
| **PostgreSQL** | `operly_postgres_container` (port 5433) | Verified running on port 5433 | **HEALTHY** (11 menu items, 791 served order items) |
| **NestJS Backend** | Port 3000 (`node dist/main.js`) | Started compiled build daemon | **LISTENING** (`http://localhost:3000`) |

### 15.2 Live RBAC & Endpoint Authorization Results

Executed against live endpoint `GET /api/v1/analytics/dish-profitability?startDate=2026-10-01&endDate=2026-10-31`:

| Scenario | Role / Auth | Expected HTTP | Actual HTTP | Result |
|---|---|:---:|:---:|:---:|
| 1 | Unauthenticated (No Token) | 401 Unauthorized | **401** | **PASS** |
| 2 | `admin@operly.com` (ADMIN) | 200 OK | **200** | **PASS** |
| 3 | `manager@operly.com` (MANAGER) | 200 OK | **200** | **PASS** |
| 4 | `cashier@operly.com` (CASHIER) | 403 Forbidden | **403** | **PASS** |
| 5 | `waiter@operly.com` (WAITER) | 403 Forbidden | **403** | **PASS** |

### 15.3 Live Data Reconciliation & Field Mapping

Data returned by the live endpoint for the benchmark period (October 1 – October 31, 2026) verified against database truth:

| Metric | API Field | Live API Value | Expected Baseline | Status |
|---|---|:---:|:---:|:---:|
| **Costing Method** | `metadata.costingMethod` | `BOM_BASED` | `BOM_BASED` | **MATCH** |
| **Pricing Method** | `metadata.ingredientPricingMethod` | `LATEST_PURCHASE_PRICE` | `LATEST_PURCHASE_PRICE` | **MATCH** |
| **Calculation Note** | `metadata.calculationNote` | Disclosed verbatim | Mandated disclosure present | **MATCH** |
| **Valid Served Quantity** | `summary.totalValidServedQuantity` | 661 units | 661 units | **MATCH** |
| **Gross Dish Revenue** | `summary.totalDishRevenue` | 47,130,000 ₫ | 47,130,000 ₫ | **MATCH** |
| **Estimated BOM COGS** | `summary.estimatedTotalBomCogs` | 13,795,080 ₫ | 13,795,080 ₫ | **MATCH** |
| **Estimated Gross Profit** | `summary.estimatedGrossProfit` | 33,334,920 ₫ | 33,334,920 ₫ | **MATCH** |
| **Gross Profit Margin** | `summary.estimatedGrossProfitMargin` | 70.73% | 70.73% | **MATCH** |
| **Dishes Included** | `summary.dishesIncludedCount` | 11 | 11 | **MATCH** |
| **Dishes Excluded** | `summary.dishesExcludedCount` | 0 | 0 | **MATCH** |
| **Dishes Array Length** | `dishes.length` | 11 | 11 | **MATCH** |

### 15.4 Query Parameters & Filtering Live Verification

| Feature | Query Tested | Result | Status |
|---|---|---|:---:|
| **Sorting** | `sortBy=unitsSold&sortOrder=desc` | Top dish returned: *Ca Phe Sua Da* with 182 units sold | **PASS** |
| **Category Filter** | `categoryId=<UUID>` | 3 dishes returned, all matching specified `categoryId` | **PASS** |

### 15.5 Regression Verification

1. **Revenue Analytics Endpoints (Checkpoint 4):**
   - `GET /api/v1/analytics/revenue/overview` → HTTP 200, Gross Invoiced: 46,750,000 ₫, Realized Gross: 47,130,000 ₫ (exact match with Dish Revenue).
   - `GET /api/v1/analytics/revenue/trends` → HTTP 200, 31 daily buckets.
   - `GET /api/v1/analytics/revenue/sales-breakdown` → HTTP 200, 10 top sellers, 6 categories.
2. **Backend Unit Tests:**
   - Vitest: **145/145 tests passed across 20 files** (including 8 service tests and 3 controller tests for Dish Profitability).
3. **Frontend Production Build:**
   - Vite 5.4.21: **Exit code 0**, 1,959 modules transformed, 0 TypeScript errors.

### 15.6 Protected Scope Compliance

- ✅ No Backend source code modified.
- ✅ No Prisma schema, migrations, or database records modified.
- ✅ No Git operations (add, commit, push, merge, branch) performed.
- ✅ No new npm dependencies installed.
- ✅ Database files and dump files preserved untouched.
- ✅ All services left running in safe state as instructed.

---

## 16. Checkpoint 5: Final Completion Summary & Formal Acceptance Sign-Off

**Milestone:** Checkpoint 5 – Dish Profitability & Menu Engineering Analysis  
**Overall Status:** **FORMALLY ACCEPTED (ALL STAGES COMPLETE)**  
**Date of Sign-off:** 2026-11-29  

---

### 16.1 Stage-by-Stage Acceptance Summary

| Stage | Milestone Focus | Deliverables & Verification Gates | Formal Verdict |
|:---:|---|---|:---:|
| **Stage 1** | **Backend Data & Business Logic Audit** | Read-only schema & SQL audit of BOM recipes, LPP stock receipts, served orders, and matrix logic. Reconciled 661 served units, 47,130,000 ₫ revenue, and 13,795,080 ₫ estimated COGS. | **ACCEPTED** |
| **Stage 2A** | **Backend API Implementation & Verification** | Implemented `GET /api/v1/analytics/dish-profitability` with query/response DTOs, service, controller, and Vitest suite. Passed TypeScript build (0 errors), 145/145 backend tests, 5/5 RBAC authorization checks, and exact SQL reconciliation. | **ACCEPTED** |
| **Stage 2B** | **Frontend Live API Integration & Browser Verification** | Created typed API service `dishProfitability.ts`, rewrote `MenuProfitabilityView.jsx` replacing all mock data with live API, passed Vite build (0 TS errors), verified live browser rendering, date/category/sort filtering, zero-sales handling, and 0 console errors. | **ACCEPTED** |

---

### 16.2 Final Verification & Quality Gates Summary

| Verification Gate | Target Scope | Observed Result | Status |
|---|---|---|:---:|
| **Backend TypeScript Build** | `npm run build` in `backend/` | 0 errors (Exit code: 0) | **PASS** |
| **Backend Test Suite** | Vitest (`backend/`) | 145/145 tests passed across 20 files | **PASS** |
| **Frontend Production Build** | Vite 5.4.21 (`prototype/`) | 0 TypeScript errors, 1,959 modules transformed | **PASS** |
| **RBAC Authorization** | Live API on port 3000 | ADMIN (200), MANAGER (200), CASHIER (403), WAITER (403), Unauthenticated (401) | **PASS** |
| **Browser Execution** | Live Webview on port 5173 | Rendered live API data, 0 console errors, 0 failed network requests | **PASS** |
| **Interactive Controls** | Date preset, Category, Sort, Matrix filter | All verified functional with dynamic updates and no layout breaks | **PASS** |
| **Zero-Sales Dish Handling** | `Goi Du Du Tom` (0 units sold) | Rendered as `—` (em-dash), `N/A`, `No Sales` to prevent misleading metrics | **PASS** |
| **Revenue Analytics Regression** | Checkpoint 4 endpoints | Overview, Trends, Sales Breakdown intact; Realized Gross (47.13M ₫) perfectly matches Dish Revenue | **PASS** |

---

### 16.3 October 2026 Reconciled Baseline Dataset

All calculations dynamically produced by the live backend API and verified across SQL, API response, and UI:

| Menu Item | Category | Units Sold | Gross Dish Revenue | Unit BOM Cost (LPP) | Total BOM COGS | Estimated Gross Profit | Margin % | Matrix Role | Costing Status |
|:---|:---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| **Ca Phe Sua Da** | Beverages | 182 | 7,280,000 ₫ | 7,800 ₫ | 1,419,600 ₫ | 5,860,400 ₫ | 80.50% | ⭐ STAR | COMPLETE |
| **Nem Ran** | Appetizers | 115 | 9,775,000 ₫ | 27,860 ₫ | 3,203,900 ₫ | 6,571,100 ₫ | 67.22% | ⭐ STAR | COMPLETE |
| **Pho Bo Dac Biet** | Main Courses | 115 | 12,650,000 ₫ | 38,300 ₫ | 4,404,500 ₫ | 8,245,500 ₫ | 65.18% | ⭐ STAR | COMPLETE |
| **Bun Cha Ha Noi** | Main Courses | 107 | 11,235,000 ₫ | 32,300 ₫ | 3,456,100 ₫ | 7,778,900 ₫ | 69.24% | ⭐ STAR | COMPLETE |
| **Com Trang** | Side Dishes & Rice | 54 | 1,080,000 ₫ | 3,000 ₫ | 162,000 ₫ | 918,000 ₫ | 85.00% | 🧩 PUZZLE | COMPLETE |
| **Nuoc Chanh Tuoi** | Beverages | 42 | 1,470,000 ₫ | 4,500 ₫ | 189,000 ₫ | 1,281,000 ₫ | 87.14% | 🧩 PUZZLE | COMPLETE |
| **Rau Muong Xao Toi** | Side Dishes & Rice | 27 | 1,485,000 ₫ | 8,640 ₫ | 233,280 ₫ | 1,251,720 ₫ | 84.29% | 🧩 PUZZLE | COMPLETE |
| **Tom Sot Bo Toi** | Seafood Specialties | 7 | 1,295,000 ₫ | 68,660 ₫ | 480,620 ₫ | 814,380 ₫ | 62.89% | 🐕 UNDERPERFORMER | COMPLETE |
| **Banh Flan** | Desserts | 8 | 360,000 ₫ | 10,600 ₫ | 84,800 ₫ | 275,200 ₫ | 76.44% | 🧩 PUZZLE | COMPLETE |
| **Thit Kho To** | Main Courses | 4 | 500,000 ₫ | 40,320 ₫ | 161,280 ₫ | 338,720 ₫ | 67.74% | 🧩 PUZZLE | COMPLETE |
| **Goi Du Du Tom** | Appetizers | 0 | 0 ₫ | 41,750 ₫ | 0 ₫ | 0 ₫ | 56.05% (theoretical) | No Sales | COMPLETE |
| **TOTALS** | — | **661** | **47,130,000 ₫** | — | **13,795,080 ₫** | **33,334,920 ₫** | **70.73%** | **11/11 Included** | **0 Excluded** |

---

### 16.4 Costing Methodology Limitations & Interpretation

1. **Latest Purchase Price (LPP) Valuation:** Ingredient costs reflect the most recent stock receipt detail unit price, not the weighted average cost or the FIFO batch price at the exact hour of order preparation.
2. **Pre-Discount Gross Revenue Isolation:** Dish-level gross sales are calculated pre-promotional discount. Session and bill-level discounts are handled within Revenue Analytics and are not allocated to individual menu items.
3. **Simulation Dataset Scope:** All recipe ingredient quantities and purchase prices are simulated academic dataset values intended for system verification and algorithmic demonstration; they do not represent real-world vendor contracts.
4. **Distinction from Realized Net Income:** All gross profit figures represent **Estimated Gross Profit** based on direct raw ingredient BOM consumption and exclude labor, utilities, rent, and operational waste.

---

### 16.5 Protected Scope Compliance Record

Throughout the execution of Checkpoint 5:
- ✅ **Backend Source Code:** No modifications outside the authorized dedicated analytics module.
- ✅ **Database Schema & Migrations:** No migrations executed; Prisma schema remained read-only.
- ✅ **Database Records:** No INSERT, UPDATE, DELETE, or TRUNCATE statements executed.
- ✅ **Revenue Analytics (Checkpoint 4):** Completely isolated; zero modifications to services, controllers, or frontend views.
- ✅ **Authentication & Authorization:** Standard JWT authentication and RBAC roles strictly preserved.
- ✅ **Backup & Dump Files:** Existing `.dump` files preserved without alteration.
- ✅ **Dependencies:** No new third-party packages installed in either `backend/` or `prototype/`.
- ✅ **Version Control:** No Git operations (add, commit, push, merge, branch) performed.

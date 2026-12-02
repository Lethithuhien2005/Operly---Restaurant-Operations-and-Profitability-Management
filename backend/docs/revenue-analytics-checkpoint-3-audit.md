# Operly – Revenue Analytics Checkpoint 3 Architecture & Missing APIs Audit

**Audit Status:** Completed (Strictly Read-Only)  
**Date:** 2026-11-28  
**Branch:** `nguyenhuuquynhanh`  
**Target Module:** `backend/src/modules/analytics/`  
**Scope:** Revenue Analytics Backend Expansion (Checkpoint 3)

---

## 1. Executive Summary

Checkpoint 2 established the core Revenue Analytics foundation:
1. `GET /api/v1/analytics/revenue/foundation-check` – Validates date-range query parameters and parses local calendar boundaries into half-open operational intervals `[startUtc, endExclusiveUtc)`.
2. `GET /api/v1/analytics/revenue/overview` – Returns aggregated high-level financial metrics (gross invoiced sales, discounts, invoiced net sales, settlement status, collected revenue net of refunds, kitchen operations, reconciliation variance, and period-over-period comparison).

However, an audit of the frontend requirements (`RevenueAnalyticsView.jsx` and `FinancialIntelligenceDashboard.jsx`) reveals that the executive overview endpoint alone does not provide the time-series breakdowns and multidimensional categorical data needed for production visualizations. 

Specifically, the UI requires:
- **Time-series revenue trends** across daily, weekly, or monthly buckets to power the interactive revenue growth charts.
- **Item-level sales contribution and category breakdown** to power the top/bottom performer cards and the menu sales performance table.
- **Payment method distribution** to monitor cash vs. digital gateway settlement splits (MoMo, VNPay, Bank, Cash).

This audit identifies the exact missing backend capabilities, evaluates data integrity and calculation rules, and outlines a minimal, maintainable API design to complete Checkpoint 3.

---

## 2. Existing API Inventory

| Endpoint | HTTP Method | Query Parameters | Response Structure | Authorization | Implementation Status |
| :--- | :---: | :--- | :--- | :---: | :---: |
| `/api/v1/analytics/revenue/foundation-check` | `GET` | `startDate`, `endDate`, `timezone` (optional) | `AnalyticsFoundationResponseDto` (`status`, `message`, `parsedRange`) | `ADMIN`, `MANAGER` | **Implemented & Verified** |
| `/api/v1/analytics/revenue/overview` | `GET` | `startDate`, `endDate`, `timezone` (optional) | `RevenueOverviewResponseDto` (`period`, `invoiced`, `collected`, `operations`, `reconciliation`, `comparison`) | `ADMIN`, `MANAGER` | **Implemented & Verified** |

### Strengths of Current Implementation:
- Strict half-open interval comparison `[startUtc, endExclusiveUtc)` aligned with PostgreSQL `timestamp without time zone` columns representing Vietnam operational time (`Asia/Ho_Chi_Minh`).
- Strict rejection of unsupported timezones via `@Equals('Asia/Ho_Chi_Minh')` and runtime guard.
- 100% Decimal-safe intermediate arithmetic utilizing `Prisma.Decimal.add/sub/mul/div` with IEEE-754 conversion occurring strictly at the serialization boundary.
- Zero join fan-out: Independent query strategy querying `bills`, `payments`, `refunds`, and `orders` separately.

---

## 3. Missing API Identification & Architectural Mapping

A comparative analysis between the Frontend UI (`RevenueAnalyticsView.jsx`) and Backend reveals **three distinct data dimensions** required:

```mermaid
graph TD
    UI[Frontend RevenueAnalyticsView] --> Overview[Overview KPI Cards]
    UI --> Trends[Time-Series Trend Charts]
    UI --> ItemBreakdown[Menu Item Contribution & Categories]
    UI --> PayMethod[Payment Method Breakdown]

    Overview --> API_Overview["GET .../revenue/overview (Implemented)"]
    Trends --> API_Trends["GET .../revenue/trends (Missing)"]
    ItemBreakdown --> API_Items["GET .../revenue/by-menu-item (Missing)"]
    PayMethod --> API_Payment["GET .../revenue/by-payment-method (Missing)"]
```

### 3.1 Endpoint 1: Revenue Trends API (`GET /api/v1/analytics/revenue/trends`)
- **Business Purpose**: Powers the interactive multi-period trend bar chart ("Revenue & Profit Growth Trend"). Enables managers to observe revenue, order volume, and realized sales fluctuations over time.
- **Required Query Parameters**:
  - `startDate` (string, `YYYY-MM-DD`, required)
  - `endDate` (string, `YYYY-MM-DD`, required)
  - `interval` (enum: `day` | `week` | `month`, optional, default: `day`)
  - `timezone` (string, optional, default: `Asia/Ho_Chi_Minh`)
- **Expected Response Structure**:
  ```typescript
  {
    period: { startDate, endDate, interval, timezone },
    data: Array<{
      bucket: string; // ISO date or period label (e.g. '2026-10-01')
      invoicedGrossSales: number;
      invoicedNetSales: number;
      collectedRevenue: number;
      orderCount: number;
      billCount: number;
    }>,
    summary: {
      totalInvoicedNetSales: number;
      totalCollectedRevenue: number;
      totalOrders: number;
    }
  }
  ```
- **Relevant Database Tables**: `bills`, `payments`, `orders`.
- **Calculation Rules**:
  - Group transactions into chronological calendar buckets according to `createdAt`.
  - Non-voided bills (`status != VOIDED`) aggregated for invoiced metrics.
  - Completed payments (`SUCCESS`, `REFUNDED`) net of refunds within the same bucket for collected revenue.
  - Zero-filling: Dates with zero sales must be present in the bucket array with `0` values rather than skipped, ensuring consistent chart rendering.

### 3.2 Endpoint 2: Item & Category Sales Breakdown API (`GET /api/v1/analytics/revenue/by-menu-item`)
- **Business Purpose**: Powers the "Top Performing Menu Items", "Lowest Performing Menu Items", and the "Revenue Contribution & Margin by Menu Item" data table.
- **Required Query Parameters**:
  - `startDate` (string, `YYYY-MM-DD`, required)
  - `endDate` (string, `YYYY-MM-DD`, required)
  - `categoryId` (UUID, optional filter)
  - `limit` (number, optional, default: 50)
  - `timezone` (string, optional, default: `Asia/Ho_Chi_Minh`)
- **Expected Response Structure**:
  ```typescript
  {
    period: { startDate, endDate, timezone },
    items: Array<{
      menuItemId: string;
      dishName: string;
      categoryName: string;
      sellingPrice: number;
      costPrice: number;
      unitsSold: number;
      grossRevenue: number;
      revenueSharePct: number;
      rank: number;
    }>,
    categoryBreakdown: Array<{
      categoryId: string;
      categoryName: string;
      unitsSold: number;
      grossRevenue: number;
      revenueSharePct: number;
    }>
  }
  ```
- **Relevant Database Tables**: `order_items`, `orders`, `menu_items`, `categories`.
- **Calculation Rules**:
  - Only count order items where `itemStatus = SERVED` belonging to non-cancelled orders (`status IN ['SERVED', 'COMPLETED']`).
  - Monetary values: `grossRevenue = sum(quantity * unitPrice)`.
  - Margin/profit metrics: At this stage, cost calculation will use `order_items.cost_price` snapshot. (Full dynamic BOM margin analysis will be governed in Dish Profitability Module).
  - Sort order: Ranked by `grossRevenue DESC`.

### 3.3 Endpoint 3: Payment Method Distribution API (`GET /api/v1/analytics/revenue/by-payment-method`)
- **Business Purpose**: Reconciles tender splits and payment provider shares (Cash vs. MoMo vs. VNPay vs. Bank Transfer) to support daily cash drawer audits and digital payment settlement reconciliation.
- **Required Query Parameters**:
  - `startDate`, `endDate`, `timezone`.
- **Expected Response Structure**:
  ```typescript
  {
    period: { startDate, endDate, timezone },
    methods: Array<{
      paymentMethod: PaymentMethod; // 'CASH' | 'MOMO' | 'VNPAY' | 'BANK_TRANSFER'
      paymentCount: number;
      amountPaid: number;
      refundAmount: number;
      netCollected: number;
      percentageShare: number;
    }>,
    totalCollected: number;
  }
  ```
- **Relevant Database Tables**: `payments`, `refunds`.
- **Calculation Rules**:
  - Payments filtered by `status IN ['SUCCESS', 'REFUNDED']`.
  - Amount collected per method: `sum(amountPaid - changeAmount)`.
  - Refunds linked via `refund.paymentId` joined to the respective payment method.

---

## 4. Minimal and Maintainable API Design Recommendation

Instead of proliferating numerous fragmented micro-endpoints, we recommend grouping the remaining Revenue Analytics capabilities into **two focused endpoints**:

1. **`GET /api/v1/analytics/revenue/trends`** (Time-Series Dimension)
   - Handles Daily, Weekly, and Monthly aggregations via an `interval` parameter.
   - Reuses `DateRangeQueryDto` extended with `@IsEnum(['day', 'week', 'month'])`.
2. **`GET /api/v1/analytics/revenue/sales-breakdown`** (Entity Dimension)
   - Returns both Menu Item performance ranking, Category distribution, and Payment Method distribution in a single cohesive call.
   - Eliminates redundant date parsing and multi-turn frontend roundtrips while preserving zero join fan-out.

---

## 5. Data Integrity & Business Logic Audit

### 5.1 Joining Safeguards (Preventing Fan-Out)
- In relational databases, joining `bills` $\leftrightarrow$ `orders` $\leftrightarrow$ `order_items` $\leftrightarrow$ `payments` in a single query creates massive Cartesian duplication if a bill has multiple payments or multiple orders.
- **Rule**: Follow the established pattern from Checkpoint 2. Query `orders` with `orderItems` independently from `bills` and `payments`. Group by `menuItemId` in application memory or via targeted Prisma `groupBy()`.

### 5.2 Date Boundaries & Timezone Consistency
- All new endpoints must strictly use `validateDateRange(query)` from `date-range.util.ts`.
- Prisma query boundaries must compare `createdAt: { gte: range.startUtc, lt: range.endExclusiveUtc }` without applying double timezone offsets.

### 5.3 Decimal-Safe Computations
- All accumulations across order items (`unitPrice * quantity`) and payments must use `Prisma.Decimal.add()` and `Prisma.Decimal.mul()`.
- Percentage shares (`revenueSharePct`, `percentageShare`) must be computed using Decimal division and rounded to 2 decimal places before converting to `number`.

### 5.4 Exclusion of Voided & Cancelled Records
- Invoiced metrics must strictly exclude `BillStatus.VOIDED`.
- Item sales must strictly filter `OrderItemStatus.SERVED` and exclude `OrderStatus.CANCELLED`.
- Payment collections must strictly include `PaymentStatus.SUCCESS` and `PaymentStatus.REFUNDED`, while deducting linked `Refund` records.

---

## 6. Checkpoint 3 Proposed Implementation Plan

### Step 1: DTO & Architecture Definitions
- Update `backend/src/modules/analytics/dto/`:
  - `revenue-trends-query.dto.ts` (extends `DateRangeQueryDto` with `interval`).
  - `revenue-trends.dto.ts` (time-series response DTO with Swagger annotations).
  - `revenue-breakdown.dto.ts` (item, category, and payment method breakdown DTO).

### Step 2: Service Implementation
- In `revenue-analytics.service.ts`:
  - Implement `getRevenueTrends(query: RevenueTrendsQueryDto)`.
  - Implement `getRevenueSalesBreakdown(query: DateRangeQueryDto)`.
  - Ensure zero join fan-out and strict Decimal arithmetic.

### Step 3: Controller Exposure
- In `revenue-analytics.controller.ts`:
  - Expose `@Get('trends')` with `@Roles(RoleName.ADMIN, RoleName.MANAGER)`.
  - Expose `@Get('breakdown')` with `@Roles(RoleName.ADMIN, RoleName.MANAGER)`.

### Step 4: Unit Testing
- Create:
  - `revenue-trends.spec.ts` (testing daily bucketing, zero-fill, and Decimal math).
  - `revenue-breakdown.spec.ts` (testing item sales ranking, category shares, and payment method splits).
  - Controller routing and parameter validation tests.

### Step 5: Verification
- Execute `npm run build` and `npm run test`.
- Perform read-only database query verification against `operly_db` to validate October 2026 metrics.

---

## 7. Audit Compliance Confirmation

- **Pre-Implementation Mode:** Read-only audit was completed and reviewed.
- **Authorization:** Implementation of Checkpoint 3 and subsequent runtime verification with SQL reconciliation were authorized and completed.

---

## 8. Checkpoint 3 Implementation & Runtime Verification Report

**Implementation Status:** Completed & Verified  
**Verification Date:** 2026-11-28  
**Verification Target:** `operly_db` (PostgreSQL container `operly_postgres_container` on port 5433)  
**Backend Port:** `http://localhost:3000`  

### 8.1 Files Created and Modified
1. `backend/src/modules/analytics/dto/revenue-trends-query.dto.ts` (New)
2. `backend/src/modules/analytics/dto/revenue-trends.dto.ts` (New)
3. `backend/src/modules/analytics/dto/sales-breakdown-query.dto.ts` (New)
4. `backend/src/modules/analytics/dto/revenue-sales-breakdown.dto.ts` (New)
5. `backend/src/modules/analytics/revenue-analytics.controller.ts` (Modified – exposed `GET /trends` and `GET /sales-breakdown`)
6. `backend/src/modules/analytics/revenue-analytics.service.ts` (Modified – implemented `getRevenueTrends` and `getRevenueSalesBreakdown`)
7. `backend/src/modules/analytics/tests/revenue-analytics.controller.spec.ts` (Modified – updated route & RBAC coverage)
8. `backend/src/modules/analytics/tests/revenue-trends.service.spec.ts` (New – 12 unit tests)
9. `backend/src/modules/analytics/tests/revenue-sales-breakdown.service.spec.ts` (New – 13 unit tests)

### 8.2 Build & Unit Test Results
- **TypeScript Production Build:** `npm run build` completed with Exit Code 0.
- **Vitest Full Backend Suite:** `npm run test` completed with Exit Code 0.
  - **18 / 18 test suites passed (100%)**
  - **134 / 134 test cases passed (100%)**

### 8.3 Authentication & Authorization (RBAC) Verification
| Caller Role / State | Credentials Tested | `GET /trends` Status | `GET /sales-breakdown` Status | Result |
| :--- | :--- | :---: | :---: | :---: |
| **Unauthenticated** | None | 401 Unauthorized | 401 Unauthorized | **PASSED** |
| **ADMIN** | `admin@operly.com` | 200 OK | 200 OK | **PASSED** |
| **MANAGER** | `manager@operly.com` | 200 OK | 200 OK | **PASSED** |
| **CASHIER** | `cashier@operly.com` | 403 Forbidden | 403 Forbidden | **PASSED** |
| **WAITER** | `waiter@operly.com` | 403 Forbidden | 403 Forbidden | **PASSED** |

### 8.4 Revenue Trends Runtime Verification
- **Reporting Period:** `startDate=2026-10-01&endDate=2026-10-31`
- **Intervals Tested:**
  - `day`: Exactly 31 daily buckets returned. Missing days (e.g. `2026-10-05`) correctly zero-filled.
  - `week`: Exactly 5 ISO week buckets (`2026-W40` to `2026-W44`) returned with clamped calendar date boundaries.
  - `month`: Exactly 1 monthly bucket (`2026-10`) returned.
- **Custom Comparison Tested:** `compareStartDate=2026-09-01&compareEndDate=2026-09-30`
  - Current Net Collected Revenue: `44,587,000.00 VND`
  - Previous Net Collected Revenue: `7,424,000.00 VND`
  - Revenue Growth Rate: `+500.58%` (`GROWTH`)
  - Order Count Growth: `88` vs `16` (`+450.00%`, `GROWTH`)

### 8.5 Revenue Sales Breakdown Runtime Verification
- **Reporting Period:** `startDate=2026-10-01&endDate=2026-10-31`
- **Dish Ranking (Top Sellers & Bottom Sellers):**
  - Total eligible units sold: `661 units`
  - Total dish gross revenue: `47,130,000.00 VND` across 10 distinct dishes
  - Top 1 Seller: Vietnamese Iced Coffee with Condensed Milk (`182 units`, `7,280,000.00 VND`, `15.45%` share)
  - Top 1 Revenue: Special Traditional Beef Pho (`115 units`, `12,650,000.00 VND`, `26.84%` share)
  - Bottom Seller: Caramelized Pork Belly in Claypot (`4 units`, `500,000.00 VND`, `1.06%` share)
- **Category Breakdown:**
  - Main Courses: `24,385,000.00 VND` (`51.74%` share, 226 units)
  - Appetizers: `9,775,000.00 VND` (`20.74%` share, 115 units)
  - Beverages: `8,750,000.00 VND` (`18.57%` share, 224 units)
  - Side Dishes & Rice: `2,565,000.00 VND` (`5.44%` share, 81 units)
  - Seafood Specialties: `1,295,000.00 VND` (`2.75%` share, 7 units)
  - Desserts: `360,000.00 VND` (`0.76%` share, 8 units)
- **Payment Method Distribution:**
  - `CASH`: 42 transactions, `22,950,000.00 VND` collected, change `600,000.00 VND`, refunds `0.00 VND`, net `22,950,000.00 VND` (`51.47%` share)
  - `BANK_TRANSFER`: 44 transactions, `22,372,000.00 VND` collected, change `0.00 VND`, refunds `1,030,000.00 VND`, net `21,342,000.00 VND` (`47.87%` share)
  - `VNPAY`: 1 transaction, `380,000.00 VND` collected, change `0.00 VND`, refunds `85,000.00 VND`, net `295,000.00 VND` (`0.66%` share)
  - `MOMO`: 0 transactions, `0.00 VND` net (`0.00%` share)
  - Total Net Collected: `44,587,000.00 VND` (Exact match with Overview API)

### 8.6 SQL Reconciliation Results (October 2026)

| Metric | API Value | SQL Benchmark Value | Difference | Status |
| :--- | :---: | :---: | :---: | :---: |
| **Gross Invoiced Sales** | 46,750,000.00 ₫ | 46,750,000.00 ₫ | 0.00 ₫ | **MATCH** |
| **Total Invoiced Discounts** | 1,048,000.00 ₫ | 1,048,000.00 ₫ | 0.00 ₫ | **MATCH** |
| **Invoiced Net Sales** | 45,702,000.00 ₫ | 45,702,000.00 ₫ | 0.00 ₫ | **MATCH** |
| **Amount Collected** | 45,702,000.00 ₫ | 45,702,000.00 ₫ | 0.00 ₫ | **MATCH** |
| **Period Refunds Issued** | 1,115,000.00 ₫ | 1,115,000.00 ₫ | 0.00 ₫ | **MATCH** |
| **Net Collected Revenue** | 44,587,000.00 ₫ | 44,587,000.00 ₫ | 0.00 ₫ | **MATCH** |
| **Realized Dish Gross Sales** | 47,130,000.00 ₫ | 47,130,000.00 ₫ | 0.00 ₫ | **MATCH** |
| **Total Units Sold** | 661 | 661 | 0 | **MATCH** |
| **Distinct Dishes Sold** | 10 | 10 | 0 | **MATCH** |
| **Valid Served Orders** | 88 | 88 | 0 | **MATCH** |
| **CASH Net Collected** | 22,950,000.00 ₫ | 22,950,000.00 ₫ | 0.00 ₫ | **MATCH** |
| **BANK_TRANSFER Net Collected** | 21,342,000.00 ₫ | 21,342,000.00 ₫ | 0.00 ₫ | **MATCH** |
| **VNPAY Net Collected** | 295,000.00 ₫ | 295,000.00 ₫ | 0.00 ₫ | **MATCH** |
| **MOMO Net Collected** | 0.00 ₫ | 0.00 ₫ | 0.00 ₫ | **MATCH** |
| **Daily Buckets Reconciled** | 31 / 31 | 31 / 31 | 0 mismatches | **MATCH** |
| **Weekly Buckets Reconciled** | 5 / 5 | 5 / 5 | 0 mismatches | **MATCH** |

### 8.7 Revenue Overview Regression Verification
Calling `GET /api/v1/analytics/revenue/overview?startDate=2026-10-01&endDate=2026-10-31`:
- `invoiced.grossInvoicedSales`: **46,750,000.00 ₫** (Unchanged)
- `invoiced.totalDiscounts`: **1,048,000.00 ₫** (Unchanged)
- `invoiced.invoicedNetSales`: **45,702,000.00 ₫** (Unchanged)
- `collected.amountCollected`: **45,702,000.00 ₫** (Unchanged)
- `collected.periodRefundsIssued`: **1,115,000.00 ₫** (Unchanged)
- `collected.netCollectedRevenue`: **44,587,000.00 ₫** (Unchanged)
- `operations.realizedGrossSales`: **47,130,000.00 ₫** (Unchanged)
- `operations.validServedOrdersCount`: **88** (Unchanged)
- `comparison.previousNetCollectedRevenue`: **7,424,000.00 ₫** (Unchanged)
- `comparison.previousValidServedOrdersCount`: **16** (Unchanged)
- **Status:** 100% Regression-free.

### 8.8 Known Limitations & Documented Design Choices
- **Dish Discount Allocation:** In the Operly schema topology, `Bill` records belong to a `DiningSession`, which may aggregate multiple `Order` records over a dining visit. There is no direct foreign key from `Bill` to individual `OrderItem` rows. Therefore, dish and category sales are reported as Gross Menu Sales (`quantity × unitPrice` at order time). This is documented transparently in the API response's `calculationNote` property.
- **Zero-Filling:** All calendar buckets within the range are generated with 0 defaults, ensuring that chart axes in the frontend dashboard remain continuous without missing data points.


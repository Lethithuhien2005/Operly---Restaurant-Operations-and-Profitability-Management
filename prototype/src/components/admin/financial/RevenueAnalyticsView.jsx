import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  fetchRevenueOverview,
  fetchRevenueTrends,
  fetchRevenueSalesBreakdown,
} from '../../../api/revenueAnalytics';
import { useMockStore } from '../../../store/mockStore';
import { useLanguage } from '../../../context/LanguageContext';

// Preset date ranges aligning with verified benchmark October 2026 seed dataset
const DATE_RANGE_PRESETS = {
  october2026: {
    labelKey: 'october2026',
    defaultLabel: 'October 2026 (Verified Benchmark)',
    startDate: '2026-10-01',
    endDate: '2026-10-31',
  },
  last7days: {
    labelKey: 'last7days',
    defaultLabel: 'Last 7 Days (Oct 25 – Oct 31, 2026)',
    startDate: '2026-10-25',
    endDate: '2026-10-31',
  },
  firstHalfOct: {
    labelKey: 'firstHalfOct',
    defaultLabel: 'First Half (Oct 01 – Oct 15, 2026)',
    startDate: '2026-10-01',
    endDate: '2026-10-15',
  },
  secondHalfOct: {
    labelKey: 'secondHalfOct',
    defaultLabel: 'Second Half (Oct 16 – Oct 31, 2026)',
    startDate: '2026-10-16',
    endDate: '2026-10-31',
  },
  september2026: {
    labelKey: 'september2026',
    defaultLabel: 'September 2026 (Comparison Period)',
    startDate: '2026-09-01',
    endDate: '2026-09-30',
  },
};

export const RevenueAnalyticsView = () => {
  const { showToast, authenticatedUser } = useMockStore();
  const {
    t,
    formatCurrency,
    formatNumber,
    translateDishName,
    translateCategory,
    translatePaymentMethod,
    translateBackendText,
    translateApiError,
  } = useLanguage();

  // Filter States
  const [dateRangeKey, setDateRangeKey] = useState('october2026');
  const [timeGranularity, setTimeGranularity] = useState('day'); // 'day' | 'week' | 'month'
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedItemDetail, setSelectedItemDetail] = useState(null);

  // Custom Date Range State
  const [customStartDate, setCustomStartDate] = useState('2026-10-01');
  const [customEndDate, setCustomEndDate] = useState('2026-10-31');
  const [appliedCustomRange, setAppliedCustomRange] = useState({
    startDate: '2026-10-01',
    endDate: '2026-10-31',
  });
  const [dateRangeError, setDateRangeError] = useState(null);

  // Active Date Boundaries
  const activeDateRange = useMemo(() => {
    if (dateRangeKey === 'custom') {
      return appliedCustomRange;
    }
    return DATE_RANGE_PRESETS[dateRangeKey] || DATE_RANGE_PRESETS.october2026;
  }, [dateRangeKey, appliedCustomRange]);

  // Section 1: Overview State
  const [overviewData, setOverviewData] = useState(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState(null);

  // Section 2: Trends State
  const [trendsData, setTrendsData] = useState(null);
  const [trendsLoading, setTrendsLoading] = useState(true);
  const [trendsError, setTrendsError] = useState(null);

  // Section 3: Sales Breakdown State
  const [breakdownData, setBreakdownData] = useState(null);
  const [breakdownLoading, setBreakdownLoading] = useState(true);
  const [breakdownError, setBreakdownError] = useState(null);

  // -----------------------------------------------------------------------
  // Independent API Fetchers
  // -----------------------------------------------------------------------

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    setOverviewError(null);
    try {
      const data = await fetchRevenueOverview({
        startDate: activeDateRange.startDate,
        endDate: activeDateRange.endDate,
      });
      setOverviewData(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load revenue overview.';
      setOverviewError(message);
    } finally {
      setOverviewLoading(false);
    }
  }, [activeDateRange]);

  const loadTrends = useCallback(async () => {
    setTrendsLoading(true);
    setTrendsError(null);
    try {
      const data = await fetchRevenueTrends({
        startDate: activeDateRange.startDate,
        endDate: activeDateRange.endDate,
        interval: timeGranularity,
      });
      setTrendsData(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load revenue trends.';
      setTrendsError(message);
    } finally {
      setTrendsLoading(false);
    }
  }, [activeDateRange, timeGranularity]);

  const loadBreakdown = useCallback(async () => {
    setBreakdownLoading(true);
    setBreakdownError(null);
    try {
      const data = await fetchRevenueSalesBreakdown({
        startDate: activeDateRange.startDate,
        endDate: activeDateRange.endDate,
        limit: 50,
      });
      setBreakdownData(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load sales breakdown.';
      setBreakdownError(message);
    } finally {
      setBreakdownLoading(false);
    }
  }, [activeDateRange]);

  // Initial & Dependency Triggered Fetch
  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    loadTrends();
  }, [loadTrends]);

  useEffect(() => {
    loadBreakdown();
  }, [loadBreakdown]);

  // Trend Chart Calculations
  const trendBuckets = useMemo(() => trendsData?.data || [], [trendsData]);
  const maxTrendRevenue = useMemo(() => {
    if (!trendBuckets.length) return 1;
    const maxVal = Math.max(
      ...trendBuckets.map((d) => Math.max(d.grossInvoicedSales, d.netCollectedRevenue, 0))
    );
    return maxVal > 0 ? maxVal : 1;
  }, [trendBuckets]);

  // Category & Dish Breakdown Computations
  const categoriesList = useMemo(() => {
    const list = ['All'];
    if (breakdownData?.categoryBreakdown?.categories) {
      breakdownData.categoryBreakdown.categories.forEach((cat) => {
        if (cat.categoryName && !list.includes(cat.categoryName)) {
          list.push(cat.categoryName);
        }
      });
    }
    return list;
  }, [breakdownData]);

  // Aggregate all distinct dishes returned by breakdown for table view
  const allDishes = useMemo(() => {
    if (!breakdownData?.dishSales) return [];
    const map = new Map();
    // Add top sellers first (has rank 1..N)
    (breakdownData.dishSales.topSellers || []).forEach((d) => map.set(d.menuItemId, d));
    // Add bottom sellers if not already present
    (breakdownData.dishSales.bottomSellers || []).forEach((d) => {
      if (!map.has(d.menuItemId)) map.set(d.menuItemId, d);
    });
    return Array.from(map.values()).sort((a, b) => a.rank - b.rank);
  }, [breakdownData]);

  const filteredDishes = useMemo(() => {
    if (selectedCategory === 'All') return allDishes;
    return allDishes.filter((d) => d.categoryName === selectedCategory);
  }, [allDishes, selectedCategory]);

  const topPerformers = useMemo(() => {
    return breakdownData?.dishSales?.topSellers?.slice(0, 3) || [];
  }, [breakdownData]);

  const bottomPerformers = useMemo(() => {
    return breakdownData?.dishSales?.bottomSellers?.slice(0, 3) || [];
  }, [breakdownData]);

  const isAccessDenied =
    overviewError?.includes('Access denied') ||
    trendsError?.includes('Access denied') ||
    breakdownError?.includes('Access denied');

  // Handle custom date range submit
  const handleApplyCustomDates = () => {
    if (!customStartDate || !customEndDate) {
      setDateRangeError(t('common.invalidDateRange'));
      return;
    }
    if (customStartDate > customEndDate) {
      setDateRangeError(t('common.invalidDateRange'));
      return;
    }
    setDateRangeError(null);
    setAppliedCustomRange({
      startDate: customStartDate,
      endDate: customEndDate,
    });
    showToast?.(t('revenue.refreshedToast'));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Access Denied Banner if caller lacks ADMIN/MANAGER permissions */}
      {isAccessDenied && (
        <div
          role="alert"
          style={{
            backgroundColor: '#fef2f2',
            border: '1px solid #f87171',
            borderRadius: '10px',
            padding: '16px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '22px' }}>🔒</span>
            <div>
              <div style={{ fontSize: '14px', fontWeight: 800, color: '#991b1b' }}>
                {t('common.accessDenied')}: ADMIN / MANAGER
              </div>
              <div style={{ fontSize: '12px', color: '#b91c1c', marginTop: '2px' }}>
                {t('common.accessDeniedDesc')}
              </div>
            </div>
          </div>
          <button
            onClick={() => {
              loadOverview();
              loadTrends();
              loadBreakdown();
            }}
            style={{
              padding: '6px 14px',
              backgroundColor: '#dc2626',
              color: '#ffffff',
              borderRadius: '6px',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
              border: 'none',
            }}
          >
            {t('common.retry')}
          </button>
        </div>
      )}

      {/* Top Header & Global Filter Controls */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <h2 style={{ fontSize: '18px', fontWeight: 800, color: '#0f172a' }}>
              {t('revenue.headerTitle')}
            </h2>
            <span
              style={{
                backgroundColor: '#e0f2fe',
                color: '#0369a1',
                fontSize: '11px',
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: '4px',
              }}
            >
              {t('revenue.badge')}
            </span>
          </div>
          <p style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
            {t('revenue.headerSubtitle')} ({activeDateRange.startDate} → {activeDateRange.endDate})
          </p>
        </div>

        {/* Date Filter & Granularity Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {/* Preset Selector */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              backgroundColor: '#ffffff',
              padding: '4px 10px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
            }}
          >
            <span style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>{t('common.period')}:</span>
            <select
              value={dateRangeKey}
              onChange={(e) => {
                setDateRangeKey(e.target.value);
                setDateRangeError(null);
              }}
              style={{
                border: 'none',
                background: 'transparent',
                fontSize: '12px',
                fontWeight: 700,
                color: '#0f172a',
                outline: 'none',
                cursor: 'pointer',
              }}
            >
              {Object.entries(DATE_RANGE_PRESETS).map(([key, item]) => (
                <option key={key} value={key}>
                  {t(`revenue.periodPresets.${item.labelKey}`) || item.defaultLabel}
                </option>
              ))}
              <option value="custom">{t('revenue.periodPresets.custom')}</option>
            </select>
          </div>

          {/* Custom Date Range Pickers (Visible when custom is selected) */}
          {dateRangeKey === 'custom' && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                backgroundColor: '#ffffff',
                padding: '4px 8px',
                borderRadius: '8px',
                border: dateRangeError ? '1px solid #ef4444' : '1px solid #cbd5e1',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>{t('common.from')}:</span>
                <input
                  type="date"
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  style={{
                    border: '1px solid #cbd5e1',
                    borderRadius: '4px',
                    padding: '2px 4px',
                    fontSize: '11px',
                    color: '#0f172a',
                  }}
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>{t('common.to')}:</span>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  style={{
                    border: '1px solid #cbd5e1',
                    borderRadius: '4px',
                    padding: '2px 4px',
                    fontSize: '11px',
                    color: '#0f172a',
                  }}
                />
              </div>
              <button
                onClick={handleApplyCustomDates}
                style={{
                  backgroundColor: '#0f766e',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '4px 10px',
                  fontSize: '11px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {t('common.apply')}
              </button>
            </div>
          )}

          {/* Time Granularity Toggle */}
          <div
            style={{
              display: 'flex',
              backgroundColor: '#e2e8f0',
              borderRadius: '8px',
              padding: '2px',
            }}
          >
            <button
              onClick={() => setTimeGranularity('day')}
              style={{
                padding: '6px 12px',
                borderRadius: '6px',
                fontSize: '11px',
                fontWeight: 700,
                backgroundColor: timeGranularity === 'day' ? '#0f766e' : 'transparent',
                color: timeGranularity === 'day' ? '#ffffff' : '#475569',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              {t('revenue.granularity.daily')}
            </button>
            <button
              onClick={() => setTimeGranularity('week')}
              style={{
                padding: '6px 12px',
                borderRadius: '6px',
                fontSize: '11px',
                fontWeight: 700,
                backgroundColor: timeGranularity === 'week' ? '#0f766e' : 'transparent',
                color: timeGranularity === 'week' ? '#ffffff' : '#475569',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              {t('revenue.granularity.weekly')}
            </button>
            <button
              onClick={() => setTimeGranularity('month')}
              style={{
                padding: '6px 12px',
                borderRadius: '6px',
                fontSize: '11px',
                fontWeight: 700,
                backgroundColor: timeGranularity === 'month' ? '#0f766e' : 'transparent',
                color: timeGranularity === 'month' ? '#ffffff' : '#475569',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              {t('revenue.granularity.monthly')}
            </button>
          </div>

          {/* Refresh Action */}
          <button
            onClick={() => {
              loadOverview();
              loadTrends();
              loadBreakdown();
              showToast?.(t('revenue.refreshedToast'));
            }}
            title={t('common.refresh')}
            style={{
              padding: '6px 12px',
              backgroundColor: '#ffffff',
              border: '1px solid #cbd5e1',
              borderRadius: '8px',
              fontSize: '12px',
              fontWeight: 700,
              color: '#334155',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            <span>↻</span>
            <span>{t('common.refresh')}</span>
          </button>
        </div>
      </div>

      {/* Date Range Error Alert if user inputs inverted dates */}
      {dateRangeError && (
        <div
          style={{
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#991b1b',
            borderRadius: '8px',
            padding: '8px 14px',
            fontSize: '12px',
            fontWeight: 600,
          }}
        >
          ⚠️ {dateRangeError}
        </div>
      )}

      {/* =================================================================== */}
      {/* SECTION 1: KPI Overview Cards */}
      {/* =================================================================== */}
      {overviewError ? (
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '12px',
            padding: '16px',
            border: '1px solid #fecaca',
            color: '#dc2626',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span>{t('revenue.overviewErrLine', { error: translateApiError(overviewError) })}</span>
          <button
            onClick={loadOverview}
            style={{
              padding: '4px 10px',
              backgroundColor: '#fee2e2',
              color: '#991b1b',
              border: '1px solid #fca5a5',
              borderRadius: '6px',
              cursor: 'pointer',
              fontWeight: 700,
              fontSize: '11px',
            }}
          >
            {t('revenue.retryOverviewBtn')}
          </button>
        </div>
      ) : overviewLoading || !overviewData ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '16px',
          }}
        >
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              style={{
                backgroundColor: '#ffffff',
                borderRadius: '12px',
                padding: '16px',
                border: '1px solid #e2e8f0',
                height: '110px',
              }}
            >
              <div
                style={{
                  height: '14px',
                  width: '60%',
                  backgroundColor: '#f1f5f9',
                  borderRadius: '4px',
                  marginBottom: '10px',
                }}
              />
              <div
                style={{
                  height: '24px',
                  width: '80%',
                  backgroundColor: '#e2e8f0',
                  borderRadius: '4px',
                  marginBottom: '10px',
                }}
              />
              <div
                style={{
                  height: '12px',
                  width: '90%',
                  backgroundColor: '#f8fafc',
                  borderRadius: '4px',
                }}
              />
            </div>
          ))}
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '16px',
          }}
        >
          {/* Card 1: Net Collected Revenue */}
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '12px',
              padding: '16px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
            }}
          >
            <div
              style={{
                fontSize: '11px',
                fontWeight: 700,
                color: '#64748b',
                textTransform: 'uppercase',
              }}
            >
              {t('revenue.kpi.amountCollected')}
            </div>
            <div
              style={{
                fontSize: '22px',
                fontWeight: 800,
                color: '#0f172a',
                marginTop: '6px',
                fontFamily: 'var(--font-mono)',
              }}
            >
              {formatCurrency(overviewData.collected.netCollectedRevenue)}
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                marginTop: '8px',
                fontSize: '11px',
                flexWrap: 'wrap',
              }}
            >
              {overviewData.comparison.revenueGrowthRatePct !== null ? (
                <span
                  style={{
                    backgroundColor:
                      overviewData.comparison.revenueGrowthRatePct >= 0 ? '#dcfce7' : '#fee2e2',
                    color:
                      overviewData.comparison.revenueGrowthRatePct >= 0 ? '#166534' : '#991b1b',
                    padding: '2px 6px',
                    borderRadius: '4px',
                    fontWeight: 700,
                  }}
                >
                  {overviewData.comparison.revenueGrowthRatePct >= 0 ? '+' : ''}
                  {overviewData.comparison.revenueGrowthRatePct.toFixed(1)}%
                </span>
              ) : (
                <span
                  style={{
                    backgroundColor: '#f1f5f9',
                    color: '#64748b',
                    padding: '2px 6px',
                    borderRadius: '4px',
                    fontWeight: 700,
                  }}
                >
                  {t('revenue.noPriorBaseline')}
                </span>
              )}
              <span style={{ color: '#64748b' }}>
                {t('revenue.vsPrevAmount', {
                  amount: formatCurrency(overviewData.comparison.previousNetCollectedRevenue),
                })}
              </span>
            </div>
          </div>

          {/* Card 2: Average Bill Value */}
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '12px',
              padding: '16px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
            }}
          >
            <div
              style={{
                fontSize: '11px',
                fontWeight: 700,
                color: '#64748b',
                textTransform: 'uppercase',
              }}
            >
              {t('revenue.avgBillValue')}
            </div>
            <div
              style={{
                fontSize: '22px',
                fontWeight: 800,
                color: '#0f172a',
                marginTop: '6px',
                fontFamily: 'var(--font-mono)',
              }}
            >
              {formatCurrency(overviewData.invoiced.averageBillValue)}
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                marginTop: '8px',
                fontSize: '11px',
              }}
            >
              <span
                style={{
                  backgroundColor: '#e0f2fe',
                  color: '#0369a1',
                  padding: '2px 6px',
                  borderRadius: '4px',
                  fontWeight: 700,
                }}
              >
                {t('revenue.billsCountRatio', {
                  nonVoided: formatNumber(overviewData.invoiced.nonVoidedBillsCount),
                  total: formatNumber(overviewData.invoiced.totalBills),
                })}
              </span>
              <span style={{ color: '#64748b' }}>
                {t('revenue.avgOrderLine', {
                  amount: formatCurrency(overviewData.operations.averageOrderValue),
                })}
              </span>
            </div>
          </div>

          {/* Card 3: Valid Served Orders */}
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '12px',
              padding: '16px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
            }}
          >
            <div
              style={{
                fontSize: '11px',
                fontWeight: 700,
                color: '#64748b',
                textTransform: 'uppercase',
              }}
            >
              {t('revenue.validServedOrders')}
            </div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#0f172a', marginTop: '6px' }}>
              {t('revenue.ordersCountValue', {
                count: formatNumber(overviewData.operations.validServedOrdersCount),
              })}
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                marginTop: '8px',
                fontSize: '11px',
              }}
            >
              {overviewData.comparison.ordersGrowthRatePct !== null ? (
                <span
                  style={{
                    backgroundColor:
                      overviewData.comparison.ordersGrowthRatePct >= 0 ? '#dcfce7' : '#fee2e2',
                    color: overviewData.comparison.ordersGrowthRatePct >= 0 ? '#166534' : '#991b1b',
                    padding: '2px 6px',
                    borderRadius: '4px',
                    fontWeight: 700,
                  }}
                >
                  {overviewData.comparison.ordersGrowthRatePct >= 0 ? '+' : ''}
                  {overviewData.comparison.ordersGrowthRatePct.toFixed(1)}%
                </span>
              ) : (
                <span
                  style={{
                    backgroundColor: '#f1f5f9',
                    color: '#64748b',
                    padding: '2px 6px',
                    borderRadius: '4px',
                    fontWeight: 700,
                  }}
                >
                  {t('revenue.baselineTag')}
                </span>
              )}
              <span style={{ color: '#64748b' }}>
                {t('revenue.fullyPaidBillsCount', {
                  count: formatNumber(overviewData.invoiced.paidBillsCount),
                })}
              </span>
            </div>
          </div>

          {/* Card 4: Invoiced vs Realized Sales */}
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '12px',
              padding: '16px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
            }}
          >
            <div
              style={{
                fontSize: '11px',
                fontWeight: 700,
                color: '#64748b',
                textTransform: 'uppercase',
              }}
            >
              {t('revenue.kpi.grossInvoiced')}
            </div>
            <div
              style={{
                fontSize: '22px',
                fontWeight: 800,
                color: '#0f766e',
                marginTop: '6px',
                fontFamily: 'var(--font-mono)',
              }}
            >
              {formatCurrency(overviewData.invoiced.grossInvoicedSales)}
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                marginTop: '8px',
                fontSize: '11px',
              }}
            >
              <span
                style={{
                  backgroundColor: '#fef3c7',
                  color: '#92400e',
                  padding: '2px 6px',
                  borderRadius: '4px',
                  fontWeight: 700,
                }}
              >
                {t('revenue.discountsTag', {
                  amount: formatCurrency(overviewData.invoiced.totalDiscounts),
                })}
              </span>
              <span style={{ color: '#64748b' }}>
                {t('revenue.netTag', {
                  amount: formatCurrency(overviewData.invoiced.invoicedNetSales),
                })}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SECTION 2: Revenue Trend Chart Panel */}
      {/* =================================================================== */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          padding: '20px',
          border: '1px solid #e2e8f0',
          boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '16px',
            flexWrap: 'wrap',
            gap: '10px',
          }}
        >
          <div>
            <div style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a' }}>
              {t('revenue.trends.title')}{' '}
              {t('revenue.trends.intervalTag', {
                granularity: t(
                  `revenue.granularity.${
                    timeGranularity === 'day'
                      ? 'daily'
                      : timeGranularity === 'week'
                      ? 'weekly'
                      : 'monthly'
                  }`
                ).toUpperCase(),
              })}
            </div>
            <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
              {t('revenue.trends.comparingBucketsSub', {
                count: formatNumber(trendBuckets.length),
              })}
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '16px',
              fontSize: '11px',
              fontWeight: 600,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <div
                style={{
                  width: '12px',
                  height: '12px',
                  borderRadius: '3px',
                  backgroundColor: '#0284c7',
                }}
              />
              <span style={{ color: '#334155' }}>{t('revenue.trends.invoicedNetSales')}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <div
                style={{
                  width: '12px',
                  height: '12px',
                  borderRadius: '3px',
                  backgroundColor: '#0f766e',
                }}
              />
              <span style={{ color: '#334155' }}>{t('revenue.trends.netCollected')}</span>
            </div>
          </div>
        </div>

        {trendsError ? (
          <div
            style={{
              padding: '30px',
              textAlign: 'center',
              backgroundColor: '#fef2f2',
              borderRadius: '8px',
              color: '#dc2626',
            }}
          >
            <div>{t('revenue.trends.failedMsg', { error: translateApiError(trendsError) })}</div>
            <button
              onClick={loadTrends}
              style={{
                marginTop: '10px',
                padding: '6px 14px',
                backgroundColor: '#dc2626',
                color: '#fff',
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
                fontWeight: 700,
              }}
            >
              {t('revenue.trends.retryTrends')}
            </button>
          </div>
        ) : trendsLoading ? (
          <div
            style={{
              backgroundColor: '#f8fafc',
              height: '240px',
              borderRadius: '10px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#64748b',
            }}
          >
            {t('revenue.trends.loading')}
          </div>
        ) : trendBuckets.length === 0 ? (
          <div
            style={{
              backgroundColor: '#f8fafc',
              padding: '40px',
              textAlign: 'center',
              borderRadius: '10px',
              color: '#64748b',
            }}
          >
            {t('revenue.trends.noData')}
          </div>
        ) : (
          <div
            style={{
              backgroundColor: '#f8fafc',
              padding: '20px 16px',
              borderRadius: '10px',
              border: '1px solid #e2e8f0',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-end',
                height: '200px',
                gap: '8px',
                overflowX: 'auto',
                paddingBottom: '8px',
              }}
            >
              {trendBuckets.map((bucket, idx) => {
                const invoicedHeight = Math.round(
                  (bucket.invoicedNetSales / maxTrendRevenue) * 100
                );
                const collectedHeight = Math.round(
                  (bucket.netCollectedRevenue / maxTrendRevenue) * 100
                );

                // Granularity-aware label format
                let displayLabel = bucket.bucket;
                if (timeGranularity === 'day' && bucket.bucket.length === 10) {
                  const parts = bucket.bucket.split('-');
                  displayLabel = `${parts[2]}/${parts[1]}`; // DD/MM
                } else if (timeGranularity === 'week') {
                  displayLabel = bucket.bucket.replace(/^\d{4}-W?/, t('revenue.trends.weekPrefix') || 'W');
                } else if (timeGranularity === 'month' && bucket.bucket.length === 7) {
                  const parts = bucket.bucket.split('-');
                  displayLabel = `${parts[1]}/${parts[0]}`; // MM/YYYY
                }

                return (
                  <div
                    key={idx}
                    style={{
                      flex: timeGranularity === 'day' ? 1 : undefined,
                      minWidth: timeGranularity === 'day' ? '24px' : timeGranularity === 'week' ? '60px' : '90px',
                      maxWidth: timeGranularity === 'day' ? '40px' : timeGranularity === 'week' ? '90px' : '140px',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      height: '100%',
                      justifyContent: 'flex-end',
                      gap: '4px',
                    }}
                  >
                    <div
                      style={{
                        fontSize: '9px',
                        fontWeight: 700,
                        color: '#0f172a',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {bucket.netCollectedRevenue >= 1000000
                        ? `${(bucket.netCollectedRevenue / 1000000).toFixed(1)}M`
                        : bucket.netCollectedRevenue > 0
                        ? `${(bucket.netCollectedRevenue / 1000).toFixed(0)}k`
                        : '0'}
                    </div>

                    {/* Dual Bars */}
                    <div
                      style={{
                        width: '100%',
                        display: 'flex',
                        gap: '2px',
                        height: '150px',
                        alignItems: 'flex-end',
                      }}
                    >
                      {/* Invoiced Net Sales Bar */}
                      <div
                        title={t('revenue.trends.invoicedBarTitle', {
                          amount: formatCurrency(bucket.invoicedNetSales),
                          bucket: bucket.bucket,
                        })}
                        style={{
                          flex: 1,
                          height: `${Math.max(invoicedHeight, 2)}%`,
                          backgroundColor: '#0284c7',
                          borderRadius: '3px 3px 0 0',
                          transition: 'height 0.2s ease',
                        }}
                      />
                      {/* Net Collected Revenue Bar */}
                      <div
                        title={t('revenue.trends.collectedBarTitle', {
                          amount: formatCurrency(bucket.netCollectedRevenue),
                          bucket: bucket.bucket,
                        })}
                        style={{
                          flex: 1,
                          height: `${Math.max(collectedHeight, 2)}%`,
                          backgroundColor: '#0f766e',
                          borderRadius: '3px 3px 0 0',
                          transition: 'height 0.2s ease',
                        }}
                      />
                    </div>

                    <div
                      style={{
                        fontSize: '10px',
                        fontWeight: 600,
                        color: '#475569',
                        marginTop: '2px',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {displayLabel}
                    </div>
                    <div style={{ fontSize: '9px', color: '#94a3b8' }}>
                      {t('revenue.trends.ordersShortCount', { count: formatNumber(bucket.orderCount) })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Trends Summary Row */}
            {trendsData?.summary && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginTop: '16px',
                  paddingTop: '12px',
                  borderTop: '1px solid #e2e8f0',
                  fontSize: '11px',
                  color: '#64748b',
                  flexWrap: 'wrap',
                  gap: '8px',
                }}
              >
                <div>
                  {t('revenue.trends.periodTotalCollected')}{' '}
                  <strong style={{ color: '#0f766e' }}>
                    {formatCurrency(trendsData.summary.totalNetCollectedRevenue)}
                  </strong>
                </div>
                <div>
                  {t('revenue.trends.totalInvoicedSales')}{' '}
                  <strong style={{ color: '#0284c7' }}>
                    {formatCurrency(trendsData.summary.totalInvoicedNetSales)}
                  </strong>
                </div>
                <div>
                  {t('revenue.trends.totalBillsOrders')}{' '}
                  <strong>
                    {t('revenue.trends.billsOrdersPair', {
                      bills: formatNumber(trendsData.summary.totalBillCount),
                      orders: formatNumber(trendsData.summary.totalOrderCount),
                    })}
                  </strong>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* =================================================================== */}
      {/* SECTION 3: Top vs Lowest Performing Items Cards */}
      {/* =================================================================== */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))',
          gap: '16px',
        }}
      >
        {/* Best Performing Menu Items */}
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '12px',
            padding: '16px',
            border: '1px solid #e2e8f0',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '16px' }}>🏆</span>
              <h3 style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a' }}>
                {t('revenue.breakdown.topPerformersTitle')}
              </h3>
            </div>
            <span
              style={{
                fontSize: '11px',
                color: '#166534',
                backgroundColor: '#dcfce7',
                padding: '2px 8px',
                borderRadius: '4px',
                fontWeight: 700,
              }}
            >
              {t('revenue.breakdown.topPerformersBadge')}
            </span>
          </div>

          {breakdownLoading ? (
            <div style={{ padding: '20px', textAlign: 'center', color: '#64748b' }}>
              {t('revenue.breakdown.loadingTopPerformers')}
            </div>
          ) : topPerformers.length === 0 ? (
            <div style={{ padding: '20px', textAlign: 'center', color: '#94a3b8' }}>
              {t('revenue.breakdown.noDishSalesPeriod')}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {topPerformers.map((dish, i) => (
                <div
                  key={dish.menuItemId}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 12px',
                    backgroundColor: '#f8fafc',
                    borderRadius: '8px',
                    border: '1px solid #f1f5f9',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span
                      style={{
                        width: '22px',
                        height: '22px',
                        borderRadius: '50%',
                        backgroundColor: '#0f766e',
                        color: '#fff',
                        fontSize: '11px',
                        fontWeight: 800,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {dish.rank || i + 1}
                    </span>
                    <div>
                      <div style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a' }}>
                        {translateDishName(dish.dishName)}
                      </div>
                      <div style={{ fontSize: '11px', color: '#64748b' }}>
                        {translateCategory(dish.categoryName || 'Uncategorized')} •{' '}
                        {t('revenue.breakdown.soldMeta', {
                          qty: formatNumber(dish.quantitySold),
                          pct: dish.revenueSharePct.toFixed(1),
                        })}
                      </div>
                    </div>
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    <div
                      style={{
                        fontSize: '12px',
                        fontWeight: 800,
                        color: '#0f172a',
                        fontFamily: 'var(--font-mono)',
                      }}
                    >
                      {formatCurrency(dish.grossRevenue)}
                    </div>
                    <div style={{ fontSize: '10px', color: '#166534', fontWeight: 700 }}>
                      {t('revenue.breakdown.rankHash', { rank: dish.rank })}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Lowest Performing / Underperforming Items */}
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '12px',
            padding: '16px',
            border: '1px solid #e2e8f0',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '16px' }}>⚠️</span>
              <h3 style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a' }}>
                {t('revenue.breakdown.bottomPerformersTitle')}
              </h3>
            </div>
            <span
              style={{
                fontSize: '11px',
                color: '#991b1b',
                backgroundColor: '#fee2e2',
                padding: '2px 8px',
                borderRadius: '4px',
                fontWeight: 700,
              }}
            >
              {t('revenue.breakdown.bottomPerformersBadge')}
            </span>
          </div>

          {breakdownLoading ? (
            <div style={{ padding: '20px', textAlign: 'center', color: '#64748b' }}>
              {t('revenue.breakdown.loadingBottomPerformers')}
            </div>
          ) : bottomPerformers.length === 0 ? (
            <div style={{ padding: '20px', textAlign: 'center', color: '#94a3b8' }}>
              {t('revenue.breakdown.noDishSalesPeriod')}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {bottomPerformers.map((dish) => (
                <div
                  key={dish.menuItemId}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 12px',
                    backgroundColor: '#fef2f2',
                    borderRadius: '8px',
                    border: '1px solid #fee2e2',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span
                      style={{
                        width: '22px',
                        height: '22px',
                        borderRadius: '50%',
                        backgroundColor: '#dc2626',
                        color: '#fff',
                        fontSize: '11px',
                        fontWeight: 800,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      !
                    </span>
                    <div>
                      <div style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a' }}>
                        {translateDishName(dish.dishName)}
                      </div>
                      <div style={{ fontSize: '11px', color: '#64748b' }}>
                        {translateCategory(dish.categoryName || 'Uncategorized')} •{' '}
                        {t('revenue.breakdown.onlySoldMeta', {
                          qty: formatNumber(dish.quantitySold),
                          pct: dish.revenueSharePct.toFixed(1),
                        })}
                      </div>
                    </div>
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    <div
                      style={{
                        fontSize: '12px',
                        fontWeight: 800,
                        color: '#0f172a',
                        fontFamily: 'var(--font-mono)',
                      }}
                    >
                      {formatCurrency(dish.grossRevenue)}
                    </div>
                    <div style={{ fontSize: '10px', color: '#dc2626', fontWeight: 700 }}>
                      {t('revenue.breakdown.rankHash', { rank: dish.rank })}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* =================================================================== */}
      {/* SECTION 4: Payment Method Distribution Widget */}
      {/* =================================================================== */}
      {breakdownData?.paymentMethods && (
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '12px',
            padding: '16px 20px',
            border: '1px solid #e2e8f0',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '12px',
              flexWrap: 'wrap',
              gap: '8px',
            }}
          >
            <div>
              <h3 style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a' }}>
                {t('revenue.breakdown.paymentMethodsTitle')}
              </h3>
              <p style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                {t('revenue.breakdown.paymentTotalMeta')}{' '}
                <strong>{formatCurrency(breakdownData.paymentMethods.totalNetCollected)}</strong> •{' '}
                {t('revenue.breakdown.refundsIssuedLabel')}{' '}
                <strong>{formatCurrency(breakdownData.paymentMethods.totalRefundsIssued)}</strong>
              </p>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: '12px',
            }}
          >
            {breakdownData.paymentMethods.methods.map((method) => (
              <div
                key={method.paymentMethod}
                style={{
                  backgroundColor: '#f8fafc',
                  borderRadius: '8px',
                  padding: '12px',
                  border: '1px solid #e2e8f0',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a' }}>
                    {translatePaymentMethod(method.paymentMethod)}
                  </span>
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 800,
                      backgroundColor: '#e0f2fe',
                      color: '#0369a1',
                      padding: '1px 6px',
                      borderRadius: '4px',
                    }}
                  >
                    {method.netCollectedSharePct.toFixed(1)}%
                  </span>
                </div>
                <div
                  style={{
                    fontSize: '15px',
                    fontWeight: 800,
                    color: '#0f172a',
                    marginTop: '6px',
                    fontFamily: 'var(--font-mono)',
                  }}
                >
                  {formatCurrency(method.netCollected)}
                </div>
                <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
                  {formatNumber(method.transactionCount)} {t('revenue.breakdown.transactions')}
                  {method.refundAmount > 0 &&
                    ` • ${t('revenue.breakdown.refundsAmountSub', {
                      amount: formatCurrency(method.refundAmount),
                    })}`}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SECTION 5: Menu Item Contribution Table */}
      {/* =================================================================== */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div>
            <h3 style={{ fontSize: '14px', fontWeight: 800, color: '#0f172a' }}>
              {t('revenue.breakdown.contributionByItemTitle')}
            </h3>
            <p style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
              {t('revenue.breakdown.contributionByItemSub', {
                count: formatNumber(allDishes.length),
              })}
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748b' }}>
              {t('menuProfitability.categoryFilter')}
            </span>
            <div
              style={{
                display: 'flex',
                gap: '4px',
                backgroundColor: '#f1f5f9',
                padding: '3px',
                borderRadius: '6px',
                flexWrap: 'wrap',
              }}
            >
              {categoriesList.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '4px',
                    fontSize: '11px',
                    fontWeight: 700,
                    backgroundColor: selectedCategory === cat ? '#0f766e' : 'transparent',
                    color: selectedCategory === cat ? '#ffffff' : '#64748b',
                    border: 'none',
                    cursor: 'pointer',
                  }}
                >
                  {cat === 'All' ? t('common.all') : translateCategory(cat)}
                </button>
              ))}
            </div>
          </div>
        </div>

        {breakdownLoading ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
            {t('revenue.breakdown.loadingItemsPerformance')}
          </div>
        ) : filteredDishes.length === 0 ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#94a3b8' }}>
            {t('revenue.breakdown.noDishesCategoryPeriod', {
              category:
                selectedCategory === 'All' ? t('common.all') : translateCategory(selectedCategory),
            })}
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: '12px',
                textAlign: 'left',
              }}
            >
              <thead
                style={{
                  backgroundColor: '#f8fafc',
                  borderBottom: '1px solid #e2e8f0',
                  color: '#475569',
                  fontWeight: 700,
                }}
              >
                <tr>
                  <th style={{ padding: '12px 16px' }}>{t('revenue.breakdown.rank')}</th>
                  <th style={{ padding: '12px 16px' }}>{t('revenue.breakdown.dishName')}</th>
                  <th style={{ padding: '12px 16px' }}>{t('revenue.breakdown.category')}</th>
                  <th style={{ padding: '12px 16px', textAlign: 'right' }}>{t('revenue.breakdown.qtySold')}</th>
                  <th style={{ padding: '12px 16px', textAlign: 'right' }}>{t('revenue.breakdown.grossRevenue')}</th>
                  <th style={{ padding: '12px 16px', textAlign: 'right' }}>{t('revenue.breakdown.avgPriceUnit')}</th>
                  <th style={{ padding: '12px 16px', textAlign: 'center' }}>{t('revenue.breakdown.revenueShare')}</th>
                  <th style={{ padding: '12px 16px', textAlign: 'center' }}>{t('revenue.breakdown.cumulative')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredDishes.map((item) => {
                  const isTopSeller = item.rank <= 3;
                  const isBottomSeller = item.rank > 8;
                  const avgPrice = item.quantitySold > 0 ? item.grossRevenue / item.quantitySold : 0;

                  return (
                    <tr
                      key={item.menuItemId}
                      onClick={() => setSelectedItemDetail(item)}
                      style={{
                        borderBottom: '1px solid #f1f5f9',
                        backgroundColor:
                          selectedItemDetail?.menuItemId === item.menuItemId
                            ? '#f0fdfa'
                            : 'transparent',
                        cursor: 'pointer',
                      }}
                    >
                      <td style={{ padding: '12px 16px', fontWeight: 700, color: '#64748b' }}>
                        #{item.rank}
                      </td>
                      <td style={{ padding: '12px 16px', fontWeight: 700, color: '#0f172a' }}>
                        {translateDishName(item.dishName)}
                      </td>
                      <td style={{ padding: '12px 16px', color: '#64748b' }}>
                        {translateCategory(item.categoryName || 'Uncategorized')}
                      </td>
                      <td
                        style={{
                          padding: '12px 16px',
                          textAlign: 'right',
                          fontWeight: 700,
                          color: '#0f172a',
                        }}
                      >
                        {formatNumber(item.quantitySold)}
                      </td>
                      <td
                        style={{
                          padding: '12px 16px',
                          textAlign: 'right',
                          fontWeight: 700,
                          color: '#0284c7',
                          fontFamily: 'var(--font-mono)',
                        }}
                      >
                        {formatCurrency(item.grossRevenue)}
                      </td>
                      <td
                        style={{
                          padding: '12px 16px',
                          textAlign: 'right',
                          fontFamily: 'var(--font-mono)',
                          color: '#475569',
                        }}
                      >
                        {formatCurrency(avgPrice)}
                      </td>
                      <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '6px',
                          }}
                        >
                          <div
                            style={{
                              width: '40px',
                              height: '6px',
                              backgroundColor: '#e2e8f0',
                              borderRadius: '3px',
                              overflow: 'hidden',
                            }}
                          >
                            <div
                              style={{
                                width: `${Math.min(item.revenueSharePct * 3, 100)}%`,
                                height: '100%',
                                backgroundColor: '#0f766e',
                              }}
                            />
                          </div>
                          <span style={{ fontSize: '11px', fontWeight: 700, color: '#0f766e' }}>
                            {item.revenueSharePct.toFixed(1)}%
                          </span>
                        </div>
                      </td>
                      <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                        <span
                          style={{
                            backgroundColor: isTopSeller
                              ? '#ccfbf1'
                              : isBottomSeller
                              ? '#fee2e2'
                              : '#f1f5f9',
                            color: isTopSeller ? '#0f766e' : isBottomSeller ? '#991b1b' : '#475569',
                            padding: '3px 8px',
                            borderRadius: '4px',
                            fontSize: '10px',
                            fontWeight: 800,
                            textTransform: 'uppercase',
                          }}
                        >
                          {isTopSeller
                            ? t('revenue.breakdown.tierTopDriver')
                            : isBottomSeller
                            ? t('revenue.breakdown.tierLowVolume')
                            : t('revenue.breakdown.tierCoreMenu')}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div
          style={{
            padding: '12px 20px',
            backgroundColor: '#f8fafc',
            borderTop: '1px solid #e2e8f0',
            fontSize: '11px',
            color: '#64748b',
          }}
        >
          <strong>{t('revenue.breakdown.notePrefix')}</strong> {t('revenue.breakdown.noteBodyPrefix')}{' '}
          <strong>{t('revenue.breakdown.noteBodyModule')}</strong>.
        </div>
      </div>
    </div>
  );
};

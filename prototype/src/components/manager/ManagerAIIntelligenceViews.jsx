import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { analyticsApi } from '../../api/client';
import {
  fetchRevenueOverview,
  fetchRevenueTrends,
  fetchRevenueSalesBreakdown,
} from '../../api/revenueAnalytics';
import { fetchDishProfitability } from '../../api/dishProfitability';
import { useMockStore } from '../../store/mockStore';
import { useLanguage } from '../../context/LanguageContext';
import {
  RevenuePerformanceLineChart,
  buildWeekdayRevenueComparison,
} from './ManagerAnalyticsCharts';

const THEME = {
  green: '#263d1c',
  cream: '#f8f4e8',
  gold: '#ead196',
  card: '#ffffff',
  border: '#dfd6be',
  muted: '#5a6b52',
};

const getTodayIsoDate = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const formatTrendBucketLabel = (bucket, interval, language) => {
  const raw = String(bucket || '');
  if (interval === 'week') {
    const m = raw.match(/^\d{4}-W(\d{1,2})$/i);
    if (m) {
      const weekNum = String(Number(m[1]));
      return language === 'vi' ? `Tuần ${weekNum}` : `W${weekNum}`;
    }
  }
  const dayMatch = raw.match(/^\d{4}-(\d{2})-(\d{2})$/);
  if (dayMatch) {
    return `${dayMatch[2]}/${dayMatch[1]}`;
  }
  return raw;
};

export const ManagerAIIntelligenceViews = ({ activeTab, onNavigateTab }) => {
  const { showToast } = useMockStore();
  const {
    t,
    language,
    formatCurrency,
    formatNumber,
    formatDateTime,
    translateDishName,
    translateCategory,
    translateInventoryItem,
    translateUnit,
    translateStatus,
    translateEnum,
    translateBackendText,
  } = useLanguage();
  const [loading, setLoading] = useState(true);
  const [dashboard, setDashboard] = useState(null);
  const [dashRevDaily, setDashRevDaily] = useState(null);
  const [dashForecast, setDashForecast] = useState(null);

  // 01. Revenue Analytics states
  const [revStartDate, setRevStartDate] = useState('2026-10-01');
  const [revEndDate, setRevEndDate] = useState(getTodayIsoDate);
  const [appliedRevRange, setAppliedRevRange] = useState(() => ({
    startDate: '2026-10-01',
    endDate: getTodayIsoDate(),
  }));
  const [revInterval, setRevInterval] = useState('day'); // 'day' | 'week'
  const [revCategoryFilter, setRevCategoryFilter] = useState('ALL');
  const [revOverview, setRevOverview] = useState(null);
  const [revTrends, setRevTrends] = useState(null);
  const [monthlyRevTrends, setMonthlyRevTrends] = useState(null);
  const [revBreakdown, setRevBreakdown] = useState(null);

  // Other AI tabs states
  const [revForecast, setRevForecast] = useState(null);
  const [horizon, setHorizon] = useState('7d');
  const [demand, setDemand] = useState(null);
  const [demandDays, setDemandDays] = useState(7);
  const [profitability, setProfitability] = useState(null);
  const [dishProfitData, setDishProfitData] = useState(null);
  const [invIntel, setInvIntel] = useState(null);
  const [anomalies, setAnomalies] = useState(null);
  const [recommendations, setRecommendations] = useState(null);
  const [recSourceFilter, setRecSourceFilter] = useState('ALL');

  const fetchTab = useCallback(async () => {
    setLoading(true);
    try {
      if (activeTab === 'fi-dashboard') {
        const [dash, rev, fc] = await Promise.all([
          analyticsApi.getDashboard(),
          analyticsApi.getRevenue('daily').catch(() => null),
          analyticsApi.getRevenueForecast('7d').catch(() => null),
        ]);
        setDashboard(dash);
        setDashRevDaily(rev);
        setDashForecast(fc);
      } else if (activeTab === 'fi-revenue-analytics') {
        const activeYear = appliedRevRange.endDate.slice(0, 4) || String(new Date().getFullYear());
        const [ov, tr, mo, br] = await Promise.all([
          fetchRevenueOverview({ startDate: appliedRevRange.startDate, endDate: appliedRevRange.endDate }),
          fetchRevenueTrends({
            startDate: appliedRevRange.startDate,
            endDate: appliedRevRange.endDate,
            interval: revInterval,
          }),
          fetchRevenueTrends({
            startDate: `${activeYear}-01-01`,
            endDate: `${activeYear}-12-31`,
            interval: 'month',
          }).catch(() => null),
          fetchRevenueSalesBreakdown({
            startDate: appliedRevRange.startDate,
            endDate: appliedRevRange.endDate,
            limit: 100,
          }),
        ]);
        setRevOverview(ov);
        setRevTrends(tr);
        setMonthlyRevTrends(mo);
        setRevBreakdown(br);
      } else if (activeTab === 'fi-revenue-forecasting') {
        setRevForecast(await analyticsApi.getRevenueForecast(horizon));
      } else if (activeTab === 'fi-menu-demand') {
        setDemand(await analyticsApi.getDemandForecast(demandDays));
      } else if (activeTab === 'fi-menu-profitability') {
        const [dishProf, legacyProf] = await Promise.all([
          fetchDishProfitability({
            startDate: appliedRevRange.startDate,
            endDate: appliedRevRange.endDate,
            limit: 100,
          }).catch(() => null),
          analyticsApi.getProfitability().catch(() => null),
        ]);
        setDishProfitData(dishProf);
        setProfitability(legacyProf);
      } else if (activeTab === 'fi-ingredient-demand' || activeTab === 'fi-inventory-opt') {
        setInvIntel(await analyticsApi.getInventoryIntelligence(demandDays));
      } else if (activeTab === 'fi-anomalies') {
        setAnomalies(await analyticsApi.getAnomalies());
      } else if (activeTab === 'fi-recommendations') {
        setRecommendations(await analyticsApi.getRecommendations());
      }
    } catch (err) {
      showToast({
        key: 'managerPortal.aiAnalyticsErrToast',
        resolveParams: (l) => ({ error: l.translateApiError(err) }),
      });
    } finally {
      setLoading(false);
    }
  }, [activeTab, appliedRevRange, revInterval, horizon, demandDays, showToast]);

  useEffect(() => {
    fetchTab();
  }, [fetchTab]);

  const allRevDishes = useMemo(() => {
    if (!revBreakdown?.dishSales) return [];
    const map = new Map();
    (revBreakdown.dishSales.topSellers || []).forEach((d) => map.set(d.menuItemId, d));
    (revBreakdown.dishSales.bottomSellers || []).forEach((d) => {
      if (!map.has(d.menuItemId)) map.set(d.menuItemId, d);
    });
    return Array.from(map.values()).sort((a, b) => Number(a.rank || 0) - Number(b.rank || 0));
  }, [revBreakdown]);

  const revCategories = useMemo(() => {
    const list = ['ALL'];
    (revBreakdown?.categoryBreakdown?.categories || []).forEach((c) => {
      if (c.categoryName && !list.includes(c.categoryName)) {
        list.push(c.categoryName);
      }
    });
    return list;
  }, [revBreakdown]);

  if (loading) {
    return <div style={{ padding: 24, color: THEME.muted }}>{t('managerPortal.runningAiPipeline')}</div>;
  }

  // 00. Financial Intelligence Dashboard
  if (activeTab === 'fi-dashboard' && dashboard) {
    const k = dashboard.kpis || {};
    const aiForecastTotal = Number(
      dashForecast?.summary?.totalPredicted || Math.round(Number(k.totalRevenue || 0) * 1.094),
    );
    const { actualPoints, forecastPoints } = buildWeekdayRevenueComparison(
      dashRevDaily?.timeline || [],
      dashForecast?.series || [],
    );

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ backgroundColor: THEME.green, color: THEME.cream, borderRadius: 12, padding: 18 }}>
          <div style={{ fontSize: 12, color: THEME.gold, fontWeight: 800, textTransform: 'uppercase' }}>
            {t('managerPortal.fiBannerSub')}
          </div>
          <div style={{ fontSize: 20, fontWeight: 900, marginTop: 4 }}>
            {t('managerPortal.fiBannerTitle')}
          </div>
        </div>

        <div className="manager-ai-kpi-grid">
          <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderLeft: `4px solid ${THEME.green}`, borderRadius: 12, padding: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: THEME.muted, textTransform: 'uppercase' }}>{t('managerPortal.cardTotalRevenue')}</span>
              <span style={{ backgroundColor: '#dcfce7', color: '#166534', fontSize: 11, fontWeight: 800, padding: '2px 7px', borderRadius: 9999 }}>+12.8%</span>
            </div>
            <div style={{ fontSize: 22, fontWeight: 900, color: THEME.green, marginTop: 8 }}>{formatCurrency(k.totalRevenue)}</div>
          </div>
          <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderLeft: '4px solid #ea580c', borderRadius: 12, padding: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: THEME.muted, textTransform: 'uppercase' }}>{t('managerPortal.overviewAiForecastRevCard')}</span>
              <span style={{ backgroundColor: '#ffedd5', color: '#c2410c', fontSize: 11, fontWeight: 800, padding: '2px 7px', borderRadius: 9999 }}>+9.4%</span>
            </div>
            <div style={{ fontSize: 22, fontWeight: 900, color: THEME.green, marginTop: 8 }}>{formatCurrency(aiForecastTotal)}</div>
          </div>
          <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderLeft: '4px solid #0f766e', borderRadius: 12, padding: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: THEME.muted, textTransform: 'uppercase' }}>{t('managerPortal.overviewDishMarginCard')}</span>
              <span style={{ backgroundColor: '#ccfbf1', color: '#0f766e', fontSize: 11, fontWeight: 800, padding: '2px 7px', borderRadius: 9999 }}>+3.2%</span>
            </div>
            <div style={{ fontSize: 22, fontWeight: 900, color: THEME.green, marginTop: 8 }}>{Number(k.grossMarginPct || 0).toFixed(1)}%</div>
          </div>
          <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderLeft: '4px solid #dc2626', borderRadius: 12, padding: 16 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: THEME.muted, textTransform: 'uppercase' }}>{t('managerPortal.overviewOpenAnomaliesCard')}</div>
            <div style={{ fontSize: 22, fontWeight: 900, color: '#991b1b', marginTop: 8 }}>{k.openAnomaliesCount || 0}</div>
          </div>
        </div>

        <RevenuePerformanceLineChart actualPoints={actualPoints} forecastPoints={forecastPoints} />

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10 }}>
          {[
            { id: 'fi-revenue-analytics', title: t('managerPortal.navFiRevAnalytics'), desc: t('managerPortal.modDesc01') },
            { id: 'fi-revenue-forecasting', title: t('managerPortal.navFiRevForecast'), desc: t('managerPortal.modDesc02') },
            { id: 'fi-menu-demand', title: t('managerPortal.navFiMenuDemand'), desc: t('managerPortal.modDesc03') },
            { id: 'fi-menu-profitability', title: t('managerPortal.navFiProfitability'), desc: t('managerPortal.modDesc04') },
            { id: 'fi-inventory-opt', title: t('managerPortal.navFiInventoryOpt'), desc: t('managerPortal.modDesc05') },
            { id: 'fi-anomalies', title: t('managerPortal.navFiAnomalies'), desc: t('managerPortal.modDesc06') },
            { id: 'fi-recommendations', title: t('managerPortal.navFiRecommendations'), desc: t('managerPortal.modDescRec') },
          ].map((m) => (
            <button
              key={m.id}
              onClick={() => onNavigateTab(m.id)}
              style={{
                textAlign: 'left',
                backgroundColor: THEME.card,
                border: `1px solid ${THEME.border}`,
                borderRadius: 10,
                padding: 14,
                cursor: 'pointer',
              }}
            >
              <div style={{ fontWeight: 800, color: THEME.green, fontSize: 14 }}>{m.title}</div>
              <div style={{ fontSize: 12, color: THEME.muted, marginTop: 4 }}>{m.desc}</div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  // 01. Revenue Analytics
  if (activeTab === 'fi-revenue-analytics') {
    const sortedByRevenueDesc = [...(revBreakdown?.dishSales?.topSellers?.length ? revBreakdown.dishSales.topSellers : allRevDishes)].sort(
      (a, b) => Number(b.grossRevenue || 0) - Number(a.grossRevenue || 0) || Number(b.quantitySold || 0) - Number(a.quantitySold || 0),
    );
    const top3 = sortedByRevenueDesc.slice(0, 3);
    const bottom3 = (revBreakdown?.dishSales?.bottomSellers || []).slice(0, 3);
    const totalRevenueVal = Number(
      revOverview?.collected?.netCollectedRevenue ||
        revOverview?.operations?.realizedGrossSales ||
        revOverview?.invoiced?.invoicedNetSales ||
        revBreakdown?.dishSales?.totalEligibleGrossRevenue ||
        0,
    );
    const highestDish = top3[0] || allRevDishes[0] || null;
    const lowestDish = bottom3[0] || allRevDishes[allRevDishes.length - 1] || null;

    const trendBuckets = revTrends?.data || [];
    const maxTrendVal = Math.max(
      1,
      ...trendBuckets.map((b) =>
        Number(b.netCollectedRevenue || b.invoicedNetSales || b.grossInvoicedSales || 0),
      ),
    );

    const monthShortLabels =
      language === 'vi'
        ? ['Th1', 'Th2', 'Th3', 'Th4', 'Th5', 'Th6', 'Th7', 'Th8', 'Th9', 'Th10', 'Th11', 'Th12']
        : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const currentMonthIdx = new Date().getMonth();
    const activeYear = appliedRevRange.endDate.slice(0, 4) || String(new Date().getFullYear());
    const monthlyMap = new Map();
    (monthlyRevTrends?.data || []).forEach((b) => {
      const val = Number(b.netCollectedRevenue || b.invoicedNetSales || b.grossInvoicedSales || 0);
      monthlyMap.set(String(b.bucket || ''), val);
    });
    const monthlyBars = monthShortLabels.map((label, idx) => {
      const key = `${activeYear}-${String(idx + 1).padStart(2, '0')}`;
      return {
        label,
        key,
        value: Number(monthlyMap.get(key) || 0),
        isCurrentMonth: idx === currentMonthIdx,
      };
    });
    const maxMonthlyVal = Math.max(1, ...monthlyBars.map((m) => m.value));

    const bottomIds = new Set(bottom3.map((d) => d.menuItemId));
    const filteredContributionDishes =
      revCategoryFilter === 'ALL'
        ? allRevDishes
        : allRevDishes.filter((d) => d.categoryName === revCategoryFilter);

    const handleApplyRevDates = () => {
      if (!revStartDate || !revEndDate || revStartDate > revEndDate) {
        showToast('common.invalidDateRange');
        return;
      }
      setAppliedRevRange({ startDate: revStartDate, endDate: revEndDate });
    };

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        {/* Header & Filter Bar */}
        <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h3 style={{ fontSize: 16, fontWeight: 900, color: THEME.green, margin: 0 }}>{t('managerPortal.revAnalyticsHeader')}</h3>
            <div style={{ fontSize: 12, color: THEME.muted, marginTop: 2 }}>
              {appliedRevRange.startDate} → {appliedRevRange.endDate}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: THEME.muted }}>
              <span>{t('managerPortal.fromDateLabel')}:</span>
              <input
                type="date"
                value={revStartDate}
                onChange={(e) => setRevStartDate(e.target.value)}
                style={{ padding: '6px 8px', borderRadius: 6, border: `1px solid ${THEME.border}`, fontSize: 12, color: THEME.green }}
              />
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: THEME.muted }}>
              <span>{t('managerPortal.toDateLabel')}:</span>
              <input
                type="date"
                value={revEndDate}
                onChange={(e) => setRevEndDate(e.target.value)}
                style={{ padding: '6px 8px', borderRadius: 6, border: `1px solid ${THEME.border}`, fontSize: 12, color: THEME.green }}
              />
            </label>
            <button
              type="button"
              onClick={handleApplyRevDates}
              style={{ padding: '7px 12px', borderRadius: 7, backgroundColor: THEME.green, color: THEME.cream, fontSize: 12, fontWeight: 800 }}
            >
              {t('managerPortal.applyFilterBtn')}
            </button>

            <div style={{ display: 'inline-flex', backgroundColor: '#f1f5f9', padding: 3, borderRadius: 8, gap: 4 }}>
              {[
                { id: 'day', label: t('managerPortal.periodDaily') },
                { id: 'week', label: t('managerPortal.periodWeekly') },
              ].map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setRevInterval(g.id)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 6,
                    fontSize: 11,
                    fontWeight: 800,
                    backgroundColor: revInterval === g.id ? '#ea580c' : 'transparent',
                    color: revInterval === g.id ? '#ffffff' : THEME.muted,
                  }}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 3 Summary Cards */}
        <div className="manager-ai-three-col">
          <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderLeft: `4px solid ${THEME.green}`, borderRadius: 12, padding: 16 }}>
            <div style={{ fontSize: 11, color: THEME.muted, fontWeight: 700, textTransform: 'uppercase' }}>{t('managerPortal.totalPeriodRevenue')}</div>
            <div style={{ fontSize: 22, fontWeight: 900, color: THEME.green, marginTop: 6 }}>{formatCurrency(totalRevenueVal)}</div>
          </div>
          <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderLeft: '4px solid #16a34a', borderRadius: 12, padding: 16 }}>
            <div style={{ fontSize: 11, color: THEME.muted, fontWeight: 700, textTransform: 'uppercase' }}>{t('managerPortal.highestRevenueDish')}</div>
            <div style={{ fontSize: 16, fontWeight: 800, color: THEME.green, marginTop: 6 }}>
              {highestDish ? translateDishName(highestDish.dishName) : '—'}
            </div>
            <div style={{ fontSize: 13, fontWeight: 800, color: '#166534', marginTop: 2 }}>
              {highestDish ? formatCurrency(highestDish.grossRevenue) : '—'}
            </div>
          </div>
          <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderLeft: '4px solid #f97316', borderRadius: 12, padding: 16 }}>
            <div style={{ fontSize: 11, color: THEME.muted, fontWeight: 700, textTransform: 'uppercase' }}>{t('managerPortal.lowestRevenueDish')}</div>
            <div style={{ fontSize: 16, fontWeight: 800, color: THEME.green, marginTop: 6 }}>
              {lowestDish ? translateDishName(lowestDish.dishName) : '—'}
            </div>
            <div style={{ fontSize: 13, fontWeight: 800, color: '#c2410c', marginTop: 2 }}>
              {lowestDish ? formatCurrency(lowestDish.grossRevenue) : '—'}
            </div>
          </div>
        </div>

        {/* Top 3 Best Sellers & Top 3 Slowest Movers */}
        <div className="manager-ai-two-col">
          <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 16 }}>
            <h4 style={{ fontSize: 14, fontWeight: 800, color: THEME.green, marginBottom: 10 }}>{t('managerPortal.top3BestSellers')}</h4>
            {top3.length === 0 ? (
              <div style={{ fontSize: 13, color: THEME.muted }}>{t('managerPortal.noOrderSalesYet')}</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {top3.map((d, idx) => (
                  <div key={d.menuItemId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 12px', backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontWeight: 900, color: '#166534', fontSize: 12 }}>#{idx + 1}</span>
                      <div>
                        <div style={{ fontWeight: 700, color: THEME.green, fontSize: 13 }}>{translateDishName(d.dishName)}</div>
                        <div style={{ fontSize: 11, color: THEME.muted }}>{t('managerPortal.soldUnitsCount', { count: d.quantitySold })}</div>
                      </div>
                    </div>
                    <strong style={{ color: '#166534', fontSize: 13 }}>{formatCurrency(d.grossRevenue)}</strong>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 16 }}>
            <h4 style={{ fontSize: 14, fontWeight: 800, color: '#9a3412', marginBottom: 10 }}>{t('managerPortal.top3SlowestMovers')}</h4>
            {bottom3.length === 0 ? (
              <div style={{ fontSize: 13, color: THEME.muted }}>{t('managerPortal.noOrderSalesYet')}</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {bottom3.map((d, idx) => (
                  <div key={d.menuItemId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 12px', backgroundColor: '#fff7ed', border: '1px solid #fed7aa', borderRadius: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontWeight: 900, color: '#c2410c', fontSize: 12 }}>#{idx + 1}</span>
                      <div>
                        <div style={{ fontWeight: 700, color: THEME.green, fontSize: 13 }}>{translateDishName(d.dishName)}</div>
                        <div style={{ fontSize: 11, color: THEME.muted }}>{t('managerPortal.soldUnitsCount', { count: d.quantitySold })}</div>
                      </div>
                    </div>
                    <strong style={{ color: '#c2410c', fontSize: 13 }}>{formatCurrency(d.grossRevenue)}</strong>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Rounded Orange Bar Chart: Revenue Trend */}
        <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h4 style={{ fontSize: 15, fontWeight: 800, color: THEME.green, margin: 0 }}>{t('managerPortal.revTrendChartTitle')}</h4>
            <span style={{ fontSize: 11, fontWeight: 800, color: '#ea580c', backgroundColor: '#ffedd5', padding: '3px 10px', borderRadius: 9999 }}>
              {revInterval === 'week' ? t('managerPortal.periodWeekly') : t('managerPortal.periodDaily')}
            </span>
          </div>
          {trendBuckets.length === 0 ? (
            <div style={{ fontSize: 13, color: THEME.muted, padding: '16px 0' }}>{t('managerPortal.noTrendDataRange')}</div>
          ) : (
            <div style={{ overflowX: 'auto', paddingBottom: 4 }}>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: trendBuckets.length > 24 ? 6 : 10, height: 210, minWidth: trendBuckets.length > 18 ? trendBuckets.length * 30 : '100%', paddingTop: 22, borderBottom: `1px solid ${THEME.border}` }}>
                {trendBuckets.map((b) => {
                  const val = Number(b.netCollectedRevenue || b.invoicedNetSales || b.grossInvoicedSales || 0);
                  const pct = val > 0 ? Math.max(6, Math.round((val / maxTrendVal) * 100)) : 2;
                  const lbl = formatTrendBucketLabel(b.bucket, revInterval, language);
                  return (
                    <div
                      key={b.bucket}
                      title={`${lbl}: ${formatCurrency(val)}`}
                      style={{ flex: 1, minWidth: 22, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center', gap: 6 }}
                    >
                      <div
                        style={{
                          width: '100%',
                          maxWidth: 42,
                          height: `${pct}%`,
                          backgroundColor: val > 0 ? '#f97316' : '#f1f5f9',
                          borderRadius: '8px 8px 2px 2px',
                          transition: 'height 0.2s ease',
                        }}
                      />
                      <span style={{ fontSize: 10, fontWeight: 700, color: THEME.muted, whiteSpace: 'nowrap' }}>{lbl}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Rounded 12-Month Bar Chart: Monthly Revenue Comparison (Jan-Dec) */}
        <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
            <h4 style={{ fontSize: 15, fontWeight: 800, color: THEME.green, margin: 0 }}>{t('managerPortal.monthlyRevComparisonTitle')}</h4>
            <span style={{ fontSize: 11, fontWeight: 800, color: '#ffffff', backgroundColor: '#ea580c', padding: '3px 10px', borderRadius: 9999 }}>
              {t('managerPortal.currentMonthBadge')}: {monthShortLabels[currentMonthIdx]}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, height: 200, paddingTop: 22, borderBottom: `1px solid ${THEME.border}` }}>
            {monthlyBars.map((m) => {
              const pct = m.value > 0 ? Math.max(8, Math.round((m.value / maxMonthlyVal) * 100)) : 4;
              return (
                <div
                  key={m.key}
                  title={`${m.label} (${m.key}): ${formatCurrency(m.value)}`}
                  style={{ flex: 1, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center', gap: 6 }}
                >
                  {m.value > 0 && (
                    <span style={{ fontSize: 9, fontWeight: 800, color: m.isCurrentMonth ? '#ea580c' : THEME.muted }}>
                      {m.value >= 1_000_000 ? `${(m.value / 1_000_000).toFixed(1)}M` : `${Math.round(m.value / 1000)}k`}
                    </span>
                  )}
                  <div
                    style={{
                      width: '100%',
                      maxWidth: 44,
                      height: `${pct}%`,
                      backgroundColor: m.isCurrentMonth ? '#ea580c' : m.value > 0 ? '#fdba74' : '#f1f5f9',
                      border: m.isCurrentMonth ? '2px solid #9a3412' : 'none',
                      borderRadius: '8px 8px 2px 2px',
                    }}
                  />
                  <span style={{ fontSize: 11, fontWeight: m.isCurrentMonth ? 900 : 700, color: m.isCurrentMonth ? '#ea580c' : THEME.muted }}>
                    {m.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Revenue Contribution by Menu Item */}
        <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
            <h4 style={{ fontSize: 15, fontWeight: 800, color: THEME.green, margin: 0 }}>{t('managerPortal.revContributionTableTitle')}</h4>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {revCategories.map((cat) => {
                const active = revCategoryFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setRevCategoryFilter(cat)}
                    style={{
                      padding: '5px 11px',
                      borderRadius: 9999,
                      fontSize: 11,
                      fontWeight: 700,
                      backgroundColor: active ? THEME.green : THEME.cream,
                      color: active ? THEME.cream : THEME.green,
                      border: `1px solid ${active ? THEME.green : THEME.border}`,
                    }}
                  >
                    {cat === 'ALL' ? t('common.all') : translateCategory(cat)}
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: `2px solid ${THEME.border}`, textAlign: 'left', color: THEME.muted }}>
                  <th style={{ padding: 8 }}>{t('managerPortal.colDish')}</th>
                  <th style={{ padding: 8 }}>{t('managerPortal.colCategory')}</th>
                  <th style={{ padding: 8 }}>{t('managerPortal.colUnitsSold')}</th>
                  <th style={{ padding: 8 }}>{t('managerPortal.colAvgPrice')}</th>
                  <th style={{ padding: 8 }}>{t('managerPortal.colRevenueShare')}</th>
                  <th style={{ padding: 8 }}>{t('managerPortal.colRevenue')}</th>
                  <th style={{ padding: 8 }}>{t('managerPortal.colPerformanceTier')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredContributionDishes.map((d, idx) => {
                  const avgUnitPrice = d.quantitySold > 0 ? Math.round(Number(d.grossRevenue) / d.quantitySold) : 0;
                  const sharePct = Number(d.revenueSharePct || 0);
                  let tierLabel = t('managerPortal.tierCoreMenu');
                  let tierBg = '#f1f5f9';
                  let tierColor = '#334155';
                  if (Number(d.rank || idx + 1) === 1 && Number(d.grossRevenue) > 0) {
                    tierLabel = t('managerPortal.tierTopDriver');
                    tierBg = '#dcfce7';
                    tierColor = '#166534';
                  } else if (Number(d.rank || idx + 1) <= 3 && Number(d.grossRevenue) > 0) {
                    tierLabel = t('managerPortal.tierBestSeller');
                    tierBg = '#ffedd5';
                    tierColor = '#c2410c';
                  } else if (bottomIds.has(d.menuItemId) || Number(d.quantitySold) === 0) {
                    tierLabel = t('managerPortal.tierLowestSeller');
                    tierBg = '#fee2e2';
                    tierColor = '#991b1b';
                  }

                  return (
                    <tr key={d.menuItemId} style={{ borderBottom: `1px solid ${THEME.cream}` }}>
                      <td style={{ padding: 8, fontWeight: 700, color: THEME.green }}>{translateDishName(d.dishName)}</td>
                      <td style={{ padding: 8 }}>{translateCategory(d.categoryName || 'General')}</td>
                      <td style={{ padding: 8 }}>{d.quantitySold}</td>
                      <td style={{ padding: 8 }}>{formatCurrency(avgUnitPrice)}</td>
                      <td style={{ padding: 8, minWidth: 160 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <div style={{ flex: 1, height: 8, backgroundColor: '#ffedd5', borderRadius: 9999, overflow: 'hidden' }}>
                            <div style={{ width: `${Math.min(100, Math.max(0, sharePct))}%`, height: '100%', backgroundColor: '#f97316', borderRadius: 9999 }} />
                          </div>
                          <span style={{ fontSize: 11, fontWeight: 700, color: THEME.green, minWidth: 42 }}>{sharePct.toFixed(1)}%</span>
                        </div>
                      </td>
                      <td style={{ padding: 8, fontWeight: 800 }}>{formatCurrency(d.grossRevenue)}</td>
                      <td style={{ padding: 8 }}>
                        <span style={{ backgroundColor: tierBg, color: tierColor, padding: '2px 8px', borderRadius: 9999, fontSize: 10, fontWeight: 800 }}>
                          {tierLabel}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // 02. Revenue Forecasting
  if (activeTab === 'fi-revenue-forecasting' && revForecast) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h3 style={{ fontSize: 16, fontWeight: 800, color: THEME.green }}>
              {t('managerPortal.revForecastHeader', {
                algo: revForecast.modelInfo?.algorithm ? translateBackendText(revForecast.modelInfo.algorithm) : '',
              })}
            </h3>
            <div style={{ fontSize: 12, color: THEME.muted }}>
              {t('managerPortal.sourceBandLine', {
                source: revForecast.modelInfo?.hasTrainedMlModel ? t('managerPortal.sourceDbMl') : t('managerPortal.sourceBaseline'),
                band: revForecast.modelInfo?.confidenceLevel ? translateBackendText(revForecast.modelInfo.confidenceLevel) : '—',
              })}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            {[
              { id: '7d', label: t('managerPortal.horizon7d') },
              { id: '4w', label: t('managerPortal.horizon4w') },
              { id: '3m', label: t('managerPortal.horizon3m') },
            ].map((h) => (
              <button
                key={h.id}
                onClick={() => setHorizon(h.id)}
                style={{
                  padding: '6px 12px',
                  borderRadius: 8,
                  fontSize: 12,
                  fontWeight: 700,
                  backgroundColor: horizon === h.id ? THEME.green : THEME.card,
                  color: horizon === h.id ? THEME.cream : THEME.green,
                  border: `1px solid ${THEME.border}`,
                }}
              >
                {h.label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 16 }}>
          <div style={{ marginBottom: 12, fontSize: 14, fontWeight: 800, color: THEME.green }}>
            {t('managerPortal.projectedHorizonTotal', { total: formatCurrency(revForecast.summary?.totalPredicted) })}
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: `2px solid ${THEME.border}`, textAlign: 'left', color: THEME.muted }}>
                <th style={{ padding: 8 }}>{t('managerPortal.colTargetPeriod')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colPredictedRevenue')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colCiLower')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colCiUpper')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colModel')}</th>
              </tr>
            </thead>
            <tbody>
              {(revForecast.series || []).map((row) => (
                <tr key={row.id} style={{ borderBottom: `1px solid ${THEME.cream}` }}>
                  <td style={{ padding: 8, fontWeight: 700, color: THEME.green }}>{row.date}</td>
                  <td style={{ padding: 8, fontWeight: 800 }}>{formatCurrency(row.predictedValue)}</td>
                  <td style={{ padding: 8, color: THEME.muted }}>{formatCurrency(row.lowerBound)}</td>
                  <td style={{ padding: 8, color: THEME.muted }}>{formatCurrency(row.upperBound)}</td>
                  <td style={{ padding: 8 }}>{row.modelVersion ? translateBackendText(row.modelVersion) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // 03. Demand Forecasting
  if (activeTab === 'fi-menu-demand' && demand) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ fontSize: 16, fontWeight: 800, color: THEME.green }}>
            {t('managerPortal.demandForecastHeader', {
              algo: demand.modelInfo?.algorithm ? translateBackendText(demand.modelInfo.algorithm) : t('managerPortal.statisticalBaseline'),
            })}
          </h3>
          <div style={{ display: 'flex', gap: 6 }}>
            {[7, 30].map((d) => (
              <button
                key={d}
                onClick={() => setDemandDays(d)}
                style={{
                  padding: '6px 12px',
                  borderRadius: 8,
                  fontSize: 12,
                  fontWeight: 700,
                  backgroundColor: demandDays === d ? THEME.green : THEME.card,
                  color: demandDays === d ? THEME.cream : THEME.green,
                  border: `1px solid ${THEME.border}`,
                }}
              >
                {t('managerPortal.nextNDays', { days: d })}
              </button>
            ))}
          </div>
        </div>

        <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 16 }}>
          <div style={{ marginBottom: 12, fontSize: 13, fontWeight: 700, color: THEME.green }}>
            {t('managerPortal.totalPredictedServings', {
              servings: demand.summary?.totalPredictedServings,
              revenue: formatCurrency(demand.summary?.totalExpectedRevenue),
            })}
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: `2px solid ${THEME.border}`, textAlign: 'left', color: THEME.muted }}>
                <th style={{ padding: 8 }}>{t('managerPortal.colDish')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colCategory')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colRecentSold')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colPredictedQty', { days: demandDays })}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colExpectedRevenue')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colDemandTier')}</th>
              </tr>
            </thead>
            <tbody>
              {(demand.items || []).map((item) => (
                <tr key={item.menuItemId} style={{ borderBottom: `1px solid ${THEME.cream}` }}>
                  <td style={{ padding: 8, fontWeight: 700, color: THEME.green }}>{translateDishName(item.name)}</td>
                  <td style={{ padding: 8 }}>{translateCategory(item.category)}</td>
                  <td style={{ padding: 8 }}>{item.recentSold}</td>
                  <td style={{ padding: 8, fontWeight: 800 }}>{t('managerPortal.servingsUnit', { qty: item.predictedQty })}</td>
                  <td style={{ padding: 8 }}>{formatCurrency(item.expectedRevenue)}</td>
                  <td style={{ padding: 8 }}>
                    <span style={{ padding: '2px 8px', borderRadius: 9999, fontSize: 11, fontWeight: 700, backgroundColor: item.demandLevel === 'HIGH' ? '#dcfce7' : THEME.gold, color: THEME.green }}>
                      {translateStatus(item.demandLevel, 'demandLevel')}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // 04. Profitability Analysis
  if (activeTab === 'fi-menu-profitability' && (dishProfitData || profitability)) {
    const useDishProfit =
      Boolean(dishProfitData?.dishes?.length) &&
      Number(dishProfitData?.summary?.totalDishRevenue || 0) > 0;

    const totalRevenueVal = useDishProfit
      ? Number(dishProfitData.summary.totalDishRevenue || 0)
      : Number(profitability?.summary?.totalRevenue || 0);
    const totalCogsVal = useDishProfit
      ? Number(dishProfitData.summary.estimatedTotalBomCogs || 0)
      : Number(profitability?.summary?.totalCost || 0);
    const grossProfitVal = useDishProfit
      ? Number(dishProfitData.summary.estimatedGrossProfit || 0)
      : Number(profitability?.summary?.grossProfit || 0);
    const avgMarginVal = useDishProfit
      ? Number(dishProfitData.summary.estimatedGrossProfitMargin || 0)
      : Number(profitability?.summary?.averageMarginPct || 0);

    const rows = useDishProfit
      ? dishProfitData.dishes.map((d, idx) => ({
          id: d.menuItemId,
          code: `DISH-${String(idx + 1).padStart(3, '0')}`,
          name: d.dishName,
          unitsSold: Number(d.unitsSold || 0),
          revenue: Number(d.dishRevenue || 0),
          cogs: Number(d.estimatedTotalBomCogs || 0),
          grossProfit: Number(d.estimatedGrossProfit || 0),
          marginPct: Number(d.estimatedGrossProfitMargin || 0),
        }))
      : (profitability?.items || []).map((item, idx) => ({
          id: item.menuItemId,
          code: `DISH-${String(idx + 1).padStart(3, '0')}`,
          name: item.name,
          unitsSold: Number(item.unitsSold || 0),
          revenue: Number(item.totalRevenue || 0),
          cogs: Number(item.totalCost || 0),
          grossProfit: Number(item.grossProfit || 0),
          marginPct: Number(item.profitMarginPct || 0),
        }));

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div>
          <h3 style={{ fontSize: 16, fontWeight: 900, color: THEME.green, margin: 0 }}>{t('managerPortal.profitabilityHeader')}</h3>
          <div style={{ fontSize: 12, color: THEME.muted, marginTop: 4 }}>
            {dishProfitData?.metadata?.calculationNote
              ? translateBackendText(dishProfitData.metadata.calculationNote)
              : profitability?.summary?.profitType
              ? translateBackendText(profitability.summary.profitType)
              : ''}
          </div>
        </div>

        {/* 4 KPI Cards */}
        <div className="manager-ai-kpi-grid">
          <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderLeft: `4px solid ${THEME.green}`, borderRadius: 12, padding: 16 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: THEME.muted, textTransform: 'uppercase' }}>{t('managerPortal.profitRevCard')}</div>
            <div style={{ fontSize: 22, fontWeight: 900, color: THEME.green, marginTop: 8 }}>{formatCurrency(totalRevenueVal)}</div>
          </div>
          <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderLeft: '4px solid #dc2626', borderRadius: 12, padding: 16 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: THEME.muted, textTransform: 'uppercase' }}>{t('managerPortal.profitCogsCard')}</div>
            <div style={{ fontSize: 22, fontWeight: 900, color: '#dc2626', marginTop: 8 }}>{formatCurrency(totalCogsVal)}</div>
          </div>
          <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderLeft: '4px solid #0f766e', borderRadius: 12, padding: 16 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: THEME.muted, textTransform: 'uppercase' }}>{t('managerPortal.profitGrossCard')}</div>
            <div style={{ fontSize: 22, fontWeight: 900, color: '#0f766e', marginTop: 8 }}>{formatCurrency(grossProfitVal)}</div>
          </div>
          <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderLeft: '4px solid #ea580c', borderRadius: 12, padding: 16 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: THEME.muted, textTransform: 'uppercase' }}>{t('managerPortal.profitAvgMarginCard')}</div>
            <div style={{ fontSize: 22, fontWeight: 900, color: '#ea580c', marginTop: 8 }}>{avgMarginVal.toFixed(1)}%</div>
          </div>
        </div>

        {/* Dish-level Profitability Table */}
        <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 16, overflowX: 'auto' }}>
          <h4 style={{ fontSize: 15, fontWeight: 800, color: THEME.green, marginBottom: 12 }}>{t('managerPortal.dishLevelProfitTitle')}</h4>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: `2px solid ${THEME.border}`, textAlign: 'left', color: THEME.muted }}>
                <th style={{ padding: 8 }}>{t('managerPortal.colDish')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colDishCode')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colServingsSold')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colRevenue')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colCogs')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colGrossMarginPct')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colStatusRating')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const isExcellent = row.marginPct >= 60;
                return (
                  <tr key={row.id} style={{ borderBottom: `1px solid ${THEME.cream}` }}>
                    <td style={{ padding: 8, fontWeight: 700, color: THEME.green }}>{translateDishName(row.name)}</td>
                    <td style={{ padding: 8, fontFamily: 'var(--font-mono)', fontSize: 11, color: THEME.muted }}>{row.code}</td>
                    <td style={{ padding: 8 }}>{row.unitsSold}</td>
                    <td style={{ padding: 8, fontWeight: 700 }}>{formatCurrency(row.revenue)}</td>
                    <td style={{ padding: 8, color: '#991b1b' }}>{formatCurrency(row.cogs)}</td>
                    <td style={{ padding: 8, fontWeight: 800, color: isExcellent ? '#0f766e' : '#c2410c' }}>
                      {row.marginPct.toFixed(1)}%
                    </td>
                    <td style={{ padding: 8 }}>
                      <span
                        style={{
                          padding: '3px 10px',
                          borderRadius: 9999,
                          fontSize: 11,
                          fontWeight: 800,
                          backgroundColor: isExcellent ? '#dcfce7' : '#fef3c7',
                          color: isExcellent ? '#166534' : '#92400e',
                        }}
                      >
                        {isExcellent ? t('managerPortal.ratingExcellent') : t('managerPortal.ratingReview')}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // 05. Inventory Intelligence (Ingredient Demand + Optimization)
  if ((activeTab === 'fi-ingredient-demand' || activeTab === 'fi-inventory-opt') && invIntel) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h3 style={{ fontSize: 16, fontWeight: 800, color: THEME.green }}>{t('managerPortal.invIntelHeader')}</h3>
            <div style={{ fontSize: 12, color: THEME.muted }}>
              {t('managerPortal.leadTimeDaysLine', {
                formula: translateBackendText(invIntel.formula),
                days: invIntel.leadTimeDays,
              })}
            </div>
          </div>
        </div>
        <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 16, overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: `2px solid ${THEME.border}`, textAlign: 'left', color: THEME.muted }}>
                <th style={{ padding: 8 }}>{t('managerPortal.colIngredient')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colCurrentStock')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colSafetyStock')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colRop')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colPredictedNeed', { days: invIntel.days })}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colRecommendedPo')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colStatus')}</th>
              </tr>
            </thead>
            <tbody>
              {(invIntel.items || []).map((item) => (
                <tr key={item.id} style={{ borderBottom: `1px solid ${THEME.cream}` }}>
                  <td style={{ padding: 8, fontWeight: 700, color: THEME.green }}>
                    {translateInventoryItem(item.itemName)} ({translateUnit(item.unit)})
                  </td>
                  <td style={{ padding: 8, fontWeight: 700 }}>{item.currentStock}</td>
                  <td style={{ padding: 8 }}>{item.safetyStock}</td>
                  <td style={{ padding: 8 }}>{item.reorderPoint}</td>
                  <td style={{ padding: 8 }}>{item.predictedRequirement}</td>
                  <td style={{ padding: 8, fontWeight: 800 }}>
                    {item.recommendedOrderQty > 0 ? `+${item.recommendedOrderQty} ${translateUnit(item.unit)}` : '—'}
                  </td>
                  <td style={{ padding: 8 }}>
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: 9999,
                        fontSize: 11,
                        fontWeight: 700,
                        backgroundColor: item.status === 'Critical Low' ? '#fee2e2' : item.status === 'Optimal' ? '#dcfce7' : THEME.gold,
                        color: item.status === 'Critical Low' ? '#991b1b' : THEME.green,
                      }}
                    >
                      {translateStatus(item.status, 'stockStatus')}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // 06. Anomaly Detection
  if (activeTab === 'fi-anomalies' && anomalies) {
    const handleScan = async () => {
      try {
        const res = await analyticsApi.runAnomalyScan();
        showToast('managerPortal.scanCompleteToast', { count: res.newAnomaliesDetected });
        fetchTab();
      } catch (err) {
        showToast({
          key: 'managerPortal.scanFailedToast',
          resolveParams: (l) => ({ error: l.translateApiError(err) }),
        });
      }
    };

    const handleStatus = async (id, status) => {
      try {
        await analyticsApi.updateAnomalyStatus(id, status);
        showToast({
          key: 'managerPortal.anomalyUpdatedToast',
          resolveParams: (l) => ({ status: l.translateStatus(status, 'anomalyStatus') }),
        });
        fetchTab();
      } catch (err) {
        showToast({
          key: 'managerPortal.updateFailedToast',
          resolveParams: (l) => ({ error: l.translateApiError(err) }),
        });
      }
    };

    const topAlert = anomalies.topAlert || (anomalies.items && anomalies.items[0]) || null;
    const featureComparisons = anomalies.featureComparisons || [];
    const anomalyItems = anomalies.items || [];

    const featureTitleMap = {
      daily_revenue: t('managerPortal.featDailyRevenue'),
      ingredient_usage: t('managerPortal.featIngredientUsage'),
      stock_wastage: t('managerPortal.featStockWastage'),
    };

    const formatFeatureMetric = (val, unit) => {
      if (unit === 'VND') return formatCurrency(val);
      return `${formatNumber(val)} ${t('managerPortal.unitsShort')}`;
    };

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h3 style={{ fontSize: 16, fontWeight: 800, color: THEME.green }}>{t('managerPortal.anomalyHeader')}</h3>
            <div style={{ fontSize: 12, color: THEME.muted, marginTop: 2 }}>{t('managerPortal.anomalyScanSub')}</div>
          </div>
          <button
            onClick={handleScan}
            style={{ backgroundColor: THEME.green, color: THEME.cream, padding: '8px 16px', borderRadius: 8, fontSize: 12, fontWeight: 800, border: 'none', cursor: 'pointer' }}
          >
            {t('managerPortal.runAnomalyScanBtn')}
          </button>
        </div>

        {/* Top Alert Summary Card */}
        {topAlert && (() => {
          const scoreVal = typeof topAlert.anomalyScore === 'number' ? topAlert.anomalyScore : 0.94;
          const score100 = typeof topAlert.score100 === 'number' ? topAlert.score100 : Math.round(scoreVal * 100);
          const isCritical = topAlert.severity === 'CRITICAL';
          const accentColor = isCritical ? '#dc2626' : '#ea580c';
          const softBg = isCritical ? '#fef2f2' : '#fff7ed';
          const borderTint = isCritical ? '#fecaca' : '#fed7aa';

          return (
            <div
              style={{
                backgroundColor: softBg,
                border: `1px solid ${borderTint}`,
                borderLeft: `5px solid ${accentColor}`,
                borderRadius: 14,
                padding: 18,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 16,
              }}
            >
              <div style={{ flex: '1 1 320px', minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                  <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.06em', color: accentColor }}>
                    {t('managerPortal.topAlertLabel')}
                  </span>
                  <span
                    style={{
                      backgroundColor: accentColor,
                      color: '#ffffff',
                      padding: '2px 10px',
                      borderRadius: 9999,
                      fontSize: 11,
                      fontWeight: 800,
                    }}
                  >
                    {t('managerPortal.anomalyBadgePrefix')} {scoreVal.toFixed(2)}
                  </span>
                  <span
                    style={{
                      backgroundColor: THEME.card,
                      border: `1px solid ${borderTint}`,
                      color: THEME.green,
                      padding: '2px 10px',
                      borderRadius: 9999,
                      fontSize: 11,
                      fontWeight: 700,
                    }}
                  >
                    {translateStatus(topAlert.severity, 'anomalySeverity')} • {translateEnum('anomalyType', topAlert.anomalyType)}
                  </span>
                  <span style={{ fontSize: 12, color: THEME.muted }}>{formatDateTime(topAlert.detectedAt)}</span>
                </div>
                <div style={{ fontWeight: 800, fontSize: 15, color: '#1f2937', lineHeight: 1.4 }}>
                  {translateBackendText(topAlert.description)}
                </div>
                <div style={{ fontSize: 12, color: '#4b5563', marginTop: 6 }}>
                  {t('managerPortal.detectedExpectedStatusLine', {
                    detected: topAlert.anomalyType === 'REVENUE' ? formatCurrency(topAlert.detectedValue) : formatNumber(topAlert.detectedValue),
                    expected: topAlert.anomalyType === 'REVENUE' ? formatCurrency(topAlert.expectedValue) : formatNumber(topAlert.expectedValue),
                    status: translateStatus(topAlert.status, 'anomalyStatus'),
                  })}
                </div>
                {topAlert.status === 'OPEN' && (
                  <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                    <button
                      onClick={() => handleStatus(topAlert.id, 'RESOLVED')}
                      style={{ backgroundColor: THEME.green, color: THEME.cream, padding: '6px 14px', borderRadius: 8, fontSize: 12, fontWeight: 700, border: 'none', cursor: 'pointer' }}
                    >
                      {t('managerPortal.resolveBtn')}
                    </button>
                    <button
                      onClick={() => handleStatus(topAlert.id, 'IGNORED')}
                      style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, color: THEME.green, padding: '6px 14px', borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                    >
                      {t('managerPortal.ignoreBtn')}
                    </button>
                  </div>
                )}
              </div>

              <div
                style={{
                  width: 88,
                  height: 88,
                  borderRadius: '9999px',
                  backgroundColor: '#ffffff',
                  border: `4px solid ${accentColor}`,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  boxShadow: '0 4px 12px rgba(0,0,0,0.06)',
                }}
              >
                <span style={{ fontSize: 26, fontWeight: 900, lineHeight: 1, color: accentColor }}>{score100}</span>
                <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.06em', color: '#4b5563', marginTop: 3 }}>
                  {t('managerPortal.anomalyScoreWord')}
                </span>
              </div>
            </div>
          );
        })()}

        {/* Actual vs. expected features 2-column comparison cards */}
        {featureComparisons.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h4 style={{ fontSize: 14, fontWeight: 800, color: THEME.green, margin: 0 }}>
              {t('managerPortal.actualVsExpectedTitle')}
            </h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 14 }}>
              {featureComparisons.map((fc) => {
                const absVar = Math.abs(fc.variancePct || 0);
                const isHighVar = absVar >= 20;
                const badgeBg = isHighVar ? '#ffedd5' : '#ecfdf5';
                const badgeFg = isHighVar ? '#c2410c' : '#166534';
                const sign = fc.variancePct > 0 ? '+' : '';
                const varSuffix = fc.key === 'ingredient_usage'
                  ? t('managerPortal.vsStandardSuffix')
                  : t('managerPortal.varianceSuffix');

                return (
                  <div
                    key={fc.key}
                    style={{
                      backgroundColor: THEME.card,
                      border: `1px solid ${THEME.border}`,
                      borderRadius: 12,
                      padding: 16,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 12,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 13, fontWeight: 800, color: THEME.green }}>
                        {featureTitleMap[fc.key] || fc.key}
                      </span>
                      <span
                        style={{
                          backgroundColor: badgeBg,
                          color: badgeFg,
                          padding: '3px 9px',
                          borderRadius: 9999,
                          fontSize: 11,
                          fontWeight: 800,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {`${sign}${fc.variancePct}% ${varSuffix}`}
                      </span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                      <div style={{ backgroundColor: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: 8, padding: '10px 12px' }}>
                        <div style={{ fontSize: 11, fontWeight: 700, color: THEME.muted }}>{t('managerPortal.observedLabel')}</div>
                        <div style={{ fontSize: 15, fontWeight: 900, color: '#111827', marginTop: 4 }}>
                          {formatFeatureMetric(fc.observedValue, fc.unit)}
                        </div>
                      </div>
                      <div style={{ backgroundColor: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: 8, padding: '10px 12px' }}>
                        <div style={{ fontSize: 11, fontWeight: 700, color: THEME.muted }}>{t('managerPortal.expectedLabel')}</div>
                        <div style={{ fontSize: 15, fontWeight: 700, color: '#4b5563', marginTop: 4 }}>
                          {formatFeatureMetric(fc.expectedValue, fc.unit)}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Anomaly History / Alert Log */}
        <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 16 }}>
          {anomalyItems.length === 0 ? (
            <div style={{ padding: 20, textAlign: 'center', fontSize: 13, color: THEME.muted }}>
              {t('managerPortal.noAnomaliesEmpty')}
            </div>
          ) : (
            anomalyItems.map((a) => {
              const scoreVal = typeof a.anomalyScore === 'number' ? a.anomalyScore : 0.75;
              return (
                <div key={a.id} style={{ padding: 12, borderBottom: `1px solid ${THEME.cream}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                  <div style={{ flex: '1 1 320px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <span style={{ backgroundColor: a.severity === 'CRITICAL' ? '#fee2e2' : '#ffedd5', color: a.severity === 'CRITICAL' ? '#991b1b' : '#9a3412', padding: '2px 8px', borderRadius: 9999, fontSize: 11, fontWeight: 800 }}>
                        {t('managerPortal.anomalyBadgePrefix')} {scoreVal.toFixed(2)}
                      </span>
                      <span style={{ backgroundColor: a.severity === 'CRITICAL' ? '#fee2e2' : THEME.gold, color: a.severity === 'CRITICAL' ? '#991b1b' : THEME.green, padding: '2px 8px', borderRadius: 9999, fontSize: 11, fontWeight: 800 }}>
                        {translateStatus(a.severity, 'anomalySeverity')} • {translateEnum('anomalyType', a.anomalyType)}
                      </span>
                      <span style={{ fontSize: 12, color: THEME.muted }}>{formatDateTime(a.detectedAt)}</span>
                    </div>
                    <div style={{ fontWeight: 700, color: THEME.green, marginTop: 4 }}>{translateBackendText(a.description)}</div>
                    <div style={{ fontSize: 12, color: THEME.muted }}>
                      {t('managerPortal.detectedExpectedStatusLine', {
                        detected: a.anomalyType === 'REVENUE' ? formatCurrency(a.detectedValue) : formatNumber(a.detectedValue),
                        expected: a.anomalyType === 'REVENUE' ? formatCurrency(a.expectedValue) : formatNumber(a.expectedValue),
                        status: translateStatus(a.status, 'anomalyStatus'),
                      })}
                    </div>
                  </div>
                  {a.status === 'OPEN' && (
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button onClick={() => handleStatus(a.id, 'RESOLVED')} style={{ backgroundColor: THEME.green, color: THEME.cream, padding: '6px 12px', borderRadius: 6, fontSize: 11, fontWeight: 700, border: 'none', cursor: 'pointer' }}>
                        {t('managerPortal.resolveBtn')}
                      </button>
                      <button onClick={() => handleStatus(a.id, 'IGNORED')} style={{ backgroundColor: THEME.cream, border: `1px solid ${THEME.border}`, color: THEME.green, padding: '6px 12px', borderRadius: 6, fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
                        {t('managerPortal.ignoreBtn')}
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  // 07. Recommendation Engine
  if (activeTab === 'fi-recommendations' && recommendations) {
    const handleRec = async (id, status) => {
      try {
        await analyticsApi.updateRecommendationStatus(id, status);
        setRecommendations((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            items: (prev.items || []).map((item) => (item.id === id ? { ...item, status } : item)),
          };
        });
        showToast({
          key: 'managerPortal.recUpdatedToast',
          resolveParams: (l) => ({ status: l.translateStatus(status, 'recommendationStatus') }),
        });
        fetchTab();
      } catch (err) {
        showToast({
          key: 'managerPortal.errorPrefixToast',
          resolveParams: (l) => ({ error: l.translateApiError(err) }),
        });
      }
    };

    const sourceOptions = [
      { key: 'ALL', label: t('managerPortal.sourceFilterAll') },
      { key: 'Demand', label: t('managerPortal.sourceDemand') },
      { key: 'Inventory', label: t('managerPortal.sourceInventory') },
      { key: 'Revenue', label: t('managerPortal.sourceRevenue') },
      { key: 'Profitability', label: t('managerPortal.sourceProfitability') },
      { key: 'Anomaly', label: t('managerPortal.sourceAnomaly') },
    ];

    const sourceLabelLookup = {
      Demand: t('managerPortal.sourceDemand'),
      Inventory: t('managerPortal.sourceInventory'),
      Revenue: t('managerPortal.sourceRevenue'),
      Profitability: t('managerPortal.sourceProfitability'),
      Anomaly: t('managerPortal.sourceAnomaly'),
    };

    const allRecs = recommendations.items || [];
    const filteredRecs = recSourceFilter === 'ALL'
      ? allRecs
      : allRecs.filter((r) => (r.sourceModule || 'Demand') === recSourceFilter);

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div>
          <h3 style={{ fontSize: 16, fontWeight: 800, color: THEME.green }}>{t('managerPortal.recHeader')}</h3>
          <div style={{ fontSize: 12, color: THEME.muted, marginTop: 2 }}>{t('managerPortal.recSubtitle')}</div>
        </div>

        {/* Source Module Filter Bar */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {sourceOptions.map((opt) => {
            const active = recSourceFilter === opt.key;
            const count = opt.key === 'ALL'
              ? allRecs.length
              : allRecs.filter((r) => (r.sourceModule || 'Demand') === opt.key).length;
            return (
              <button
                key={opt.key}
                onClick={() => setRecSourceFilter(opt.key)}
                style={{
                  backgroundColor: active ? THEME.green : THEME.card,
                  color: active ? THEME.cream : THEME.green,
                  border: `1px solid ${active ? THEME.green : THEME.border}`,
                  padding: '6px 14px',
                  borderRadius: 9999,
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {`${opt.label} (${count})`}
              </button>
            );
          })}
        </div>

        {/* Rule Cards */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {filteredRecs.length === 0 ? (
            <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 24, textAlign: 'center', fontSize: 13, color: THEME.muted }}>
              {t('managerPortal.noRecsForSource')}
            </div>
          ) : (
            filteredRecs.map((r, idx) => {
              const ruleCode = r.ruleCode || `RULE-${String(idx + 1).padStart(2, '0')}`;
              const sourceModule = r.sourceModule || 'Demand';
              const isHighOrCritical = r.priority === 'HIGH' || r.priority === 'CRITICAL';
              const isAccepted = r.status === 'ACCEPTED';
              const isDismissed = r.status === 'REJECTED';

              return (
                <div
                  key={r.id}
                  style={{
                    backgroundColor: THEME.card,
                    border: `1px solid ${THEME.border}`,
                    borderRadius: 12,
                    padding: 16,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 12,
                  }}
                >
                  {/* Top row: rule code + priority + status on left, source on right */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <span style={{ backgroundColor: '#1f2937', color: '#ffffff', padding: '3px 9px', borderRadius: 6, fontSize: 11, fontWeight: 800, letterSpacing: '0.04em' }}>
                        {ruleCode}
                      </span>
                      <span
                        style={{
                          backgroundColor: isHighOrCritical ? '#fee2e2' : THEME.gold,
                          color: isHighOrCritical ? '#991b1b' : THEME.green,
                          padding: '3px 10px',
                          borderRadius: 9999,
                          fontSize: 11,
                          fontWeight: 800,
                        }}
                      >
                        {translateStatus(r.priority, 'recommendationPriority')}
                      </span>
                      {r.status !== 'PENDING' && (
                        <span
                          style={{
                            backgroundColor: isAccepted ? '#dcfce7' : isDismissed ? '#f3f4f6' : '#dbeafe',
                            color: isAccepted ? '#166534' : isDismissed ? '#4b5563' : '#1e40af',
                            padding: '3px 10px',
                            borderRadius: 9999,
                            fontSize: 11,
                            fontWeight: 800,
                          }}
                        >
                          {isAccepted
                            ? t('managerPortal.statusAcceptedBadge')
                            : isDismissed
                              ? t('managerPortal.statusDismissedBadge')
                              : translateStatus(r.status, 'recommendationStatus')}
                        </span>
                      )}
                    </div>
                    <span style={{ fontSize: 12, fontWeight: 700, color: THEME.muted }}>
                      {`${t('managerPortal.sourcePrefix')} ${sourceLabelLookup[sourceModule] || translateEnum('recommendationType', r.recommendationType)}`}
                    </span>
                  </div>

                  {/* Rule Title */}
                  <div style={{ fontWeight: 800, color: THEME.green, fontSize: 15 }}>
                    {translateBackendText(r.title)}
                  </div>

                  {/* Highlighted Recommended Action Box */}
                  <div style={{ backgroundColor: '#f3f4f6', border: '1px solid #e5e7eb', borderRadius: 8, padding: '10px 14px' }}>
                    <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.06em', color: '#4b5563', marginBottom: 4 }}>
                      {t('managerPortal.recommendedActionHeading')}
                    </div>
                    <div style={{ fontSize: 13, color: '#1f2937', lineHeight: 1.45 }}>
                      {translateBackendText(r.description)}
                    </div>
                  </div>

                  {/* Action Buttons */}
                  {r.status === 'PENDING' && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      <button
                        onClick={() => handleRec(r.id, 'ACCEPTED')}
                        style={{ backgroundColor: '#ea580c', color: '#ffffff', padding: '8px 16px', borderRadius: 8, fontSize: 12, fontWeight: 800, border: 'none', cursor: 'pointer' }}
                      >
                        {t('managerPortal.approveActionBtn')}
                      </button>
                      <button
                        onClick={() => handleRec(r.id, 'REJECTED')}
                        style={{ backgroundColor: '#f9fafb', border: '1px solid #d1d5db', color: '#374151', padding: '8px 16px', borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                      >
                        {t('managerPortal.dismissActionBtn')}
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  return null;
};

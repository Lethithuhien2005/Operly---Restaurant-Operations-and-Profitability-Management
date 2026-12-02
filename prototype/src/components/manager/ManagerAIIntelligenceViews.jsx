import React, { useState, useEffect, useCallback } from 'react';
import { analyticsApi } from '../../api/client';
import { useMockStore } from '../../store/mockStore';
import { useLanguage } from '../../context/LanguageContext';

const THEME = {
  green: '#263d1c',
  cream: '#f8f4e8',
  gold: '#ead196',
  card: '#ffffff',
  border: '#dfd6be',
  muted: '#5a6b52',
};

export const ManagerAIIntelligenceViews = ({ activeTab, onNavigateTab }) => {
  const { showToast } = useMockStore();
  const {
    t,
    formatCurrency,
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
  const [revenue, setRevenue] = useState(null);
  const [revPeriod, setRevPeriod] = useState('daily');
  const [revForecast, setRevForecast] = useState(null);
  const [horizon, setHorizon] = useState('7d');
  const [demand, setDemand] = useState(null);
  const [demandDays, setDemandDays] = useState(7);
  const [profitability, setProfitability] = useState(null);
  const [invIntel, setInvIntel] = useState(null);
  const [anomalies, setAnomalies] = useState(null);
  const [recommendations, setRecommendations] = useState(null);

  const fetchTab = useCallback(async () => {
    setLoading(true);
    try {
      if (activeTab === 'fi-dashboard') setDashboard(await analyticsApi.getDashboard());
      else if (activeTab === 'fi-revenue-analytics') setRevenue(await analyticsApi.getRevenue(revPeriod));
      else if (activeTab === 'fi-revenue-forecasting') setRevForecast(await analyticsApi.getRevenueForecast(horizon));
      else if (activeTab === 'fi-menu-demand') setDemand(await analyticsApi.getDemandForecast(demandDays));
      else if (activeTab === 'fi-menu-profitability') setProfitability(await analyticsApi.getProfitability());
      else if (activeTab === 'fi-ingredient-demand' || activeTab === 'fi-inventory-opt')
        setInvIntel(await analyticsApi.getInventoryIntelligence(demandDays));
      else if (activeTab === 'fi-anomalies') setAnomalies(await analyticsApi.getAnomalies());
      else if (activeTab === 'fi-recommendations') setRecommendations(await analyticsApi.getRecommendations());
    } catch (err) {
      showToast({
        key: 'managerPortal.aiAnalyticsErrToast',
        resolveParams: (l) => ({ error: l.translateApiError(err) }),
      });
    } finally {
      setLoading(false);
    }
  }, [activeTab, revPeriod, horizon, demandDays, showToast]);

  useEffect(() => {
    fetchTab();
  }, [fetchTab]);

  if (loading) {
    return <div style={{ padding: 24, color: THEME.muted }}>{t('managerPortal.runningAiPipeline')}</div>;
  }

  // 00. Financial Intelligence Dashboard
  if (activeTab === 'fi-dashboard' && dashboard) {
    const k = dashboard.kpis || {};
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

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
          <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: 14 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: THEME.muted }}>{t('managerPortal.realizedRevenue')}</div>
            <div style={{ fontSize: 20, fontWeight: 900, color: THEME.green, marginTop: 4 }}>{formatCurrency(k.totalRevenue)}</div>
          </div>
          <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: 14 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: THEME.muted }}>{t('managerPortal.grossProfitPctLabel', { pct: k.grossMarginPct })}</div>
            <div style={{ fontSize: 20, fontWeight: 900, color: THEME.green, marginTop: 4 }}>{formatCurrency(k.grossProfit)}</div>
          </div>
          <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: 14 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: THEME.muted }}>{t('managerPortal.openAnomalyAlerts')}</div>
            <div style={{ fontSize: 20, fontWeight: 900, color: '#991b1b', marginTop: 4 }}>{k.openAnomaliesCount}</div>
          </div>
          <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: 14 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: THEME.muted }}>{t('managerPortal.pendingRecommendationsLabel')}</div>
            <div style={{ fontSize: 20, fontWeight: 900, color: THEME.green, marginTop: 4 }}>{k.pendingRecommendationsCount}</div>
          </div>
        </div>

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
  if (activeTab === 'fi-revenue-analytics' && revenue) {
    const s = revenue.summary || {};
    const periodLabels = {
      daily: t('managerPortal.periodDaily'),
      weekly: t('managerPortal.periodWeekly'),
      monthly: t('managerPortal.periodMonthly'),
    };
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ fontSize: 16, fontWeight: 800, color: THEME.green }}>{t('managerPortal.revAnalyticsHeader')}</h3>
          <div style={{ display: 'flex', gap: 6 }}>
            {['daily', 'weekly', 'monthly'].map((p) => (
              <button
                key={p}
                onClick={() => setRevPeriod(p)}
                style={{
                  padding: '6px 12px',
                  borderRadius: 8,
                  fontSize: 12,
                  fontWeight: 700,
                  backgroundColor: revPeriod === p ? THEME.green : THEME.card,
                  color: revPeriod === p ? THEME.cream : THEME.green,
                  border: `1px solid ${THEME.border}`,
                }}
              >
                {periodLabels[p]}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
          <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: 14 }}>
            <div style={{ fontSize: 11, color: THEME.muted, fontWeight: 700 }}>{t('managerPortal.totalPeriodRevenue')}</div>
            <div style={{ fontSize: 18, fontWeight: 900, color: THEME.green }}>{formatCurrency(s.totalRevenue)}</div>
          </div>
          <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: 14 }}>
            <div style={{ fontSize: 11, color: THEME.muted, fontWeight: 700 }}>{t('managerPortal.avgTicketSize')}</div>
            <div style={{ fontSize: 18, fontWeight: 900, color: THEME.green }}>{formatCurrency(s.avgTicketSize)}</div>
          </div>
          <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: 14 }}>
            <div style={{ fontSize: 11, color: THEME.muted, fontWeight: 700 }}>{t('managerPortal.totalOrders')}</div>
            <div style={{ fontSize: 18, fontWeight: 900, color: THEME.green }}>{s.totalOrders}</div>
          </div>
          <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: 14 }}>
            <div style={{ fontSize: 11, color: THEME.muted, fontWeight: 700 }}>{t('managerPortal.grossMargin')}</div>
            <div style={{ fontSize: 18, fontWeight: 900, color: THEME.green }}>{s.grossMarginPct}%</div>
          </div>
        </div>

        <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 16 }}>
          <h4 style={{ fontSize: 14, fontWeight: 800, color: THEME.green, marginBottom: 10 }}>{t('managerPortal.revenueByDish')}</h4>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: `2px solid ${THEME.border}`, textAlign: 'left', color: THEME.muted }}>
                <th style={{ padding: 8 }}>{t('managerPortal.colDish')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colCategory')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colUnitsSold')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colRevenue')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colProfit')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colMarginPct')}</th>
              </tr>
            </thead>
            <tbody>
              {(revenue.dishes || []).map((d) => (
                <tr key={d.id} style={{ borderBottom: `1px solid ${THEME.cream}` }}>
                  <td style={{ padding: 8, fontWeight: 700, color: THEME.green }}>{translateDishName(d.name)}</td>
                  <td style={{ padding: 8 }}>{translateCategory(d.category)}</td>
                  <td style={{ padding: 8 }}>{d.unitsSold}</td>
                  <td style={{ padding: 8, fontWeight: 700 }}>{formatCurrency(d.revenue)}</td>
                  <td style={{ padding: 8 }}>{formatCurrency(d.profit)}</td>
                  <td style={{ padding: 8 }}>{d.marginPct}%</td>
                </tr>
              ))}
            </tbody>
          </table>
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
  if (activeTab === 'fi-menu-profitability' && profitability) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div>
          <h3 style={{ fontSize: 16, fontWeight: 800, color: THEME.green }}>{t('managerPortal.profitabilityHeader')}</h3>
          <div style={{ fontSize: 12, color: THEME.muted }}>
            {profitability.summary?.profitType ? translateBackendText(profitability.summary.profitType) : ''}
          </div>
        </div>
        <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 16, overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: `2px solid ${THEME.border}`, textAlign: 'left', color: THEME.muted }}>
                <th style={{ padding: 8 }}>{t('managerPortal.colDish')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colPrice')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colUnitCogs')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colSold')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colTotalRevenue')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colGrossProfit')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colMarginPct')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colBcgClass')}</th>
              </tr>
            </thead>
            <tbody>
              {(profitability.items || []).map((item) => (
                <tr key={item.menuItemId} style={{ borderBottom: `1px solid ${THEME.cream}` }}>
                  <td style={{ padding: 8, fontWeight: 700, color: THEME.green }}>{translateDishName(item.name)}</td>
                  <td style={{ padding: 8 }}>{formatCurrency(item.unitPrice)}</td>
                  <td style={{ padding: 8 }}>{formatCurrency(item.unitCost)}</td>
                  <td style={{ padding: 8 }}>{item.unitsSold}</td>
                  <td style={{ padding: 8 }}>{formatCurrency(item.totalRevenue)}</td>
                  <td style={{ padding: 8, fontWeight: 800 }}>{formatCurrency(item.grossProfit)}</td>
                  <td style={{ padding: 8 }}>{item.profitMarginPct}%</td>
                  <td style={{ padding: 8 }}>
                    <span style={{ backgroundColor: THEME.gold, color: THEME.green, padding: '2px 8px', borderRadius: 9999, fontSize: 11, fontWeight: 800 }}>
                      {translateStatus(item.classification, 'matrixClass')}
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

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ fontSize: 16, fontWeight: 800, color: THEME.green }}>{t('managerPortal.anomalyHeader')}</h3>
          <button onClick={handleScan} style={{ backgroundColor: THEME.green, color: THEME.cream, padding: '8px 14px', borderRadius: 8, fontSize: 12, fontWeight: 800 }}>
            {t('managerPortal.runAnomalyScanBtn')}
          </button>
        </div>
        <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 16 }}>
          {(anomalies.items || []).map((a) => (
            <div key={a.id} style={{ padding: 12, borderBottom: `1px solid ${THEME.cream}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ backgroundColor: a.severity === 'CRITICAL' ? '#fee2e2' : THEME.gold, color: a.severity === 'CRITICAL' ? '#991b1b' : THEME.green, padding: '2px 8px', borderRadius: 9999, fontSize: 11, fontWeight: 800 }}>
                    {translateStatus(a.severity, 'anomalySeverity')} • {translateEnum('anomalyType', a.anomalyType)}
                  </span>
                  <span style={{ fontSize: 12, color: THEME.muted }}>{formatDateTime(a.detectedAt)}</span>
                </div>
                <div style={{ fontWeight: 700, color: THEME.green, marginTop: 4 }}>{translateBackendText(a.description)}</div>
                <div style={{ fontSize: 12, color: THEME.muted }}>
                  {t('managerPortal.detectedExpectedStatusLine', {
                    detected: a.detectedValue,
                    expected: a.expectedValue,
                    status: translateStatus(a.status, 'anomalyStatus'),
                  })}
                </div>
              </div>
              {a.status === 'OPEN' && (
                <div style={{ display: 'flex', gap: 6 }}>
                  <button onClick={() => handleStatus(a.id, 'RESOLVED')} style={{ backgroundColor: THEME.green, color: THEME.cream, padding: '5px 10px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}>
                    {t('managerPortal.resolveBtn')}
                  </button>
                  <button onClick={() => handleStatus(a.id, 'IGNORED')} style={{ backgroundColor: THEME.cream, border: `1px solid ${THEME.border}`, color: THEME.green, padding: '5px 10px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}>
                    {t('managerPortal.ignoreBtn')}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 07. Recommendation Engine
  if (activeTab === 'fi-recommendations' && recommendations) {
    const handleRec = async (id, status) => {
      try {
        await analyticsApi.updateRecommendationStatus(id, status);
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

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <h3 style={{ fontSize: 16, fontWeight: 800, color: THEME.green }}>{t('managerPortal.recHeader')}</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {(recommendations.items || []).map((r) => (
            <div key={r.id} style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ backgroundColor: THEME.gold, color: THEME.green, padding: '2px 8px', borderRadius: 9999, fontSize: 11, fontWeight: 800 }}>
                    {translateStatus(r.priority, 'recommendationPriority')} • {translateEnum('recommendationType', r.recommendationType)}
                  </span>
                  <span style={{ fontSize: 11, fontWeight: 700, color: THEME.muted }}>{translateStatus(r.status, 'recommendationStatus')}</span>
                </div>
                <div style={{ fontWeight: 800, color: THEME.green, fontSize: 14, marginTop: 4 }}>{translateBackendText(r.title)}</div>
                <div style={{ fontSize: 12, color: THEME.muted, marginTop: 2 }}>{translateBackendText(r.description)}</div>
              </div>
              {r.status === 'PENDING' && (
                <div style={{ display: 'flex', gap: 6 }}>
                  <button onClick={() => handleRec(r.id, 'ACCEPTED')} style={{ backgroundColor: THEME.green, color: THEME.cream, padding: '6px 12px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}>
                    {t('managerPortal.acceptBtn')}
                  </button>
                  <button onClick={() => handleRec(r.id, 'COMPLETED')} style={{ backgroundColor: THEME.gold, color: THEME.green, padding: '6px 12px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}>
                    {t('managerPortal.completeBtn')}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  return null;
};

import React from 'react';
import {
  MOCK_FINANCIAL_SUMMARY,
  MOCK_REVENUE_TRENDS,
  MOCK_MENU_ITEMS_PERFORMANCE,
  MOCK_LOSS_AND_ANOMALIES,
  MOCK_RECOMMENDATION_ENGINE_DATA,
  MOCK_INVENTORY_OPTIMIZATION_DATA
} from '../../../mock/adminFinancialData';
import { useLanguage } from '../../../context/LanguageContext';

export const FinancialIntelligenceDashboard = ({ onNavigate }) => {
  const {
    t,
    language,
    formatCurrency,
    formatNumber,
    translateDishName,
    translateStatus,
    translateEnum,
    translateBackendText,
  } = useLanguage();
  const summary = MOCK_FINANCIAL_SUMMARY;
  const recentTrends = MOCK_REVENUE_TRENDS.daily;
  const maxRevenue = Math.max(...recentTrends.map((d) => d.revenue), 1);

  const highDemandDishes = MOCK_MENU_ITEMS_PERFORMANCE.slice(0, 3);
  const lowProfitDishes = [...MOCK_MENU_ITEMS_PERFORMANCE].sort((a, b) => a.marginPct - b.marginPct).slice(0, 3);
  const recentAnomalies = MOCK_LOSS_AND_ANOMALIES.slice(0, 3);
  const urgentRecommendations = MOCK_RECOMMENDATION_ENGINE_DATA.filter(
    (r) => r.priority === 'Critical' || r.priority === 'High'
  ).slice(0, 3);

  const criticalInventoryCount = MOCK_INVENTORY_OPTIMIZATION_DATA.filter(
    (i) => i.riskLevel === 'High' || i.stockStatus === 'Critical Low'
  ).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Top Banner / Executive Summary Header */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '14px',
          padding: '20px 24px',
          border: '1px solid #e2e8f0',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px',
          boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '24px' }}>💼</span>
            <div>
              <h1 style={{ fontSize: '20px', fontWeight: 900, color: '#0f172a', letterSpacing: '-0.02em' }}>
                {t('fi.execSuiteTitle')}
              </h1>
              <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                {t('fi.execSuiteSub', { period: translateBackendText(summary.currentPeriod) })}
              </div>
            </div>
          </div>
        </div>

        {/* Quick Horizon Badges */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <div style={{ backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', padding: '6px 12px', borderRadius: '8px', fontSize: '12px' }}>
            <span style={{ color: '#065f46', fontWeight: 600 }}>{t('fi.grossMarginLabel')}</span>{' '}
            <strong style={{ color: '#047857' }}>{summary.grossProfitMargin}%</strong>
          </div>
          <div style={{ backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', padding: '6px 12px', borderRadius: '8px', fontSize: '12px' }}>
            <span style={{ color: '#1e40af', fontWeight: 600 }}>{t('fi.forecastedM1Label')}</span>{' '}
            <strong style={{ color: '#1d4ed8' }}>{formatCurrency(summary.forecastedRevenue)}</strong>
          </div>
        </div>
      </div>

      {/* 5 Core Financial Metric Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '16px' }}>
        {/* Total Revenue */}
        <div
          onClick={() => onNavigate('fi-revenue-analytics')}
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '12px',
            padding: '18px',
            border: '1px solid #e2e8f0',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
            cursor: 'pointer',
            transition: 'transform 0.15s ease, border-color 0.15s ease'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>{t('fi.totalRevenueCard')}</span>
            <span style={{ fontSize: '14px' }}>📈</span>
          </div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: '#0f172a', marginTop: '8px' }}>
            {formatCurrency(summary.totalRevenue)}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '8px', fontSize: '11px' }}>
            <span style={{ backgroundColor: '#dcfce7', color: '#166534', padding: '1px 6px', borderRadius: '4px', fontWeight: 700 }}>
              +{summary.revenueGrowthPct}%
            </span>
            <span style={{ color: '#64748b' }}>{t('fi.vsLastMonth')}</span>
          </div>
        </div>

        {/* Forecasted Revenue */}
        <div
          onClick={() => onNavigate('fi-revenue-forecasting')}
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '12px',
            padding: '18px',
            border: '1px solid #e2e8f0',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
            cursor: 'pointer'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>{t('fi.forecastedRevCard')}</span>
            <span style={{ fontSize: '14px' }}>🔮</span>
          </div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: '#0284c7', marginTop: '8px' }}>
            {formatCurrency(summary.forecastedRevenue)}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '8px', fontSize: '11px' }}>
            <span style={{ backgroundColor: '#e0f2fe', color: '#0369a1', padding: '1px 6px', borderRadius: '4px', fontWeight: 700 }}>
              +{summary.forecastedGrowthPct}%
            </span>
            <span style={{ color: '#64748b' }}>{t('fi.expectedExpansion')}</span>
          </div>
        </div>

        {/* Total Cost of Goods Sold */}
        <div
          onClick={() => onNavigate('fi-menu-profitability')}
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '12px',
            padding: '18px',
            border: '1px solid #e2e8f0',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
            cursor: 'pointer'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>{t('fi.foodCostCard')}</span>
            <span style={{ fontSize: '14px' }}>🥩</span>
          </div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: '#dc2626', marginTop: '8px' }}>
            {formatCurrency(summary.totalCostOfGoodsSold)}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '8px', fontSize: '11px' }}>
            <span style={{ backgroundColor: '#fee2e2', color: '#991b1b', padding: '1px 6px', borderRadius: '4px', fontWeight: 700 }}>
              {summary.cogsPercentage}%
            </span>
            <span style={{ color: '#64748b' }}>{t('fi.ofGrossRevenue')}</span>
          </div>
        </div>

        {/* Gross Profit */}
        <div
          onClick={() => onNavigate('fi-menu-profitability')}
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '12px',
            padding: '18px',
            border: '1px solid #e2e8f0',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
            cursor: 'pointer'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>{t('fi.grossProfitCard')}</span>
            <span style={{ fontSize: '14px' }}>💰</span>
          </div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: '#0f766e', marginTop: '8px' }}>
            {formatCurrency(summary.grossProfit)}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '8px', fontSize: '11px' }}>
            <span style={{ backgroundColor: '#ccfbf1', color: '#0f766e', padding: '1px 6px', borderRadius: '4px', fontWeight: 700 }}>
              {t('fi.marginPctInline', { pct: summary.grossProfitMargin })}
            </span>
            <span style={{ color: '#64748b' }}>{t('fi.healthyBaseline')}</span>
          </div>
        </div>

        {/* Inventory Risk Summary */}
        <div
          onClick={() => onNavigate('fi-inventory-opt')}
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '12px',
            padding: '18px',
            border: '1px solid #fed7aa',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
            cursor: 'pointer'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '11px', fontWeight: 700, color: '#9a3412', textTransform: 'uppercase' }}>{t('fi.inventoryRisksCard')}</span>
            <span style={{ fontSize: '14px' }}>⚠️</span>
          </div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: '#c2410c', marginTop: '8px' }}>
            {t('fi.criticalSkusCount', { count: criticalInventoryCount })}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '8px', fontSize: '11px' }}>
            <span style={{ backgroundColor: '#ffedd5', color: '#9a3412', padding: '1px 6px', borderRadius: '4px', fontWeight: 700 }}>
              {t('fi.actionRequiredTag')}
            </span>
            <span style={{ color: '#64748b' }}>{t('fi.belowSafetyStock')}</span>
          </div>
        </div>
      </div>

      {/* Main Revenue & Profit Trend Chart */}
      <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '20px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h3 style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a' }}>
                {t('fi.recent7DayChartTitle')}
              </h3>
              <button
                onClick={() => onNavigate('fi-revenue-analytics')}
                style={{ fontSize: '11px', color: '#0284c7', fontWeight: 700, textDecoration: 'underline' }}
              >
                {t('fi.deepDiveAnalyticsLink')}
              </button>
            </div>
            <p style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
              {t('fi.recent7DayChartSub')}
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', fontSize: '11px', fontWeight: 600 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <div style={{ width: '10px', height: '10px', borderRadius: '2px', backgroundColor: '#0284c7' }} />
              <span>{t('fi.legendGrossSales')}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <div style={{ width: '10px', height: '10px', borderRadius: '2px', backgroundColor: '#0f766e' }} />
              <span>{t('fi.legendGrossProfit')}</span>
            </div>
          </div>
        </div>

        {/* Visual Chart Bars */}
        <div style={{ backgroundColor: '#f8fafc', padding: '20px 16px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', height: '170px', gap: '12px' }}>
            {recentTrends.map((d, i) => {
              const revPct = Math.round((d.revenue / maxRevenue) * 100);
              const profitPct = Math.round((d.profit / maxRevenue) * 100);

              return (
                <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end', gap: '4px' }}>
                  <div style={{ fontSize: '10px', fontWeight: 800, color: '#0f172a' }}>
                    {language === 'vi'
                      ? `${formatNumber((d.revenue / 1000000).toFixed(1))}tr`
                      : `${(d.revenue / 1000000).toFixed(1)}M`}
                  </div>
                  <div style={{ width: '100%', maxWidth: '38px', display: 'flex', gap: '2px', height: '130px', alignItems: 'flex-end' }}>
                    <div style={{ flex: 1, height: `${revPct}%`, backgroundColor: '#0284c7', borderRadius: '3px 3px 0 0' }} />
                    <div style={{ flex: 1, height: `${profitPct}%`, backgroundColor: '#0f766e', borderRadius: '3px 3px 0 0' }} />
                  </div>
                  <div style={{ fontSize: '11px', fontWeight: 600, color: '#475569', marginTop: '4px' }}>
                    {translateBackendText(d.label)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 2-Column Section: High-Demand Items vs Low-Profit Items */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '16px' }}>
        {/* High-Demand Menu Items */}
        <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '18px', border: '1px solid #e2e8f0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '16px' }}>🔥</span>
              <h3 style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a' }}>
                {t('fi.highDemandDishesTitle')}
              </h3>
            </div>
            <button
              onClick={() => onNavigate('fi-menu-demand')}
              style={{ fontSize: '11px', color: '#0f766e', fontWeight: 700 }}
            >
              {t('fi.demandForecastLink')}
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {highDemandDishes.map((dish) => (
              <div
                key={dish.dishId}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 12px',
                  backgroundColor: '#f8fafc',
                  borderRadius: '8px',
                  border: '1px solid #f1f5f9'
                }}
              >
                <div>
                  <div style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a' }}>{translateDishName(dish.name)}</div>
                  <div style={{ fontSize: '11px', color: '#64748b' }}>
                    {t('fi.unitsSoldMarginLine', { units: dish.unitsSold, pct: dish.marginPct })}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '12px', fontWeight: 800, color: '#0f766e' }}>
                    {formatCurrency(dish.totalRevenue)}
                  </div>
                  <span style={{ fontSize: '10px', backgroundColor: '#ccfbf1', color: '#0f766e', padding: '1px 6px', borderRadius: '4px', fontWeight: 700 }}>
                    {translateStatus(dish.performanceCategory, 'matrixClass')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Low-Profit Menu Items */}
        <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '18px', border: '1px solid #e2e8f0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '16px' }}>📉</span>
              <h3 style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a' }}>
                {t('fi.lowProfitDishesTitle')}
              </h3>
            </div>
            <button
              onClick={() => onNavigate('fi-menu-profitability')}
              style={{ fontSize: '11px', color: '#dc2626', fontWeight: 700 }}
            >
              {t('fi.profitabilityMatrixLink')}
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {lowProfitDishes.map((dish) => (
              <div
                key={dish.dishId}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 12px',
                  backgroundColor: '#fef2f2',
                  borderRadius: '8px',
                  border: '1px solid #fee2e2'
                }}
              >
                <div>
                  <div style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a' }}>{translateDishName(dish.name)}</div>
                  <div style={{ fontSize: '11px', color: '#64748b' }}>
                    {t('fi.unitCostHighFoodCost', { cost: formatCurrency(dish.unitCost) })}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '12px', fontWeight: 800, color: '#dc2626' }}>
                    {t('fi.marginPctBadge', { pct: dish.marginPct })}
                  </div>
                  <span style={{ fontSize: '10px', backgroundColor: '#fee2e2', color: '#991b1b', padding: '1px 6px', borderRadius: '4px', fontWeight: 700 }}>
                    {translateStatus(dish.performanceCategory, 'matrixClass')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 2-Column Section: Recent Anomaly Alerts vs Urgent Recommendations */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '16px' }}>
        {/* Recent Anomaly Alerts */}
        <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '18px', border: '1px solid #e2e8f0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '16px' }}>🚨</span>
              <h3 style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a' }}>
                {t('fi.recentAnomalyAlertsTitle')}
              </h3>
            </div>
            <button
              onClick={() => onNavigate('fi-anomalies')}
              style={{ fontSize: '11px', color: '#dc2626', fontWeight: 700 }}
            >
              {t('fi.allAnomaliesLink', { count: MOCK_LOSS_AND_ANOMALIES.length })}
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {recentAnomalies.map((anom) => (
              <div
                key={anom.id}
                onClick={() => onNavigate('fi-anomalies')}
                style={{
                  padding: '10px 12px',
                  backgroundColor: anom.severity === 'Critical' ? '#fef2f2' : '#fffbeb',
                  borderRadius: '8px',
                  border: '1px solid',
                  borderColor: anom.severity === 'Critical' ? '#fecaca' : '#fde68a',
                  cursor: 'pointer'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span
                    style={{
                      backgroundColor: anom.severity === 'Critical' ? '#fee2e2' : '#fef3c7',
                      color: anom.severity === 'Critical' ? '#991b1b' : '#92400e',
                      padding: '1px 6px',
                      borderRadius: '4px',
                      fontSize: '10px',
                      fontWeight: 800
                    }}
                  >
                    {translateStatus(anom.severity, 'anomalySeverity')}
                  </span>
                  <span style={{ fontSize: '10px', color: '#64748b', fontFamily: 'var(--font-mono)' }}>
                    {anom.timestamp}
                  </span>
                </div>
                <div style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a', marginTop: '4px' }}>
                  {translateBackendText(anom.title)}
                </div>
                <div style={{ fontSize: '11px', color: '#475569', marginTop: '2px' }}>
                  {t('fi.variancePctLine', { item: translateBackendText(anom.affectedPeriodOrItem) })} <strong>{anom.variancePct}%</strong>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Pending AI Strategy Recommendations */}
        <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '18px', border: '1px solid #e2e8f0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '16px' }}>💡</span>
              <h3 style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a' }}>
                {t('fi.priorityRecsTitle')}
              </h3>
            </div>
            <button
              onClick={() => onNavigate('fi-recommendations')}
              style={{ fontSize: '11px', color: '#0f766e', fontWeight: 700 }}
            >
              {t('fi.actionCenterLink', { count: MOCK_RECOMMENDATION_ENGINE_DATA.length })}
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {urgentRecommendations.map((rec) => (
              <div
                key={rec.id}
                onClick={() => onNavigate('fi-recommendations')}
                style={{
                  padding: '10px 12px',
                  backgroundColor: '#f0fdf4',
                  borderRadius: '8px',
                  border: '1px solid #bbf7d0',
                  cursor: 'pointer'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ backgroundColor: '#dcfce7', color: '#15803d', padding: '1px 6px', borderRadius: '4px', fontSize: '10px', fontWeight: 800 }}>
                    {t('fi.prioritySuffixBadge', { priority: translateStatus(rec.priority, 'recommendationPriority').toUpperCase() })}
                  </span>
                  <span style={{ fontSize: '11px', fontWeight: 700, color: '#166534' }}>
                    {translateEnum('recommendationType', rec.category)}
                  </span>
                </div>
                <div style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a', marginTop: '4px' }}>
                  {translateBackendText(rec.title)}
                </div>
                <div style={{ fontSize: '11px', color: '#15803d', marginTop: '2px' }}>
                  {t('fi.impactLine', { impact: translateBackendText(rec.expectedImpact) })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Quick Navigation Cards Hub */}
      <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '20px', border: '1px solid #e2e8f0' }}>
        <h3 style={{ fontSize: '14px', fontWeight: 800, color: '#0f172a', marginBottom: '14px' }}>
          {t('fi.shortcutHubTitle')}
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
          <button
            onClick={() => onNavigate('fi-revenue-analytics')}
            style={{
              padding: '14px',
              borderRadius: '8px',
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              textAlign: 'left',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px'
            }}
          >
            <div style={{ fontSize: '13px', fontWeight: 800, color: '#0284c7' }}>📊 {t('fi.hubRevAnalytics')}</div>
            <div style={{ fontSize: '11px', color: '#64748b' }}>{t('fi.hubRevAnalyticsDesc')}</div>
          </button>

          <button
            onClick={() => onNavigate('fi-revenue-forecasting')}
            style={{
              padding: '14px',
              borderRadius: '8px',
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              textAlign: 'left',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px'
            }}
          >
            <div style={{ fontSize: '13px', fontWeight: 800, color: '#0f766e' }}>🔮 {t('fi.hubRevForecasting')}</div>
            <div style={{ fontSize: '11px', color: '#64748b' }}>{t('fi.hubRevForecastingDesc')}</div>
          </button>

          <button
            onClick={() => onNavigate('fi-menu-demand')}
            style={{
              padding: '14px',
              borderRadius: '8px',
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              textAlign: 'left',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px'
            }}
          >
            <div style={{ fontSize: '13px', fontWeight: 800, color: '#0284c7' }}>🍽️ {t('fi.hubMenuDemand')}</div>
            <div style={{ fontSize: '11px', color: '#64748b' }}>{t('fi.hubMenuDemandDesc')}</div>
          </button>

          <button
            onClick={() => onNavigate('fi-menu-profitability')}
            style={{
              padding: '14px',
              borderRadius: '8px',
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              textAlign: 'left',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px'
            }}
          >
            <div style={{ fontSize: '13px', fontWeight: 800, color: '#0f766e' }}>💰 {t('fi.hubMenuProfit')}</div>
            <div style={{ fontSize: '11px', color: '#64748b' }}>{t('fi.hubMenuProfitDesc')}</div>
          </button>

          <button
            onClick={() => onNavigate('fi-ingredient-demand')}
            style={{
              padding: '14px',
              borderRadius: '8px',
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              textAlign: 'left',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px'
            }}
          >
            <div style={{ fontSize: '13px', fontWeight: 800, color: '#d97706' }}>🥕 {t('fi.hubIngDemand')}</div>
            <div style={{ fontSize: '11px', color: '#64748b' }}>{t('fi.hubIngDemandDesc')}</div>
          </button>

          <button
            onClick={() => onNavigate('fi-inventory-opt')}
            style={{
              padding: '14px',
              borderRadius: '8px',
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              textAlign: 'left',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px'
            }}
          >
            <div style={{ fontSize: '13px', fontWeight: 800, color: '#c2410c' }}>📦 {t('fi.hubInvOpt')}</div>
            <div style={{ fontSize: '11px', color: '#64748b' }}>{t('fi.hubInvOptDesc')}</div>
          </button>

          <button
            onClick={() => onNavigate('fi-anomalies')}
            style={{
              padding: '14px',
              borderRadius: '8px',
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              textAlign: 'left',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px'
            }}
          >
            <div style={{ fontSize: '13px', fontWeight: 800, color: '#dc2626' }}>⚠️ {t('fi.hubAnomaly')}</div>
            <div style={{ fontSize: '11px', color: '#64748b' }}>{t('fi.hubAnomalyDesc')}</div>
          </button>

          <button
            onClick={() => onNavigate('fi-recommendations')}
            style={{
              padding: '14px',
              borderRadius: '8px',
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              textAlign: 'left',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px'
            }}
          >
            <div style={{ fontSize: '13px', fontWeight: 800, color: '#7c3aed' }}>💡 {t('fi.hubRecEngine')}</div>
            <div style={{ fontSize: '11px', color: '#64748b' }}>{t('fi.hubRecEngineDesc')}</div>
          </button>
        </div>
      </div>
    </div>
  );
};

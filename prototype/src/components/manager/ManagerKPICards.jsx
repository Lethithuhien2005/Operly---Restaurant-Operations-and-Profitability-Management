import React from 'react';
import { useMockStore } from '../../store/mockStore';
import { useLanguage } from '../../context/LanguageContext';
import { MOCK_MANAGER_METRICS } from '../../mock/data';

export const ManagerKPICards = () => {
  const { dailyGrossSales, dailyTablesServed, managerApprovals, teamRoster } = useMockStore();
  const { t, language, formatCurrency, formatNumber, translateBackendText } = useLanguage();
  const metrics = MOCK_MANAGER_METRICS;
  const currencyUnit = language === 'vi' ? '₫' : 'VND';

  const targetSales = metrics.salesTarget || 28000000;
  const salesProgressPct = Math.min(100, Math.round((dailyGrossSales / targetSales) * 100));
  const liveAvgTicket = dailyTablesServed > 0 ? Math.round(dailyGrossSales / dailyTablesServed) : metrics.avgTicket;

  const pendingApprovalsCount = managerApprovals.filter((a) => a.status === 'Pending').length;
  const onDutyStaffCount = teamRoster.filter((s) => s.status === 'On Duty').length;
  const totalStaffCount = teamRoster.length;

  return (
    <div style={{ marginBottom: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
        <div style={{ fontSize: '13px', fontWeight: 800, color: '#334155', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span>{t('managerPortal.kpiHeaderTitle')}</span>
          <span style={{ fontSize: '11px', fontWeight: 600, color: '#0f766e', backgroundColor: '#ccfbf1', padding: '2px 8px', borderRadius: '4px' }}>
            {t('managerPortal.liveSyncBadge')}
          </span>
        </div>
        <div style={{ fontSize: '11px', color: '#64748b' }}>
          {t('managerPortal.kpiSyncSub')}
        </div>
      </div>

      <div
        className="manager-metric-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gap: '14px'
        }}
      >
        {/* Card 1: Gross Sales */}
        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            padding: '16px',
            boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
            position: 'relative',
            overflow: 'hidden'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>
              {t('managerPortal.grossSalesToday')}
            </span>
            <span style={{ fontSize: '18px' }}>💰</span>
          </div>

          <div style={{ fontSize: '22px', fontWeight: 900, color: '#0f766e', marginTop: '6px' }}>
            {formatNumber(dailyGrossSales)} <span style={{ fontSize: '13px', fontWeight: 700 }}>{currencyUnit}</span>
          </div>

          {/* Progress to target */}
          <div style={{ marginTop: '10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: '#64748b', marginBottom: '3px' }}>
              <span>{t('managerPortal.targetLine', { amount: formatCurrency(targetSales) })}</span>
              <span style={{ fontWeight: 700, color: salesProgressPct >= 80 ? '#16a34a' : '#0284c7' }}>{salesProgressPct}%</span>
            </div>
            <div style={{ height: '6px', backgroundColor: '#e2e8f0', borderRadius: '3px', overflow: 'hidden' }}>
              <div
                style={{
                  height: '100%',
                  width: `${salesProgressPct}%`,
                  backgroundColor: salesProgressPct >= 80 ? '#16a34a' : '#0f766e',
                  borderRadius: '3px',
                  transition: 'width 0.4s ease'
                }}
              />
            </div>
          </div>

          <div style={{ fontSize: '10px', color: '#16a34a', marginTop: '8px', fontWeight: 600 }}>
            ▲ {t('managerPortal.vsLastSatTrend')}
          </div>
        </div>

        {/* Card 2: Tables Served & Turnover */}
        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            padding: '16px',
            boxShadow: '0 1px 3px rgba(0,0,0,0.04)'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>
              {t('managerPortal.tablesServedTurnover')}
            </span>
            <span style={{ fontSize: '18px' }}>🍽️</span>
          </div>

          <div style={{ fontSize: '22px', fontWeight: 900, color: '#0f172a', marginTop: '6px' }}>
            {dailyTablesServed} <span style={{ fontSize: '13px', fontWeight: 700, color: '#64748b' }}>{t('managerPortal.tablesUnit')}</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '8px' }}>
            <span style={{ backgroundColor: '#f1f5f9', padding: '2px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: 700, color: '#334155' }}>
              {translateBackendText(metrics.tableTurnoverRate)}
            </span>
            <span style={{ fontSize: '11px', color: '#64748b' }}>
              {t('managerPortal.coversLine', { count: metrics.totalCovers })}
            </span>
          </div>

          <div style={{ fontSize: '10px', color: '#64748b', marginTop: '8px' }}>
            {t('managerPortal.avgDiningDuration')} <strong>{t('managerPortal.avgDiningValue')}</strong> {t('managerPortal.avgDiningBenchmark')}
          </div>
        </div>

        {/* Card 3: Avg Ticket & Margins */}
        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            padding: '16px',
            boxShadow: '0 1px 3px rgba(0,0,0,0.04)'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>
              {t('managerPortal.avgSpendCostRatios')}
            </span>
            <span style={{ fontSize: '18px' }}>📊</span>
          </div>

          <div style={{ fontSize: '22px', fontWeight: 900, color: '#0f172a', marginTop: '6px' }}>
            {formatNumber(liveAvgTicket)} <span style={{ fontSize: '13px', fontWeight: 700, color: '#64748b' }}>{currencyUnit}</span>
          </div>

          <div style={{ display: 'flex', gap: '6px', marginTop: '8px' }}>
            <span style={{ fontSize: '10px', padding: '2px 6px', borderRadius: '4px', backgroundColor: '#ecfdf5', color: '#065f46', fontWeight: 700 }}>
              {t('managerPortal.foodCostPctLine', { pct: metrics.foodCostPct })}
            </span>
            <span style={{ fontSize: '10px', padding: '2px 6px', borderRadius: '4px', backgroundColor: '#eff6ff', color: '#1e40af', fontWeight: 700 }}>
              {t('managerPortal.laborCostPctLine', { pct: metrics.laborCostPct })}
            </span>
          </div>

          <div style={{ fontSize: '10px', color: '#16a34a', marginTop: '8px', fontWeight: 600 }}>
            ✓ {t('managerPortal.withinPrdBenchmark')}
          </div>
        </div>

        {/* Card 4: Kitchen Spoilage & Pending Actions */}
        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            padding: '16px',
            boxShadow: '0 1px 3px rgba(0,0,0,0.04)'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>
              {t('managerPortal.spoilageLossStaffing')}
            </span>
            <span style={{ fontSize: '18px' }}>⚠️</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginTop: '6px' }}>
            <div style={{ fontSize: '20px', fontWeight: 900, color: '#dc2626' }}>
              {formatNumber(metrics.wasteLoss)} <span style={{ fontSize: '12px', fontWeight: 700 }}>{currencyUnit}</span>
            </div>
            {pendingApprovalsCount > 0 && (
              <span
                style={{
                  backgroundColor: '#fee2e2',
                  color: '#991b1b',
                  fontSize: '11px',
                  fontWeight: 800,
                  padding: '2px 8px',
                  borderRadius: '12px',
                  border: '1px solid #fca5a5'
                }}
              >
                {t('managerPortal.pendingCountBadge', { count: pendingApprovalsCount })}
              </span>
            )}
          </div>

          <div style={{ fontSize: '11px', color: '#475569', marginTop: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span>{t('managerPortal.activeCoverageLabel')}</span>
            <strong style={{ color: '#0f766e' }}>{onDutyStaffCount} / {totalStaffCount}</strong> {t('managerPortal.onDutyUnit')}
          </div>

          <div style={{ fontSize: '10px', color: '#64748b', marginTop: '8px' }}>
            {t('managerPortal.fr013AuditFooter')}
          </div>
        </div>
      </div>
    </div>
  );
};

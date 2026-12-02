import React, { useState } from 'react';
import { MOCK_REVENUE_FORECAST_DATA } from '../../../mock/adminFinancialData';
import { useLanguage } from '../../../context/LanguageContext';

export const RevenueForecastingView = () => {
  const { t, language, formatCurrency, formatNumber, translateBackendText } = useLanguage();
  const [forecastHorizon, setForecastHorizon] = useState('daily'); // 'daily' | 'weekly' | 'monthly'
  const [selectedDataPoint, setSelectedDataPoint] = useState(null);

  const forecastData = MOCK_REVENUE_FORECAST_DATA[forecastHorizon] || MOCK_REVENUE_FORECAST_DATA.daily;

  const maxVal = Math.max(
    ...forecastData.map((d) => Math.max(d.forecast || 0, d.historical || 0, d.upperBound || 0)),
    1
  );

  const formatOrDash = (val) => {
    if (!val && val !== 0) return '—';
    return formatCurrency(val);
  };

  const activePoint = selectedDataPoint || forecastData[forecastData.length - 1];

  const totalForecastedRevenue = forecastData.reduce((acc, curr) => acc + (curr.forecast || curr.historical || 0), 0);

  const horizonLabelMap = {
    daily: t('revenue.granularity.daily').toUpperCase(),
    weekly: t('revenue.granularity.weekly').toUpperCase(),
    monthly: t('revenue.granularity.monthly').toUpperCase(),
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Top Header & Forecast Horizon Selector */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <h2 style={{ fontSize: '18px', fontWeight: 800, color: '#0f172a' }}>
              {t('fi.revForecastTitle')}
            </h2>
            <span style={{ backgroundColor: '#ccfbf1', color: '#0f766e', fontSize: '11px', fontWeight: 800, padding: '2px 8px', borderRadius: '4px' }}>
              {t('fi.ensembleMlBadge')}
            </span>
          </div>
          <p style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
            {t('fi.revForecastSub')}
          </p>
        </div>

        {/* Horizon Toggle */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div style={{ display: 'flex', backgroundColor: '#e2e8f0', borderRadius: '8px', padding: '2px' }}>
            <button
              onClick={() => {
                setForecastHorizon('daily');
                setSelectedDataPoint(null);
              }}
              style={{
                padding: '6px 14px',
                borderRadius: '6px',
                fontSize: '11px',
                fontWeight: 700,
                backgroundColor: forecastHorizon === 'daily' ? '#0f766e' : 'transparent',
                color: forecastHorizon === 'daily' ? '#ffffff' : '#475569'
              }}
            >
              {t('fi.horizon7Day')}
            </button>
            <button
              onClick={() => {
                setForecastHorizon('weekly');
                setSelectedDataPoint(null);
              }}
              style={{
                padding: '6px 14px',
                borderRadius: '6px',
                fontSize: '11px',
                fontWeight: 700,
                backgroundColor: forecastHorizon === 'weekly' ? '#0f766e' : 'transparent',
                color: forecastHorizon === 'weekly' ? '#ffffff' : '#475569'
              }}
            >
              {t('fi.horizon4Week')}
            </button>
            <button
              onClick={() => {
                setForecastHorizon('monthly');
                setSelectedDataPoint(null);
              }}
              style={{
                padding: '6px 14px',
                borderRadius: '6px',
                fontSize: '11px',
                fontWeight: 700,
                backgroundColor: forecastHorizon === 'monthly' ? '#0f766e' : 'transparent',
                color: forecastHorizon === 'monthly' ? '#ffffff' : '#475569'
              }}
            >
              {t('fi.horizonQ4')}
            </button>
          </div>
        </div>
      </div>

      {/* Forecast Accuracy & Metric Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
        <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '16px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
            {t('fi.forecastAggregateCard')}
          </div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: '#0f766e', marginTop: '6px' }}>
            {formatOrDash(totalForecastedRevenue)}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '8px', fontSize: '11px' }}>
            <span style={{ backgroundColor: '#dcfce7', color: '#166534', padding: '2px 6px', borderRadius: '4px', fontWeight: 700 }}>
              {t('fi.growthBadge635')}
            </span>
            <span style={{ color: '#64748b' }}>{t('fi.projectedRunRateExp')}</span>
          </div>
        </div>

        <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '16px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
            {t('fi.modelPrecisionCard')}
          </div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: '#0f172a', marginTop: '6px' }}>
            {MOCK_REVENUE_FORECAST_DATA.modelAccuracyMape}%
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '8px', fontSize: '11px' }}>
            <span style={{ backgroundColor: '#e0f2fe', color: '#0369a1', padding: '2px 6px', borderRadius: '4px', fontWeight: 700 }}>
              {t('fi.highAccuracyBadge')}
            </span>
            <span style={{ color: '#64748b' }}>{t('fi.mapeBenchmarkSub')}</span>
          </div>
        </div>

        <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '16px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
            {t('fi.statCiCard')}
          </div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: '#0f172a', marginTop: '6px' }}>
            {MOCK_REVENUE_FORECAST_DATA.confidenceInterval}% CI
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '8px', fontSize: '11px' }}>
            <span style={{ backgroundColor: '#f1f5f9', color: '#475569', padding: '2px 6px', borderRadius: '4px', fontWeight: 700 }}>
              {t('fi.prophetArimaTag')}
            </span>
            <span style={{ color: '#64748b' }}>{t('fi.twoSidedBandsSub')}</span>
          </div>
        </div>

        <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '16px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
            {t('fi.peakWindowCard')}
          </div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: '#0284c7', marginTop: '6px' }}>
            {forecastHorizon === 'daily'
              ? t('fi.peakWindowDaily')
              : forecastHorizon === 'weekly'
              ? t('fi.peakWindowWeekly')
              : t('fi.peakWindowMonthly')}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '8px', fontSize: '11px' }}>
            <span style={{ backgroundColor: '#dcfce7', color: '#166534', padding: '2px 6px', borderRadius: '4px', fontWeight: 700 }}>
              {t('fi.actionReadyTag')}
            </span>
            <span style={{ color: '#64748b' }}>{t('fi.staffingBuffersSub')}</span>
          </div>
        </div>
      </div>

      {/* Main Forecast Chart with Confidence Bands & Historical Comparison */}
      <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '20px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
          <div>
            <div style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a' }}>
              {t('fi.histVsForecastTitle', { horizon: horizonLabelMap[forecastHorizon] || forecastHorizon.toUpperCase() })}
            </div>
            <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
              {t('fi.histVsForecastSub')}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', fontSize: '11px', fontWeight: 600 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <div style={{ width: '12px', height: '12px', borderRadius: '2px', backgroundColor: '#64748b' }} />
              <span style={{ color: '#334155' }}>{t('fi.legendHistoricalActuals')}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <div style={{ width: '12px', height: '12px', borderRadius: '2px', backgroundColor: '#0f766e' }} />
              <span style={{ color: '#334155' }}>{t('fi.legendPredictedRevenue')}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <div style={{ width: '12px', height: '2px', backgroundColor: '#cbd5e1', borderTop: '2px dashed #94a3b8' }} />
              <span style={{ color: '#334155' }}>{t('fi.legendCiEnvelope')}</span>
            </div>
          </div>
        </div>

        {/* Visual Forecast Bars */}
        <div style={{ backgroundColor: '#f8fafc', padding: '24px 16px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', height: '220px', gap: '14px' }}>
            {forecastData.map((pt, idx) => {
              const isHistorical = pt.historical !== null && pt.historical !== undefined;
              const mainVal = isHistorical ? pt.historical : pt.forecast;
              const heightPct = Math.round((mainVal / maxVal) * 100);
              const isSelected = activePoint.period === pt.period;
              const mUnit = language === 'vi' ? 'tr' : 'M';

              return (
                <div
                  key={idx}
                  onClick={() => setSelectedDataPoint(pt)}
                  style={{
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    height: '100%',
                    justifyContent: 'flex-end',
                    gap: '6px',
                    cursor: 'pointer'
                  }}
                >
                  <div style={{ fontSize: '11px', fontWeight: 800, color: isHistorical ? '#475569' : '#0f766e' }}>
                    {formatNumber((mainVal / 1000000).toFixed(1))}{mUnit}
                  </div>

                  {pt.lowerBound && (
                    <div style={{ fontSize: '9px', color: '#94a3b8' }}>
                      [{formatNumber((pt.lowerBound / 1000000).toFixed(1))}{mUnit} - {formatNumber((pt.upperBound / 1000000).toFixed(1))}{mUnit}]
                    </div>
                  )}

                  {/* Forecast Bar */}
                  <div
                    style={{
                      width: '100%',
                      maxWidth: '48px',
                      height: `${heightPct}%`,
                      backgroundColor: isHistorical
                        ? '#64748b'
                        : isSelected
                        ? '#0f766e'
                        : pt.isWeekend
                        ? '#14b8a6'
                        : '#2dd4bf',
                      borderRadius: '6px 6px 0 0',
                      position: 'relative',
                      boxShadow: isSelected
                        ? '0 0 0 3px #ccfbf1, 0 4px 12px rgba(15,118,110,0.3)'
                        : 'none',
                      transition: 'all 0.2s ease',
                      border: !isHistorical ? '1px dashed #0d9488' : 'none'
                    }}
                  >
                    {/* Upper Band Cap Marker */}
                    {pt.upperBound && (
                      <div
                        style={{
                          position: 'absolute',
                          top: '-6px',
                          left: '0',
                          right: '0',
                          height: '2px',
                          backgroundColor: '#0f766e'
                        }}
                        title={t('fi.upperBoundTooltip', { val: formatOrDash(pt.upperBound) })}
                      />
                    )}
                  </div>

                  <div style={{ fontSize: '11px', fontWeight: isSelected ? 800 : 600, color: isSelected ? '#0f766e' : '#0f172a', textAlign: 'center' }}>
                    {translateBackendText(pt.period)}
                  </div>
                  <div style={{ fontSize: '10px', color: isHistorical ? '#64748b' : '#0f766e', fontWeight: 600 }}>
                    {isHistorical ? t('fi.tagHistorical') : t('fi.tagForecast')}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Interactive Selected Data Point Focus Details */}
          {activePoint && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', borderTop: '1px solid #e2e8f0', paddingTop: '14px', marginTop: '16px', fontSize: '12px' }}>
              <div style={{ color: '#475569' }}>
                {t('fi.focusedIntervalLine')} <strong style={{ color: '#0f172a' }}>{translateBackendText(activePoint.period)}</strong> • {t('fi.revenueValueLabel')}{' '}
                <strong style={{ color: '#0f766e' }}>
                  {formatOrDash(activePoint.forecast || activePoint.historical)}
                </strong>
                {activePoint.lowerBound && (
                  <span>
                    {' '}• {t('fi.ciBandLabel')} <strong>{formatOrDash(activePoint.lowerBound)}</strong> {t('fi.toPreposition')} <strong>{formatOrDash(activePoint.upperBound)}</strong>
                  </span>
                )}
              </div>
              <div style={{ fontWeight: 700, color: '#0f766e' }}>
                {activePoint.historical ? t('fi.statusActualLedger') : t('fi.statusSimulatedAi')}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Forecast Data Breakdown Table */}
      <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0' }}>
          <h3 style={{ fontSize: '14px', fontWeight: 800, color: '#0f172a' }}>
            {t('fi.detailedTimetableTitle')}
          </h3>
          <p style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
            {t('fi.detailedTimetableSub')}
          </p>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
            <thead style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: 700 }}>
              <tr>
                <th style={{ padding: '12px 16px' }}>{t('common.period')}</th>
                <th style={{ padding: '12px 16px', textAlign: 'center' }}>{t('fi.colDataType')}</th>
                <th style={{ padding: '12px 16px', textAlign: 'right' }}>{t('fi.colHistoricalRev')}</th>
                <th style={{ padding: '12px 16px', textAlign: 'right' }}>{t('fi.colForecastedRev')}</th>
                <th style={{ padding: '12px 16px', textAlign: 'right' }}>{t('fi.colCiLower95')}</th>
                <th style={{ padding: '12px 16px', textAlign: 'right' }}>{t('fi.colCiUpper95')}</th>
                <th style={{ padding: '12px 16px', textAlign: 'center' }}>{t('fi.colCiWidth')}</th>
              </tr>
            </thead>
            <tbody>
              {forecastData.map((row, i) => {
                const isHist = row.historical !== null && row.historical !== undefined;
                const bandWidth = row.upperBound && row.lowerBound ? row.upperBound - row.lowerBound : null;

                return (
                  <tr key={i} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '12px 16px', fontWeight: 700, color: '#0f172a' }}>{translateBackendText(row.period)}</td>
                    <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                      <span
                        style={{
                          backgroundColor: isHist ? '#f1f5f9' : '#ccfbf1',
                          color: isHist ? '#475569' : '#0f766e',
                          padding: '2px 8px',
                          borderRadius: '4px',
                          fontSize: '11px',
                          fontWeight: 700
                        }}
                      >
                        {isHist ? t('fi.tagHistorical') : t('fi.tagPredicted')}
                      </span>
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'right', fontFamily: 'var(--font-mono)', color: isHist ? '#0f172a' : '#94a3b8' }}>
                      {formatOrDash(row.historical)}
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700, color: !isHist ? '#0f766e' : '#94a3b8' }}>
                      {formatOrDash(row.forecast)}
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'right', fontFamily: 'var(--font-mono)', color: '#64748b' }}>
                      {formatOrDash(row.lowerBound)}
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'right', fontFamily: 'var(--font-mono)', color: '#64748b' }}>
                      {formatOrDash(row.upperBound)}
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'center', fontFamily: 'var(--font-mono)', color: '#0f766e', fontWeight: 600 }}>
                      {bandWidth ? `± ${((bandWidth / (2 * row.forecast)) * 100).toFixed(1)}%` : '—'}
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
};

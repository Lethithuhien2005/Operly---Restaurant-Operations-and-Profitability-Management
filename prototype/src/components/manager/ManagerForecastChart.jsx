import React, { useState } from 'react';
import { MOCK_AI_FORECAST } from '../../mock/data';
import { useLanguage } from '../../context/LanguageContext';

const DAY_KEYS = {
  Mon: 'managerPortal.dayMon',
  Tue: 'managerPortal.dayTue',
  Wed: 'managerPortal.dayWed',
  Thu: 'managerPortal.dayThu',
  Fri: 'managerPortal.dayFri',
  Sat: 'managerPortal.daySat',
  Sun: 'managerPortal.daySun',
};

export const ManagerForecastChart = () => {
  const forecast = MOCK_AI_FORECAST;
  const { t, language, formatNumber, translateBackendText, translateEnum } = useLanguage();
  const [selectedDay, setSelectedDay] = useState('Sat');

  const activePoint = forecast.dataPoints.find((p) => p.day === selectedDay) || forecast.dataPoints[5];
  const getDayLabel = (day) => (DAY_KEYS[day] ? t(DAY_KEYS[day]) : day);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Forecast Chart Panel */}
      <div style={{ border: '1px solid #e2e8f0', borderRadius: '12px', padding: '20px', backgroundColor: '#ffffff', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h3 style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a' }}>
                {t('managerPortal.forecast7DayHeader', { model: translateBackendText(forecast.modelType) })}
              </h3>
              <span style={{ backgroundColor: '#ccfbf1', color: '#0f766e', fontSize: '11px', fontWeight: 800, padding: '2px 8px', borderRadius: '4px' }}>
                SCR-MGR-01
              </span>
            </div>
            <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
              {t('managerPortal.forecast7DaySub')}
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <div style={{ backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', color: '#065f46', padding: '4px 10px', borderRadius: '6px', fontSize: '11px', fontWeight: 700 }}>
              {t('managerPortal.modelMapeBadge', { mape: formatNumber(forecast.modelMape) })}
            </div>
            <div style={{ backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', color: '#1e40af', padding: '4px 10px', borderRadius: '6px', fontSize: '11px', fontWeight: 700 }}>
              {t('managerPortal.confidenceBadge', { ci: forecast.confidenceLevel })}
            </div>
          </div>
        </div>

        {/* Graphical Trend Bar / Curve Visualization with Explicit CI Bounds */}
        <div style={{ padding: '24px 16px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', height: '190px', padding: '0 16px' }}>
            {forecast.dataPoints.map((pt) => {
              const heightPct = (pt.revenueM / 40) * 100;
              const isSelected = pt.day === selectedDay;
              const isPeak = pt.day === 'Sat';

              return (
                <div
                  key={pt.day}
                  onClick={() => setSelectedDay(pt.day)}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '6px',
                    flex: 1,
                    cursor: 'pointer'
                  }}
                >
                  <div style={{ fontSize: '11px', fontWeight: 800, color: isPeak ? '#0f766e' : '#475569' }}>
                    {language === 'vi' ? `${formatNumber(pt.revenueM)}tr` : `${pt.revenueM}M`}
                  </div>
                  <div style={{ fontSize: '9px', color: '#94a3b8' }}>
                    [{formatNumber(pt.lowerM)} - {formatNumber(pt.upperM)}]
                  </div>

                  {/* Bar with Confidence Interval Envelope */}
                  <div
                    style={{
                      width: '42px',
                      height: `${heightPct}%`,
                      backgroundColor: isSelected ? '#0f766e' : isPeak ? '#14b8a6' : '#38bdf8',
                      borderRadius: '6px 6px 0 0',
                      position: 'relative',
                      boxShadow: isSelected ? '0 0 0 3px #ccfbf1, 0 4px 10px rgba(15, 118, 110, 0.4)' : isPeak ? '0 4px 6px rgba(20, 184, 166, 0.3)' : 'none',
                      transition: 'all 0.2s ease'
                    }}
                  >
                    {/* Upper Confidence Band Indicator */}
                    <div
                      style={{
                        position: 'absolute',
                        top: '-5px',
                        left: '0',
                        right: '0',
                        height: '2px',
                        backgroundColor: '#64748b'
                      }}
                      title={t('managerPortal.upperBoundTitle', { val: formatNumber(pt.upperM) })}
                    />
                  </div>

                  <div style={{ fontSize: '12px', fontWeight: isSelected ? 800 : 700, color: isSelected ? '#0f766e' : '#0f172a', marginTop: '4px' }}>
                    {getDayLabel(pt.day)} {isSelected && '•'}
                  </div>
                  <div style={{ fontSize: '10px', color: '#64748b' }}>
                    {t('managerPortal.coversUnit', { count: pt.covers })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Interactive Day Focus Summary */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', borderTop: '1px solid #e2e8f0', paddingTop: '12px', marginTop: '16px', fontSize: '12px' }}>
            <div style={{ color: '#475569' }}>
              {t('managerPortal.selectedDaySummary', {
                day: getDayLabel(activePoint.day),
                rev: formatNumber(activePoint.revenueM),
                lower: formatNumber(activePoint.lowerM),
                upper: formatNumber(activePoint.upperM),
                covers: activePoint.covers,
              })}
            </div>
            <div style={{ fontWeight: 700, color: '#0f766e' }}>
              ★ {t('managerPortal.weekendPeakHighlight')}
            </div>
          </div>
        </div>
      </div>

      {/* AI Recommendations */}
      <div>
        <div style={{ fontSize: '13px', fontWeight: 800, color: '#334155', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span>{t('managerPortal.autoOpsRecsHeader')}</span>
          <span style={{ fontSize: '10px', backgroundColor: '#f1f5f9', color: '#475569', padding: '2px 6px', borderRadius: '4px' }}>
            {t('managerPortal.next48HoursBadge')}
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '14px' }}>
          {forecast.recommendations.map((rec) => (
            <div
              key={rec.id}
              style={{
                border: '1px solid #bbf7d0',
                backgroundColor: '#f0fdf4',
                borderRadius: '10px',
                padding: '16px',
                display: 'flex',
                gap: '14px',
                boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
              }}
            >
              <span style={{ fontSize: '28px' }}>
                {rec.type === 'Staffing' ? '👥' : '📦'}
              </span>
              <div>
                <div style={{ fontSize: '14px', fontWeight: 800, color: '#166534', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span>{translateBackendText(rec.title)}</span>
                  <span style={{ fontSize: '10px', backgroundColor: '#dcfce7', color: '#15803d', padding: '1px 6px', borderRadius: '4px' }}>
                    {translateEnum('recommendationType', rec.type)}
                  </span>
                </div>
                <div style={{ fontSize: '12px', color: '#14532d', marginTop: '6px', lineHeight: 1.5 }}>
                  {translateBackendText(rec.text)}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

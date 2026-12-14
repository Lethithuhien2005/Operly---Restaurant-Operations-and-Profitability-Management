import React from 'react';
import { useLanguage } from '../../context/LanguageContext';

export const buildWeekdayRevenueComparison = (revenueTimeline = [], forecastSeries = []) => {
  const actualSums = [0, 0, 0, 0, 0, 0, 0];
  const actualCounts = [0, 0, 0, 0, 0, 0, 0];
  (revenueTimeline || []).forEach((item) => {
    const match = String(item?.label || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return;
    const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    const weekdayIdx = (dt.getUTCDay() + 6) % 7; // 0 = Mon .. 6 = Sun
    actualSums[weekdayIdx] += Number(item.revenue || 0);
    actualCounts[weekdayIdx] += 1;
  });

  const actualPoints = actualSums.map((sum, idx) =>
    actualCounts[idx] > 0 ? Math.round(sum / actualCounts[idx]) : 0,
  );

  const forecastPoints = [0, 0, 0, 0, 0, 0, 0];
  (forecastSeries || []).forEach((row) => {
    const match = String(row?.date || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return;
    const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    const weekdayIdx = (dt.getUTCDay() + 6) % 7;
    forecastPoints[weekdayIdx] = Number(row.predictedValue || 0);
  });

  return { actualPoints, forecastPoints };
};

export const RevenuePerformanceLineChart = ({ actualPoints = [], forecastPoints = [] }) => {
  const { t, formatCurrency } = useLanguage();

  const days = [
    t('managerPortal.dayMon'),
    t('managerPortal.dayTue'),
    t('managerPortal.dayWed'),
    t('managerPortal.dayThu'),
    t('managerPortal.dayFri'),
    t('managerPortal.daySat'),
    t('managerPortal.daySun'),
  ];

  const safeActual = days.map((_, idx) => Number(actualPoints[idx] || 0));
  const safeForecast = days.map((_, idx) => Number(forecastPoints[idx] || 0));
  const maxVal = Math.max(1, ...safeActual, ...safeForecast);

  const width = 760;
  const height = 250;
  const padLeft = 64;
  const padRight = 24;
  const padTop = 20;
  const padBottom = 38;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const getX = (idx) => padLeft + (idx * plotW) / Math.max(1, days.length - 1);
  const getY = (val) => padTop + plotH - (Math.max(0, val) / maxVal) * plotH;

  const actualCoords = safeActual.map((v, idx) => `${getX(idx)},${getY(v)}`).join(' ');
  const forecastCoords = safeForecast.map((v, idx) => `${getX(idx)},${getY(v)}`).join(' ');
  const areaCoords = `${getX(0)},${padTop + plotH} ${actualCoords} ${getX(days.length - 1)},${padTop + plotH}`;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
    ratio,
    y: padTop + plotH * (1 - ratio),
    val: Math.round(maxVal * ratio),
  }));

  const formatCompactAxis = (val) => {
    if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
    if (val >= 1_000) return `${Math.round(val / 1_000)}k`;
    return String(val);
  };

  return (
    <div style={{ backgroundColor: '#ffffff', border: '1px solid #dfd6be', borderRadius: 12, padding: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
        <div>
          <h3 style={{ fontSize: 15, fontWeight: 800, color: '#263d1c', margin: 0 }}>
            {t('managerPortal.overviewChartTitle')}
          </h3>
          <p style={{ fontSize: 12, color: '#5a6b52', margin: '3px 0 0 0' }}>
            {t('managerPortal.overviewChartSub')}
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: 12, fontWeight: 700 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#0f766e' }}>
            <span style={{ width: 18, height: 3, backgroundColor: '#0f766e', borderRadius: 2, display: 'inline-block' }} />
            {t('managerPortal.legendActualRevenue')}
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#ea580c' }}>
            <span style={{ width: 18, height: 0, borderTop: '2.5px dashed #ea580c', display: 'inline-block' }} />
            {t('managerPortal.legendAiForecast')}
          </span>
        </div>
      </div>

      <div style={{ width: '100%', overflowX: 'auto' }}>
        <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', minWidth: 520, height: 'auto', display: 'block' }}>
          <defs>
            <linearGradient id="operlyActualAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0f766e" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#0f766e" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {yTicks.map((tick) => (
            <g key={tick.ratio}>
              <line
                x1={padLeft}
                y1={tick.y}
                x2={width - padRight}
                y2={tick.y}
                stroke="#e2e8f0"
                strokeDasharray="3 3"
              />
              <text
                x={padLeft - 8}
                y={tick.y + 4}
                textAnchor="end"
                fontSize="10"
                fontWeight="600"
                fill="#64748b"
              >
                {formatCompactAxis(tick.val)}
              </text>
            </g>
          ))}

          <polygon points={areaCoords} fill="url(#operlyActualAreaGrad)" />

          <polyline
            fill="none"
            stroke="#0f766e"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={actualCoords}
          />

          <polyline
            fill="none"
            stroke="#f97316"
            strokeWidth="2.5"
            strokeDasharray="7 5"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={forecastCoords}
          />

          {days.map((dayLabel, idx) => {
            const cx = getX(idx);
            const cyActual = getY(safeActual[idx]);
            const cyForecast = getY(safeForecast[idx]);
            return (
              <g key={dayLabel}>
                <circle cx={cx} cy={cyActual} r="4.5" fill="#0f766e" stroke="#ffffff" strokeWidth="1.5">
                  <title>{`${dayLabel} — ${t('managerPortal.legendActualRevenue')}: ${formatCurrency(safeActual[idx])}`}</title>
                </circle>
                <circle cx={cx} cy={cyForecast} r="4" fill="#f97316" stroke="#ffffff" strokeWidth="1.5">
                  <title>{`${dayLabel} — ${t('managerPortal.legendAiForecast')}: ${formatCurrency(safeForecast[idx])}`}</title>
                </circle>
                <text
                  x={cx}
                  y={height - 12}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill="#334155"
                >
                  {dayLabel}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

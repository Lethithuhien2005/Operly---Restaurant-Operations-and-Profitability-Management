import React, { useState, useMemo } from 'react';
import { MOCK_MENU_DEMAND_FORECAST } from '../../../mock/adminFinancialData';
import { useLanguage } from '../../../context/LanguageContext';

export const MenuDemandForecastingView = () => {
  const {
    t,
    formatNumber,
    translateCategory,
    translateDishName,
    translateStatus,
    translateBackendText,
  } = useLanguage();
  const [forecastHorizon, setForecastHorizon] = useState('7days'); // '7days' | '30days'
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [demandLevelFilter, setDemandLevelFilter] = useState('All'); // 'All' | 'High Demand' | 'Moderate Demand' | 'Low Demand'
  const [activeDish, setActiveDish] = useState(null);

  const categories = ['All', 'Hotpot', 'BBQ / Grill', 'Appetizers', 'Drinks'];

  const filteredDishes = useMemo(() => {
    return MOCK_MENU_DEMAND_FORECAST.filter((dish) => {
      const matchCat = selectedCategory === 'All' || dish.category === selectedCategory;
      const matchDemand = demandLevelFilter === 'All' || dish.demandLevel === demandLevelFilter;
      return matchCat && matchDemand;
    });
  }, [selectedCategory, demandLevelFilter]);

  const maxVolume = useMemo(() => {
    return Math.max(
      ...MOCK_MENU_DEMAND_FORECAST.map((d) =>
        forecastHorizon === '7days' ? d.next7DaysForecast : d.next30DaysForecast
      ),
      1
    );
  }, [forecastHorizon]);

  const totalPredictedVolume = useMemo(() => {
    return filteredDishes.reduce(
      (sum, d) => sum + (forecastHorizon === '7days' ? d.next7DaysForecast : d.next30DaysForecast),
      0
    );
  }, [filteredDishes, forecastHorizon]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Top Header & Filters */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <h2 style={{ fontSize: '18px', fontWeight: 800, color: '#0f172a' }}>
              {t('fi.menuDemandTitle')}
            </h2>
            <span style={{ backgroundColor: '#ccfbf1', color: '#0f766e', fontSize: '11px', fontWeight: 800, padding: '2px 8px', borderRadius: '4px' }}>
              {t('fi.dishLevelAiBadge')}
            </span>
          </div>
          <p style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
            {t('fi.menuDemandSub')}
          </p>
        </div>

        {/* Forecast Period Switcher */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div style={{ display: 'flex', backgroundColor: '#e2e8f0', borderRadius: '8px', padding: '2px' }}>
            <button
              onClick={() => setForecastHorizon('7days')}
              style={{
                padding: '6px 14px',
                borderRadius: '6px',
                fontSize: '11px',
                fontWeight: 700,
                backgroundColor: forecastHorizon === '7days' ? '#0f766e' : 'transparent',
                color: forecastHorizon === '7days' ? '#ffffff' : '#475569'
              }}
            >
              {t('fi.next7DaysPrepBtn')}
            </button>
            <button
              onClick={() => setForecastHorizon('30days')}
              style={{
                padding: '6px 14px',
                borderRadius: '6px',
                fontSize: '11px',
                fontWeight: 700,
                backgroundColor: forecastHorizon === '30days' ? '#0f766e' : 'transparent',
                color: forecastHorizon === '30days' ? '#ffffff' : '#475569'
              }}
            >
              {t('fi.next30DaysHorizonBtn')}
            </button>
          </div>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
        <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '16px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
            {t('fi.totalPredServingsCard')}
          </div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: '#0f172a', marginTop: '6px' }}>
            {t('fi.portionsCount', { count: formatNumber(totalPredictedVolume) })}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '8px', fontSize: '11px' }}>
            <span style={{ backgroundColor: '#dcfce7', color: '#166534', padding: '2px 6px', borderRadius: '4px', fontWeight: 700 }}>
              {t('fi.demandSurgeBadge')}
            </span>
            <span style={{ color: '#64748b' }}>
              {t('fi.vsPreviousDays', { days: forecastHorizon === '7days' ? t('fi.days7Word') : t('fi.days30Word') })}
            </span>
          </div>
        </div>

        <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '16px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
            {t('fi.highDemandCard')}
          </div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: '#0f766e', marginTop: '6px' }}>
            {t('fi.dishesCountValue', { count: MOCK_MENU_DEMAND_FORECAST.filter((d) => d.demandLevel === 'High Demand').length })}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '8px', fontSize: '11px' }}>
            <span style={{ backgroundColor: '#ccfbf1', color: '#0f766e', padding: '2px 6px', borderRadius: '4px', fontWeight: 700 }}>
              {t('fi.kitchenPriorityBadge')}
            </span>
            <span style={{ color: '#64748b' }}>{t('fi.advanceStagingSub')}</span>
          </div>
        </div>

        <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '16px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
            {t('fi.lowDemandCard')}
          </div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: '#dc2626', marginTop: '6px' }}>
            {t('fi.singleDishCount', { count: MOCK_MENU_DEMAND_FORECAST.filter((d) => d.demandLevel === 'Low Demand').length })}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '8px', fontSize: '11px' }}>
            <span style={{ backgroundColor: '#fee2e2', color: '#991b1b', padding: '2px 6px', borderRadius: '4px', fontWeight: 700 }}>
              {t('fi.negativeVelocityBadge')}
            </span>
            <span style={{ color: '#64748b' }}>{translateDishName('Fresh Oysters Rockefeller')}</span>
          </div>
        </div>

        <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '16px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
            {t('fi.heaviestPeakCard')}
          </div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: '#0284c7', marginTop: '6px' }}>
            {t('fi.saturdayDinnerValue')}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '8px', fontSize: '11px' }}>
            <span style={{ backgroundColor: '#e0f2fe', color: '#0369a1', padding: '2px 6px', borderRadius: '4px', fontWeight: 700 }}>
              {t('fi.bohStaffingBadge')}
            </span>
            <span style={{ color: '#64748b' }}>{t('fi.hotpotGrillPeakSub')}</span>
          </div>
        </div>
      </div>

      {/* Demand Comparison Visual Bar Chart */}
      <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', padding: '20px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <h3 style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a' }}>
              {t('fi.predVolumeByItemTitle', {
                horizon: forecastHorizon === '7days' ? t('fi.next7DaysUpper') : t('fi.next30DaysUpper'),
              })}
            </h3>
            <p style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
              {t('fi.predVolumeByItemSub')}
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '11px', fontWeight: 600 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <div style={{ width: '12px', height: '12px', borderRadius: '3px', backgroundColor: '#0f766e' }} />
              <span>{t('fi.legendHighDemand')}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <div style={{ width: '12px', height: '12px', borderRadius: '3px', backgroundColor: '#0284c7' }} />
              <span>{t('fi.legendModerate')}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <div style={{ width: '12px', height: '12px', borderRadius: '3px', backgroundColor: '#dc2626' }} />
              <span>{t('fi.legendLowDemand')}</span>
            </div>
          </div>
        </div>

        <div style={{ backgroundColor: '#f8fafc', padding: '20px 16px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', height: '190px', gap: '12px' }}>
            {filteredDishes.map((d) => {
              const val = forecastHorizon === '7days' ? d.next7DaysForecast : d.next30DaysForecast;
              const heightPct = Math.round((val / maxVolume) * 100);
              const isHigh = d.demandLevel === 'High Demand';
              const isLow = d.demandLevel === 'Low Demand';
              const barColor = isHigh ? '#0f766e' : isLow ? '#dc2626' : '#0284c7';
              const localizedName = translateDishName(d.name);

              return (
                <div
                  key={d.dishId}
                  onClick={() => setActiveDish(d)}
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
                  <div style={{ fontSize: '11px', fontWeight: 800, color: barColor }}>
                    {val}
                  </div>
                  <div
                    style={{
                      width: '100%',
                      maxWidth: '46px',
                      height: `${heightPct}%`,
                      backgroundColor: barColor,
                      borderRadius: '6px 6px 0 0',
                      transition: 'height 0.3s ease'
                    }}
                    title={`${localizedName}: ${t('fi.portionsCount', { count: val })}`}
                  />
                  <div
                    style={{
                      fontSize: '10px',
                      fontWeight: 700,
                      color: '#0f172a',
                      textAlign: 'center',
                      maxWidth: '75px',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis'
                    }}
                    title={localizedName}
                  >
                    {localizedName}
                  </div>
                  <div style={{ fontSize: '9px', color: '#64748b' }}>
                    {d.trend}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Menu Demand Table with Category & Demand Level Filters */}
      <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h3 style={{ fontSize: '14px', fontWeight: 800, color: '#0f172a' }}>
              {t('fi.itemByItemPrepTitle')}
            </h3>
            <p style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
              {t('fi.itemByItemPrepSub')}
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            {/* Category Filter */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748b' }}>{t('menuProfitability.categoryFilter')}</span>
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                style={{ padding: '4px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
              >
                {categories.map((c) => (
                  <option key={c} value={c}>{translateCategory(c)}</option>
                ))}
              </select>
            </div>

            {/* Demand Level Filter */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748b' }}>{t('fi.levelFilterColon')}</span>
              <select
                value={demandLevelFilter}
                onChange={(e) => setDemandLevelFilter(e.target.value)}
                style={{ padding: '4px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
              >
                <option value="All">{t('fi.allDemandLevels')}</option>
                <option value="High Demand">{t('fi.highDemandOnly')}</option>
                <option value="Moderate Demand">{t('fi.moderateDemandOnly')}</option>
                <option value="Low Demand">{t('fi.lowDemandOnly')}</option>
              </select>
            </div>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
            <thead style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: 700 }}>
              <tr>
                <th style={{ padding: '12px 16px' }}>{t('fi.colMenuItem')}</th>
                <th style={{ padding: '12px 16px' }}>{t('revenue.breakdown.category')}</th>
                <th style={{ padding: '12px 16px', textAlign: 'right' }}>{t('fi.colRecentSold')}</th>
                <th style={{ padding: '12px 16px', textAlign: 'right' }}>{t('fi.col7DayForecast')}</th>
                <th style={{ padding: '12px 16px', textAlign: 'right' }}>{t('fi.col30DayForecast')}</th>
                <th style={{ padding: '12px 16px', textAlign: 'center' }}>{t('fi.colDemandLevel')}</th>
                <th style={{ padding: '12px 16px', textAlign: 'center' }}>{t('fi.colGrowthVelocity')}</th>
                <th style={{ padding: '12px 16px' }}>{t('fi.colPeakDay')}</th>
                <th style={{ padding: '12px 16px' }}>{t('fi.colPrepRec')}</th>
              </tr>
            </thead>
            <tbody>
              {filteredDishes.map((dish) => {
                const isHigh = dish.demandLevel === 'High Demand';
                const isLow = dish.demandLevel === 'Low Demand';

                return (
                  <tr key={dish.dishId} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '12px 16px', fontWeight: 700, color: '#0f172a' }}>
                      {translateDishName(dish.name)}
                    </td>
                    <td style={{ padding: '12px 16px', color: '#64748b' }}>{translateCategory(dish.category)}</td>
                    <td style={{ padding: '12px 16px', textAlign: 'right', color: '#64748b' }}>
                      {dish.currentWeekSold}
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'right', fontWeight: 700, color: '#0f172a' }}>
                      {dish.next7DaysForecast}
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'right', fontWeight: 700, color: '#0f766e' }}>
                      {dish.next30DaysForecast}
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                      <span
                        style={{
                          backgroundColor: isHigh ? '#ccfbf1' : isLow ? '#fee2e2' : '#e0f2fe',
                          color: isHigh ? '#0f766e' : isLow ? '#991b1b' : '#0369a1',
                          padding: '2px 8px',
                          borderRadius: '4px',
                          fontSize: '11px',
                          fontWeight: 700
                        }}
                      >
                        {translateStatus(dish.demandLevel, 'demandLevel')}
                      </span>
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'center', fontWeight: 700, color: dish.trendDirection === 'up' ? '#166534' : '#dc2626' }}>
                      {dish.trend}
                    </td>
                    <td style={{ padding: '12px 16px', fontWeight: 600, color: '#0f172a' }}>
                      ★ {translateBackendText(dish.peakDay)}
                    </td>
                    <td style={{ padding: '12px 16px', color: '#475569', fontSize: '11px' }}>
                      {translateBackendText(dish.prepRecommendation)}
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

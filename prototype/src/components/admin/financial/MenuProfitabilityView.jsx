import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { fetchDishProfitability } from '../../../api/dishProfitability';
import { useMockStore } from '../../../store/mockStore';
import { useLanguage } from '../../../context/LanguageContext';

// ---------------------------------------------------------------------------
// Date range presets — aligned with the verified October 2026 benchmark dataset
// ---------------------------------------------------------------------------
const DATE_RANGE_PRESETS = {
  october2026: {
    labelKey: 'october2026',
    startDate: '2026-10-01',
    endDate: '2026-10-31',
  },
  last7days: {
    labelKey: 'last7days',
    startDate: '2026-10-25',
    endDate: '2026-10-31',
  },
  firstHalfOct: {
    labelKey: 'firstHalfOct',
    startDate: '2026-10-01',
    endDate: '2026-10-15',
  },
  secondHalfOct: {
    labelKey: 'secondHalfOct',
    startDate: '2026-10-16',
    endDate: '2026-10-31',
  },
  september2026: {
    labelKey: 'september2026',
    startDate: '2026-09-01',
    endDate: '2026-09-30',
  },
};

// ---------------------------------------------------------------------------
// Matrix classification helpers
// ---------------------------------------------------------------------------
const HIGH_MARGIN_THRESHOLD = 65; // %

function classifyDish(dish, avgUnitsSold) {
  const highVolume = dish.unitsSold > avgUnitsSold;
  const highMargin = dish.estimatedGrossProfitMargin >= HIGH_MARGIN_THRESHOLD;
  if (highVolume && highMargin) return 'Star';
  if (highVolume && !highMargin) return 'Plowhorse';
  if (!highVolume && highMargin) return 'Puzzle';
  return 'Underperformer';
}

const MATRIX_STYLE = {
  Star: { bg: '#ccfbf1', color: '#0f766e', icon: '⭐' },
  Plowhorse: { bg: '#dbeafe', color: '#1e40af', icon: '🐴' },
  Puzzle: { bg: '#fef3c7', color: '#92400e', icon: '🧩' },
  Underperformer: { bg: '#fee2e2', color: '#991b1b', icon: '🐕' },
};

const MATRIX_GUIDE_KEYS = {
  Star: { title: 'starTitle', sub: 'starSub', desc: 'starDesc', bg: '#f0fdf4', border: '#bbf7d0' },
  Plowhorse: { title: 'plowhorseTitle', sub: 'plowhorseSub', desc: 'plowhorseDesc', bg: '#eff6ff', border: '#bfdbfe' },
  Puzzle: { title: 'puzzleTitle', sub: 'puzzleSub', desc: 'puzzleDesc', bg: '#fffbeb', border: '#fde68a' },
  Underperformer: { title: 'underperformerTitle', sub: 'underperformerSub', desc: 'underperformerDesc', bg: '#fef2f2', border: '#fecaca' },
};

// ---------------------------------------------------------------------------
// Utility
// ---------------------------------------------------------------------------
function formatPct(val) {
  if (val === null || val === undefined || isNaN(val)) return '—';
  return `${Number(val).toFixed(1)}%`;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export const MenuProfitabilityView = () => {
  const { showToast } = useMockStore();
  const {
    t,
    formatCurrency,
    formatNumber,
    formatDateTime,
    translateDishName,
    translateCategory,
    translateStatus,
    translateEnum,
    translateInventoryItem,
    translateBackendText,
    translateApiError,
  } = useLanguage();

  // Date range filter
  const [dateRangeKey, setDateRangeKey] = useState('october2026');
  const activeDateRange = useMemo(
    () => DATE_RANGE_PRESETS[dateRangeKey] || DATE_RANGE_PRESETS.october2026,
    [dateRangeKey]
  );

  // Category & classification filters (frontend-side)
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [classificationFilter, setClassificationFilter] = useState('All');

  // Sort state — maps to backend sortBy values
  const [sortBy, setSortBy] = useState('grossProfit'); // 'grossProfit' | 'dishRevenue' | 'marginPct' | 'unitsSold' | 'name'

  // Search query for contribution table
  const [searchQuery, setSearchQuery] = useState('');

  // API data state
  const [profitData, setProfitData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // ---------------------------------------------------------------------------
  // Data fetching
  // ---------------------------------------------------------------------------
  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDishProfitability({
        startDate: activeDateRange.startDate,
        endDate: activeDateRange.endDate,
        limit: 100,
        sortBy: sortBy,
        sortOrder: 'desc',
      });
      setProfitData(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load dish profitability data.';
      setError(message);
      if (message.includes('Session expired') || message.includes('401')) {
        showToast({ key: 'common.sessionExpired' });
      }
    } finally {
      setLoading(false);
    }
  }, [activeDateRange, sortBy, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // ---------------------------------------------------------------------------
  // Derived data
  // ---------------------------------------------------------------------------
  const dishes = useMemo(() => profitData?.dishes || [], [profitData]);
  const summary = useMemo(() => profitData?.summary || null, [profitData]);
  const metadata = useMemo(() => profitData?.metadata || null, [profitData]);

  // Unique categories derived from live data
  const categories = useMemo(() => {
    const names = ['All'];
    dishes.forEach((d) => {
      if (d.categoryName && !names.includes(d.categoryName)) {
        names.push(d.categoryName);
      }
    });
    return names;
  }, [dishes]);

  // Average units sold for matrix classification
  const avgUnitsSold = useMemo(() => {
    const activeDishes = dishes.filter((d) => d.unitsSold > 0);
    if (!activeDishes.length) return 0;
    return activeDishes.reduce((acc, d) => acc + d.unitsSold, 0) / activeDishes.length;
  }, [dishes]);

  // Dishes with computed matrix classification
  const dishesWithClass = useMemo(() => {
    return dishes.map((d) => ({
      ...d,
      matrixClass: d.unitsSold === 0 ? 'No Sales' : classifyDish(d, avgUnitsSold),
    }));
  }, [dishes, avgUnitsSold]);

  // Matrix counts for guide box
  const matrixCounts = useMemo(() => {
    const counts = { Star: 0, Plowhorse: 0, Puzzle: 0, Underperformer: 0 };
    dishesWithClass.forEach((d) => {
      if (counts[d.matrixClass] !== undefined) counts[d.matrixClass]++;
    });
    return counts;
  }, [dishesWithClass]);

  const classifications = ['All', 'Star', 'Plowhorse', 'Puzzle', 'Underperformer', 'No Sales'];

  // Apply frontend-side category & classification filters
  const filteredDishes = useMemo(() => {
    return dishesWithClass.filter((d) => {
      const matchCat = categoryFilter === 'All' || d.categoryName === categoryFilter;
      const matchClass = classificationFilter === 'All' || d.matrixClass === classificationFilter;
      return matchCat && matchClass;
    });
  }, [dishesWithClass, categoryFilter, classificationFilter]);

  // Max dish revenue for bar-chart scaling
  const maxDishRevenue = useMemo(() => {
    if (!filteredDishes.length) return 1;
    return Math.max(...filteredDishes.map((d) => d.dishRevenue), 1);
  }, [filteredDishes]);

  // Search-filtered dishes for contribution table
  const contributionFilteredDishes = useMemo(() => {
    if (!searchQuery.trim()) return filteredDishes;
    const q = searchQuery.toLowerCase();
    return filteredDishes.filter(
      (d) =>
        d.dishName?.toLowerCase().includes(q) ||
        d.categoryName?.toLowerCase().includes(q)
    );
  }, [filteredDishes, searchQuery]);

  // Access denied check
  const isAccessDenied = error?.includes('Access denied') || error?.includes('403');

  // ---------------------------------------------------------------------------
  // Loading skeleton
  // ---------------------------------------------------------------------------
  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '24px 0' }}>
          <div
            style={{
              width: '32px',
              height: '32px',
              border: '3px solid #e2e8f0',
              borderTopColor: '#0f766e',
              borderRadius: '50%',
              animation: 'spin 0.8s linear infinite',
            }}
          />
          <span style={{ fontSize: '14px', color: '#64748b', fontWeight: 600 }}>
            {t('menuProfitability.loadingText')}
          </span>
        </div>
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            style={{
              height: '80px',
              borderRadius: '12px',
              backgroundColor: '#f1f5f9',
              animation: 'pulse 1.5s ease-in-out infinite',
            }}
          />
        ))}
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Error state
  // ---------------------------------------------------------------------------
  if (error && !isAccessDenied) {
    return (
      <div
        style={{
          backgroundColor: '#fef2f2',
          border: '1px solid #fecaca',
          borderRadius: '12px',
          padding: '24px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '20px' }}>⚠️</span>
          <span style={{ fontWeight: 800, color: '#991b1b', fontSize: '14px' }}>
            {t('menuProfitability.failedTitle')}
          </span>
        </div>
        <p style={{ fontSize: '13px', color: '#7f1d1d', margin: 0 }}>{translateApiError(error)}</p>
        <button
          onClick={loadData}
          style={{
            alignSelf: 'flex-start',
            padding: '8px 20px',
            backgroundColor: '#dc2626',
            color: '#fff',
            border: 'none',
            borderRadius: '8px',
            fontWeight: 700,
            fontSize: '13px',
            cursor: 'pointer',
          }}
        >
          {t('common.retry')}
        </button>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Access denied
  // ---------------------------------------------------------------------------
  if (isAccessDenied) {
    return (
      <div
        style={{
          backgroundColor: '#fef2f2',
          border: '1px solid #fecaca',
          borderRadius: '12px',
          padding: '24px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
          <span style={{ fontSize: '20px' }}>🔒</span>
          <span style={{ fontWeight: 800, color: '#991b1b', fontSize: '14px' }}>
            {t('menuProfitability.accessDeniedTitle')}
          </span>
        </div>
        <p style={{ fontSize: '13px', color: '#7f1d1d', margin: 0 }}>
          {t('menuProfitability.accessDeniedMsg')}
        </p>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>

      {/* ── Top Header ─────────────────────────────────────────────────────── */}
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
              {t('menuProfitability.headerTitle')}
            </h2>
            <span
              style={{
                backgroundColor: '#ccfbf1',
                color: '#0f766e',
                fontSize: '11px',
                fontWeight: 800,
                padding: '2px 8px',
                borderRadius: '4px',
              }}
            >
              {t('menuProfitability.badge')}
            </span>
          </div>
          <p style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
            {t('menuProfitability.headerSubtitle')}
          </p>
        </div>

        {/* Controls: Date Preset + Sort */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {/* Date range preset */}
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
            <span style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>
              {t('menuProfitability.periodLabel')}
            </span>
            <select
              value={dateRangeKey}
              onChange={(e) => { setDateRangeKey(e.target.value); setCategoryFilter('All'); setClassificationFilter('All'); }}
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
              {Object.entries(DATE_RANGE_PRESETS).map(([key, preset]) => (
                <option key={key} value={key}>
                  {t(`revenue.periodPresets.${preset.labelKey}`)}
                </option>
              ))}
            </select>
          </div>

          {/* Sort by */}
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
            <span style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>
              {t('menuProfitability.sortBy')}
            </span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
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
              <option value="grossProfit">{t('menuProfitability.sortGrossProfit')}</option>
              <option value="dishRevenue">{t('menuProfitability.sortRevenue')}</option>
              <option value="marginPct">{t('menuProfitability.sortMargin')}</option>
              <option value="unitsSold">{t('menuProfitability.sortUnitsSold')}</option>
              <option value="name">{t('menuProfitability.sortName')}</option>
            </select>
          </div>
        </div>
      </div>

      {/* ── Costing Disclosure Banner ─────────────────────────────────────── */}
      {metadata && (
        <div
          style={{
            backgroundColor: '#fffbeb',
            border: '1px solid #fde68a',
            borderRadius: '10px',
            padding: '12px 16px',
            display: 'flex',
            gap: '10px',
            alignItems: 'flex-start',
          }}
        >
          <span style={{ fontSize: '16px', flexShrink: 0 }}>⚠️</span>
          <div>
            <div style={{ fontSize: '12px', fontWeight: 800, color: '#92400e', marginBottom: '4px' }}>
              {t('menuProfitability.disclosureTitle')}
            </div>
            <p style={{ fontSize: '12px', color: '#78350f', margin: 0, lineHeight: '1.5' }}>
              {translateBackendText(metadata.calculationNote)}
            </p>
            <div style={{ marginTop: '6px', fontSize: '11px', color: '#a16207' }}>
              {t('menuProfitability.disclosureMethod')}:{' '}
              <strong>{translateEnum('costingMethod', metadata.costingMethod)}</strong> ·{' '}
              {t('menuProfitability.disclosurePricing')}:{' '}
              <strong>{translateEnum('pricingMethod', metadata.ingredientPricingMethod)}</strong> ·{' '}
              {t('menuProfitability.disclosureCalculated')}: {formatDateTime(metadata.calculatedAt)}
            </div>
          </div>
        </div>
      )}

      {/* ── KPI Overview Cards ─────────────────────────────────────────────── */}
      {summary && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '16px',
          }}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '12px',
              padding: '16px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
            }}
          >
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
              {t('menuProfitability.totalDishRevenue')}
            </div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#0f172a', marginTop: '6px' }}>
              {formatCurrency(summary.totalDishRevenue)}
            </div>
            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '6px' }}>
              {formatNumber(summary.dishesIncludedCount)} {t('menuProfitability.dishesEvaluated')} ·{' '}
              {formatNumber(summary.totalValidServedQuantity)} {t('menuProfitability.validServedUnits')}
            </div>
          </div>

          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '12px',
              padding: '16px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
            }}
          >
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
              {t('menuProfitability.estFoodCost')}
            </div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#dc2626', marginTop: '6px' }}>
              {formatCurrency(summary.estimatedTotalBomCogs)}
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                marginTop: '6px',
                fontSize: '11px',
              }}
            >
              <span
                style={{
                  backgroundColor: '#fee2e2',
                  color: '#991b1b',
                  padding: '1px 6px',
                  borderRadius: '4px',
                  fontWeight: 700,
                }}
              >
                {t('menuProfitability.cogsPctTag', {
                  pct:
                    summary.totalDishRevenue > 0
                      ? ((summary.estimatedTotalBomCogs / summary.totalDishRevenue) * 100).toFixed(1)
                      : 0,
                })}
              </span>
              <span style={{ color: '#64748b' }}>{t('menuProfitability.cogsOfRevenue')}</span>
            </div>
          </div>

          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '12px',
              padding: '16px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
            }}
          >
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
              {t('menuProfitability.estimatedGrossProfit')}
            </div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#0f766e', marginTop: '6px' }}>
              {formatCurrency(summary.estimatedGrossProfit)}
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                marginTop: '6px',
                fontSize: '11px',
              }}
            >
              <span
                style={{
                  backgroundColor: '#dcfce7',
                  color: '#166534',
                  padding: '1px 6px',
                  borderRadius: '4px',
                  fontWeight: 700,
                }}
              >
                {t('menuProfitability.estimatedTag')}
              </span>
              <span style={{ color: '#64748b' }}>{t('menuProfitability.postIngredientBOM')}</span>
            </div>
          </div>

          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '12px',
              padding: '16px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
            }}
          >
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
              {t('menuProfitability.estimatedGrossMargin')}
            </div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#0f766e', marginTop: '6px' }}>
              {formatPct(summary.estimatedGrossProfitMargin)}
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                marginTop: '6px',
                fontSize: '11px',
              }}
            >
              <span
                style={{
                  backgroundColor: '#ccfbf1',
                  color: '#0f766e',
                  padding: '1px 6px',
                  borderRadius: '4px',
                  fontWeight: 700,
                }}
              >
                {t('menuProfitability.targetMargin')}
              </span>
              <span style={{ color: '#64748b' }}>{t('menuProfitability.healthyStatus')}</span>
            </div>
          </div>
        </div>
      )}

      {/* Dishes excluded warning */}
      {summary && summary.dishesExcludedCount > 0 && (
        <div
          style={{
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            borderRadius: '8px',
            padding: '10px 14px',
            fontSize: '12px',
            color: '#7f1d1d',
          }}
        >
          ⚠️ {t('menuProfitability.dishesExcludedCountMsg', { count: formatNumber(summary.dishesExcludedCount) })}
        </div>
      )}

      {/* ── Empty state ───────────────────────────────────────────────────── */}
      {!loading && dishes.length === 0 && (
        <div
          style={{
            backgroundColor: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            padding: '40px',
            textAlign: 'center',
            color: '#64748b',
          }}
        >
          <div style={{ fontSize: '32px', marginBottom: '12px' }}>📋</div>
          <div style={{ fontWeight: 700, fontSize: '14px', marginBottom: '6px' }}>
            {t('menuProfitability.noDishDataFoundTitle')}
          </div>
          <div style={{ fontSize: '12px' }}>
            {t('menuProfitability.noDishDataFoundDesc')}
          </div>
        </div>
      )}

      {/* ── Scalable Contribution Table: Revenue vs COGS vs Profit ─────────── */}
      {filteredDishes.length > 0 && (
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '12px',
            padding: '20px',
            border: '1px solid #e2e8f0',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
          }}
        >
          {/* Header row */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '14px',
              flexWrap: 'wrap',
              gap: '10px',
            }}
          >
            <div>
              <h3 style={{ fontSize: '14px', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                {t('menuProfitability.contributionTableTitle')}
              </h3>
              <p style={{ fontSize: '11px', color: '#64748b', marginTop: '2px', margin: '2px 0 0' }}>
                {t('menuProfitability.contributionTableSubtitle')}
              </p>
            </div>
            {/* Search input */}
            <input
              type="text"
              placeholder={t('menuProfitability.searchPlaceholder')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                padding: '6px 12px',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                fontSize: '12px',
                outline: 'none',
                minWidth: '220px',
                color: '#0f172a',
                backgroundColor: '#f8fafc',
              }}
            />
          </div>

          {/* Scrollable table */}
          <div style={{ overflowX: 'auto', maxHeight: '480px', overflowY: 'auto' }}>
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
                  position: 'sticky',
                  top: 0,
                  backgroundColor: '#f8fafc',
                  borderBottom: '2px solid #e2e8f0',
                  color: '#475569',
                  fontWeight: 700,
                  zIndex: 1,
                }}
              >
                <tr>
                  <th style={{ padding: '10px 12px', whiteSpace: 'nowrap' }}>{t('menuProfitability.thRank')}</th>
                  <th style={{ padding: '10px 12px', minWidth: '160px' }}>{t('menuProfitability.thDish')}</th>
                  <th style={{ padding: '10px 12px', textAlign: 'right', whiteSpace: 'nowrap' }}>{t('menuProfitability.thUnits')}</th>
                  <th style={{ padding: '10px 12px', textAlign: 'right', whiteSpace: 'nowrap' }}>{t('menuProfitability.thRevenue')}</th>
                  <th style={{ padding: '10px 12px', textAlign: 'right', whiteSpace: 'nowrap' }}>{t('menuProfitability.thCogs')}</th>
                  <th style={{ padding: '10px 12px', textAlign: 'right', whiteSpace: 'nowrap' }}>{t('menuProfitability.thCogsRatio')}</th>
                  <th style={{ padding: '10px 12px', textAlign: 'right', whiteSpace: 'nowrap' }}>{t('menuProfitability.thProfit')}</th>
                  <th style={{ padding: '10px 12px', textAlign: 'center', whiteSpace: 'nowrap' }}>{t('menuProfitability.thMargin')}</th>
                  <th style={{ padding: '10px 12px', minWidth: '130px', whiteSpace: 'nowrap' }}>{t('menuProfitability.thContributionBar')}</th>
                  <th style={{ padding: '10px 12px', textAlign: 'right', whiteSpace: 'nowrap' }}>{t('menuProfitability.thRevShare')}</th>
                </tr>
              </thead>
              <tbody>
                {contributionFilteredDishes.length === 0 ? (
                  <tr>
                    <td
                      colSpan={10}
                      style={{ padding: '24px', textAlign: 'center', color: '#94a3b8', fontSize: '13px' }}
                    >
                      {t('menuProfitability.noDishesMatch')}
                    </td>
                  </tr>
                ) : (
                  contributionFilteredDishes.map((dish, idx) => {
                    const noSales = dish.unitsSold === 0;
                    const hasCost = dish.estimatedTotalBomCogs > 0;
                    const totalRevenue = summary?.totalDishRevenue || 0;

                    // Safe division guards
                    const cogsRatio =
                      !noSales && hasCost && dish.dishRevenue > 0
                        ? (dish.estimatedTotalBomCogs / dish.dishRevenue) * 100
                        : null;
                    const profitPct =
                      !noSales && dish.dishRevenue > 0
                        ? (dish.estimatedGrossProfit / dish.dishRevenue) * 100
                        : null;
                    const revShare =
                      totalRevenue > 0 && dish.dishRevenue > 0
                        ? (dish.dishRevenue / totalRevenue) * 100
                        : null;

                    const cogsPct = Math.max(0, Math.min(cogsRatio ?? 0, 100));
                    const profitBarPct = Math.max(0, Math.min(profitPct ?? 0, 100));

                    const isHigh = dish.estimatedGrossProfitMargin >= HIGH_MARGIN_THRESHOLD;
                    const isLow = dish.estimatedGrossProfitMargin < 60;
                    const hasWarning =
                      dish.costingStatus !== 'COMPLETE' &&
                      dish.missingIngredients?.length > 0;

                    return (
                      <tr
                        key={dish.menuItemId}
                        style={{
                          borderBottom: '1px solid #f1f5f9',
                          backgroundColor: idx % 2 === 0 ? '#ffffff' : '#fafafa',
                        }}
                      >
                        {/* Rank */}
                        <td
                          style={{
                            padding: '10px 12px',
                            fontWeight: 700,
                            color: '#64748b',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          #{idx + 1}
                        </td>

                        {/* Dish + Category */}
                        <td style={{ padding: '10px 12px' }}>
                          <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '12px' }}>
                            {translateDishName(dish.dishName)}
                          </div>
                          <div style={{ fontSize: '10px', color: '#64748b', marginTop: '1px' }}>
                            {dish.categoryName ? translateCategory(dish.categoryName) : '—'}
                          </div>
                          {hasWarning && (
                            <div
                              style={{ fontSize: '10px', color: '#d97706', marginTop: '2px', fontWeight: 600 }}
                              title={t('menuProfitability.missingIngredientsTitle', {
                                items: dish.missingIngredients.map((item) => translateInventoryItem(item)).join(', '),
                              })}
                            >
                              ⚠️ {t('menuProfitability.partialCostingWarning')}
                            </div>
                          )}
                        </td>

                        {/* Units Sold */}
                        <td
                          style={{
                            padding: '10px 12px',
                            textAlign: 'right',
                            fontWeight: 700,
                            color: noSales ? '#94a3b8' : '#0f172a',
                          }}
                        >
                          {noSales ? '—' : formatNumber(dish.unitsSold)}
                        </td>

                        {/* Dish Revenue */}
                        <td
                          style={{
                            padding: '10px 12px',
                            textAlign: 'right',
                            fontWeight: 700,
                            color: noSales ? '#94a3b8' : '#0284c7',
                            fontFamily: 'var(--font-mono)',
                          }}
                        >
                          {noSales ? '—' : formatCurrency(dish.dishRevenue)}
                        </td>

                        {/* Est. BOM COGS */}
                        <td
                          style={{
                            padding: '10px 12px',
                            textAlign: 'right',
                            color: hasCost ? '#dc2626' : '#94a3b8',
                            fontFamily: 'var(--font-mono)',
                          }}
                        >
                          {hasCost ? formatCurrency(dish.estimatedTotalBomCogs) : '—'}
                        </td>

                        {/* COGS Ratio */}
                        <td
                          style={{
                            padding: '10px 12px',
                            textAlign: 'right',
                            color: '#64748b',
                          }}
                        >
                          {cogsRatio !== null ? `${cogsRatio.toFixed(1)}%` : '—'}
                        </td>

                        {/* Est. Gross Profit */}
                        <td
                          style={{
                            padding: '10px 12px',
                            textAlign: 'right',
                            fontWeight: 800,
                            color: noSales ? '#94a3b8' : '#0f766e',
                            fontFamily: 'var(--font-mono)',
                          }}
                        >
                          {noSales ? '—' : formatCurrency(dish.estimatedGrossProfit)}
                        </td>

                        {/* Margin % (color-coded badge) */}
                        <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                          {noSales ? (
                            <span
                              style={{
                                backgroundColor: '#f1f5f9',
                                color: '#94a3b8',
                                padding: '2px 7px',
                                borderRadius: '4px',
                                fontSize: '11px',
                                fontWeight: 700,
                              }}
                            >
                              N/A
                            </span>
                          ) : (
                            <span
                              style={{
                                backgroundColor: isHigh ? '#dcfce7' : isLow ? '#fee2e2' : '#fef3c7',
                                color: isHigh ? '#166534' : isLow ? '#991b1b' : '#92400e',
                                padding: '2px 7px',
                                borderRadius: '4px',
                                fontSize: '11px',
                                fontWeight: 700,
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {dish.estimatedGrossProfitMargin.toFixed(1)}%
                            </span>
                          )}
                        </td>

                        {/* Dual CSS Contribution Bar (COGS red + Profit green) */}
                        <td style={{ padding: '10px 12px', minWidth: '130px' }}>
                          {!noSales ? (
                            <div>
                              <div
                                style={{
                                  position: 'relative',
                                  height: '10px',
                                  borderRadius: '5px',
                                  overflow: 'hidden',
                                  backgroundColor: '#f1f5f9',
                                  display: 'flex',
                                }}
                              >
                                <div
                                  style={{
                                    width: `${cogsPct}%`,
                                    backgroundColor: '#dc2626',
                                    height: '100%',
                                    flexShrink: 0,
                                  }}
                                  title={t('menuProfitability.cogsTooltip', { pct: cogsPct.toFixed(1) })}
                                />
                                <div
                                  style={{
                                    width: `${profitBarPct}%`,
                                    backgroundColor: '#0f766e',
                                    height: '100%',
                                    flexShrink: 0,
                                  }}
                                  title={t('menuProfitability.profitTooltip', { pct: profitBarPct.toFixed(1) })}
                                />
                              </div>
                              <div
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  fontSize: '9px',
                                  color: '#94a3b8',
                                  marginTop: '2px',
                                }}
                              >
                                <span style={{ color: '#dc2626' }}>{t('menuProfitability.cogsLegendShort')}</span>
                                <span style={{ color: '#0f766e' }}>{t('menuProfitability.profitLegendShort')}</span>
                              </div>
                            </div>
                          ) : (
                            <span style={{ color: '#94a3b8', fontSize: '10px' }}>
                              {t('menuProfitability.noSales')}
                            </span>
                          )}
                        </td>

                        {/* Revenue Share % */}
                        <td
                          style={{
                            padding: '10px 12px',
                            textAlign: 'right',
                            fontSize: '11px',
                            color: '#64748b',
                            fontWeight: 600,
                          }}
                        >
                          {revShare !== null ? `${revShare.toFixed(1)}%` : '—'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Menu Matrix Classification Guide Box ──────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
        {(['Star', 'Plowhorse', 'Puzzle', 'Underperformer']).map((cls) => {
          const style = MATRIX_STYLE[cls];
          const guide = MATRIX_GUIDE_KEYS[cls];
          const count = matrixCounts[cls];

          return (
            <div
              key={cls}
              style={{
                padding: '12px 14px',
                borderRadius: '8px',
                backgroundColor: guide.bg,
                border: `1px solid ${guide.border}`,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontSize: '12px',
                  fontWeight: 800,
                  color: style.color,
                }}
              >
                <span>{style.icon} {t(`menuProfitability.${guide.title}`)}</span>
                <span
                  style={{
                    fontSize: '10px',
                    backgroundColor: style.bg,
                    padding: '1px 5px',
                    borderRadius: '3px',
                  }}
                >
                  {t(`menuProfitability.${guide.sub}`)}
                </span>
                <span
                  style={{
                    marginLeft: 'auto',
                    fontSize: '12px',
                    fontWeight: 800,
                    color: style.color,
                  }}
                >
                  {formatNumber(count)}
                </span>
              </div>
              <div style={{ fontSize: '11px', color: style.color, marginTop: '4px', opacity: 0.85 }}>
                {t(`menuProfitability.${guide.desc}`)}
              </div>
            </div>
          );
        })}
      </div>

      {/* ── Profitability Comparison Table ────────────────────────────────── */}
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
              {t('menuProfitability.unitEconomicsTitle')}
            </h3>
            <p style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
              {t('menuProfitability.unitEconomicsSubtitle')}
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748b' }}>
                {t('menuProfitability.categoryFilter')}
              </span>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                style={{ padding: '4px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
              >
                {categories.map((c) => (
                  <option key={c} value={c}>{c === 'All' ? t('common.all') : translateCategory(c)}</option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748b' }}>
                {t('menuProfitability.matrixFilter')}
              </span>
              <select
                value={classificationFilter}
                onChange={(e) => setClassificationFilter(e.target.value)}
                style={{ padding: '4px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
              >
                {classifications.map((cl) => (
                  <option key={cl} value={cl}>
                    {cl === 'All' ? t('common.all') : translateStatus(cl, 'matrixClass')}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {filteredDishes.length === 0 ? (
          <div style={{ padding: '32px', textAlign: 'center', color: '#94a3b8', fontSize: '13px' }}>
            {t('menuProfitability.noDishesMatch')}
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
                  <th style={{ padding: '12px 16px' }}>{t('menuProfitability.thDish')}</th>
                  <th style={{ padding: '12px 16px' }}>{t('revenue.breakdown.category')}</th>
                  <th style={{ padding: '12px 16px', textAlign: 'right' }}>{t('menuProfitability.thSellingPrice')}</th>
                  <th style={{ padding: '12px 16px', textAlign: 'right' }}>{t('menuProfitability.thUnitCost')}</th>
                  <th style={{ padding: '12px 16px', textAlign: 'right' }}>{t('menuProfitability.thUnitMargin')}</th>
                  <th style={{ padding: '12px 16px', textAlign: 'right' }}>{t('menuProfitability.thUnits')}</th>
                  <th style={{ padding: '12px 16px', textAlign: 'right' }}>{t('menuProfitability.thRevenue')}</th>
                  <th style={{ padding: '12px 16px', textAlign: 'right' }}>{t('menuProfitability.thProfit')}</th>
                  <th style={{ padding: '12px 16px', textAlign: 'center' }}>{t('menuProfitability.thMargin')}</th>
                  <th style={{ padding: '12px 16px', textAlign: 'center' }}>{t('menuProfitability.thMatrixRole')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredDishes.map((dish) => {
                  const unitMargin = dish.sellingPrice - dish.estimatedUnitBomCogs;
                  const margin = dish.estimatedGrossProfitMargin;
                  const isHighProfit = margin >= 65;
                  const isLowProfit = margin < 60;
                  const noSales = dish.unitsSold === 0;
                  const matrixStyle = MATRIX_STYLE[dish.matrixClass] || { bg: '#f1f5f9', color: '#475569', icon: '—' };
                  const hasWarning =
                    dish.costingStatus !== 'COMPLETE' && dish.missingIngredients?.length > 0;

                  return (
                    <tr key={dish.menuItemId} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '12px 16px', fontWeight: 700, color: '#0f172a' }}>
                        <div>{translateDishName(dish.dishName)}</div>
                        {hasWarning && (
                          <div
                            style={{
                              fontSize: '10px',
                              color: '#d97706',
                              marginTop: '2px',
                              fontWeight: 600,
                            }}
                            title={t('menuProfitability.missingIngredientsTitle', {
                              items: dish.missingIngredients.map((item) => translateInventoryItem(item)).join(', '),
                            })}
                          >
                            ⚠️ {t('menuProfitability.partialCostingWarning')} ({translateStatus(dish.costingStatus, 'costingStatus')})
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '12px 16px', color: '#64748b' }}>
                        {dish.categoryName ? translateCategory(dish.categoryName) : '—'}
                      </td>
                      <td
                        style={{
                          padding: '12px 16px',
                          textAlign: 'right',
                          fontFamily: 'var(--font-mono)',
                        }}
                      >
                        {formatCurrency(dish.sellingPrice)}
                      </td>
                      <td
                        style={{
                          padding: '12px 16px',
                          textAlign: 'right',
                          fontFamily: 'var(--font-mono)',
                          color: '#dc2626',
                        }}
                      >
                        {dish.estimatedUnitBomCogs > 0 ? formatCurrency(dish.estimatedUnitBomCogs) : '—'}
                      </td>
                      <td
                        style={{
                          padding: '12px 16px',
                          textAlign: 'right',
                          fontFamily: 'var(--font-mono)',
                          fontWeight: 700,
                          color: '#0f766e',
                        }}
                      >
                        {dish.estimatedUnitBomCogs > 0 ? formatCurrency(unitMargin) : '—'}
                      </td>
                      <td
                        style={{
                          padding: '12px 16px',
                          textAlign: 'right',
                          fontWeight: 700,
                          color: noSales ? '#94a3b8' : '#0f172a',
                        }}
                      >
                        {noSales ? '—' : formatNumber(dish.unitsSold)}
                      </td>
                      <td
                        style={{
                          padding: '12px 16px',
                          textAlign: 'right',
                          fontWeight: 700,
                          color: noSales ? '#94a3b8' : '#0284c7',
                        }}
                      >
                        {noSales ? '—' : formatCurrency(dish.dishRevenue)}
                      </td>
                      <td
                        style={{
                          padding: '12px 16px',
                          textAlign: 'right',
                          fontWeight: 800,
                          color: noSales ? '#94a3b8' : '#0f766e',
                        }}
                      >
                        {noSales ? '—' : formatCurrency(dish.estimatedGrossProfit)}
                      </td>
                      <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                        {noSales ? (
                          <span
                            style={{
                              backgroundColor: '#f1f5f9',
                              color: '#94a3b8',
                              padding: '2px 8px',
                              borderRadius: '4px',
                              fontSize: '11px',
                              fontWeight: 700,
                            }}
                          >
                            N/A
                          </span>
                        ) : (
                          <span
                            style={{
                              backgroundColor: isHighProfit ? '#dcfce7' : isLowProfit ? '#fee2e2' : '#fef3c7',
                              color: isHighProfit ? '#166534' : isLowProfit ? '#991b1b' : '#92400e',
                              padding: '2px 8px',
                              borderRadius: '4px',
                              fontSize: '11px',
                              fontWeight: 700,
                            }}
                          >
                            {margin.toFixed(1)}%
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                        {noSales ? (
                          <span
                            style={{
                              backgroundColor: '#f1f5f9',
                              color: '#94a3b8',
                              padding: '2px 8px',
                              borderRadius: '4px',
                              fontSize: '10px',
                              fontWeight: 700,
                            }}
                          >
                            {t('menuProfitability.noSales')}
                          </span>
                        ) : (
                          <span
                            style={{
                              backgroundColor: matrixStyle.bg,
                              color: matrixStyle.color,
                              padding: '2px 8px',
                              borderRadius: '4px',
                              fontSize: '10px',
                              fontWeight: 800,
                            }}
                          >
                            {matrixStyle.icon} {translateStatus(dish.matrixClass, 'matrixClass')}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  menuApi,
  inventoryApi,
  staffApi,
  attendanceApi,
  billingApi,
  reservationsApi,
  ordersApi,
  analyticsApi,
} from '../../api/client';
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

const normalizeApiList = (res) =>
  Array.isArray(res) ? res : res?.items || res?.data?.items || res?.data || [];

export const usePaginatedList = (items = [], defaultPageSize = 10) => {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const total = Array.isArray(items) ? items.length : 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const pageItems = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return (items || []).slice(start, start + pageSize);
  }, [items, safePage, pageSize]);

  return {
    page: safePage,
    setPage,
    pageSize,
    setPageSize: (nextSize) => {
      setPageSize(nextSize);
      setPage(1);
    },
    total,
    totalPages,
    pageItems,
  };
};

export const ManagerTablePagination = ({ pagination }) => {
  const { t } = useLanguage();
  if (!pagination || pagination.total === 0) return null;
  const { page, setPage, pageSize, setPageSize, total, totalPages } = pagination;
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);

  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 10,
        marginTop: 12,
        paddingTop: 10,
        borderTop: `1px solid ${THEME.cream}`,
        fontSize: 12,
        color: THEME.muted,
      }}
    >
      <span style={{ fontWeight: 600 }}>
        {t('managerPortal.pageSummary', { start, end, total, page, totalPages })}
      </span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 600 }}>
          <span>{t('managerPortal.rowsPerPage')}:</span>
          <select
            value={pageSize}
            onChange={(e) => setPageSize(Number(e.target.value) || 10)}
            style={{
              padding: '4px 8px',
              borderRadius: 6,
              border: `1px solid ${THEME.border}`,
              backgroundColor: '#ffffff',
              color: THEME.green,
              fontWeight: 700,
              fontSize: 12,
            }}
          >
            {[10, 20, 50].map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => setPage(Math.max(1, page - 1))}
          style={{
            padding: '5px 10px',
            borderRadius: 6,
            border: `1px solid ${THEME.border}`,
            backgroundColor: page <= 1 ? '#f3f4f6' : THEME.cream,
            color: page <= 1 ? '#9ca3af' : THEME.green,
            fontWeight: 700,
            cursor: page <= 1 ? 'not-allowed' : 'pointer',
          }}
        >
          ← {t('managerPortal.prevPageBtn')}
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => setPage(Math.min(totalPages, page + 1))}
          style={{
            padding: '5px 10px',
            borderRadius: 6,
            border: `1px solid ${THEME.border}`,
            backgroundColor: page >= totalPages ? '#f3f4f6' : THEME.cream,
            color: page >= totalPages ? '#9ca3af' : THEME.green,
            fontWeight: 700,
            cursor: page >= totalPages ? 'not-allowed' : 'pointer',
          }}
        >
          {t('managerPortal.nextPageBtn')} →
        </button>
      </div>
    </div>
  );
};

export const ManagerDashboardView = ({ onNavigateTab }) => {
  const { t, formatCurrency, translateDishName, translateInventoryItem, translateUnit } = useLanguage();
  const [data, setData] = useState(null);
  const [revDaily, setRevDaily] = useState(null);
  const [revForecast, setRevForecast] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    Promise.all([
      analyticsApi.getDashboard(),
      analyticsApi.getRevenue('daily').catch(() => null),
      analyticsApi.getRevenueForecast('7d').catch(() => null),
    ])
      .then(([dash, rev, fc]) => {
        setData(dash);
        setRevDaily(rev);
        setRevForecast(fc);
      })
      .catch((error) => setLoadError(error?.message || 'Unable to load dashboard data from the API.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div style={{ padding: 24, color: THEME.muted }}>{t('managerPortal.loadingDashboard')}</div>;
  if (loadError) return <div role="alert" style={{ padding: 24, color: '#991b1b' }}>{loadError}</div>;
  const kpis = data?.kpis || {};
  const aiForecastTotal = Number(
    revForecast?.summary?.totalPredicted || Math.round(Number(kpis.totalRevenue || 0) * 1.094),
  );
  const { actualPoints, forecastPoints } = buildWeekdayRevenueComparison(
    revDaily?.timeline || [],
    revForecast?.series || [],
  );

  const primaryKpis = [
    {
      label: t('managerPortal.cardTotalRevenue'),
      value: formatCurrency(kpis.totalRevenue),
      badge: '+12.8%',
      badgeBg: '#dcfce7',
      badgeColor: '#166534',
      sub: t('managerPortal.cardMarginSub', { pct: kpis.grossMarginPct || 0 }),
      tab: 'fi-revenue-analytics',
    },
    {
      label: t('managerPortal.overviewAiForecastRevCard'),
      value: formatCurrency(aiForecastTotal),
      badge: '+9.4%',
      badgeBg: '#ffedd5',
      badgeColor: '#c2410c',
      sub: t('managerPortal.horizon7d'),
      tab: 'fi-revenue-forecasting',
    },
    {
      label: t('managerPortal.overviewDishMarginCard'),
      value: `${Number(kpis.grossMarginPct || 0).toFixed(1)}%`,
      badge: '+3.2%',
      badgeBg: '#ccfbf1',
      badgeColor: '#0f766e',
      sub: t('managerPortal.cardCogsSub', { amount: formatCurrency(kpis.totalCost) }),
      tab: 'fi-menu-profitability',
    },
    {
      label: t('managerPortal.overviewOpenAnomaliesCard'),
      value: kpis.openAnomaliesCount || 0,
      badge: `${kpis.pendingRecommendationsCount || 0}`,
      badgeBg: '#fee2e2',
      badgeColor: '#991b1b',
      sub: t('managerPortal.cardAnomaliesRecsSub'),
      tab: 'fi-anomalies',
    },
  ];

  const secondaryCards = [
    { label: t('managerPortal.cardGrossProfit'), value: formatCurrency(kpis.grossProfit), sub: t('managerPortal.cardCogsSub', { amount: formatCurrency(kpis.totalCost) }), tab: 'fi-menu-profitability' },
    { label: t('managerPortal.cardOrdersActiveTotal'), value: `${kpis.activeOrders || 0} / ${kpis.totalOrders || 0}`, sub: t('managerPortal.cardTablesOccupiedSub', { occupied: kpis.occupiedTables || 0, total: kpis.totalTables || 0 }), tab: 'orders' },
    { label: t('managerPortal.cardPendingReservations'), value: kpis.pendingReservations || 0, sub: t('managerPortal.cardUpcomingBookings'), tab: 'reservations' },
    { label: t('managerPortal.cardLowStockAlerts'), value: kpis.lowStockCount || 0, sub: t('managerPortal.cardBelowThresholdSub'), tab: 'inventory' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Primary 4 KPI Cards Row */}
      <div className="manager-ai-kpi-grid">
        {primaryKpis.map((c) => (
          <div
            key={c.tab}
            onClick={() => onNavigateTab(c.tab)}
            style={{
              backgroundColor: THEME.card,
              border: `1px solid ${THEME.border}`,
              borderLeft: `4px solid ${THEME.green}`,
              borderRadius: 12,
              padding: 16,
              cursor: 'pointer',
              boxShadow: '0 2px 6px rgba(38,61,28,0.05)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: THEME.muted, textTransform: 'uppercase' }}>{c.label}</div>
              <span style={{ backgroundColor: c.badgeBg, color: c.badgeColor, fontSize: 11, fontWeight: 800, padding: '2px 7px', borderRadius: 9999 }}>
                {c.badge}
              </span>
            </div>
            <div style={{ fontSize: 22, fontWeight: 900, color: THEME.green, marginTop: 8 }}>{c.value}</div>
            <div style={{ fontSize: 11, color: THEME.muted, marginTop: 4 }}>{c.sub}</div>
          </div>
        ))}
      </div>

      {/* Revenue Performance: Actual vs AI Forecast (Mon-Sun) */}
      <RevenuePerformanceLineChart actualPoints={actualPoints} forecastPoints={forecastPoints} />

      {/* Secondary Operational KPI Row */}
      <div className="manager-ai-kpi-grid">
        {secondaryCards.map((c) => (
          <div
            key={c.tab}
            onClick={() => onNavigateTab(c.tab)}
            style={{
              backgroundColor: THEME.card,
              border: `1px solid ${THEME.border}`,
              borderRadius: 12,
              padding: 14,
              cursor: 'pointer',
            }}
          >
            <div style={{ fontSize: 11, fontWeight: 700, color: THEME.muted, textTransform: 'uppercase' }}>{c.label}</div>
            <div style={{ fontSize: 20, fontWeight: 900, color: THEME.green, marginTop: 6 }}>{c.value}</div>
            <div style={{ fontSize: 11, color: THEME.muted, marginTop: 4 }}>{c.sub}</div>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 16 }}>
        {/* Top Selling Dishes */}
        <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 16 }}>
          <h3 style={{ fontSize: 15, fontWeight: 800, color: THEME.green, marginBottom: 12 }}>{t('managerPortal.topSellingDishesTitle')}</h3>
          {!data?.topDishes?.length ? (
            <div style={{ fontSize: 13, color: THEME.muted }}>{t('managerPortal.noOrderSalesYet')}</div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: `1px solid ${THEME.border}`, textAlign: 'left', color: THEME.muted }}>
                  <th style={{ padding: '6px 4px' }}>{t('managerPortal.colDish')}</th>
                  <th style={{ padding: '6px 4px' }}>{t('managerPortal.colQty')}</th>
                  <th style={{ padding: '6px 4px', textAlign: 'right' }}>{t('managerPortal.colRevenue')}</th>
                </tr>
              </thead>
              <tbody>
                {data.topDishes.map((d) => (
                  <tr key={d.id} style={{ borderBottom: `1px solid ${THEME.cream}` }}>
                    <td style={{ padding: '8px 4px', fontWeight: 700, color: THEME.green }}>{translateDishName(d.name)}</td>
                    <td style={{ padding: '8px 4px' }}>{d.qty}</td>
                    <td style={{ padding: '8px 4px', textAlign: 'right', fontWeight: 700 }}>{formatCurrency(d.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Low Stock Ingredients */}
        <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 16 }}>
          <h3 style={{ fontSize: 15, fontWeight: 800, color: THEME.green, marginBottom: 12 }}>{t('managerPortal.lowStockWarningsTitle')}</h3>
          {!data?.lowStockItems?.length ? (
            <div style={{ fontSize: 13, color: THEME.muted }}>{t('managerPortal.allInventoryHealthy')}</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {data.lowStockItems.map((item) => (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '8px 12px',
                    backgroundColor: THEME.cream,
                    borderRadius: 8,
                    border: `1px solid ${THEME.border}`,
                  }}
                >
                  <span style={{ fontWeight: 700, color: THEME.green }}>{translateInventoryItem(item.itemName)}</span>
                  <span style={{ fontSize: 12, fontWeight: 800, color: '#991b1b' }}>
                    {item.currentStock} / {item.minAlertThreshold} {translateUnit(item.unit)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const ManagerMenuPricingView = () => {
  const { showToast, loadPublicMenu } = useMockStore();
  const { t, formatCurrency, translateDishName, translateCategory } = useLanguage();
  const [dishes, setDishes] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ name: '', categoryId: '', price: '', costPrice: '', description: '' });
  const [editingDish, setEditingDish] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const menuPagination = usePaginatedList(dishes, 10);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, dRes] = await Promise.all([menuApi.getCategories(), menuApi.getDishes()]);
      const cats = normalizeApiList(cRes);
      const dishList = [...normalizeApiList(dRes)].sort(
        (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime(),
      );
      setCategories(cats);
      setDishes(dishList);
      if (cats.length > 0) {
        setForm((f) => (f.categoryId ? f : { ...f, categoryId: cats[0].id }));
      }
    } catch (err) {
      showToast({
        key: 'managerPortal.failedLoadMenu',
        resolveParams: (l) => ({ error: l.translateApiError(err) }),
      });
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.name || !form.categoryId || !form.price) return;
    try {
      await menuApi.createDish({
        name: form.name,
        categoryId: form.categoryId,
        price: Number(form.price),
        costPrice: form.costPrice ? Number(form.costPrice) : undefined,
        description: form.description || undefined,
      });
      showToast('managerPortal.createdDishToast', { name: form.name });
      setForm((f) => ({ ...f, name: '', price: '', costPrice: '', description: '' }));
      await loadData();
      await loadPublicMenu();
    } catch (err) {
      showToast({
        key: 'managerPortal.createFailedToast',
        resolveParams: (l) => ({ error: l.translateApiError(err) }),
      });
    }
  };

  const handleSaveEditDish = async (e) => {
    e.preventDefault();
    if (!editingDish || savingEdit) return;
    setSavingEdit(true);
    try {
      const payload = {
        name: String(editingDish.name || '').trim(),
        categoryId: editingDish.categoryId,
        price: Number(editingDish.price || 0),
        costPrice: editingDish.costPrice !== '' && editingDish.costPrice !== null && editingDish.costPrice !== undefined
          ? Number(editingDish.costPrice)
          : undefined,
        isAvailable: Boolean(editingDish.isAvailable),
      };
      await menuApi.updateDish(editingDish.id, payload);
      showToast({
        key: 'managerPortal.dishUpdatedToast',
        resolveParams: (l) => ({ name: l.translateDishName(payload.name) }),
      });
      setEditingDish(null);
      await loadData();
      await loadPublicMenu();
    } catch (err) {
      showToast({
        key: 'managerPortal.updateFailedToast',
        resolveParams: (l) => ({ error: l.translateApiError(err) }),
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleAvail = async (dish) => {
    try {
      await menuApi.toggleAvailability(dish.id, !dish.isAvailable);
      showToast({
        key: 'managerPortal.dishAvailToast',
        resolveParams: (l) => ({
          name: l.translateDishName(dish.name),
          state: !dish.isAvailable ? l.t('managerPortal.stateAvailable') : l.t('managerPortal.stateUnavailable86'),
        }),
      });
      await loadData();
      await loadPublicMenu();
    } catch (err) {
      showToast({
        key: 'managerPortal.toggleFailedToast',
        resolveParams: (l) => ({ error: l.translateApiError(err) }),
      });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <form
        onSubmit={handleCreate}
        style={{
          backgroundColor: THEME.card,
          border: `1px solid ${THEME.border}`,
          borderRadius: 12,
          padding: 16,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
          gap: 10,
          alignItems: 'end',
        }}
      >
        <div>
          <label style={{ fontSize: 11, fontWeight: 700, color: THEME.muted }}>{t('managerPortal.dishNameReq')}</label>
          <input
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder={t('managerPortal.dishNamePlaceholder')}
            required
            style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: `1px solid ${THEME.border}`, marginTop: 4 }}
          />
        </div>
        <div>
          <label style={{ fontSize: 11, fontWeight: 700, color: THEME.muted }}>{t('managerPortal.categoryReq')}</label>
          <select
            value={form.categoryId}
            onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
            style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: `1px solid ${THEME.border}`, marginTop: 4 }}
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{translateCategory(c.name)}</option>
            ))}
          </select>
        </div>
        <div>
          <label style={{ fontSize: 11, fontWeight: 700, color: THEME.muted }}>{t('managerPortal.sellingPriceReq')}</label>
          <input
            type="number"
            value={form.price}
            onChange={(e) => setForm({ ...form, price: e.target.value })}
            placeholder="150000"
            required
            style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: `1px solid ${THEME.border}`, marginTop: 4 }}
          />
        </div>
        <div>
          <label style={{ fontSize: 11, fontWeight: 700, color: THEME.muted }}>{t('managerPortal.costPriceLabel')}</label>
          <input
            type="number"
            value={form.costPrice}
            onChange={(e) => setForm({ ...form, costPrice: e.target.value })}
            placeholder="55000"
            style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: `1px solid ${THEME.border}`, marginTop: 4 }}
          />
        </div>
        <button
          type="submit"
          style={{
            backgroundColor: THEME.green,
            color: THEME.cream,
            padding: '9px 14px',
            borderRadius: 8,
            fontWeight: 800,
            fontSize: 13,
          }}
        >
          {t('managerPortal.addDishBtn')}
        </button>
      </form>

      <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 16, overflowX: 'auto' }}>
        <h3 style={{ fontSize: 15, fontWeight: 800, color: THEME.green, marginBottom: 12 }}>
          {t('managerPortal.menuCatalogTitle', { count: dishes.length })}
        </h3>
        {loading ? (
          <div style={{ color: THEME.muted }}>{t('managerPortal.loadingMenuItems')}</div>
        ) : (
          <>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: `2px solid ${THEME.border}`, textAlign: 'left', color: THEME.muted }}>
                <th style={{ padding: 8 }}>{t('managerPortal.colDishName')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colCategory')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colSellingPrice')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colCostPrice')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colStatus')}</th>
                <th style={{ padding: 8 }}>{t('managerPortal.colActions')}</th>
              </tr>
            </thead>
            <tbody>
              {menuPagination.pageItems.map((d) => {
                const isRecentlyCreated =
                  d.createdAt && Date.now() - new Date(d.createdAt).getTime() <= 86400000;
                return (
                <tr key={d.id} style={{ borderBottom: `1px solid ${THEME.cream}` }}>
                  <td style={{ padding: 8, fontWeight: 700, color: THEME.green }}>
                    <span>{translateDishName(d.name)}</span>
                    {isRecentlyCreated && (
                      <span
                        style={{
                          marginLeft: 8,
                          padding: '2px 6px',
                          borderRadius: 9999,
                          fontSize: 10,
                          fontWeight: 800,
                          backgroundColor: '#dcfce7',
                          color: '#166534',
                        }}
                      >
                        {t('managerPortal.newBadge')}
                      </span>
                    )}
                  </td>
                  <td style={{ padding: 8 }}>{translateCategory(d.category?.name || 'General')}</td>
                  <td style={{ padding: 8 }}>
                    <strong>{formatCurrency(d.price)}</strong>
                  </td>
                  <td style={{ padding: 8 }}>
                    {formatCurrency(d.costPrice || 0)}
                  </td>
                  <td style={{ padding: 8 }}>
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: 9999,
                        fontSize: 11,
                        fontWeight: 700,
                        backgroundColor: d.isAvailable ? '#dcfce7' : '#fee2e2',
                        color: d.isAvailable ? '#166534' : '#991b1b',
                      }}
                    >
                      {d.isAvailable ? t('managerPortal.statusAvailable') : t('managerPortal.statusOutOfStock')}
                    </span>
                  </td>
                  <td style={{ padding: 8, display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingDish({
                          id: d.id,
                          name: d.name || '',
                          categoryId: d.categoryId || d.category?.id || categories[0]?.id || '',
                          price: String(Number(d.price || 0)),
                          costPrice: d.costPrice !== null && d.costPrice !== undefined ? String(Number(d.costPrice)) : '',
                          isAvailable: d.isAvailable !== false,
                        });
                      }}
                      style={{ backgroundColor: THEME.gold, color: THEME.green, padding: '4px 10px', borderRadius: 6, fontSize: 11, fontWeight: 700, cursor: 'pointer' }}
                    >
                      {t('managerPortal.editDishBtn')}
                    </button>
                    <button
                      onClick={() => handleToggleAvail(d)}
                      style={{ backgroundColor: THEME.cream, border: `1px solid ${THEME.border}`, color: THEME.green, padding: '4px 10px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}
                    >
                      {d.isAvailable ? t('managerPortal.mark86Btn') : t('managerPortal.restoreBtn')}
                    </button>
                    <button
                      onClick={async () => {
                        try {
                          await menuApi.deleteDish(d.id);
                          showToast({
                            key: 'managerPortal.deletedDishToast',
                            resolveParams: (l) => ({ name: l.translateDishName(d.name) }),
                          });
                          await loadData();
                          await loadPublicMenu();
                        } catch (err) {
                          showToast({
                            key: 'managerPortal.cannotDeleteToast',
                            resolveParams: (l) => ({ error: l.translateApiError(err) }),
                          });
                        }
                      }}
                      style={{ backgroundColor: '#fee2e2', color: '#991b1b', padding: '4px 10px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}
                    >
                      {t('common.delete')}
                    </button>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
          <ManagerTablePagination pagination={menuPagination} />
          </>
        )}
      </div>

      {/* Edit Dish Modal */}
      {editingDish && (
        <div
          className="modal-overlay"
          style={{ zIndex: 1350 }}
          onClick={() => setEditingDish(null)}
        >
          <div
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
            style={{ width: 'min(500px, 94vw)', padding: 20, backgroundColor: THEME.card, borderRadius: 12, border: `1px solid ${THEME.border}` }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ fontSize: 16, fontWeight: 900, color: THEME.green, margin: 0 }}>
                {t('managerPortal.editDishModalTitle')}
              </h3>
              <button
                type="button"
                onClick={() => setEditingDish(null)}
                style={{ fontSize: 16, color: THEME.muted, cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSaveEditDish} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, color: THEME.muted }}>
                  {t('managerPortal.dishNameReq')}
                </label>
                <input
                  required
                  value={editingDish.name}
                  onChange={(e) => setEditingDish({ ...editingDish, name: e.target.value })}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: `1px solid ${THEME.border}`, marginTop: 4 }}
                />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, color: THEME.muted }}>
                  {t('managerPortal.categoryReq')}
                </label>
                <select
                  value={editingDish.categoryId}
                  onChange={(e) => setEditingDish({ ...editingDish, categoryId: e.target.value })}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: `1px solid ${THEME.border}`, marginTop: 4, backgroundColor: '#ffffff' }}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{translateCategory(c.name)}</option>
                  ))}
                </select>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, color: THEME.muted }}>
                    {t('managerPortal.sellingPriceReq')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={editingDish.price}
                    onChange={(e) => setEditingDish({ ...editingDish, price: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: `1px solid ${THEME.border}`, marginTop: 4 }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, color: THEME.muted }}>
                    {t('managerPortal.costPriceLabel')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={editingDish.costPrice}
                    onChange={(e) => setEditingDish({ ...editingDish, costPrice: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: `1px solid ${THEME.border}`, marginTop: 4 }}
                  />
                </div>
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, color: THEME.muted }}>
                  {t('managerPortal.availabilityLabel')}
                </label>
                <select
                  value={editingDish.isAvailable ? 'true' : 'false'}
                  onChange={(e) => setEditingDish({ ...editingDish, isAvailable: e.target.value === 'true' })}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: `1px solid ${THEME.border}`, marginTop: 4, backgroundColor: '#ffffff' }}
                >
                  <option value="true">{t('managerPortal.statusAvailable')}</option>
                  <option value="false">{t('managerPortal.statusOutOfStock')}</option>
                </select>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                <button
                  type="button"
                  onClick={() => setEditingDish(null)}
                  style={{ padding: '8px 14px', borderRadius: 8, backgroundColor: '#f3f4f6', color: '#374151', fontWeight: 700, fontSize: 12 }}
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  style={{ padding: '8px 16px', borderRadius: 8, backgroundColor: THEME.green, color: THEME.cream, fontWeight: 800, fontSize: 12 }}
                >
                  {savingEdit ? '...' : t('common.save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export const ManagerInventoryView = () => {
  const { showToast } = useMockStore();
  const { t, translateDishName, translateInventoryItem, translateUnit } = useLanguage();
  const [items, setItems] = useState([]);
  const [dishes, setDishes] = useState([]);
  const [selectedDishId, setSelectedDishId] = useState('');
  const [bomRows, setBomRows] = useState([]);
  const [bomForm, setBomForm] = useState({ inventoryItemId: '', quantityRequired: '' });
  const [savingBom, setSavingBom] = useState(false);
  const [newItem, setNewItem] = useState({ itemName: '', unit: 'kg', currentStock: '', minAlertThreshold: '' });
  const [receiptForm, setReceiptForm] = useState({ inventoryItemId: '', quantity: '', unitPrice: '', supplierName: '' });
  const invPagination = usePaginatedList(items, 10);

  const loadData = useCallback(async () => {
    try {
      const [invRes, dishRes] = await Promise.all([inventoryApi.getItems(), menuApi.getDishes()]);
      const invList = normalizeApiList(invRes);
      const dishList = normalizeApiList(dishRes);
      setItems(invList);
      setDishes(dishList);
      if (invList.length > 0) {
        setReceiptForm((r) => (r.inventoryItemId ? r : { ...r, inventoryItemId: invList[0].id }));
        setBomForm((b) => (b.inventoryItemId ? b : { ...b, inventoryItemId: invList[0].id }));
      }
      if (dishList.length > 0) {
        const preferred = dishList.find((d) => Number(d._count?.recipes || 0) > 0) || dishList[0];
        setSelectedDishId((prev) => prev || preferred.id);
      }
    } catch (err) {
      showToast({
        key: 'managerPortal.failedLoadInventory',
        resolveParams: (l) => ({ error: l.translateApiError(err) }),
      });
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const loadRecipe = useCallback((dishId) => {
    if (!dishId) {
      setBomRows([]);
      return;
    }
    inventoryApi
      .getRecipe(dishId)
      .then((res) => setBomRows(Array.isArray(res) ? res : res?.recipes || []))
      .catch(() => setBomRows([]));
  }, []);

  useEffect(() => {
    loadRecipe(selectedDishId);
  }, [selectedDishId, loadRecipe]);

  const handleSaveBomIngredient = async (e) => {
    e.preventDefault();
    if (!selectedDishId || !bomForm.inventoryItemId) return;
    const qty = Number(bomForm.quantityRequired);
    if (!Number.isFinite(qty) || qty <= 0) return;

    setSavingBom(true);
    try {
      const mergedMap = new Map();
      bomRows.forEach((r) => {
        if (r.inventoryItemId) {
          mergedMap.set(r.inventoryItemId, Number(r.quantityRequired));
        }
      });
      mergedMap.set(bomForm.inventoryItemId, qty);
      const ingredients = Array.from(mergedMap.entries()).map(([inventoryItemId, quantityRequired]) => ({
        inventoryItemId,
        quantityRequired,
      }));
      const updated = await inventoryApi.setRecipe({ menuItemId: selectedDishId, ingredients });
      setBomRows(Array.isArray(updated) ? updated : updated?.recipes || []);
      setBomForm((b) => ({ ...b, quantityRequired: '' }));
      showToast('managerPortal.bomUpdatedToast');
    } catch (err) {
      showToast({
        key: 'managerPortal.errorPrefixToast',
        resolveParams: (l) => ({ error: l.translateApiError(err) }),
      });
    } finally {
      setSavingBom(false);
    }
  };

  const handleRemoveBomIngredient = async (inventoryItemId) => {
    if (!selectedDishId) return;
    const remaining = bomRows
      .filter((r) => r.inventoryItemId !== inventoryItemId)
      .map((r) => ({ inventoryItemId: r.inventoryItemId, quantityRequired: Number(r.quantityRequired) }));
    if (remaining.length === 0) {
      showToast('managerPortal.bomMinOneIngredientErr');
      return;
    }
    setSavingBom(true);
    try {
      const updated = await inventoryApi.setRecipe({ menuItemId: selectedDishId, ingredients: remaining });
      setBomRows(Array.isArray(updated) ? updated : updated?.recipes || []);
      showToast('managerPortal.bomUpdatedToast');
    } catch (err) {
      showToast({
        key: 'managerPortal.errorPrefixToast',
        resolveParams: (l) => ({ error: l.translateApiError(err) }),
      });
    } finally {
      setSavingBom(false);
    }
  };

  const handleCreateItem = async (e) => {
    e.preventDefault();
    try {
      await inventoryApi.createItem({
        itemName: newItem.itemName,
        unit: newItem.unit,
        currentStock: Number(newItem.currentStock || 0),
        minAlertThreshold: Number(newItem.minAlertThreshold || 0),
      });
      showToast('managerPortal.addedIngredientToast', { name: newItem.itemName });
      setNewItem({ itemName: '', unit: 'kg', currentStock: '', minAlertThreshold: '' });
      loadData();
    } catch (err) {
      showToast({
        key: 'managerPortal.errorPrefixToast',
        resolveParams: (l) => ({ error: l.translateApiError(err) }),
      });
    }
  };

  const handleStockIn = async (e) => {
    e.preventDefault();
    if (!receiptForm.inventoryItemId || !receiptForm.quantity) return;
    try {
      await inventoryApi.createReceipt({
        supplierName: receiptForm.supplierName || t('managerPortal.localSupplierDefault'),
        items: [
          {
            inventoryItemId: receiptForm.inventoryItemId,
            quantity: Number(receiptForm.quantity),
            unitPrice: Number(receiptForm.unitPrice || 0),
          },
        ],
      });
      showToast('managerPortal.stockReceiptRecordedToast');
      setReceiptForm((r) => ({ ...r, quantity: '', unitPrice: '' }));
      loadData();
    } catch (err) {
      showToast({
        key: 'managerPortal.stockReceiptErrorToast',
        resolveParams: (l) => ({ error: l.translateApiError(err) }),
      });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 16 }}>
        <form onSubmit={handleCreateItem} style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 16 }}>
          <h4 style={{ fontSize: 14, fontWeight: 800, color: THEME.green, marginBottom: 10 }}>{t('managerPortal.newIngredientHeader')}</h4>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <input placeholder={t('managerPortal.ingredientNamePlaceholder')} required value={newItem.itemName} onChange={(e) => setNewItem({ ...newItem, itemName: e.target.value })} style={{ padding: 8, borderRadius: 6, border: `1px solid ${THEME.border}` }} />
            <input placeholder={t('managerPortal.unitPlaceholder')} required value={newItem.unit} onChange={(e) => setNewItem({ ...newItem, unit: e.target.value })} style={{ padding: 8, borderRadius: 6, border: `1px solid ${THEME.border}` }} />
            <input type="number" step="0.01" placeholder={t('managerPortal.initialStockPlaceholder')} value={newItem.currentStock} onChange={(e) => setNewItem({ ...newItem, currentStock: e.target.value })} style={{ padding: 8, borderRadius: 6, border: `1px solid ${THEME.border}` }} />
            <input type="number" step="0.01" placeholder={t('managerPortal.minThresholdPlaceholder')} value={newItem.minAlertThreshold} onChange={(e) => setNewItem({ ...newItem, minAlertThreshold: e.target.value })} style={{ padding: 8, borderRadius: 6, border: `1px solid ${THEME.border}` }} />
          </div>
          <button type="submit" style={{ marginTop: 10, backgroundColor: THEME.green, color: THEME.cream, padding: '8px 14px', borderRadius: 8, fontWeight: 700, fontSize: 12 }}>
            {t('managerPortal.addIngredientBtn')}
          </button>
        </form>

        <form onSubmit={handleStockIn} style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 16 }}>
          <h4 style={{ fontSize: 14, fontWeight: 800, color: THEME.green, marginBottom: 10 }}>{t('managerPortal.stockInReceiptTitle')}</h4>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <select value={receiptForm.inventoryItemId} onChange={(e) => setReceiptForm({ ...receiptForm, inventoryItemId: e.target.value })} style={{ padding: 8, borderRadius: 6, border: `1px solid ${THEME.border}` }}>
              {items.map((i) => (
                <option key={i.id} value={i.id}>{translateInventoryItem(i.itemName)} ({translateUnit(i.unit)})</option>
              ))}
            </select>
            <input placeholder={t('managerPortal.supplierNamePlaceholder')} value={receiptForm.supplierName} onChange={(e) => setReceiptForm({ ...receiptForm, supplierName: e.target.value })} style={{ padding: 8, borderRadius: 6, border: `1px solid ${THEME.border}` }} />
            <input type="number" step="0.01" required placeholder={t('managerPortal.quantityPlaceholder')} value={receiptForm.quantity} onChange={(e) => setReceiptForm({ ...receiptForm, quantity: e.target.value })} style={{ padding: 8, borderRadius: 6, border: `1px solid ${THEME.border}` }} />
            <input type="number" required placeholder={t('managerPortal.unitPriceVndPlaceholder')} value={receiptForm.unitPrice} onChange={(e) => setReceiptForm({ ...receiptForm, unitPrice: e.target.value })} style={{ padding: 8, borderRadius: 6, border: `1px solid ${THEME.border}` }} />
          </div>
          <button type="submit" style={{ marginTop: 10, backgroundColor: THEME.gold, color: THEME.green, padding: '8px 14px', borderRadius: 8, fontWeight: 800, fontSize: 12 }}>
            {t('managerPortal.recordStockReceiptBtn')}
          </button>
        </form>
      </div>

      <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 16, overflowX: 'auto' }}>
        <h3 style={{ fontSize: 15, fontWeight: 800, color: THEME.green, marginBottom: 10 }}>{t('managerPortal.inventoryStockLevelsTitle', { count: items.length })}</h3>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ borderBottom: `2px solid ${THEME.border}`, textAlign: 'left', color: THEME.muted }}>
              <th style={{ padding: 8 }}>{t('managerPortal.colIngredient')}</th>
              <th style={{ padding: 8 }}>{t('managerPortal.colUnit')}</th>
              <th style={{ padding: 8 }}>{t('managerPortal.colCurrentStock')}</th>
              <th style={{ padding: 8 }}>{t('managerPortal.colMinThreshold')}</th>
              <th style={{ padding: 8 }}>{t('managerPortal.colStatus')}</th>
            </tr>
          </thead>
          <tbody>
            {invPagination.pageItems.map((i) => {
              const isLow = Number(i.currentStock) <= Number(i.minAlertThreshold);
              return (
                <tr key={i.id} style={{ borderBottom: `1px solid ${THEME.cream}` }}>
                  <td style={{ padding: 8, fontWeight: 700, color: THEME.green }}>{translateInventoryItem(i.itemName)}</td>
                  <td style={{ padding: 8 }}>{translateUnit(i.unit)}</td>
                  <td style={{ padding: 8, fontWeight: 700 }}>{Number(i.currentStock)}</td>
                  <td style={{ padding: 8 }}>{Number(i.minAlertThreshold)}</td>
                  <td style={{ padding: 8 }}>
                    <span style={{ padding: '2px 8px', borderRadius: 9999, fontSize: 11, fontWeight: 700, backgroundColor: isLow ? '#fee2e2' : '#dcfce7', color: isLow ? '#991b1b' : '#166534' }}>
                      {isLow ? t('managerPortal.statusLowStock') : t('managerPortal.statusHealthy')}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <ManagerTablePagination pagination={invPagination} />
      </div>

      <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <h3 style={{ fontSize: 15, fontWeight: 800, color: THEME.green }}>{t('managerPortal.recipeBomViewerTitle')}</h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <label style={{ fontSize: 12, fontWeight: 700, color: THEME.muted }}>{t('managerPortal.bomSelectDishLabel')}:</label>
            <select
              value={selectedDishId}
              onChange={(e) => setSelectedDishId(e.target.value)}
              style={{ padding: '7px 12px', borderRadius: 6, border: `1px solid ${THEME.border}`, color: THEME.green, backgroundColor: '#ffffff', fontWeight: 700, minWidth: 260 }}
            >
              {dishes.map((d) => (
                <option key={d.id} value={d.id} style={{ color: '#0f172a', backgroundColor: '#ffffff' }}>
                  {translateDishName(d.name)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {bomRows.length === 0 ? (
          <div style={{ fontSize: 13, color: THEME.muted, padding: '8px 0' }}>{t('managerPortal.noBomMapped')}</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: `2px solid ${THEME.border}`, textAlign: 'left', color: THEME.muted }}>
                  <th style={{ padding: 8 }}>{t('managerPortal.bomIngredientLabel')}</th>
                  <th style={{ padding: 8 }}>{t('managerPortal.bomQtyPerServingLabel')}</th>
                  <th style={{ padding: 8 }}>{t('managerPortal.colUnit')}</th>
                  <th style={{ padding: 8, textAlign: 'right' }}>{t('managerPortal.colActions')}</th>
                </tr>
              </thead>
              <tbody>
                {bomRows.map((r) => (
                  <tr key={r.id || r.inventoryItemId} style={{ borderBottom: `1px solid ${THEME.cream}` }}>
                    <td style={{ padding: 8, fontWeight: 700, color: THEME.green }}>
                      {translateInventoryItem(r.inventoryItem?.itemName || '')}
                    </td>
                    <td style={{ padding: 8, fontWeight: 700 }}>{Number(r.quantityRequired)}</td>
                    <td style={{ padding: 8 }}>{r.inventoryItem?.unit ? translateUnit(r.inventoryItem.unit) : '—'}</td>
                    <td style={{ padding: 8, textAlign: 'right' }}>
                      <button
                        type="button"
                        disabled={savingBom}
                        onClick={() => handleRemoveBomIngredient(r.inventoryItemId)}
                        style={{ backgroundColor: '#fee2e2', color: '#991b1b', padding: '4px 10px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}
                      >
                        {t('managerPortal.bomRemoveBtn')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <form onSubmit={handleSaveBomIngredient} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, alignItems: 'end', paddingTop: 10, borderTop: `1px solid ${THEME.cream}` }}>
          <div>
            <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: THEME.muted, marginBottom: 4 }}>{t('managerPortal.bomIngredientLabel')}</label>
            <select
              value={bomForm.inventoryItemId}
              onChange={(e) => setBomForm({ ...bomForm, inventoryItemId: e.target.value })}
              style={{ width: '100%', padding: '7px 10px', borderRadius: 6, border: `1px solid ${THEME.border}`, color: THEME.green, backgroundColor: '#ffffff' }}
            >
              {items.map((i) => (
                <option key={i.id} value={i.id}>
                  {translateInventoryItem(i.itemName)} ({translateUnit(i.unit)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: THEME.muted, marginBottom: 4 }}>{t('managerPortal.bomQtyPerServingLabel')}</label>
            <input
              type="number"
              step="0.001"
              min="0.001"
              required
              placeholder="0.15"
              value={bomForm.quantityRequired}
              onChange={(e) => setBomForm({ ...bomForm, quantityRequired: e.target.value })}
              style={{ width: '100%', padding: '7px 10px', borderRadius: 6, border: `1px solid ${THEME.border}` }}
            />
          </div>
          <button
            type="submit"
            disabled={savingBom || !selectedDishId || !bomForm.inventoryItemId}
            style={{ backgroundColor: THEME.green, color: THEME.cream, padding: '8px 14px', borderRadius: 8, fontWeight: 800, fontSize: 12 }}
          >
            {t('managerPortal.bomSaveIngredientBtn')}
          </button>
        </form>
      </div>
    </div>
  );
};

export const ManagerStaffShiftsView = () => {
  const { showToast } = useMockStore();
  const { t, formatDate, formatDateTime, translateRole, translateStatus, translateEnum, translateBackendText } = useLanguage();
  const [staff, setStaff] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [selectedSchedule, setSelectedSchedule] = useState(null);
  const staffPagination = usePaginatedList(staff, 10);
  const attPagination = usePaginatedList(attendance, 10);
  const leavePagination = usePaginatedList(leaves, 10);

  const loadData = useCallback(async () => {
    try {
      const [sRes, shRes, attRes, lvRes] = await Promise.all([
        staffApi.getStaff(),
        staffApi.getShifts(),
        attendanceApi.getRecords().catch(() => []),
        attendanceApi.getLeaveRequests(),
      ]);
      setStaff(Array.isArray(sRes) ? sRes : sRes?.data || []);
      setShifts(Array.isArray(shRes) ? shRes : shRes?.data || []);
      setAttendance(Array.isArray(attRes) ? attRes : attRes?.data || []);
      setLeaves(Array.isArray(lvRes) ? lvRes : lvRes?.data || []);
    } catch (err) {
      showToast({
        key: 'managerPortal.failedLoadStaff',
        resolveParams: (l) => ({ error: l.translateApiError(err) }),
      });
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleViewSchedule = async (staffMember) => {
    try {
      const res = await staffApi.getSchedule(staffMember.id);
      const list = Array.isArray(res) ? res : res?.schedule || res?.data || [];
      setSelectedSchedule({ id: staffMember.id, name: staffMember.fullName, items: list });
    } catch (err) {
      showToast({
        key: 'managerPortal.failedLoadSchedule',
        resolveParams: (l) => ({ error: l.translateApiError(err) }),
      });
    }
  };

  const handleReviewLeave = async (id, status) => {
    try {
      await attendanceApi.reviewLeaveRequest(id, status, `Reviewed by Manager (${status})`);
      showToast({
        key: 'managerPortal.leaveReviewedToast',
        resolveParams: (l) => ({ status: l.translateStatus(status, 'leaveStatus') }),
      });
      await loadData();
    } catch (err) {
      showToast({
        key: 'managerPortal.reviewFailedToast',
        resolveParams: (l) => ({ error: l.translateApiError(err) }),
      });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ backgroundColor: THEME.cream, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: '10px 14px', fontSize: 12, color: THEME.muted }}>
        <strong>{t('managerPortal.rbacScopePrefix')}</strong> {t('managerPortal.rbacScopeBody')}
      </div>

      <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 16 }}>
        <h3 style={{ fontSize: 15, fontWeight: 800, color: THEME.green, marginBottom: 10 }}>{t('managerPortal.staffDirectoryTitle', { count: staff.length })}</h3>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ borderBottom: `2px solid ${THEME.border}`, textAlign: 'left', color: THEME.muted }}>
              <th style={{ padding: 8 }}>{t('managerPortal.colName')}</th>
              <th style={{ padding: 8 }}>{t('managerPortal.colRole')}</th>
              <th style={{ padding: 8 }}>{t('managerPortal.colPhone')}</th>
              <th style={{ padding: 8 }}>{t('managerPortal.colEmail')}</th>
              <th style={{ padding: 8 }}>{t('managerPortal.colStatus')}</th>
              <th style={{ padding: 8 }}>{t('managerPortal.colSchedule')}</th>
            </tr>
          </thead>
          <tbody>
            {staffPagination.pageItems.map((s) => {
              const isSelectedStaff = selectedSchedule?.id === s.id;
              return (
              <tr
                key={s.id}
                style={{
                  borderBottom: `1px solid ${THEME.cream}`,
                  backgroundColor: isSelectedStaff ? '#f0fdf4' : 'transparent',
                  boxShadow: isSelectedStaff ? 'inset 4px 0 0 #0f766e' : 'none',
                }}
              >
                <td style={{ padding: 8, fontWeight: 700, color: THEME.green }}>{s.fullName}</td>
                <td style={{ padding: 8 }}><span style={{ backgroundColor: THEME.gold, color: THEME.green, padding: '2px 8px', borderRadius: 9999, fontSize: 11, fontWeight: 800 }}>{translateRole(s.role?.name || s.role)}</span></td>
                <td style={{ padding: 8 }}>{s.phone}</td>
                <td style={{ padding: 8 }}>{s.email || '—'}</td>
                <td style={{ padding: 8 }}>{s.isActive ? t('managerPortal.statusActive') : t('managerPortal.statusInactive')}</td>
                <td style={{ padding: 8 }}>
                  <button
                    onClick={() => handleViewSchedule(s)}
                    style={{
                      backgroundColor: isSelectedStaff ? '#0f766e' : THEME.cream,
                      border: `1px solid ${isSelectedStaff ? '#0f766e' : THEME.border}`,
                      color: isSelectedStaff ? '#ffffff' : THEME.green,
                      padding: '4px 10px',
                      borderRadius: 6,
                      fontSize: 11,
                      fontWeight: 700,
                    }}
                  >
                    {isSelectedStaff ? t('managerPortal.viewingScheduleBtn') : t('managerPortal.viewScheduleBtn')}
                  </button>
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
        <ManagerTablePagination pagination={staffPagination} />
        {selectedSchedule && (
          <div style={{ marginTop: 12, padding: 12, backgroundColor: THEME.cream, borderRadius: 8, border: `1px solid ${THEME.border}` }}>
            <strong style={{ color: THEME.green }}>{t('managerPortal.scheduleForTitle', { name: selectedSchedule.name })}</strong>{' '}
            {selectedSchedule.items.length === 0
              ? t('managerPortal.noShiftsAssigned')
              : selectedSchedule.items
                  .map((a) => `${formatDate(a.assignedDate)} (${a.shift?.name ? translateEnum('shift', a.shift.name) : t('managerPortal.shiftFallback')})`)
                  .join(', ')}
          </div>
        )}
      </div>

      <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 16 }}>
        <h3 style={{ fontSize: 15, fontWeight: 800, color: THEME.green, marginBottom: 10 }}>
          {t('managerPortal.shiftAndAttendanceTitle', { shiftCount: shifts.length, attCount: attendance.length })}
        </h3>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
          {shifts.map((sh) => (
            <span key={sh.id} style={{ backgroundColor: THEME.cream, border: `1px solid ${THEME.border}`, padding: '4px 10px', borderRadius: 8, fontSize: 12, fontWeight: 700, color: THEME.green }}>
              {translateEnum('shift', sh.name)}: {sh.startTime} - {sh.endTime}
            </span>
          ))}
        </div>
        {attendance.length === 0 ? (
          <div style={{ fontSize: 13, color: THEME.muted }}>{t('managerPortal.noAttendanceYet')}</div>
        ) : (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {attPagination.pageItems.map((att) => (
                <div key={att.id} style={{ fontSize: 12, padding: '6px 10px', backgroundColor: THEME.cream, borderRadius: 6 }}>
                  <strong>{att.user?.fullName || t('managerPortal.staffFallback')}</strong> • {translateStatus(att.status, 'attendanceStatus')} • {t('managerPortal.checkInPrefix')} {att.checkInTime ? formatDateTime(att.checkInTime) : '—'}
                </div>
              ))}
            </div>
            <ManagerTablePagination pagination={attPagination} />
          </>
        )}
      </div>

      {true && (
        <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 16 }}>
          <h3 style={{ fontSize: 15, fontWeight: 800, color: THEME.green, marginBottom: 10 }}>
            {t('managerPortal.shiftSwapLeaveTitle', { count: leaves.length })}
          </h3>
          {leaves.length === 0 && (
            <div style={{ fontSize: 13, color: THEME.muted, padding: 10 }}>
              {t('managerPortal.noLeaveOrSwapRequests')}
            </div>
          )}
          {leavePagination.pageItems.map((l) => (
            <div key={l.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 10, borderBottom: `1px solid ${THEME.cream}` }}>
              <div>
                <strong>{l.user?.fullName || t('managerPortal.staffFallback')}</strong> • {formatDate(l.startDate)} → {formatDate(l.endDate)}
                <div style={{ fontSize: 12, color: THEME.muted }}>
                  {l.requestType === 'SHIFT_SWAP' && (
                    <span>
                      {t('managerPortal.shiftSwapSummaryLine', {
                        from: l.fromShiftLabel ? translateEnum('shift', l.fromShiftLabel) : t('managerPortal.assignedShiftFallback'),
                        to: l.requestedShiftAssignment?.shift?.name ? translateEnum('shift', l.requestedShiftAssignment.shift.name) : t('managerPortal.targetShiftFallback'),
                        user: l.requestedShiftAssignment?.user?.fullName || t('managerPortal.staffMemberFallback'),
                      })}
                    </span>
                  )}
                  {translateBackendText(l.reason)} ({translateStatus(l.status, 'leaveStatus')})
                </div>
              </div>
              {l.status === 'PENDING' && (
                <div style={{ display: 'flex', gap: 8 }}>
                  <button onClick={() => handleReviewLeave(l.id, 'APPROVED')} style={{ backgroundColor: THEME.green, color: THEME.cream, padding: '5px 10px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}>
                    {t('managerPortal.btnApproveShort')}
                  </button>
                  <button onClick={() => handleReviewLeave(l.id, 'REJECTED')} style={{ backgroundColor: '#fee2e2', color: '#991b1b', padding: '5px 10px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}>
                    {t('managerPortal.btnRejectShort')}
                  </button>
                </div>
              )}
            </div>
          ))}
          <ManagerTablePagination pagination={leavePagination} />
        </div>
      )}
    </div>
  );
};

export const ManagerPromotionsView = () => {
  const { showToast } = useMockStore();
  const { t, formatCurrency, formatDate, translateBackendText } = useLanguage();
  const [promos, setPromos] = useState([]);
  const promoPagination = usePaginatedList(promos, 10);
  const [form, setForm] = useState({
    code: '',
    description: '',
    discountType: 'PERCENT',
    discountValue: '10',
    minOrderAmount: '200000',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
  });

  const loadData = useCallback(async () => {
    try {
      const res = await billingApi.getPromotions();
      setPromos(normalizeApiList(res));
    } catch (err) {
      showToast({
        key: 'managerPortal.failedLoadPromos',
        resolveParams: (l) => ({ error: l.translateApiError(err) }),
      });
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      const numericDiscount = Number(form.discountValue || 0);
      await billingApi.createPromotion({
        code: form.code,
        description: form.description,
        ...(form.discountType === 'PERCENT'
          ? { discountPercent: numericDiscount }
          : { discountAmount: numericDiscount }),
        minOrderAmount: Number(form.minOrderAmount || 0),
        startDate: new Date(form.startDate).toISOString(),
        endDate: new Date(form.endDate).toISOString(),
      });
      showToast('managerPortal.promoCreatedToast', { code: form.code.toUpperCase() });
      setForm((f) => ({ ...f, code: '', description: '' }));
      loadData();
    } catch (err) {
      showToast({
        key: 'managerPortal.errorPrefixToast',
        resolveParams: (l) => ({ error: l.translateApiError(err) }),
      });
    }
  };

  const handleToggle = async (id) => {
    try {
      await billingApi.togglePromotion(id);
      showToast('managerPortal.promoUpdatedToast');
      loadData();
    } catch (err) {
      showToast({
        key: 'managerPortal.errorPrefixToast',
        resolveParams: (l) => ({ error: l.translateApiError(err) }),
      });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <form onSubmit={handleCreate} style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 12, alignItems: 'end' }}>
        <div>
          <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: THEME.muted, marginBottom: 4 }}>
            {t('managerPortal.promoCodeLabel')}
          </label>
          <input required placeholder={t('managerPortal.voucherCodePlaceholder')} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} style={{ width: '100%', padding: 8, borderRadius: 6, border: `1px solid ${THEME.border}` }} />
        </div>
        <div>
          <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: THEME.muted, marginBottom: 4 }}>
            {t('managerPortal.promoNameLabel')}
          </label>
          <input placeholder={t('managerPortal.descriptionPlaceholder')} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} style={{ width: '100%', padding: 8, borderRadius: 6, border: `1px solid ${THEME.border}` }} />
        </div>
        <div>
          <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: THEME.muted, marginBottom: 4 }}>
            {t('managerPortal.promoDiscountTypeLabel')}
          </label>
          <select
            value={form.discountType}
            onChange={(e) => setForm({ ...form, discountType: e.target.value, discountValue: e.target.value === 'PERCENT' ? '10' : '50000' })}
            style={{ width: '100%', padding: 8, borderRadius: 6, border: `1px solid ${THEME.border}`, backgroundColor: '#ffffff', color: THEME.green }}
          >
            <option value="PERCENT">{t('managerPortal.promoTypePercent')}</option>
            <option value="AMOUNT">{t('managerPortal.promoTypeAmount')}</option>
          </select>
        </div>
        <div>
          <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: THEME.muted, marginBottom: 4 }}>
            {t('managerPortal.promoDiscountValueLabel')}
          </label>
          <input type="number" min="0" max={form.discountType === 'PERCENT' ? '100' : undefined} required placeholder={form.discountType === 'PERCENT' ? '10' : '50000'} value={form.discountValue} onChange={(e) => setForm({ ...form, discountValue: e.target.value })} style={{ width: '100%', padding: 8, borderRadius: 6, border: `1px solid ${THEME.border}` }} />
        </div>
        <div>
          <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: THEME.muted, marginBottom: 4 }}>
            {t('managerPortal.promoMinOrderLabel')}
          </label>
          <input type="number" min="0" placeholder="200000" value={form.minOrderAmount} onChange={(e) => setForm({ ...form, minOrderAmount: e.target.value })} style={{ width: '100%', padding: 8, borderRadius: 6, border: `1px solid ${THEME.border}` }} />
        </div>
        <div>
          <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: THEME.muted, marginBottom: 4 }}>
            {t('managerPortal.promoStartDateLabel')}
          </label>
          <input type="date" required value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} style={{ width: '100%', padding: 8, borderRadius: 6, border: `1px solid ${THEME.border}` }} />
        </div>
        <div>
          <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: THEME.muted, marginBottom: 4 }}>
            {t('managerPortal.promoEndDateLabel')}
          </label>
          <input type="date" required value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} style={{ width: '100%', padding: 8, borderRadius: 6, border: `1px solid ${THEME.border}` }} />
        </div>
        <button type="submit" style={{ backgroundColor: THEME.green, color: THEME.cream, padding: '9px 14px', borderRadius: 8, fontWeight: 800, fontSize: 13 }}>
          {t('managerPortal.createPromoBtn')}
        </button>
      </form>

      <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 16 }}>
        <h3 style={{ fontSize: 15, fontWeight: 800, color: THEME.green, marginBottom: 10 }}>{t('managerPortal.promotionsTitle', { count: promos.length })}</h3>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ borderBottom: `2px solid ${THEME.border}`, textAlign: 'left', color: THEME.muted }}>
              <th style={{ padding: 8 }}>{t('managerPortal.colCode')}</th>
              <th style={{ padding: 8 }}>{t('managerPortal.colDescription')}</th>
              <th style={{ padding: 8 }}>{t('managerPortal.colDiscount')}</th>
              <th style={{ padding: 8 }}>{t('managerPortal.colValidity')}</th>
              <th style={{ padding: 8 }}>{t('managerPortal.colStatus')}</th>
              <th style={{ padding: 8 }}>{t('managerPortal.colAction')}</th>
            </tr>
          </thead>
          <tbody>
            {promoPagination.pageItems.map((p) => (
              <tr key={p.id} style={{ borderBottom: `1px solid ${THEME.cream}` }}>
                <td style={{ padding: 8, fontWeight: 800, color: THEME.green }}>{p.code}</td>
                <td style={{ padding: 8 }}>{p.description ? translateBackendText(p.description) : '—'}</td>
                <td style={{ padding: 8 }}>{p.discountPercent ? `${p.discountPercent}%` : formatCurrency(p.discountAmount)}</td>
                <td style={{ padding: 8, fontSize: 12 }}>{formatDate(p.startDate)} → {formatDate(p.endDate)}</td>
                <td style={{ padding: 8 }}>
                  <span style={{ padding: '2px 8px', borderRadius: 9999, fontSize: 11, fontWeight: 700, backgroundColor: p.isActive ? '#dcfce7' : '#fee2e2', color: p.isActive ? '#166534' : '#991b1b' }}>
                    {p.isActive ? t('managerPortal.statusActive') : t('managerPortal.statusInactive')}
                  </span>
                </td>
                <td style={{ padding: 8 }}>
                  <button onClick={() => handleToggle(p.id)} style={{ backgroundColor: THEME.gold, color: THEME.green, padding: '4px 10px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}>
                    {p.isActive ? t('managerPortal.btnDeactivate') : t('managerPortal.btnActivate')}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <ManagerTablePagination pagination={promoPagination} />
      </div>
    </div>
  );
};

export const ManagerReservationsView = () => {
  const { showToast } = useMockStore();
  const { t, formatDateTime, translateAreaOrFloor, translateStatus } = useLanguage();
  const [list, setList] = useState([]);

  const loadData = useCallback(async () => {
    try {
      const res = await reservationsApi.getReservations();
      const rawList = Array.isArray(res) ? res : res?.data || [];
      const sorted = [...rawList].sort(
        (a, b) =>
          new Date(b.createdAt || b.reservationTime || 0).getTime() -
            new Date(a.createdAt || a.reservationTime || 0).getTime() ||
          new Date(b.reservationTime || 0).getTime() -
            new Date(a.reservationTime || 0).getTime(),
      );
      setList(sorted);
    } catch (err) {
      showToast({
        key: 'managerPortal.failedLoadReservations',
        resolveParams: (l) => ({ error: l.translateApiError(err) }),
      });
    }
  }, [showToast]);

  const resPagination = usePaginatedList(list, 10);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleStatus = async (id, status) => {
    try {
      await reservationsApi.updateStatus(id, status);
      showToast({
        key: 'managerPortal.resUpdatedToast',
        resolveParams: (l) => ({ status: l.translateStatus(status, 'reservationStatus') }),
      });
      loadData();
    } catch (err) {
      showToast({
        key: 'managerPortal.errorPrefixToast',
        resolveParams: (l) => ({ error: l.translateApiError(err) }),
      });
    }
  };

  return (
    <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 16 }}>
      <h3 style={{ fontSize: 15, fontWeight: 800, color: THEME.green, marginBottom: 12 }}>{t('managerPortal.tableReservationsTitle', { count: list.length })}</h3>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
        <thead>
          <tr style={{ borderBottom: `2px solid ${THEME.border}`, textAlign: 'left', color: THEME.muted }}>
            <th style={{ padding: 8 }}>{t('managerPortal.colGuest')}</th>
            <th style={{ padding: 8 }}>{t('managerPortal.colPhone')}</th>
            <th style={{ padding: 8 }}>{t('managerPortal.colPartySize')}</th>
            <th style={{ padding: 8 }}>{t('managerPortal.colTime')}</th>
            <th style={{ padding: 8 }}>{t('managerPortal.colTable')}</th>
            <th style={{ padding: 8 }}>{t('managerPortal.colStatus')}</th>
            <th style={{ padding: 8 }}>{t('managerPortal.colActions')}</th>
          </tr>
        </thead>
        <tbody>
          {resPagination.pageItems.map((r) => (
            <tr key={r.id} style={{ borderBottom: `1px solid ${THEME.cream}` }}>
              <td style={{ padding: 8, fontWeight: 700, color: THEME.green }}>{r.guestName}</td>
              <td style={{ padding: 8 }}>{r.guestPhone}</td>
              <td style={{ padding: 8 }}>{t('managerPortal.guestsCount', { count: r.partySize })}</td>
              <td style={{ padding: 8 }}>{formatDateTime(r.reservationTime)}</td>
              <td style={{ padding: 8 }}>{r.table?.tableNumber ? translateAreaOrFloor(r.table.tableNumber) : t('managerPortal.unassignedTable')}</td>
              <td style={{ padding: 8 }}>
                <span style={{ backgroundColor: THEME.gold, color: THEME.green, padding: '2px 8px', borderRadius: 9999, fontSize: 11, fontWeight: 700 }}>{translateStatus(r.status, 'reservationStatus')}</span>
              </td>
              <td style={{ padding: 8, display: 'flex', gap: 6 }}>
                {r.status === 'PENDING' && (
                  <button onClick={() => handleStatus(r.id, 'CONFIRMED')} style={{ backgroundColor: THEME.green, color: THEME.cream, padding: '4px 10px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}>
                    {t('managerPortal.btnConfirmShort')}
                  </button>
                )}
                {['PENDING', 'CONFIRMED'].includes(r.status) && (
                  <button onClick={() => handleStatus(r.id, 'CANCELLED')} style={{ backgroundColor: '#fee2e2', color: '#991b1b', padding: '4px 10px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}>
                    {t('common.cancel')}
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <ManagerTablePagination pagination={resPagination} />
    </div>
  );
};

export const ManagerOrdersView = () => {
  const { showToast } = useMockStore();
  const { t, formatCurrency, formatDateTime, translateAreaOrFloor, translateDishName, translateStatus } = useLanguage();
  const [orders, setOrders] = useState([]);
  const ordersPagination = usePaginatedList(orders, 10);

  const loadData = useCallback(async () => {
    try {
      const res = await ordersApi.getOrders();
      setOrders(Array.isArray(res) ? res : res?.data || []);
    } catch (err) {
      showToast({
        key: 'managerPortal.failedLoadOrders',
        resolveParams: (l) => ({ error: l.translateApiError(err) }),
      });
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleStatus = async (id, status) => {
    try {
      await ordersApi.updateOrder(id, { status });
      showToast({
        key: 'managerPortal.orderUpdatedToast',
        resolveParams: (l) => ({ status: l.translateStatus(status, 'orderStatus') }),
      });
      loadData();
    } catch (err) {
      showToast({
        key: 'managerPortal.errorPrefixToast',
        resolveParams: (l) => ({ error: l.translateApiError(err) }),
      });
    }
  };

  return (
    <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 16 }}>
      <h3 style={{ fontSize: 15, fontWeight: 800, color: THEME.green, marginBottom: 12 }}>{t('managerPortal.restaurantOrdersTitle', { count: orders.length })}</h3>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
        <thead>
          <tr style={{ borderBottom: `2px solid ${THEME.border}`, textAlign: 'left', color: THEME.muted }}>
            <th style={{ padding: 8 }}>{t('managerPortal.colOrderCode')}</th>
            <th style={{ padding: 8 }}>{t('managerPortal.colTable')}</th>
            <th style={{ padding: 8 }}>{t('managerPortal.colItems')}</th>
            <th style={{ padding: 8 }}>{t('managerPortal.colTotal')}</th>
            <th style={{ padding: 8 }}>{t('managerPortal.colStatus')}</th>
            <th style={{ padding: 8 }}>{t('managerPortal.colCreated')}</th>
            <th style={{ padding: 8 }}>{t('managerPortal.colAction')}</th>
          </tr>
        </thead>
        <tbody>
          {ordersPagination.pageItems.map((o) => (
            <tr key={o.id} style={{ borderBottom: `1px solid ${THEME.cream}` }}>
              <td style={{ padding: 8, fontWeight: 800, color: THEME.green }}>{o.orderCode}</td>
              <td style={{ padding: 8 }}>
                {o.areaName && o.tableName
                  ? `${translateAreaOrFloor(o.areaName)} • ${translateAreaOrFloor(o.tableName)}`
                  : o.tableName
                  ? translateAreaOrFloor(o.tableName)
                  : o.session?.table?.tableNumber
                  ? `${translateAreaOrFloor(`Floor ${o.session.table.floor}`)} • ${translateAreaOrFloor(o.session.table.tableNumber)}`
                  : t('managerPortal.unassignedTable')}
              </td>
              <td style={{ padding: 8 }}>{o.orderItems?.map((i) => `${i.quantity}x ${i.menuItem?.name ? translateDishName(i.menuItem.name) : t('managerPortal.itemFallback')}`).join(', ') || '—'}</td>
              <td style={{ padding: 8, fontWeight: 700 }}>{formatCurrency(o.totalAmount)}</td>
              <td style={{ padding: 8 }}>
                <span style={{ backgroundColor: THEME.gold, color: THEME.green, padding: '2px 8px', borderRadius: 9999, fontSize: 11, fontWeight: 700 }}>{translateStatus(o.status, 'orderStatus')}</span>
              </td>
              <td style={{ padding: 8, fontSize: 12 }}>{formatDateTime(o.createdAt)}</td>
              <td style={{ padding: 8 }}>
                {o.status === 'COMPLETED' ? (
                  <span
                    style={{
                      display: 'inline-block',
                      backgroundColor: '#dcfce7',
                      color: '#166534',
                      padding: '3px 10px',
                      borderRadius: 9999,
                      fontSize: 11,
                      fontWeight: 700,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {t('managerPortal.orderCompletedTag')}
                  </span>
                ) : o.status !== 'CANCELLED' ? (
                  <button onClick={() => handleStatus(o.id, 'COMPLETED')} style={{ backgroundColor: THEME.green, color: THEME.cream, padding: '4px 10px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}>
                    {t('managerPortal.markCompletedBtn')}
                  </button>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <ManagerTablePagination pagination={ordersPagination} />
    </div>
  );
};

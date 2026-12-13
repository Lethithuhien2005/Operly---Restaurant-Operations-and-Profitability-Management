import React, { useState, useEffect, useCallback } from 'react';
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

const THEME = {
  green: '#263d1c',
  cream: '#f8f4e8',
  gold: '#ead196',
  card: '#ffffff',
  border: '#dfd6be',
  muted: '#5a6b52',
};

export const ManagerDashboardView = ({ onNavigateTab }) => {
  const { t, formatCurrency, translateDishName, translateInventoryItem, translateUnit } = useLanguage();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    analyticsApi
      .getDashboard()
      .then(setData)
      .catch((error) => setLoadError(error?.message || 'Unable to load dashboard data from the API.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div style={{ padding: 24, color: THEME.muted }}>{t('managerPortal.loadingDashboard')}</div>;
  if (loadError) return <div role="alert" style={{ padding: 24, color: '#991b1b' }}>{loadError}</div>;
  const kpis = data?.kpis || {};

  const cards = [
    { label: t('managerPortal.cardTotalRevenue'), value: formatCurrency(kpis.totalRevenue), sub: t('managerPortal.cardMarginSub', { pct: kpis.grossMarginPct || 0 }), tab: 'fi-revenue-analytics' },
    { label: t('managerPortal.cardGrossProfit'), value: formatCurrency(kpis.grossProfit), sub: t('managerPortal.cardCogsSub', { amount: formatCurrency(kpis.totalCost) }), tab: 'fi-menu-profitability' },
    { label: t('managerPortal.cardOrdersActiveTotal'), value: `${kpis.activeOrders || 0} / ${kpis.totalOrders || 0}`, sub: t('managerPortal.cardTablesOccupiedSub', { occupied: kpis.occupiedTables || 0, total: kpis.totalTables || 0 }), tab: 'orders' },
    { label: t('managerPortal.cardPendingReservations'), value: kpis.pendingReservations || 0, sub: t('managerPortal.cardUpcomingBookings'), tab: 'reservations' },
    { label: t('managerPortal.cardLowStockAlerts'), value: kpis.lowStockCount || 0, sub: t('managerPortal.cardBelowThresholdSub'), tab: 'inventory' },
    { label: t('managerPortal.cardAiAlertsActions'), value: `${kpis.openAnomaliesCount || 0} / ${kpis.pendingRecommendationsCount || 0}`, sub: t('managerPortal.cardAnomaliesRecsSub'), tab: 'fi-recommendations' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
        {cards.map((c) => (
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
            <div style={{ fontSize: 12, fontWeight: 700, color: THEME.muted, textTransform: 'uppercase' }}>{c.label}</div>
            <div style={{ fontSize: 22, fontWeight: 900, color: THEME.green, marginTop: 6 }}>{c.value}</div>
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
  const [editingId, setEditingId] = useState(null);
  const [editPrice, setEditPrice] = useState('');
  const [editCost, setEditCost] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, dRes] = await Promise.all([menuApi.getCategories(), menuApi.getDishes()]);
      const cats = Array.isArray(cRes) ? cRes : cRes?.data || [];
      const dishList = Array.isArray(dRes) ? dRes : dRes?.data || [];
      setCategories(cats);
      setDishes(dishList);
      if (cats.length > 0 && !form.categoryId) {
        setForm((f) => ({ ...f, categoryId: cats[0].id }));
      }
    } catch (err) {
      showToast({
        key: 'managerPortal.failedLoadMenu',
        resolveParams: (l) => ({ error: l.translateApiError(err) }),
      });
    } finally {
      setLoading(false);
    }
  }, [showToast, form.categoryId]);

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

  const handleSavePrice = async (id) => {
    try {
      await menuApi.updateDish(id, {
        price: Number(editPrice),
        ...(editCost ? { costPrice: Number(editCost) } : {}),
      });
      setEditingId(null);
      showToast('managerPortal.updatedPricingToast');
      await loadData();
      await loadPublicMenu();
    } catch (err) {
      showToast({
        key: 'managerPortal.updateFailedToast',
        resolveParams: (l) => ({ error: l.translateApiError(err) }),
      });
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
              {dishes.map((d) => (
                <tr key={d.id} style={{ borderBottom: `1px solid ${THEME.cream}` }}>
                  <td style={{ padding: 8, fontWeight: 700, color: THEME.green }}>{translateDishName(d.name)}</td>
                  <td style={{ padding: 8 }}>{translateCategory(d.category?.name || 'General')}</td>
                  <td style={{ padding: 8 }}>
                    {editingId === d.id ? (
                      <input
                        type="number"
                        value={editPrice}
                        onChange={(e) => setEditPrice(e.target.value)}
                        style={{ width: 100, padding: '4px 6px', border: `1px solid ${THEME.green}`, borderRadius: 4 }}
                      />
                    ) : (
                      <strong>{formatCurrency(d.price)}</strong>
                    )}
                  </td>
                  <td style={{ padding: 8 }}>
                    {editingId === d.id ? (
                      <input
                        type="number"
                        value={editCost}
                        onChange={(e) => setEditCost(e.target.value)}
                        style={{ width: 100, padding: '4px 6px', border: `1px solid ${THEME.green}`, borderRadius: 4 }}
                      />
                    ) : (
                      formatCurrency(d.costPrice || 0)
                    )}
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
                    {editingId === d.id ? (
                      <button
                        onClick={() => handleSavePrice(d.id)}
                        style={{ backgroundColor: THEME.green, color: THEME.cream, padding: '4px 10px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}
                      >
                        {t('common.save')}
                      </button>
                    ) : (
                      <button
                        onClick={() => {
                          setEditingId(d.id);
                          setEditPrice(String(Number(d.price)));
                          setEditCost(String(Number(d.costPrice || 0)));
                        }}
                        style={{ backgroundColor: THEME.gold, color: THEME.green, padding: '4px 10px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}
                      >
                        {t('managerPortal.editPriceBtn')}
                      </button>
                    )}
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
              ))}
            </tbody>
          </table>
        )}
      </div>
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
  const [newItem, setNewItem] = useState({ itemName: '', unit: 'kg', currentStock: '', minAlertThreshold: '' });
  const [receiptForm, setReceiptForm] = useState({ inventoryItemId: '', quantity: '', unitPrice: '', supplierName: '' });

  const loadData = useCallback(async () => {
    try {
      const [invRes, dishRes] = await Promise.all([inventoryApi.getItems(), menuApi.getDishes()]);
      const invList = Array.isArray(invRes) ? invRes : invRes?.data || [];
      const dishList = Array.isArray(dishRes) ? dishRes : dishRes?.data || [];
      setItems(invList);
      setDishes(dishList);
      if (invList.length > 0 && !receiptForm.inventoryItemId) {
        setReceiptForm((r) => ({ ...r, inventoryItemId: invList[0].id }));
      }
      if (dishList.length > 0 && !selectedDishId) {
        setSelectedDishId(dishList[0].id);
      }
    } catch (err) {
      showToast({
        key: 'managerPortal.failedLoadInventory',
        resolveParams: (l) => ({ error: l.translateApiError(err) }),
      });
    }
  }, [showToast, receiptForm.inventoryItemId, selectedDishId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!selectedDishId) return;
    inventoryApi
      .getRecipe(selectedDishId)
      .then((res) => setBomRows(Array.isArray(res) ? res : res?.recipes || []))
      .catch(() => setBomRows([]));
  }, [selectedDishId]);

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
            {items.map((i) => {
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
      </div>

      <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <h3 style={{ fontSize: 15, fontWeight: 800, color: THEME.green }}>{t('managerPortal.recipeBomViewerTitle')}</h3>
          <select value={selectedDishId} onChange={(e) => setSelectedDishId(e.target.value)} style={{ padding: '6px 10px', borderRadius: 6, border: `1px solid ${THEME.border}` }}>
            {dishes.map((d) => (
              <option key={d.id} value={d.id}>{translateDishName(d.name)}</option>
            ))}
          </select>
        </div>
        {bomRows.length === 0 ? (
          <div style={{ fontSize: 13, color: THEME.muted }}>{t('managerPortal.noBomMapped')}</div>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            {bomRows.map((r) => (
              <div key={r.id} style={{ backgroundColor: THEME.cream, border: `1px solid ${THEME.border}`, padding: '8px 12px', borderRadius: 8, fontSize: 13 }}>
                <strong>{translateInventoryItem(r.inventoryItem?.itemName || 'ingredient')}</strong>:{' '}
                {t('managerPortal.perServingLine', {
                  qty: Number(r.quantityRequired),
                  unit: r.inventoryItem?.unit ? translateUnit(r.inventoryItem.unit) : '',
                })}
              </div>
            ))}
          </div>
        )}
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
      setSelectedSchedule({ name: staffMember.fullName, items: list });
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
      loadData();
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
            {staff.map((s) => (
              <tr key={s.id} style={{ borderBottom: `1px solid ${THEME.cream}` }}>
                <td style={{ padding: 8, fontWeight: 700, color: THEME.green }}>{s.fullName}</td>
                <td style={{ padding: 8 }}><span style={{ backgroundColor: THEME.gold, color: THEME.green, padding: '2px 8px', borderRadius: 9999, fontSize: 11, fontWeight: 800 }}>{translateRole(s.role?.name || s.role)}</span></td>
                <td style={{ padding: 8 }}>{s.phone}</td>
                <td style={{ padding: 8 }}>{s.email || '—'}</td>
                <td style={{ padding: 8 }}>{s.isActive ? t('managerPortal.statusActive') : t('managerPortal.statusInactive')}</td>
                <td style={{ padding: 8 }}>
                  <button onClick={() => handleViewSchedule(s)} style={{ backgroundColor: THEME.cream, border: `1px solid ${THEME.border}`, color: THEME.green, padding: '4px 10px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}>
                    {t('managerPortal.viewScheduleBtn')}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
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
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {attendance.slice(0, 10).map((att) => (
              <div key={att.id} style={{ fontSize: 12, padding: '6px 10px', backgroundColor: THEME.cream, borderRadius: 6 }}>
                <strong>{att.user?.fullName || t('managerPortal.staffFallback')}</strong> • {translateStatus(att.status, 'attendanceStatus')} • {t('managerPortal.checkInPrefix')} {att.checkInTime ? formatDateTime(att.checkInTime) : '—'}
              </div>
            ))}
          </div>
        )}
      </div>

      {true && (
        <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 16 }}>
          <h3 style={{ fontSize: 15, fontWeight: 800, color: THEME.green, marginBottom: 10 }}>Shift Swap & Leave Approval ({leaves.length})</h3>
          {leaves.length === 0 && <div style={{ fontSize: 13, color: THEME.muted, padding: 10 }}>No leave or shift swap requests are currently stored.</div>}
          {leaves.map((l) => (
            <div key={l.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 10, borderBottom: `1px solid ${THEME.cream}` }}>
              <div>
                <strong>{l.user?.fullName || t('managerPortal.staffFallback')}</strong> • {formatDate(l.startDate)} → {formatDate(l.endDate)}
                <div style={{ fontSize: 12, color: THEME.muted }}>
                  {l.requestType === 'SHIFT_SWAP' && <span>Swap {l.fromShiftLabel || 'assigned shift'} for {l.requestedShiftAssignment?.shift?.name || 'target shift'} with {l.requestedShiftAssignment?.user?.fullName || 'a staff member'}. </span>}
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
        </div>
      )}
    </div>
  );
};

export const ManagerPromotionsView = () => {
  const { showToast } = useMockStore();
  const { t, formatCurrency, formatDate, translateBackendText } = useLanguage();
  const [promos, setPromos] = useState([]);
  const [form, setForm] = useState({
    code: '',
    description: '',
    discountPercent: '10',
    minOrderAmount: '200000',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
  });

  const loadData = useCallback(async () => {
    try {
      const res = await billingApi.getPromotions();
      setPromos(Array.isArray(res) ? res : res?.data || []);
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
      await billingApi.createPromotion({
        code: form.code,
        description: form.description,
        discountPercent: Number(form.discountPercent),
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
      <form onSubmit={handleCreate} style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, alignItems: 'end' }}>
        <input required placeholder={t('managerPortal.voucherCodePlaceholder')} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} style={{ padding: 8, borderRadius: 6, border: `1px solid ${THEME.border}` }} />
        <input placeholder={t('managerPortal.descriptionPlaceholder')} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} style={{ padding: 8, borderRadius: 6, border: `1px solid ${THEME.border}` }} />
        <input type="number" placeholder={t('managerPortal.discountPctPlaceholder')} value={form.discountPercent} onChange={(e) => setForm({ ...form, discountPercent: e.target.value })} style={{ padding: 8, borderRadius: 6, border: `1px solid ${THEME.border}` }} />
        <input type="number" placeholder={t('managerPortal.minOrderPlaceholder')} value={form.minOrderAmount} onChange={(e) => setForm({ ...form, minOrderAmount: e.target.value })} style={{ padding: 8, borderRadius: 6, border: `1px solid ${THEME.border}` }} />
        <input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} style={{ padding: 8, borderRadius: 6, border: `1px solid ${THEME.border}` }} />
        <input type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} style={{ padding: 8, borderRadius: 6, border: `1px solid ${THEME.border}` }} />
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
            {promos.map((p) => (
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
      setList(Array.isArray(res) ? res : res?.data || []);
    } catch (err) {
      showToast({
        key: 'managerPortal.failedLoadReservations',
        resolveParams: (l) => ({ error: l.translateApiError(err) }),
      });
    }
  }, [showToast]);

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
          {list.map((r) => (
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
    </div>
  );
};

export const ManagerOrdersView = () => {
  const { showToast } = useMockStore();
  const { t, formatCurrency, formatDateTime, translateAreaOrFloor, translateDishName, translateStatus } = useLanguage();
  const [orders, setOrders] = useState([]);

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
          {orders.map((o) => (
            <tr key={o.id} style={{ borderBottom: `1px solid ${THEME.cream}` }}>
              <td style={{ padding: 8, fontWeight: 800, color: THEME.green }}>{o.orderCode}</td>
              <td style={{ padding: 8 }}>{o.session?.table?.tableNumber ? translateAreaOrFloor(o.session.table.tableNumber) : t('managerPortal.unassignedTable')}</td>
              <td style={{ padding: 8 }}>{o.orderItems?.map((i) => `${i.quantity}x ${i.menuItem?.name ? translateDishName(i.menuItem.name) : t('managerPortal.itemFallback')}`).join(', ') || '—'}</td>
              <td style={{ padding: 8, fontWeight: 700 }}>{formatCurrency(o.totalAmount)}</td>
              <td style={{ padding: 8 }}>
                <span style={{ backgroundColor: THEME.gold, color: THEME.green, padding: '2px 8px', borderRadius: 9999, fontSize: 11, fontWeight: 700 }}>{translateStatus(o.status, 'orderStatus')}</span>
              </td>
              <td style={{ padding: 8, fontSize: 12 }}>{formatDateTime(o.createdAt)}</td>
              <td style={{ padding: 8 }}>
                {o.status !== 'COMPLETED' && o.status !== 'CANCELLED' && (
                  <button onClick={() => handleStatus(o.id, 'COMPLETED')} style={{ backgroundColor: THEME.green, color: THEME.cream, padding: '4px 10px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}>
                    {t('managerPortal.markCompletedBtn')}
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

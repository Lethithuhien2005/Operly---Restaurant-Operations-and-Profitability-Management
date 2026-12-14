import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCircle2, Clock, Flame, Utensils } from 'lucide-react';
import { ordersApi, serviceCallsApi } from '../api/client';
import { CustomerNavHeader } from '../components/customer/CustomerNavHeader';
import { useLanguage } from '../context/LanguageContext';
import { useMockStore } from '../store/mockStore';

const asList = (response) => Array.isArray(response) ? response : response?.items || response?.data?.items || response?.data || [];

export const CustomerProgressScreen = () => {
  const { activeTable, setCustomerScreen, cartItems, showToast, refreshCustomerData } = useMockStore();
  const { t, formatCurrency, translateDishName, translateStatus } = useLanguage();
  const [orders, setOrders] = useState([]);
  const [serviceCalls, setServiceCalls] = useState([]);
  const [loadError, setLoadError] = useState(null);
  const [busyType, setBusyType] = useState(null);

  const refresh = useCallback(async () => {
    if (!activeTable?.dbId) {
      setOrders([]);
      setServiceCalls([]);
      setLoadError('No valid table QR context was found.');
      return;
    }
    try {
      const orderQuery = activeTable.sessionId
        ? { sessionId: activeTable.sessionId }
        : { tableId: activeTable.dbId };
      const [orderResponse, serviceCallResponse] = await Promise.all([
        ordersApi.getOrders(orderQuery),
        serviceCallsApi.getServiceCalls({ tableId: activeTable.dbId }),
      ]);
      const rawOrders = asList(orderResponse).filter((order) => {
        if (['CANCELLED', 'VOIDED'].includes(order.status)) return false;
        if (!activeTable.sessionId && order.session?.status && ['CLOSED', 'CANCELLED'].includes(order.session.status)) {
          return false;
        }
        return true;
      });
      setOrders(rawOrders);
      setServiceCalls(asList(serviceCallResponse));
      setLoadError(null);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Unable to refresh order status.');
    }
  }, [activeTable?.dbId, activeTable?.sessionId]);

  useEffect(() => {
    refresh();
    const interval = window.setInterval(refresh, 5000);
    return () => window.clearInterval(interval);
  }, [refresh]);

  const placeServiceCall = async (type) => {
    if (!activeTable?.dbId || busyType) return;
    setBusyType(type);
    try {
      await serviceCallsApi.createServiceCall({ tableId: activeTable.dbId, type });
      await refresh();
      await refreshCustomerData();
      showToast(type === 'REQUEST_BILL' ? 'store.billRequestedToast' : 'store.serviceCallRegistered');
    } catch (error) {
      showToast({ key: 'store.serviceCallFailed', error });
    } finally {
      setBusyType(null);
    }
  };

  const items = orders.flatMap((order) => (order.orderItems || [])
    .filter((item) => !['CANCELLED', 'VOIDED'].includes(item.itemStatus || item.status))
    .map((item) => ({ ...item, orderCode: order.orderCode, createdAt: order.createdAt })));
  const latestOrder = orders[0];
  const hasCooking = items.some((item) => ['PENDING', 'COOKING'].includes(item.itemStatus));
  const hasReady = items.some((item) => item.itemStatus === 'READY');
  const allServed = items.length > 0 && items.every((item) => item.itemStatus === 'SERVED');
  const currentStage = allServed ? 'SERVED' : hasReady ? 'READY' : hasCooking ? 'COOKING' : items.length ? 'PENDING' : 'EMPTY';
  const billTotal = items.reduce((sum, item) => sum + Number(item.unitPrice ?? item.menuItem?.price ?? 0) * Number(item.quantity || 0), 0);
  const waiterCallPending = serviceCalls.some((call) => call.type === 'CALL_WAITER' && call.status === 'PENDING');
  const billCallPending = serviceCalls.some((call) => call.type === 'REQUEST_BILL' && call.status === 'PENDING');

  return (
    <div className="device-mobile" style={{ display: 'flex', flexDirection: 'column', height: '100%', background: '#f8fafc' }}>
      <CustomerNavHeader activeTab="progress" onSelectTab={setCustomerScreen} cartItemCount={cartItems.reduce((sum, item) => sum + item.quantity, 0)} onOpenCart={() => setCustomerScreen('menu')} />
      <div style={{ padding: '14px 16px', background: '#fff', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 800, color: '#0f172a' }}>{activeTable?.name || 'Table'}</div>
          <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>{latestOrder?.orderCode || t('customer.noOrdersYet')}</div>
        </div>
        <button onClick={() => setCustomerScreen('menu')} style={{ display: 'flex', alignItems: 'center', gap: 5, background: '#0f766e', color: '#fff', padding: '8px 11px', borderRadius: 8, fontSize: 11, fontWeight: 700 }}><Utensils size={13} />{t('customer.addDishesBtn')}</button>
      </div>

      <div style={{ flex: 1, padding: 16, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
        {loadError && <div role="alert" style={{ background: '#fef2f2', color: '#991b1b', border: '1px solid #fecaca', borderRadius: 8, padding: 10, fontSize: 12 }}>{loadError}</div>}
        <section style={{ background: '#fff', borderRadius: 14, border: '1px solid #e2e8f0', padding: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <span style={{ fontSize: 12, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>{t('customer.mealPrepStages')}</span>
            <span style={{ fontSize: 11, color: '#0f766e' }}>{currentStage === 'EMPTY' ? t('customer.noOrdersYet') : translateStatus(currentStage, 'orderItemStatus')}</span>
          </div>
          {!items.length ? (
            <p style={{ textAlign: 'center', color: '#64748b', fontSize: 13, padding: 18 }}>{t('customer.noOrdersYet')}</p>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', alignItems: 'center', textAlign: 'center' }}>
              <div><CheckCircle2 color="#16a34a" size={30} style={{ margin: '0 auto' }} /><div style={{ fontSize: 11, fontWeight: 800, marginTop: 5 }}>{t('customer.stageOrdered')}</div></div>
              <div><Flame color={['COOKING', 'READY', 'SERVED'].includes(currentStage) ? '#f97316' : '#94a3b8'} size={30} style={{ margin: '0 auto' }} /><div style={{ fontSize: 11, fontWeight: 800, marginTop: 5 }}>{t('customer.stageCooking')}</div></div>
              <div><CheckCircle2 color={['READY', 'SERVED'].includes(currentStage) ? '#16a34a' : '#94a3b8'} size={30} style={{ margin: '0 auto' }} /><div style={{ fontSize: 11, fontWeight: 800, marginTop: 5 }}>{currentStage === 'SERVED' ? t('customer.stageServed') : t('customer.stageReady')}</div></div>
            </div>
          )}
        </section>

        {!!items.length && <section>
          <div style={{ fontSize: 12, fontWeight: 800, color: '#475569', textTransform: 'uppercase', marginBottom: 8 }}>{t('customer.orderedItemsStatusTitle', { count: items.length })}</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {items.map((item) => <article key={item.id} style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 10, padding: '12px 14px', display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center' }}>
              <div><div style={{ fontSize: 13, fontWeight: 800 }}>{item.quantity}× {translateDishName(item.menuItem?.name || '')}</div><div style={{ marginTop: 3, fontSize: 10, color: '#64748b' }}>{item.orderCode} {item.notes ? `· ${item.notes}` : ''}</div></div>
              <div style={{ textAlign: 'right' }}><span style={{ padding: '3px 7px', borderRadius: 6, background: '#f1f5f9', fontSize: 10, fontWeight: 800 }}>{translateStatus(item.itemStatus, 'orderItemStatus')}</span>{item.itemStatus === 'REJECTED' && <div role="alert" style={{ color: '#b91c1c', fontSize: 10, marginTop: 5 }}>{item.rejectionReason || 'Kitchen could not prepare this item. Please ask your waiter for help.'}</div>}</div>
            </article>)}
          </div>
        </section>}

        <section style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 14, display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#475569' }}><span>{t('customer.activeBillForTable')}</span><strong style={{ color: '#0f766e' }}>{formatCurrency(billTotal)}</strong></div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button disabled={!activeTable?.dbId || waiterCallPending || busyType === 'CALL_WAITER'} onClick={() => placeServiceCall('CALL_WAITER')} style={{ flex: 1, minHeight: 44, borderRadius: 8, background: waiterCallPending ? '#d1fae5' : '#0f766e', color: waiterCallPending ? '#166534' : '#fff', fontSize: 11, fontWeight: 700 }}><Bell size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />{waiterCallPending ? t('customer.waiterCallSent') : t('customer.btnCallWaiter')}</button>
            <button disabled={!activeTable?.dbId || billCallPending || busyType === 'REQUEST_BILL'} onClick={() => placeServiceCall('REQUEST_BILL')} style={{ flex: 1, minHeight: 44, borderRadius: 8, background: billCallPending ? '#dbeafe' : '#0284c7', color: billCallPending ? '#1d4ed8' : '#fff', fontSize: 11, fontWeight: 700 }}>{billCallPending ? t('customer.billRequestSent') : t('customer.btnRequestBill')}</button>
          </div>
          {serviceCalls.filter((call) => ['PENDING', 'RESOLVED'].includes(call.status)).slice(0, 3).map((call) => {
            const message = call.type === 'REQUEST_BILL'
              ? call.status === 'PENDING' ? t('customer.billRequestPending') : t('customer.billRequestResolved')
              : call.status === 'PENDING' ? t('customer.waiterRequestPending') : t('customer.waiterRequestResolved');
            return <div key={call.id} role="status" style={{ fontSize: 11, color: call.status === 'PENDING' ? '#1d4ed8' : '#64748b' }}>{message}</div>;
          })}
        </section>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 5, color: '#94a3b8', fontSize: 10 }}><Clock size={12} />{t('customer.progressSubtitle')}</div>
      </div>
    </div>
  );
};

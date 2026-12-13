import React, { useEffect, useState } from 'react';
import { useMockStore } from '../store/mockStore';
import { useLanguage } from '../context/LanguageContext';
import { StaffShiftAttendanceControl } from '../components/StaffShiftAttendanceControl';
import { tablesApi } from '../api/client';

export const WaiterFloorScreen = () => {
  const {
    currentUser,
    tables,
    kdsTickets,
    readyDishesList,
    markItemServed,
    resetTableToAvailable,
    serviceCalls,
    dismissServiceCall,
    refreshWaiterFloorData,
    showToast
  } = useMockStore();
  const {
    t,
    formatCurrency,
    translateStatus,
    translateAreaOrFloor,
    translateBackendText,
    translateStation,
    translateDishName,
    translateModifier,
  } = useLanguage();

  const [selectedTableId, setSelectedTableId] = useState('T05');
  const [isAlertDrawerOpen, setIsAlertDrawerOpen] = useState(false);
  const [confirmCleanModal, setConfirmCleanModal] = useState(false);
  const [tableOperation, setTableOperation] = useState(null);
  const [targetTableDbId, setTargetTableDbId] = useState('');
  const [mergeSelectedIds, setMergeSelectedIds] = useState([]);
  const [mergePrimaryId, setMergePrimaryId] = useState('');
  const [splitQuantities, setSplitQuantities] = useState({});
  const [isSavingTableOperation, setIsSavingTableOperation] = useState(false);

  useEffect(() => {
    if (currentUser?.frontendRole !== 'waiter') return undefined;
    refreshWaiterFloorData().catch((error) => showToast({ key: 'store.serviceCallFailed', error }));
    const interval = window.setInterval(() => {
      refreshWaiterFloorData().catch((error) => showToast({ key: 'store.serviceCallFailed', error }));
    }, 5000);
    return () => window.clearInterval(interval);
  }, [currentUser?.frontendRole, refreshWaiterFloorData, showToast]);

  const selectedTable = tables.find((t) => t.id === selectedTableId) || tables[0];
  const selectedTableItems = kdsTickets
    .filter((ticket) => (
      selectedTable?.sessionId && ticket.sessionId
        ? ticket.sessionId === selectedTable.sessionId
        : selectedTable?.dbId && ticket.tableDbId
          ? ticket.tableDbId === selectedTable.dbId
          : ticket.tableId === selectedTable?.id
    ))
    .flatMap((ticket) => (ticket.items || []).map((item) => ({
      ...item,
      orderDbId: ticket.orderDbId || ticket.dbId,
      orderCode: ticket.orderId || ticket.ticketId,
    })))
    .filter((item) => item.id && !['spoiled', 'cancelled', 'rejected'].includes(String(item.status || '').toLowerCase()));

  const submitTableOperation = async () => {
    if (!selectedTable?.dbId) return;
    setIsSavingTableOperation(true);
    try {
      if (tableOperation === 'merge') {
        const uniqueIds = [...new Set(mergeSelectedIds)].filter(Boolean);
        if (uniqueIds.length < 2) {
          throw new Error(t('waiter.minTwoTablesError'));
        }
        const primaryId = uniqueIds.includes(mergePrimaryId) ? mergePrimaryId : uniqueIds[0];
        await tablesApi.mergeTables({
          primaryTableId: primaryId,
          memberTableIds: uniqueIds,
        });
        showToast(t('waiter.mergeTablesSuccess'));
      } else {
        if (!targetTableDbId) return;
        const items = selectedTableItems.filter((item) => Number(splitQuantities[item.id] || 0) > 0)
          .map((item) => ({ orderItemId: item.id, quantity: Number(splitQuantities[item.id]) }));
        if (!items.length) throw new Error(t('waiter.splitItemsError'));
        await tablesApi.splitTable({ sourceTableId: selectedTable.dbId, targetTableId: targetTableDbId, items });
        showToast(t('waiter.splitItemsSuccess'));
      }
      await refreshWaiterFloorData();
      setTableOperation(null);
      setTargetTableDbId('');
      setMergeSelectedIds([]);
      setMergePrimaryId('');
      setSplitQuantities({});
    } catch (error) {
      showToast(error?.message || t('waiter.tableOperationError'));
    } finally {
      setIsSavingTableOperation(false);
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'Available':
        return { label: t('waiter.badgeFree'), bg: '#dcfce7', text: '#166534', border: '#86efac' };
      case 'Occupied':
        return { label: t('waiter.badgeOccupied'), bg: '#fee2e2', text: '#991b1b', border: '#fca5a5' };
      case 'Reserved':
        return { label: t('waiter.badgeReserved'), bg: '#dbeafe', text: '#1e40af', border: '#93c5fd' };
      case 'Cleaning':
        return { label: t('waiter.badgeCleaning'), bg: '#fef3c7', text: '#92400e', border: '#fcd34d' };
      default:
        return { label: translateStatus(status, 'tableStatus'), bg: '#f1f5f9', text: '#475569', border: '#cbd5e1' };
    }
  };

  return (
    <div className="device-mobile" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Top Header matching SCR-WAIT-01 */}
      <div style={{ backgroundColor: '#263d1c', color: '#f8f4e8', padding: '14px 16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontWeight: 800, fontSize: '16px', color: '#ead196' }}>{t('waiter.headerTitle')}</div>
            <div style={{ fontSize: '11px', opacity: 0.9 }}>
              {t('waiter.serverShiftSub', { name: currentUser?.fullName || t('waiter.defaultWaiterName') })}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <StaffShiftAttendanceControl />
          <button
            onClick={() => setIsAlertDrawerOpen(true)}
            style={{
              backgroundColor: readyDishesList.length > 0 ? '#ef4444' : 'rgba(255,255,255,0.2)',
              color: '#fff',
              padding: '6px 12px',
              borderRadius: '8px',
              fontSize: '12px',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <span>🔔</span>
            <span>{t('waiter.alertsBtn', { count: readyDishesList.length })}</span>
          </button>
          </div>
        </div>
      </div>

      {/* Legend */}
      <div
        style={{
          padding: '8px 14px',
          backgroundColor: '#f8fafc',
          borderBottom: '1px solid #e2e8f0',
          fontSize: '11px',
          color: '#64748b',
          display: 'flex',
          justifyContent: 'space-around'
        }}
      >
        <span>🟢 {t('waiter.legendFree')}</span>
        <span>🔵 {t('waiter.legendReservedOnly')}</span>
        <span>🔴 {t('waiter.legendOccupiedOnly')}</span>
        <span>🟡 {t('waiter.legendCleaning')}</span>
      </div>

      {/* Interactive Floor Map Canvas */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '14px' }}>
        {/* Active Customer Service Requests Banner (Task B) */}
        {serviceCalls.length > 0 && (
          <div
            style={{
              backgroundColor: '#fef2f2',
              border: '1px solid #fecdd3',
              borderRadius: '10px',
              padding: '10px 12px',
              marginBottom: '14px',
              boxShadow: '0 2px 4px rgba(239, 68, 68, 0.08)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
              <span style={{ fontSize: '12px', fontWeight: 800, color: '#991b1b', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span>🙋</span>
                <span>{t('waiter.customerCallsHeader', { count: serviceCalls.length })}</span>
              </span>
              <span style={{ fontSize: '10px', color: '#b91c1c', fontWeight: 600 }}>{t('waiter.assistanceRequested')}</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {serviceCalls.map((call) => (
                <div
                  key={call.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: '#ffffff',
                    border: '1px solid #fca5a5',
                    borderRadius: '6px',
                    padding: '8px 10px'
                  }}
                >
                  <div>
                    <div style={{ fontSize: '12px', fontWeight: 800, color: '#0f172a' }}>
                      {translateAreaOrFloor(call.tableId)} • {call.textKey ? t(call.textKey) : translateBackendText(call.text)}
                    </div>
                    <div style={{ fontSize: '10px', color: '#64748b' }}>
                      {t('waiter.calledAtTime', { time: call.time })}
                    </div>
                  </div>
                  <button
                    onClick={() => dismissServiceCall(call.id)}
                    style={{
                      backgroundColor: '#16a34a',
                      color: '#ffffff',
                      padding: '4px 10px',
                      borderRadius: '6px',
                      fontSize: '11px',
                      fontWeight: 700,
                      minHeight: '28px'
                    }}
                  >
                    ✓ {t('waiter.acknowledgeBtn')}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="waiter-table-grid">
          {tables.map((tbl) => {
            const badge = getStatusBadge(tbl.status);
            const isSelected = tbl.id === selectedTableId;
            const hasPendingCall = tbl.hasPendingCall || serviceCalls.some((c) => c.tableId === tbl.id);

            return (
              <div
                key={tbl.id}
                onClick={() => setSelectedTableId(tbl.id)}
                style={{
                  backgroundColor: isSelected ? '#f0fdf4' : '#ffffff',
                  border: isSelected ? '2px solid #0f766e' : hasPendingCall ? '2px solid #ef4444' : `1px solid ${badge.border}`,
                  borderRadius: '12px',
                  padding: '12px',
                  cursor: 'pointer',
                  boxShadow: isSelected ? '0 4px 6px -1px rgba(15, 118, 110, 0.2)' : '0 1px 2px rgba(0,0,0,0.05)',
                  transition: 'all 0.15s ease'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a' }}>{tbl.id}</span>
                  <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                    {tbl.billRequested && (
                      <span
                        style={{
                          backgroundColor: '#fef3c7',
                          color: '#b45309',
                          fontSize: '8px',
                          padding: '2px 4px',
                          borderRadius: '4px',
                          fontWeight: 800
                        }}
                      >
                        {t('waiter.billReqBadge')}
                      </span>
                    )}
                    {hasPendingCall && (
                      <span
                        style={{
                          backgroundColor: '#fee2e2',
                          color: '#991b1b',
                          fontSize: '8px',
                          padding: '2px 4px',
                          borderRadius: '4px',
                          fontWeight: 800
                        }}
                      >
                        🙋 {t('waiter.callBadge')}
                      </span>
                    )}
                    <span
                      style={{
                        backgroundColor: badge.bg,
                        color: badge.text,
                        fontSize: '9px',
                        padding: '2px 6px',
                        borderRadius: '4px',
                        fontWeight: 700
                      }}
                    >
                      {translateStatus(tbl.status, 'tableStatus').toUpperCase()}
                    </span>
                  </div>
                </div>

                <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
                  {t('waiter.seatsCount', { count: tbl.seats || tbl.capacity })}
                </div>

                {tbl.mergeGroup && (
                  <div
                    style={{
                      marginTop: '6px',
                      padding: '4px 7px',
                      borderRadius: '6px',
                      fontSize: '10px',
                      fontWeight: 800,
                      backgroundColor: tbl.mergeGroup.isPrimary ? '#e0f2fe' : '#f1f5f9',
                      color: tbl.mergeGroup.isPrimary ? '#075985' : '#475569',
                      border: `1px solid ${tbl.mergeGroup.isPrimary ? '#7dd3fc' : '#cbd5e1'}`,
                    }}
                  >
                    {tbl.mergeGroup.isPrimary
                      ? t('waiter.primaryMergedBadge', {
                          tables: (tbl.mergeGroup.memberTableNumbers || []).join(', '),
                          capacity: tbl.mergeGroup.totalCapacity || tbl.capacity,
                        })
                      : t('waiter.secondaryMergedBadge', {
                          primary: tbl.mergeGroup.mergedIntoTableNumber || tbl.mergeGroup.primaryTableNumber,
                        })}
                  </div>
                )}

                {tbl.note && (
                  <div style={{ fontSize: '10px', color: '#475569', marginTop: '6px', fontWeight: 600 }}>
                    {translateBackendText(tbl.note)}
                  </div>
                )}
                {tbl.billAmount && (
                  <div style={{ fontSize: '11px', color: '#0f766e', fontWeight: 700, marginTop: '4px' }}>
                    {t('waiter.billLine', { amount: formatCurrency(tbl.billAmount) })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Selected Table Detail & Quick Action Bar */}
        <div
          style={{
            marginTop: '16px',
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            padding: '14px'
          }}
        >
          <div style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a', marginBottom: '8px' }}>
            {t('waiter.quickActionsTitle', {
              name: translateAreaOrFloor(selectedTable.name),
              status: translateStatus(selectedTable.status, 'tableStatus'),
            })}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {selectedTable.status === 'Cleaning' && (
              <button
                onClick={() => setConfirmCleanModal(true)}
                style={{
                  backgroundColor: '#16a34a',
                  color: '#ffffff',
                  minHeight: '44px',
                  borderRadius: '8px',
                  fontSize: '13px',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px'
                }}
              >
                <span>✨</span>
                <span>{t('waiter.markCleanedResetBtn')}</span>
              </button>
            )}
            {selectedTable.orderId && (
              <div style={{ padding: '8px 10px', background: '#f8fafc', borderRadius: 8, fontSize: 12, color: '#475569' }}>
                {selectedTable.orderId}
              </div>
            )}
            {(selectedTable.status === 'Occupied' || selectedTable.billRequested) && selectedTable.dbId && (
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  onClick={() => {
                    setTableOperation('merge');
                    setTargetTableDbId('');
                    setMergeSelectedIds(selectedTable?.dbId ? [selectedTable.dbId] : []);
                    setMergePrimaryId(selectedTable?.dbId || '');
                  }}
                  style={{ flex: 1, minHeight: 40, borderRadius: 8, background: '#e0f2fe', color: '#075985', fontWeight: 800 }}
                >
                  {t('waiter.mergeTableAction')}
                </button>
                <button
                  onClick={() => {
                    if (!selectedTableItems.length) {
                      showToast(t('waiter.noItemsToSplitToast'));
                      return;
                    }
                    setTableOperation('split');
                    setTargetTableDbId('');
                    setSplitQuantities({});
                  }}
                  style={{ flex: 1, minHeight: 40, borderRadius: 8, background: '#fef3c7', color: '#92400e', fontWeight: 800 }}
                >
                  {t('waiter.splitTableAction')}
                </button>
              </div>
            )}

          </div>
        </div>
      </div>

      {tableOperation && (
        <div className="modal-overlay" onClick={() => setTableOperation(null)}>
          <div className="modal-card" onClick={(event) => event.stopPropagation()} style={{ width: 'min(540px, 96vw)', maxHeight: '85vh', overflowY: 'auto', padding: 18 }}>
            <h3 style={{ fontSize: 17, fontWeight: 900, marginBottom: 12 }}>{tableOperation === 'merge' ? t('waiter.mergeTableTitle') : t('waiter.splitTableTitle')}</h3>

            {tableOperation === 'merge' ? (() => {
              const selectedMergeTables = tables.filter((tbl) => mergeSelectedIds.includes(tbl.dbId));
              const totalCombinedCapacity = selectedMergeTables.reduce(
                (sum, tbl) => sum + Number(tbl.capacity || tbl.seats || 0),
                0,
              );
              const candidateTables = tables.filter(
                (tbl) =>
                  tbl.dbId &&
                  (!tbl.mergeGroup || tbl.mergeGroup.primarySessionId === selectedTable?.sessionId || tbl.dbId === selectedTable?.dbId),
              );

              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>
                      {t('waiter.selectMergeTablesLabel')}
                    </span>
                    <span style={{ backgroundColor: '#e0f2fe', color: '#075985', padding: '4px 10px', borderRadius: 9999, fontSize: 11, fontWeight: 800 }}>
                      {t('waiter.totalCapacitySummary', { count: totalCombinedCapacity })}
                    </span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 8, maxHeight: 240, overflowY: 'auto', padding: 2 }}>
                    {candidateTables.map((tbl) => {
                      const checked = mergeSelectedIds.includes(tbl.dbId);
                      return (
                        <label
                          key={tbl.dbId}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: '8px 10px',
                            borderRadius: 8,
                            border: checked ? '2px solid #0f766e' : '1px solid #cbd5e1',
                            backgroundColor: checked ? '#f0fdf4' : '#ffffff',
                            cursor: 'pointer',
                            fontSize: 12,
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              setMergeSelectedIds((prev) => {
                                const next = prev.includes(tbl.dbId)
                                  ? prev.filter((id) => id !== tbl.dbId)
                                  : [...prev, tbl.dbId];
                                if (next.length > 0 && !next.includes(mergePrimaryId)) {
                                  setMergePrimaryId(next[0]);
                                } else if (next.length === 0) {
                                  setMergePrimaryId('');
                                }
                                return next;
                              });
                            }}
                          />
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 800, color: '#0f172a' }}>{tbl.name}</div>
                            <div style={{ fontSize: 10, color: '#64748b' }}>
                              {t('waiter.seatsCount', { count: tbl.capacity || tbl.seats || 4 })} · {tbl.status === 'Available' ? t('waiter.emptyTable') : translateStatus(tbl.status, 'tableStatus')}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>

                  {selectedMergeTables.length > 0 && (
                    <label style={{ display: 'grid', gap: 6, fontSize: 12, fontWeight: 700, color: '#334155' }}>
                      {t('waiter.selectPrimaryTableLabel')}
                      <select
                        value={mergePrimaryId || selectedMergeTables[0].dbId}
                        onChange={(e) => setMergePrimaryId(e.target.value)}
                        style={{ padding: 10, border: '1px solid #cbd5e1', borderRadius: 8, backgroundColor: '#ffffff' }}
                      >
                        {selectedMergeTables.map((tbl) => (
                          <option key={tbl.dbId} value={tbl.dbId}>
                            {tbl.name} ({t('waiter.seatsCount', { count: tbl.capacity || tbl.seats || 4 })})
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
              );
            })() : (
              <>
                <p style={{ color: '#64748b', fontSize: 12, marginBottom: 12 }}>{t('waiter.sourceTableLabel')}: {selectedTable?.name}</p>
                <label style={{ display: 'grid', gap: 6, fontSize: 12, fontWeight: 700 }}>
                  {t('waiter.targetTableLabel')}
                  <select value={targetTableDbId} onChange={(event) => setTargetTableDbId(event.target.value)} style={{ padding: 10, border: '1px solid #cbd5e1', borderRadius: 8 }}>
                    <option value="">{t('waiter.chooseTable')}</option>
                    {tables.filter((table) => table.dbId && table.dbId !== selectedTable?.dbId && table.status === 'Available').map((table) => <option key={table.dbId} value={table.dbId}>{table.name} · {t('waiter.emptyTable')}</option>)}
                  </select>
                </label>
                <div style={{ display: 'grid', gap: 8, marginTop: 12 }}>
                  {selectedTableItems.map((item) => <label key={item.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: 8, background: '#f8fafc', borderRadius: 8, fontSize: 12 }}><span style={{ flex: 1 }}><strong style={{ color: '#0f766e' }}>{item.orderCode}</strong> · {translateDishName(item.name)} <span style={{ color: '#64748b' }}>({t('waiter.splitQuantityLabel')}: {item.quantity})</span></span><input type="number" aria-label={`${item.orderCode} ${item.name} ${t('waiter.splitQuantityLabel')}`} min="0" max={item.quantity} value={splitQuantities[item.id] ?? '0'} onChange={(event) => setSplitQuantities((previous) => ({ ...previous, [item.id]: event.target.value }))} style={{ width: 72, padding: 6, border: '1px solid #cbd5e1', borderRadius: 6 }} /></label>)}
                </div>
              </>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
              <button onClick={() => setTableOperation(null)} style={{ padding: '9px 14px', borderRadius: 8, background: '#e2e8f0' }}>{t('waiter.cancelTableOperation')}</button>
              <button
                disabled={isSavingTableOperation || (tableOperation === 'merge' ? mergeSelectedIds.length < 2 : !targetTableDbId)}
                onClick={submitTableOperation}
                style={{
                  padding: '9px 14px',
                  borderRadius: 8,
                  background: (tableOperation === 'merge' ? mergeSelectedIds.length < 2 : !targetTableDbId) ? '#94a3b8' : '#0f766e',
                  color: '#fff',
                  fontWeight: 800,
                }}
              >
                {isSavingTableOperation ? t('waiter.savingTableOperation') : tableOperation === 'merge' ? t('waiter.mergeTablesConfirm') : t('waiter.splitItemsConfirm')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SCR-WAIT-03: Dish-Ready Notification Drawer */}
      {isAlertDrawerOpen && (
        <div className="modal-overlay">
          <div className="modal-card" style={{ maxHeight: '80%' }}>
            <div
              style={{
                backgroundColor: '#dc2626',
                color: '#fff',
                padding: '12px 16px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '18px' }}>📳</span>
                <span style={{ fontSize: '13px', fontWeight: 800 }}>
                  {t('waiter.incomingAlertsTitle', { count: readyDishesList.length })}
                </span>
              </div>
              <button
                onClick={() => setIsAlertDrawerOpen(false)}
                style={{ color: '#fff', fontSize: '16px', fontWeight: 700 }}
              >
                ✕
              </button>
            </div>

            <div style={{ padding: '14px', maxHeight: '350px', overflowY: 'auto' }}>
              {readyDishesList.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '24px', color: '#64748b', fontSize: '13px' }}>
                  {t('waiter.noPendingDishes')}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {readyDishesList.map((alert) => (
                    <div
                      key={`${alert.ticketId}-${alert.item.id}`}
                      style={{
                        backgroundColor: '#fff1f2',
                        border: '1px solid #fecdd3',
                        borderRadius: '10px',
                        padding: '12px'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ fontSize: '12px', fontWeight: 800, color: '#991b1b' }}>
                          [!] {t('waiter.readyAtStation', { station: translateStation(alert.item.station).toUpperCase() })}
                        </span>
                        <span style={{ fontSize: '11px', color: '#64748b' }}>
                          {translateAreaOrFloor(alert.tableId)}
                        </span>
                      </div>

                      <div style={{ fontSize: '14px', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
                        {alert.item.quantity}x {translateDishName(alert.item.name)}
                      </div>
                      {alert.item.modifier && alert.item.modifier !== 'Default' && (
                        <div style={{ fontSize: '11px', color: '#64748b' }}>
                          {t('waiter.noteLine', { modifier: translateModifier(alert.item.modifier) })}
                        </div>
                      )}

                      {alert.item.status === 'Rejected' && <div role="alert" style={{ fontSize: 11, color: '#991b1b', fontWeight: 700, marginTop: 4 }}>Kitchen could not prepare this item: {alert.item.rejectionReason || 'Please ask your waiter for help.'}</div>}
                      {alert.item.status === 'Ready' && <button
                        onClick={() => markItemServed(alert.orderDbId, alert.item.id)}
                        style={{
                          marginTop: '10px',
                          width: '100%',
                          minHeight: '40px',
                          backgroundColor: '#16a34a',
                          color: '#fff',
                          borderRadius: '6px',
                          fontSize: '12px',
                          fontWeight: 700,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px'
                        }}
                      >
                        <span>✓</span>
                        <span>{t('waiter.pickupMarkServedBtn')}</span>
                      </button>}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ padding: '10px 14px', borderTop: '1px solid #e2e8f0', textAlign: 'right' }}>
              <button
                onClick={() => setIsAlertDrawerOpen(false)}
                style={{
                  padding: '6px 14px',
                  backgroundColor: '#f1f5f9',
                  borderRadius: '6px',
                  fontSize: '12px',
                  fontWeight: 600,
                  color: '#475569'
                }}
              >
                {t('waiter.dismissWindowBtn')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Table Cleaned Confirmation Modal (PRD Rule 10) */}
      {confirmCleanModal && (
        <div className="modal-overlay">
          <div className="modal-card" style={{ padding: '16px' }}>
            <h3 style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a', marginBottom: '8px' }}>
              {t('waiter.confirmSanitizeTitle')}
            </h3>
            <p style={{ fontSize: '13px', color: '#64748b', marginBottom: '16px' }}>
              {t('waiter.confirmSanitizeDesc', { name: translateAreaOrFloor(selectedTable.name) })}
            </p>

            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button
                onClick={() => setConfirmCleanModal(false)}
                style={{
                  padding: '8px 14px',
                  borderRadius: '6px',
                  backgroundColor: '#f1f5f9',
                  fontSize: '12px',
                  fontWeight: 600,
                  color: '#475569'
                }}
              >
                {t('common.cancel')}
              </button>
              <button
                onClick={() => {
                  resetTableToAvailable(selectedTable.id);
                  setConfirmCleanModal(false);
                }}
                style={{
                  padding: '8px 16px',
                  borderRadius: '6px',
                  backgroundColor: '#16a34a',
                  color: '#ffffff',
                  fontSize: '12px',
                  fontWeight: 700
                }}
              >
                {t('waiter.confirmResetAvailableBtn')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

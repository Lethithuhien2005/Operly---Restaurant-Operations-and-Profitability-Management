import React, { useState } from 'react';
import { useMockStore } from '../store/mockStore';
import { useLanguage } from '../context/LanguageContext';

export const WaiterFloorScreen = () => {
  const {
    currentUser,
    tables,
    readyDishesList,
    markItemServed,
    resetTableToAvailable,
    serviceCalls,
    dismissServiceCall,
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

  const selectedTable = tables.find((t) => t.id === selectedTableId) || tables[0];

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

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, 1fr)',
            gap: '12px'
          }}
        >
          {tables.map((tbl) => {
            const badge = getStatusBadge(tbl.status);
            const isSelected = tbl.id === selectedTableId;
            const hasPendingCall = serviceCalls.some((c) => c.tableId === tbl.id);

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

            {selectedTable.status === 'Occupied' && (
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  onClick={() =>
                    showToast({
                      key: 'waiter.takeOrderToast',
                      resolveParams: (ctx) => ({ name: ctx.translateAreaOrFloor(selectedTable.name) }),
                    })
                  }
                  style={{
                    flex: 1,
                    minHeight: '40px',
                    backgroundColor: '#0f766e',
                    color: '#fff',
                    borderRadius: '8px',
                    fontSize: '12px',
                    fontWeight: 700
                  }}
                >
                  {t('waiter.takeOrderBtn')}
                </button>
                <button
                  onClick={() =>
                    showToast({
                      key: 'waiter.mergeTableToast',
                      resolveParams: (ctx) => ({ name: ctx.translateAreaOrFloor(selectedTable.name) }),
                    })
                  }
                  style={{
                    flex: 1,
                    minHeight: '40px',
                    backgroundColor: '#f1f5f9',
                    color: '#0f172a',
                    border: '1px solid #cbd5e1',
                    borderRadius: '8px',
                    fontSize: '12px',
                    fontWeight: 600
                  }}
                >
                  {t('waiter.mergeTableBtn')}
                </button>
              </div>
            )}

            {selectedTable.status === 'Available' && (
              <button
                onClick={() =>
                  showToast({
                    key: 'waiter.seatWalkInToast',
                    resolveParams: (ctx) => ({ name: ctx.translateAreaOrFloor(selectedTable.name) }),
                  })
                }
                style={{
                  minHeight: '40px',
                  backgroundColor: '#0284c7',
                  color: '#fff',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: 700
                }}
              >
                {t('waiter.seatWalkInBtn')}
              </button>
            )}
          </div>
        </div>
      </div>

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

                      <button
                        onClick={() => markItemServed(alert.ticketId, alert.item.id)}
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
                      </button>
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

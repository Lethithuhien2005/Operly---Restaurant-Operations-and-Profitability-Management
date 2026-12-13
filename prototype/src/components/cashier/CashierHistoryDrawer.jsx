import React, { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';

/**
 * CashierHistoryDrawer
 * Slide-over drawer displaying past settled invoices during the current shift.
 * Allows cashier to review settled transactions, filter by payment method,
 * and re-open/print past thermal receipts.
 */
export const CashierHistoryDrawer = (props) => {
  if (!props.isOpen) return null;
  return <CashierHistoryDrawerContent {...props} />;
};

const CashierHistoryDrawerContent = ({
  onClose,
  history = [],
  onSelectReceipt,
  onRefund
}) => {
  const {
    t,
    language,
    formatCurrency,
    translateAreaOrFloor,
    translatePaymentMethod,
    translateBackendText
  } = useLanguage();
  const [filterMethod, setFilterMethod] = useState('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [refundInvoice, setRefundInvoice] = useState(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [isRefunding, setIsRefunding] = useState(false);

  const methods = [
    { id: 'All', label: t('common.all') },
    { id: 'VietQR', label: 'VietQR' },
    { id: 'Card', label: t('cashier.methodCardFilter') },
    { id: 'Cash', label: t('cashier.channelCash') },
    { id: 'Wallet', label: t('cashier.methodWalletFilter') }
  ];

  const getTableDisplay = (invoice) => {
    const tableName = invoice.tableName || (invoice.tableCode ? `Table ${String(invoice.tableCode).replace(/^T/i, '')}` : '');
    const area = invoice.areaName || invoice.area || invoice.zoneName;
    if (area && tableName) return `${translateAreaOrFloor(area)} • ${translateAreaOrFloor(tableName)}`;
    if (tableName) return translateAreaOrFloor(tableName);
    if (invoice.tableCode) return `Table ${String(invoice.tableCode).replace(/^T/i, '')}`;
    return language === 'vi' ? 'Bàn ăn' : 'Dine-in Table';
  };

  const filteredHistory = history.filter((inv) => {
    const matchesMethod =
      filterMethod === 'All' || inv.paymentMethod.toLowerCase().includes(filterMethod.toLowerCase());
    const q = searchTerm.trim().toLowerCase();
    const localizedTable = getTableDisplay(inv).toLowerCase();
    const matchesSearch =
      !q ||
      inv.invoiceId.toLowerCase().includes(q) ||
      String(inv.tableName || inv.tableCode || '').toLowerCase().includes(q) ||
      localizedTable.includes(q) ||
      inv.orderId.toLowerCase().includes(q);
    return matchesMethod && matchesSearch;
  });

  const totalSettledAmount = filteredHistory.reduce((acc, item) => acc + (item.finalTotal || 0), 0);

  return (
    <div className="manager-drawer-backdrop" onClick={onClose}>
      <div
        className="manager-drawer-content"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '580px' }}
      >
        {/* Drawer Header */}
        <div
          style={{
            padding: '16px 20px',
            backgroundColor: '#0f766e',
            color: '#ffffff',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}
        >
          <div>
            <div style={{ fontSize: '16px', fontWeight: 900 }}>
              📜 {t('cashier.shiftHistoryTitle')}
            </div>
            <div style={{ fontSize: '12px', opacity: 0.9 }}>
              {t('cashier.shiftHistorySub')}
            </div>
          </div>

          <button
            onClick={onClose}
            style={{ color: '#ffffff', fontSize: '20px', fontWeight: 700, cursor: 'pointer' }}
          >
            ✕
          </button>
        </div>

        {/* Filter bar */}
        <div
          style={{
            padding: '12px 20px',
            backgroundColor: '#f8fafc',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px'
          }}
        >
          <input
            type="text"
            placeholder={t('cashier.searchHistoryPlaceholder')}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{
              width: '100%',
              padding: '8px 12px',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              fontSize: '12px'
            }}
          />

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', gap: '4px' }}>
              {methods.map((m) => (
                <button
                  key={m.id}
                  onClick={() => setFilterMethod(m.id)}
                  style={{
                    padding: '4px 8px',
                    borderRadius: '4px',
                    fontSize: '11px',
                    fontWeight: 700,
                    backgroundColor: filterMethod === m.id ? '#0f766e' : '#e2e8f0',
                    color: filterMethod === m.id ? '#ffffff' : '#475569',
                    cursor: 'pointer'
                  }}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div style={{ fontSize: '11px', color: '#64748b' }}>
              {t('cashier.settledCountSummary', {
                count: filteredHistory.length,
                total: formatCurrency(totalSettledAmount)
              })}
            </div>
          </div>
        </div>

        {/* History List */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {filteredHistory.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 20px', color: '#94a3b8' }}>
              {t('cashier.noSettledMatching')}
            </div>
          ) : (
            filteredHistory.map((inv) => (
              <div
                key={inv.invoiceId}
                style={{
                  backgroundColor: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '8px',
                  padding: '12px 16px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontWeight: 800, fontSize: '13px', color: '#0f172a' }}>
                      {getTableDisplay(inv)}
                    </span>
                    <span
                      style={{
                        fontSize: '10px',
                        fontWeight: 700,
                        backgroundColor: '#f1f5f9',
                        padding: '1px 6px',
                        borderRadius: '3px'
                      }}
                    >
                      {inv.invoiceId}
                    </span>
                    <span
                      style={{
                        fontSize: '10px',
                        fontWeight: 700,
                        backgroundColor: '#ccfbf1',
                        color: '#0f766e',
                        padding: '1px 6px',
                        borderRadius: '3px'
                      }}
                    >
                      {translatePaymentMethod(inv.paymentMethod)}
                    </span>
                  </div>

                  <div style={{ fontSize: '11px', color: '#64748b', marginTop: '3px' }}>
                    {t('cashier.historyOrderRefLine', {
                      orderId: inv.orderId,
                      time: inv.settledAt,
                      ref: inv.paymentRef || (language === 'vi' ? 'Không có' : 'N/A')
                    })}
                  </div>
                  {inv.discountAmount > 0 && (
                    <div style={{ fontSize: '11px', color: '#0f766e', marginTop: '2px' }}>
                      {inv.discountLabel
                        ? t('cashier.historyDiscountLine', {
                            amount: formatCurrency(inv.discountAmount),
                            detail: translateBackendText(inv.discountLabel)
                          })
                        : t('cashier.historyDiscountNoDetail', { amount: formatCurrency(inv.discountAmount) })}
                    </div>
                  )}
                </div>

                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '15px', fontWeight: 900, color: '#0f766e' }}>
                    {formatCurrency(inv.finalTotal)}
                  </div>
                  <button
                    onClick={() => onSelectReceipt && onSelectReceipt(inv)}
                    style={{
                      marginTop: '6px',
                      padding: '4px 8px',
                      backgroundColor: '#f1f5f9',
                      border: '1px solid #cbd5e1',
                      borderRadius: '4px',
                      fontSize: '11px',
                      fontWeight: 700,
                      color: '#0f766e',
                      cursor: 'pointer'
                    }}
                  >
                    {t('cashier.viewReceiptBtn')}
                  </button>
                  {Number(inv.refundableAmount) > 0 && (
                    <button
                      onClick={() => { setRefundInvoice(inv); setRefundAmount(String(inv.refundableAmount)); setRefundReason(''); }}
                      style={{ marginTop: 6, padding: '4px 8px', backgroundColor: '#fff1f2', border: '1px solid #fecaca', borderRadius: 4, fontSize: 11, fontWeight: 700, color: '#b91c1c', cursor: 'pointer' }}
                    >{t('cashier.refundVoidAction')}</button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
      {refundInvoice && (
        <div className="modal-overlay" style={{ zIndex: 1500 }} onClick={() => !isRefunding && setRefundInvoice(null)}>
          <div className="modal-card" onClick={(event) => event.stopPropagation()} style={{ width: 'min(420px, 94vw)', padding: 20 }}>
            <h3 style={{ fontSize: 17, fontWeight: 900, marginBottom: 8 }}>{t('cashier.refundVoidTitle')}</h3>
            <p style={{ fontSize: 12, color: '#64748b', marginBottom: 12 }}>{refundInvoice.invoiceId} · refundable {formatCurrency(refundInvoice.refundableAmount)}</p>
            <label style={{ display: 'grid', gap: 5, fontSize: 12, fontWeight: 700, marginBottom: 10 }}>{t('cashier.refundAmount')}
              <input type="number" min="1" max={refundInvoice.refundableAmount} value={refundAmount} onChange={(event) => setRefundAmount(event.target.value)} style={{ padding: 9, border: '1px solid #cbd5e1', borderRadius: 7 }} />
            </label>
            <label style={{ display: 'grid', gap: 5, fontSize: 12, fontWeight: 700 }}>Reason (required)
              <textarea value={refundReason} onChange={(event) => setRefundReason(event.target.value)} maxLength={500} rows={3} style={{ padding: 9, border: '1px solid #cbd5e1', borderRadius: 7, resize: 'vertical' }} />
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
              <button disabled={isRefunding} onClick={() => setRefundInvoice(null)} style={{ padding: '8px 12px', borderRadius: 7, background: '#e2e8f0' }}>{t('common.cancel')}</button>
              <button disabled={isRefunding || !refundInvoice.paymentId || !refundReason.trim() || Number(refundAmount) <= 0 || Number(refundAmount) > Number(refundInvoice.refundableAmount)} onClick={async () => {
                setIsRefunding(true);
                const success = await onRefund?.(refundInvoice, { amount: Number(refundAmount), reason: refundReason.trim() });
                setIsRefunding(false);
                if (success) setRefundInvoice(null);
              }} style={{ padding: '8px 12px', borderRadius: 7, background: '#b91c1c', color: '#fff', fontWeight: 800, opacity: !refundInvoice.paymentId || !refundReason.trim() ? .55 : 1 }}>{isRefunding ? t('cashier.processingRefund') : t('cashier.confirmRefund')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

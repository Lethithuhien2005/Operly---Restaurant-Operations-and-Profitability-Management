import React, { useEffect, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { DemoQrCode } from './DemoQrCode';

/**
 * CashierReceiptModal
 * Thermal POS 80mm Receipt Preview (SCR-POS-01).
 * Accurately simulates Vietnamese restaurant fiscal receipts with tax ID,
 * member discounts, payment references, and thermal printing feedback.
 */
export const CashierReceiptModal = (props) => {
  if (!props.isOpen || !props.invoiceData) return null;
  return <CashierReceiptModalContent {...props} />;
};

const CashierReceiptModalContent = ({
  onClose,
  invoiceData,
  onPrintThermal,
  onSendEInvoice,
  isSendingEInvoice = false,
  sentEmail = ''
}) => {
  const {
    t,
    formatCurrency,
    formatNumber,
    formatDate,
    formatTime,
    translateAreaOrFloor,
    translateDishName,
    translateModifier,
    translatePaymentMethod,
    translateBackendText,
    translateEnum
  } = useLanguage();
  const [isPrinting, setIsPrinting] = useState(false);
  const [printSuccess, setPrintSuccess] = useState(false);
  const [recipientEmail, setRecipientEmail] = useState('');

  const {
    invoiceId = 'INV-20260920-101',
    orderId = 'ORD-1045',
    tableName = 'Table 08',
    area = 'Main Hall',
    cashierName = 'Mai Le',
    items = [],
    subtotal = 0,
    discountAmount = 0,
    discountDetail = 'None',
    finalTotal = 0,
    paymentMethod = 'VietQR',
    paymentRef = 'VNPAY-883492',
    cashReceived = 0,
    changeDue = 0,
    member = null
  } = invoiceData;

  useEffect(() => {
    setRecipientEmail(invoiceData.member?.email || '');
  }, [invoiceData.billId, invoiceData.member?.email]);

  const handlePrint = () => {
    setIsPrinting(true);
    setTimeout(() => {
      setIsPrinting(false);
      setPrintSuccess(true);
      if (onPrintThermal) onPrintThermal();
    }, 1000);
  };

  const handleEmailInvoice = () => {
    if (recipientEmail.trim() && onSendEInvoice) onSendEInvoice(recipientEmail.trim());
  };

  const now = new Date();
  const dateStr = formatDate(now);
  const timeStr = formatTime(now);

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.75)',
        backdropFilter: 'blur(4px)',
        zIndex: 1400,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px'
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '440px',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: '#0f172a',
          borderRadius: '12px',
          overflow: 'hidden',
          boxShadow: '0 25px 50px rgba(0,0,0,0.4)'
        }}
      >
        {/* Top bar */}
        <div
          style={{
            padding: '12px 18px',
            backgroundColor: '#1e293b',
            color: '#f8fafc',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '13px',
            fontWeight: 700
          }}
        >
          <span>🧾 {t('cashier.receiptPreviewHeader')}</span>
          <button
            onClick={onClose}
            style={{ color: '#94a3b8', fontSize: '18px', cursor: 'pointer' }}
          >
            ✕
          </button>
        </div>

        {/* Scrollable Receipt Area */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '20px', backgroundColor: '#334155' }}>
          <div className="pos-thermal-receipt">
            {/* Store Header */}
            <div style={{ textAlign: 'center', marginBottom: '10px' }}>
              <div style={{ fontSize: '16px', fontWeight: 900, letterSpacing: '0.04em' }}>
                {t('cashier.storeTitleUpper')}
              </div>
              <div style={{ fontSize: '11px', color: '#475569' }}>{t('cashier.branchName')}</div>
              <div style={{ fontSize: '10px', color: '#64748b' }}>
                {t('cashier.branchAddress')}
              </div>
              <div style={{ fontSize: '10px', color: '#64748b' }}>
                {t('cashier.taxIdTel')}
              </div>
            </div>

            <div className="pos-receipt-divider" />

            {/* Bill Info */}
            <div style={{ fontSize: '11px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>{t('cashier.receiptInvoiceLabel')} <strong>{invoiceId}</strong></span>
                <span>{t('cashier.receiptDateLabel')} {dateStr} {timeStr}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>{t('cashier.receiptTableLabel')} <strong>{translateAreaOrFloor(tableName)} ({translateAreaOrFloor(area)})</strong></span>
                <span>{t('cashier.receiptOrderLabel')} #{orderId}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>{t('cashier.receiptCashierLabel')} <strong>{cashierName}</strong></span>
                <span>{t('cashier.receiptTerminalLabel')}</span>
              </div>
              {member && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#0f766e', fontWeight: 700 }}>
                  <span>{t('cashier.receiptCustomerLabel')} {member.name}</span>
                  <span>{t('cashier.receiptTierSuffix', { tier: translateEnum('tier', member.tier) })}</span>
                </div>
              )}
            </div>

            <div className="pos-receipt-divider" />

            {/* Line Items */}
            <div style={{ fontSize: '11px' }}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '24px 1fr 65px 75px',
                  fontWeight: 800,
                  borderBottom: '1px solid #cbd5e1',
                  paddingBottom: '4px',
                  marginBottom: '6px'
                }}
              >
                <span>{t('cashier.receiptColQ')}</span>
                <span>{t('cashier.receiptColItem')}</span>
                <span style={{ textAlign: 'right' }}>{t('cashier.receiptColPrice')}</span>
                <span style={{ textAlign: 'right' }}>{t('cashier.receiptColAmount')}</span>
              </div>

              {items.map((item, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '24px 1fr 65px 75px',
                    marginBottom: '4px',
                    fontSize: '11px'
                  }}
                >
                  <span style={{ fontWeight: 700 }}>{item.quantity}</span>
                  <div>
                    <div>{translateDishName(item.name)}</div>
                    {item.modifier && item.modifier !== 'Default' && (
                      <div style={{ fontSize: '9px', color: '#64748b' }}>({translateModifier(item.modifier)})</div>
                    )}
                  </div>
                  <span style={{ textAlign: 'right', color: '#64748b' }}>
                    {formatNumber(item.price / 1000)}k
                  </span>
                  <span style={{ textAlign: 'right', fontWeight: 700 }}>
                    {formatNumber((item.price * item.quantity) / 1000)}k
                  </span>
                </div>
              ))}
            </div>

            <div className="pos-receipt-double-divider" />

            {/* Totals */}
            <div style={{ fontSize: '11px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>{t('cashier.receiptSubtotal')}</span>
                <span>{formatCurrency(subtotal)}</span>
              </div>

              {discountAmount > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#0f766e' }}>
                  <span>{t('cashier.receiptDiscount', { detail: translateBackendText(discountDetail) })}</span>
                  <span>-{formatCurrency(discountAmount)}</span>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', color: '#64748b', fontSize: '10px' }}>
                <span>{t('cashier.receiptVat')}</span>
                <span>{t('cashier.receiptVatIncluded')}</span>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontWeight: 900,
                  fontSize: '14px',
                  borderTop: '1px solid #1e293b',
                  paddingTop: '6px',
                  marginTop: '4px'
                }}
              >
                <span>{t('cashier.receiptTotalUpper')}</span>
                <span>{formatCurrency(finalTotal)}</span>
              </div>
            </div>

            <div className="pos-receipt-divider" />

            {/* Payment Details */}
            <div style={{ fontSize: '11px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>{t('cashier.receiptPayMethod')}</span>
                <strong>{translatePaymentMethod(paymentMethod)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>{t('cashier.receiptRefCode')}</span>
                <span style={{ fontFamily: 'monospace' }}>{paymentRef}</span>
              </div>
              {paymentMethod.toLowerCase().includes('cash') && (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>{t('cashier.receiptCashTendered')}</span>
                    <span>{formatCurrency(cashReceived)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                    <span>{t('cashier.receiptChangeDue')}</span>
                    <span>{formatCurrency(changeDue)}</span>
                  </div>
                </>
              )}
            </div>

            <div className="pos-receipt-divider" />

            {/* Footer QR & Note */}
            <div style={{ textAlign: 'center', marginTop: '10px' }}>
              <DemoQrCode size={96} ariaLabel="Electronic e-invoice lookup QR code" />
              <div style={{ fontSize: '10px', color: '#64748b', marginTop: '4px' }}>
                {t('cashier.scanEInvoiceNote')}
              </div>
              <div style={{ fontSize: '11px', fontWeight: 700, marginTop: '8px' }}>
                {t('cashier.thankYouDine')}
              </div>
              <div style={{ fontSize: '10px', color: '#64748b' }}>{t('cashier.wifiInfo')}</div>
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div
          style={{
            padding: '14px 18px',
            backgroundColor: '#1e293b',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <button
              onClick={handlePrint}
              disabled={isPrinting}
              style={{
                padding: '8px 14px',
                backgroundColor: printSuccess ? '#166534' : '#0f766e',
                color: '#ffffff',
                borderRadius: '6px',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer'
              }}
            >
              {isPrinting
                ? `⏳ ${t('cashier.printingStatus')}`
                : printSuccess
                ? `✓ ${t('cashier.printedStatus')}`
                : `🖨️ ${t('cashier.thermalPrintBtn')}`}
            </button>

            <input
              type="email"
              value={recipientEmail}
              onChange={(event) => setRecipientEmail(event.target.value)}
              placeholder="Customer email"
              aria-label="Recipient email for e-invoice"
              style={{ width: '155px', padding: '8px 9px', borderRadius: '6px', fontSize: '12px', border: '1px solid #475569' }}
            />
            <button
              onClick={handleEmailInvoice}
              disabled={isSendingEInvoice || !invoiceData.billId || !recipientEmail.trim() || Boolean(sentEmail)}
              style={{
                padding: '8px 12px',
                backgroundColor: sentEmail ? '#0284c7' : '#334155',
                color: '#f8fafc',
                borderRadius: '6px',
                fontSize: '12px',
                fontWeight: 700,
                cursor: isSendingEInvoice ? 'wait' : 'pointer',
                opacity: !invoiceData.billId || !recipientEmail.trim() ? 0.55 : 1
              }}
            >
              {isSendingEInvoice ? 'Sending...' : sentEmail ? '✓ Sent to Email' : `📧 ${t('cashier.eInvoiceBtn')}`}
            </button>
          </div>

          <button
            onClick={onClose}
            style={{
              padding: '8px 16px',
              backgroundColor: '#ffffff',
              color: '#0f172a',
              borderRadius: '6px',
              fontSize: '12px',
              fontWeight: 800,
              cursor: 'pointer'
            }}
          >
            ✓ {t('cashier.doneNextTableBtn')}
          </button>
        </div>
      </div>
    </div>
  );
};

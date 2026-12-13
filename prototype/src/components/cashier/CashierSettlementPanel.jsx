import React, { useState } from 'react';
import { billingApi } from '../../api/client';
import { useLanguage } from '../../context/LanguageContext';

/**
 * CashierSettlementPanel
 * Right column of POS terminal (SCR-POS-01).
 * Handles Loyalty Member verification (FR-011), coupon vouchers (FR-008),
 * enforces PRD Rule 7 (40% cumulative discount cap), computes payable total,
 * and launches payment modal.
 */
export const CashierSettlementPanel = ({
  subtotal = 0,
  hasUnservedCooking = false,
  paidAmount = 0,
  remainingBalance = null,
  approvedDiscountApproval = null,
  rejectedDiscountApproval = null,
  memberProfile,
  setMemberProfile,
  appliedCoupon,
  setAppliedCoupon,
  onProceedPayment,
  onSplitBill,
  onRequestDiscountOverride,
  activePromotions = []
}) => {
  const { t, formatCurrency, translateEnum, translateBackendText } = useLanguage();
  const [phoneInput, setPhoneInput] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [memberErrorKey, setMemberErrorKey] = useState('');
  const [couponErrorKey, setCouponErrorKey] = useState('');

  // Discount calculations enforcing PRD Rule 7 (max 40% cumulative cap unless Manager Override approved)
  const memberDiscountPct = memberProfile ? memberProfile.tierDiscountPct : 0;
  const couponDiscountPct = appliedCoupon ? appliedCoupon.discountPct : 0;
  const rawTotalDiscountPct = memberDiscountPct + couponDiscountPct;
  const overridePct = approvedDiscountApproval?.extractedDiscountPct ?? null;
  const overrideFixedAmt = approvedDiscountApproval?.extractedDiscountAmount ?? null;
  const hasManagerOverride = Boolean(approvedDiscountApproval);
  const overrideDiscountAmount = hasManagerOverride
    ? overridePct !== null
      ? Math.round((subtotal * Math.min(100, Number(overridePct))) / 100)
      : Math.min(subtotal, Math.round(Number(overrideFixedAmt || 0)))
    : 0;
  const effectiveDiscountPct = hasManagerOverride
    ? overridePct !== null
      ? Number(overridePct)
      : subtotal > 0
        ? Math.round((overrideDiscountAmount / subtotal) * 100)
        : 0
    : Math.min(rawTotalDiscountPct, 40);
  const isDiscountCapped = !hasManagerOverride && rawTotalDiscountPct > 40;

  const totalDiscountAmount = hasManagerOverride
    ? overrideDiscountAmount
    : Math.round((subtotal * effectiveDiscountPct) / 100);
  const totalAfterDiscount = Math.max(0, subtotal - totalDiscountAmount);
  const alreadyPaidAmount = Math.max(0, Number(paidAmount || 0));
  const payableAmount = Math.max(0, totalAfterDiscount - alreadyPaidAmount);

  // Preserve exact dong remainder when partial payments or manager override apply; otherwise round cash to 1,000 VND
  const hasPartialPaid = alreadyPaidAmount > 0;
  const roundedPayable =
    hasPartialPaid || hasManagerOverride
      ? Math.round(payableAmount)
      : Math.round(payableAmount / 1000) * 1000;
  const finalDisplayPayable = roundedPayable;

  const handleVerifyPhone = async (phoneToTest) => {
    const target = (phoneToTest || phoneInput).trim();
    setMemberErrorKey('');
    if (!target) {
      setMemberErrorKey('cashier.enterPhoneErr');
      return;
    }
    try {
      const found = await billingApi.findCustomerMember(target);
      setMemberProfile(found);
      setPhoneInput(target);
    } catch {
      setMemberProfile(null);
      setMemberErrorKey('cashier.memberNotFoundErr');
    }
  };

  const handleApplyCoupon = (codeToTest) => {
    const target = (codeToTest || couponInput).trim().toUpperCase();
    setCouponErrorKey('');
    if (!target) {
      setCouponErrorKey('cashier.enterCouponErr');
      return;
    }
    const found = activePromotions.find((promotion) => promotion.code === target);
    if (found) {
      setAppliedCoupon({
        ...found,
        discountPct: Number(found.discountPercent || 0),
        discountAmount: Number(found.discountAmount || 0),
        minOrder: Number(found.minOrderAmount || 0),
      });
      setCouponInput(target);
    } else {
      setAppliedCoupon(null);
      setCouponErrorKey('cashier.invalidCouponErr');
    }
  };

  return (
    <div className="pos-settlement-pane">
      {/* Pane Title */}
      <div
        style={{
          padding: '14px 18px',
          borderBottom: '1px solid #e2e8f0',
          backgroundColor: '#ffffff'
        }}
      >
        <span style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a', letterSpacing: '0.02em' }}>
          {t('cashier.settlementDiscountsHeader')}
        </span>
      </div>

      <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '16px', flex: 1 }}>
        {/* Section 1: Member Loyalty Lookup (FR-011) */}
        <div
          style={{
            backgroundColor: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '8px',
            padding: '12px'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '12px', fontWeight: 800, color: '#1e293b' }}>
              👤 {t('cashier.loyaltyMemberTitle')}
            </span>
            {memberProfile && (
              <button
                onClick={() => {
                  setMemberProfile(null);
                  setPhoneInput('');
                }}
                style={{ fontSize: '11px', color: '#ef4444', fontWeight: 700 }}
              >
                ✕ {t('cashier.removeBtn')}
              </button>
            )}
          </div>

          {!memberProfile ? (
            <div style={{ marginTop: '8px' }}>
              <div style={{ display: 'flex', gap: '6px' }}>
                <input
                  type="text"
                  placeholder={t('cashier.enterPhonePlaceholder')}
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleVerifyPhone()}
                  style={{
                    flex: 1,
                    padding: '6px 10px',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    fontSize: '12px',
                    backgroundColor: '#ffffff'
                  }}
                />
                <button
                  onClick={() => handleVerifyPhone()}
                  style={{
                    padding: '6px 12px',
                    backgroundColor: '#0f766e',
                    color: '#ffffff',
                    borderRadius: '6px',
                    fontSize: '12px',
                    fontWeight: 700
                  }}
                >
                  {t('cashier.verifyBtn')}
                </button>
              </div>

              {memberErrorKey && (
                <div style={{ color: '#ef4444', fontSize: '11px', marginTop: '4px' }}>
                  {t(memberErrorKey)}
                </div>
              )}

            </div>
          ) : (
            <div
              style={{
                marginTop: '8px',
                padding: '8px 10px',
                backgroundColor: '#ffffff',
                border: '1px solid #ccfbf1',
                borderRadius: '6px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <div>
                <div style={{ fontSize: '13px', fontWeight: 800, color: '#0f766e' }}>
                  {memberProfile.name}
                </div>
                <div style={{ fontSize: '11px', color: '#64748b' }}>
                  {memberProfile.phone} • {t('cashier.pointsLabel')} <strong>{memberProfile.pointsBalance}</strong>
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <span
                  style={{
                    backgroundColor: '#0f766e',
                    color: '#ffffff',
                    fontSize: '11px',
                    padding: '2px 8px',
                    borderRadius: '12px',
                    fontWeight: 800
                  }}
                >
                  {translateEnum('tier', memberProfile.tier)} ({memberProfile.tierDiscountPct}%)
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Section 2: Promo Coupon Code (FR-008) */}
        <div
          style={{
            backgroundColor: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '8px',
            padding: '12px'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '12px', fontWeight: 800, color: '#1e293b' }}>
              🏷️ {t('cashier.promoCouponTitle')}
            </span>
            {appliedCoupon && (
              <button
                onClick={() => {
                  setAppliedCoupon(null);
                  setCouponInput('');
                }}
                style={{ fontSize: '11px', color: '#ef4444', fontWeight: 700 }}
              >
                ✕ {t('cashier.removeBtn')}
              </button>
            )}
          </div>

          {!appliedCoupon ? (
            <div style={{ marginTop: '8px' }}>
              <div style={{ display: 'flex', gap: '6px' }}>
                <input
                  type="text"
                  placeholder={t('cashier.codePlaceholder')}
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleApplyCoupon()}
                  style={{
                    flex: 1,
                    padding: '6px 10px',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    fontSize: '12px',
                    backgroundColor: '#ffffff',
                    textTransform: 'uppercase'
                  }}
                />
                <button
                  onClick={() => handleApplyCoupon()}
                  style={{
                    padding: '6px 12px',
                    backgroundColor: '#0369a1',
                    color: '#ffffff',
                    borderRadius: '6px',
                    fontSize: '12px',
                    fontWeight: 700
                  }}
                >
                  {t('cashier.applyBtn')}
                </button>
              </div>

              {couponErrorKey && (
                <div style={{ color: '#ef4444', fontSize: '11px', marginTop: '4px' }}>
                  {t(couponErrorKey)}
                </div>
              )}

              {/* Quick sample promo pills */}
              <div style={{ display: 'flex', gap: '4px', marginTop: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '10px', color: '#64748b', alignSelf: 'center' }}>{t('cashier.vouchersLabel')}</span>
                {activePromotions.map((promotion) => (
                  <button
                    key={promotion.code}
                    onClick={() => handleApplyCoupon(promotion.code)}
                    style={{
                      padding: '2px 6px',
                      borderRadius: '4px',
                      fontSize: '10px',
                      backgroundColor: '#e2e8f0',
                      color: '#334155',
                      fontWeight: 600
                    }}
                  >
                    {promotion.code} ({promotion.discountPercent || 0}%)
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div
              style={{
                marginTop: '8px',
                padding: '8px 10px',
                backgroundColor: '#ffffff',
                border: '1px solid #bae6fd',
                borderRadius: '6px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <div>
                <div style={{ fontSize: '12px', fontWeight: 800, color: '#0369a1' }}>
                  {appliedCoupon.code} (-{appliedCoupon.discountPct}%)
                </div>
                <div style={{ fontSize: '11px', color: '#64748b' }}>
                  {appliedCoupon.description ? translateBackendText(appliedCoupon.description) : ''}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* PRD Rule 7 Cap Warning Banner */}
        {isDiscountCapped && (
          <div
            style={{
              backgroundColor: '#fffbeb',
              border: '1px solid #fde68a',
              borderRadius: '6px',
              padding: '10px',
              fontSize: '11px',
              color: '#92400e'
            }}
          >
            <div style={{ fontWeight: 800, marginBottom: '2px' }}>
              🛡️ {t('cashier.capWarningTitle')}
            </div>
            <div>
              {t('cashier.capWarningDesc', {
                rawPct: rawTotalDiscountPct,
                summary: `${translateEnum('tier', memberProfile?.tier)} ${memberDiscountPct}% + ${appliedCoupon?.code} ${couponDiscountPct}%`,
              })}
            </div>
            {onRequestDiscountOverride && (
              <button
                onClick={() =>
                  onRequestDiscountOverride({
                    subtotal,
                    requestedDiscountPct: rawTotalDiscountPct
                  })
                }
                style={{
                  marginTop: '6px',
                  color: '#b45309',
                  textDecoration: 'underline',
                  fontWeight: 700,
                  fontSize: '11px'
                }}
              >
                {t('cashier.requestManagerOverrideLink')}
              </button>
            )}
          </div>
        )}

        {/* Manager Override Approval / Rejection Badge */}
        {(hasManagerOverride || rejectedDiscountApproval) && (
          <div
            style={{
              backgroundColor: hasManagerOverride ? '#f0fdf4' : '#fef2f2',
              border: `1px solid ${hasManagerOverride ? '#86efac' : '#fecaca'}`,
              borderRadius: '8px',
              padding: '10px 12px',
              fontSize: '12px',
              fontWeight: 800,
              color: hasManagerOverride ? '#166534' : '#991b1b',
            }}
          >
            {hasManagerOverride
              ? overridePct !== null
                ? t('cashier.managerApprovedDiscountPctBadge', { pct: overridePct })
                : t('cashier.managerApprovedDiscountAmtBadge', { amount: formatCurrency(overrideDiscountAmount) })
              : t('cashier.managerRejectedDiscountBadge')}
          </div>
        )}

        {/* Section 3: Financial Calculations Breakdown */}
        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '8px',
            padding: '14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: '#64748b' }}>
            <span>{t('cashier.billSubtotalColon')}</span>
            <span style={{ fontWeight: 600, color: '#0f172a' }}>{formatCurrency(subtotal)}</span>
          </div>

          {hasManagerOverride ? (
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#166534', fontWeight: 700 }}>
              <span>
                {t('cashier.overrideDiscountLine', {
                  label: overridePct !== null ? `${overridePct}%` : formatCurrency(overrideDiscountAmount),
                })}
              </span>
              <span>-{formatCurrency(overrideDiscountAmount)}</span>
            </div>
          ) : (
            <>
              {memberProfile && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#0f766e' }}>
                  <span>
                    {t('cashier.loyaltyDiscountLine', {
                      tier: translateEnum('tier', memberProfile.tier),
                      pct: memberDiscountPct,
                    })}
                  </span>
                  <span>-{formatCurrency(Math.round((subtotal * memberDiscountPct) / 100))}</span>
                </div>
              )}

              {appliedCoupon && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#0369a1' }}>
                  <span>{t('cashier.promoVoucherLine', { code: appliedCoupon.code, pct: couponDiscountPct })}</span>
                  <span>-{formatCurrency(Math.round((subtotal * couponDiscountPct) / 100))}</span>
                </div>
              )}
            </>
          )}

          {effectiveDiscountPct > 0 && (
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '12px',
                fontWeight: 700,
                color: '#166534',
                paddingTop: '4px',
                borderTop: '1px dashed #e2e8f0'
              }}
            >
              <span>{t('cashier.totalSavingsLine', { pct: effectiveDiscountPct })}</span>
              <span>-{formatCurrency(totalDiscountAmount)}</span>
            </div>
          )}

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: '11px',
              color: '#94a3b8'
            }}
          >
            <span>{t('cashier.taxVatIncludedLabel')}</span>
            <span>✓ {t('cashier.includedCheck')}</span>
          </div>

          {hasPartialPaid && Number(paidAmount || 0) > 0 && (
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '12px',
                fontWeight: 700,
                color: '#0369a1',
                paddingTop: '4px',
                borderTop: '1px dashed #e2e8f0'
              }}
            >
              <span>{t('cashier.alreadyPaidSplitLine')}</span>
              <span>-{formatCurrency(paidAmount)}</span>
            </div>
          )}

          {/* Large Total Payable */}
          <div
            style={{
              marginTop: '6px',
              paddingTop: '10px',
              borderTop: '2px solid #0f172a',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'baseline'
            }}
          >
            <div>
              <div style={{ fontSize: '11px', fontWeight: 800, color: '#64748b', letterSpacing: '0.04em' }}>
                {t('cashier.totalPayableCaps')}
              </div>
              <div style={{ fontSize: '10px', color: '#94a3b8' }}>{t('cashier.cashRoundingNote')}</div>
            </div>
            <div style={{ fontSize: '22px', fontWeight: 900, color: '#0f766e' }}>
              {formatCurrency(finalDisplayPayable)}
            </div>
          </div>
        </div>

        {/* Section 4: Settlement Execution CTA */}
        <div style={{ marginTop: 'auto' }}>
          <button onClick={onSplitBill} disabled={hasUnservedCooking || subtotal === 0} style={{ width: '100%', marginBottom: 8, minHeight: 40, border: '1px solid #0f766e', borderRadius: 8, color: '#0f766e', background: '#f0fdfa', fontSize: 12, fontWeight: 800 }}>
            {t('cashier.splitBillAction')}
          </button>
          <button
            onClick={() => onProceedPayment && onProceedPayment(finalDisplayPayable, effectiveDiscountPct)}
            disabled={hasUnservedCooking || subtotal === 0}
            className="pos-touch-btn"
            style={{
              width: '100%',
              backgroundColor: hasUnservedCooking || subtotal === 0 ? '#cbd5e1' : '#0f766e',
              color: '#ffffff',
              fontSize: '14px',
              cursor: hasUnservedCooking || subtotal === 0 ? 'not-allowed' : 'pointer',
              boxShadow: hasUnservedCooking || subtotal === 0 ? 'none' : '0 4px 12px rgba(15,118,110,0.35)'
            }}
          >
            {hasUnservedCooking
              ? `⛔ ${t('cashier.btnBlockedFoodCooking')}`
              : subtotal === 0
              ? t('cashier.btnNoItemsToSettle')
              : `💳 ${t('cashier.btnProceedToPayment')}`}
          </button>

          {/* Quick Payment Channel Badges */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              gap: '8px',
              marginTop: '10px',
              fontSize: '11px',
              color: '#64748b'
            }}
          >
            <span>💵 {t('cashier.channelCash')}</span>
            <span>•</span>
            <span>💳 {t('cashier.channelCard')}</span>
            <span>•</span>
            <span>📱 {t('cashier.channelVietQr')}</span>
            <span>•</span>
            <span>👛 {t('cashier.channelWallet')}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

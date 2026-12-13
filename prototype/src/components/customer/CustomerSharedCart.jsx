import React from 'react';
import { ShoppingBag, Trash2, Plus, Minus, ArrowRight } from 'lucide-react';
import { useMockStore } from '../../store/mockStore';
import { useLanguage } from '../../context/LanguageContext';

export const CustomerSharedCart = ({ onSubmitOrder, onScrollToMenu }) => {
  const {
    cartItems,
    updateCartItemQuantity,
    removeFromCart,
    clearCart,
    activeMember,
    tables,
    activeTable,
    selectedCustomerTableDbId,
    setSelectedCustomerTableDbId,
    showToast,
  } = useMockStore();
  const {
    t,
    formatCurrency,
    translateDishName,
    translateModifier,
    translateEnum,
  } = useLanguage();

  const availableTables = (tables || []).filter((tbl) => tbl.dbId && tbl.status === 'Available');
  const effectiveTableDbId = activeTable?.dbId || selectedCustomerTableDbId || '';

  const rawSubtotal = cartItems.reduce((acc, item) => acc + item.price * item.quantity, 0);
  const discountPct = activeMember?.tierDiscountPct || 0;
  const discountAmount = Math.round((rawSubtotal * discountPct) / 100);
  const finalTotal = Math.max(0, rawSubtotal - discountAmount);

  return (
    <div
      style={{
        backgroundColor: '#ffffff',
        border: '2px solid #0f766e',
        borderRadius: '16px',
        padding: '16px',
        boxShadow: '0 4px 12px rgba(15, 118, 110, 0.12)',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px'
      }}
    >
      {/* Header with Live Sync Status */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #f1f5f9', paddingBottom: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <ShoppingBag size={18} color="#0f766e" />
          <span style={{ fontSize: '14px', fontWeight: 800, color: '#0f172a' }}>
            {t('customer.sharedCartHeader', {
              count: cartItems.length,
              unit: cartItems.length === 1 ? t('customer.itemSingular') : t('customer.itemPlural'),
            })}
          </span>
        </div>

      </div>

      {/* Cart Content: Empty vs Populated */}
      {cartItems.length === 0 ? (
        <div
          style={{
            padding: '24px 12px',
            textAlign: 'center',
            color: '#64748b',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          <div style={{ fontSize: '32px' }}>🛒</div>
          <div style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a' }}>
            {t('customer.emptyCartTitle')}
          </div>
          <p style={{ fontSize: '12px', maxWidth: '280px', lineHeight: 1.4 }}>
            {t('customer.emptyCartBrowseDesc')}
          </p>

        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {/* Line items list */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '240px', overflowY: 'auto' }}>
            {cartItems.map((item) => (
              <div
                key={item.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '8px 10px',
                  backgroundColor: '#f8fafc',
                  borderRadius: '10px',
                  border: '1px solid #e2e8f0',
                  gap: '8px'
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '13px', fontWeight: 800, color: '#0f172a' }}>
                      {translateDishName(item.name)}
                    </span>
                  </div>

                  <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                    {item.modifier && item.modifier !== 'Default'
                      ? translateModifier(item.modifier)
                      : t('customer.standardModifier')}
                    {item.specialNotes ? ` • ${t('customer.notePrefix', { notes: item.specialNotes })}` : ''}
                  </div>
                </div>

                {/* Stepper & Price */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px', backgroundColor: '#ffffff', borderRadius: '6px', border: '1px solid #cbd5e1', padding: '2px' }}>
                    <button
                      onClick={() => updateCartItemQuantity(item.id, -1)}
                      style={{
                        width: '24px',
                        height: '24px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#64748b',
                        cursor: 'pointer'
                      }}
                      title={t('customer.decreaseQtyTitle')}
                    >
                      <Minus size={12} />
                    </button>
                    <span style={{ fontSize: '12px', fontWeight: 800, minWidth: '16px', textAlign: 'center' }}>
                      {item.quantity}
                    </span>
                    <button
                      onClick={() => updateCartItemQuantity(item.id, 1)}
                      style={{
                        width: '24px',
                        height: '24px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#64748b',
                        cursor: 'pointer'
                      }}
                      title={t('customer.increaseQtyTitle')}
                    >
                      <Plus size={12} />
                    </button>
                  </div>

                  <div style={{ textAlign: 'right', minWidth: '72px' }}>
                    <div style={{ fontSize: '12px', fontWeight: 800, color: '#0f766e', fontFamily: 'var(--font-mono)' }}>
                      {formatCurrency(item.price * item.quantity)}
                    </div>
                  </div>

                  <button
                    onClick={() => removeFromCart(item.id)}
                    style={{ color: '#ef4444', padding: '4px', cursor: 'pointer' }}
                    title={t('customer.removeItemTitle')}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '4px' }}>
            <button
              onClick={clearCart}
              style={{ fontSize: '11px', color: '#94a3b8', cursor: 'pointer' }}
            >
              {t('customer.clearCartBtn')}
            </button>
          </div>

          {/* Pricing Breakdown */}
          <div
            style={{
              paddingTop: '8px',
              borderTop: '1px dashed #e2e8f0',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#64748b' }}>
              <span>{t('customer.subtotalItemsLabel', { count: cartItems.reduce((acc, i) => acc + i.quantity, 0) })}</span>
              <span>{formatCurrency(rawSubtotal)}</span>
            </div>

            {activeMember && discountAmount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#b45309', fontWeight: 700 }}>
                <span>
                  {t('customer.vipDiscountLine', {
                    tier: translateEnum('tier', activeMember.tier),
                    pct: discountPct,
                  })}
                </span>
                <span>-{formatCurrency(discountAmount)}</span>
              </div>
            )}

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '15px',
                fontWeight: 900,
                color: '#0f172a',
                paddingTop: '4px'
              }}
            >
              <span>{t('customer.totalCartValueLabel')}</span>
              <span style={{ color: '#0f766e', fontFamily: 'var(--font-mono)' }}>
                {formatCurrency(finalTotal)}
              </span>
            </div>
          </div>

          {!effectiveTableDbId && (
            <div
              style={{
                backgroundColor: '#fffbeb',
                border: '1px solid #fde68a',
                borderRadius: '8px',
                padding: '10px',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
              }}
            >
              <div style={{ fontSize: '11px', fontWeight: 700, color: '#92400e' }}>
                ⚠️ {t('customer.tableRequiredCartWarning')}
              </div>
              <select
                aria-label={t('customer.selectAvailableTableTitle')}
                value={effectiveTableDbId}
                onChange={(e) => setSelectedCustomerTableDbId(e.target.value)}
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: '6px',
                  border: '1px solid #f59e0b',
                  backgroundColor: '#ffffff',
                  fontSize: '12px',
                  fontWeight: 700,
                }}
              >
                <option value="">-- {t('customer.selectTablePlaceholder')} --</option>
                {availableTables.map((tbl) => (
                  <option key={tbl.dbId} value={tbl.dbId}>
                    {t('customer.selectAvailableTableOption', {
                      name: tbl.name,
                      floor: tbl.floor || 1,
                      seats: tbl.capacity || tbl.seats || 4,
                    })}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Thumb-Zone Submit Order Button (Min-Height >= 48px) */}
          <button
            onClick={() => {
              if (!effectiveTableDbId) {
                showToast('customer.selectTableRequiredToast');
                const el = document.getElementById('customer-table-selector');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
                return;
              }
              if (onSubmitOrder) onSubmitOrder();
            }}
            style={{
              width: '100%',
              minHeight: '48px',
              backgroundColor: effectiveTableDbId ? '#0f766e' : '#94a3b8',
              color: '#ffffff',
              borderRadius: '10px',
              fontSize: '13px',
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              boxShadow: effectiveTableDbId ? '0 4px 6px rgba(15, 118, 110, 0.3)' : 'none',
              cursor: 'pointer',
              marginTop: '4px'
            }}
            title={t('customer.submitOrderLockedTitle')}
          >
            <span>{t('customer.submitOrderLockedBtn')}</span>
            <ArrowRight size={16} />
          </button>
        </div>
      )}
    </div>
  );
};

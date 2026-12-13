import React from 'react';
import { CalendarDays, Clock, LogIn, LogOut, ShoppingBag, Utensils } from 'lucide-react';
import { useMockStore } from '../../store/mockStore';
import { useLanguage } from '../../context/LanguageContext';

const TABS = [
  { id: 'menu', icon: Utensils, label: 'customer.tabMenu' },
  { id: 'progress', icon: Clock, label: 'customer.tabTracker' },
  { id: 'reserve', icon: CalendarDays, label: 'customer.tabReserve' },
  { id: 'profile', icon: ShoppingBag, label: 'customer.tabLoyalty' },
];

export const CustomerNavHeader = ({ activeTab, onSelectTab, cartItemCount, onOpenCart }) => {
  const { currentUser, activeMember, logoutUser, navigate, activeTable } = useMockStore();
  const { t, translateEnum } = useLanguage();
  const isCustomer = currentUser?.role === 'CUSTOMER';

  return (
    <header style={{ backgroundColor: '#263d1c', color: '#f8f4e8' }}>
      <div style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,.15)' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 800, fontSize: 14 }}>
            {activeTable?.name || t('customer.noTableSelectedHeader')}
            {activeTable?.floor ? ` · ${t('customer.floorShort', { floor: activeTable.floor })}` : ''}
          </div>
          <div style={{ fontSize: 10, opacity: .85, marginTop: 2 }}>
            {isCustomer
              ? `${currentUser.fullName} · ${translateEnum('tier', activeMember?.tier || currentUser.loyaltyTier)} (${currentUser.loyaltyDiscountPercent || 0}% OFF)`
              : t('customer.guestMode')}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          {isCustomer ? (
            <button onClick={logoutUser} title={t('nav.signOut')} style={{ color: '#fff', background: 'rgba(255,255,255,.16)', borderRadius: 8, padding: '7px 9px', display: 'flex', gap: 4, alignItems: 'center', fontSize: 11 }}><LogOut size={13} />{t('nav.signOut')}</button>
          ) : (
            <button onClick={() => navigate('login')} style={{ color: '#fff', background: 'rgba(255,255,255,.16)', borderRadius: 8, padding: '7px 9px', display: 'flex', gap: 4, alignItems: 'center', fontSize: 11 }}><LogIn size={13} />{t('auth.signIn')}</button>
          )}
          {cartItemCount !== undefined && <button onClick={onOpenCart} style={{ background: '#fff', color: '#0f766e', padding: '7px 10px', borderRadius: 999, fontSize: 11, fontWeight: 800 }}>{t('customer.cartCount', { count: cartItemCount })}</button>}
        </div>
      </div>
      <nav aria-label={t('customer.navAriaLabel')} style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)' }}>
        {TABS.map(({ id, icon: Icon, label }) => (
          <button key={id} onClick={() => onSelectTab(id)} aria-current={activeTab === id ? 'page' : undefined} style={{ minHeight: 42, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, color: activeTab === id ? '#fff' : 'rgba(255,255,255,.68)', borderBottom: activeTab === id ? '2px solid #a3e635' : '2px solid transparent', fontSize: 11, fontWeight: activeTab === id ? 800 : 600 }}>
            <Icon size={13} /><span>{t(label)}</span>
          </button>
        ))}
      </nav>
    </header>
  );
};

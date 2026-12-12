import React, { useState } from 'react';
import { Calendar, LogIn, LogOut, ShoppingBag, UserRound } from 'lucide-react';
import { useMockStore } from '../../store/mockStore';
import { useLanguage } from '../../context/LanguageContext';

export const CustomerProfileView = ({ onNavigateToMenu, onNavigateToReserve }) => {
  const {
    currentUser,
    activeMember,
    logoutUser,
    navigate,
    reservations,
    cancelReservation,
    activeTable,
    customerOrders,
    refreshCustomerData,
  } = useMockStore();
  const { t, formatCurrency, formatDate, translateEnum, translateStatus, translateDishName } = useLanguage();
  const [activeTab, setActiveTab] = useState('bookings');
  const tableOrders = customerOrders.filter((order) => order.dbTableId === activeTable?.dbId);
  const currentBill = tableOrders.reduce((total, order) => total + order.totalAmount, 0);

  if (!currentUser || currentUser.role !== 'CUSTOMER') {
    return (
      <div style={{ minHeight: '100%', display: 'grid', placeItems: 'center', padding: 22, background: '#f8fafc' }}>
        <div style={{ maxWidth: 380, textAlign: 'center', background: '#fff', padding: 24, borderRadius: 16, border: '1px solid #e2e8f0' }}>
          <UserRound size={36} color="#0f766e" style={{ margin: '0 auto 12px' }} />
          <h2 style={{ fontSize: 18, fontWeight: 800, color: '#123b32' }}>{t('customer.memberGuestTitle')}</h2>
          <p style={{ marginTop: 8, color: '#64748b', fontSize: 13 }}>{t('customer.memberGuestDesc')}</p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginTop: 18 }}>
            <button onClick={() => navigate('login')} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#0f766e', color: '#fff', padding: '10px 14px', borderRadius: 8, fontWeight: 700 }}><LogIn size={14} />{t('auth.signIn')}</button>
            <button onClick={() => navigate('signup')} style={{ padding: '10px 14px', borderRadius: 8, color: '#0f766e', border: '1px solid #0f766e', fontWeight: 700 }}>{t('auth.signUp')}</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', backgroundColor: '#f8fafc', padding: '16px', overflowY: 'auto', gap: '16px' }}>
      <section style={{ backgroundColor: '#0f766e', color: '#fff', borderRadius: 16, padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <UserRound size={34} />
            <div>
              <h3 style={{ fontSize: 16, fontWeight: 800 }}>{currentUser.fullName}</h3>
              <div style={{ fontSize: 12, opacity: 0.85 }}>{[currentUser.phone, currentUser.email].filter(Boolean).join(' · ')}</div>
            </div>
          </div>
          <button onClick={logoutUser} style={{ backgroundColor: 'rgba(255,255,255,.18)', color: '#fff', padding: '5px 9px', borderRadius: 6, fontSize: 11, fontWeight: 700, display: 'flex', gap: 4, alignItems: 'center' }}><LogOut size={12} />{t('nav.signOut')}</button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, backgroundColor: 'rgba(0,0,0,.14)', borderRadius: 10, padding: 12 }}>
          <div>
            <div style={{ fontSize: 10, opacity: .8, textTransform: 'uppercase', fontWeight: 700 }}>{t('customer.loyaltyTierLabel')}</div>
            <div style={{ fontSize: 16, fontWeight: 900, color: '#fef08a' }}>{translateEnum('tier', activeMember?.tier || currentUser.loyaltyTier)}</div>
            <div style={{ fontSize: 10, opacity: .9 }}>{t('customer.dineInDiscountLine', { pct: currentUser.loyaltyDiscountPercent || 0 })}</div>
          </div>
          <div>
            <div style={{ fontSize: 10, opacity: .8, textTransform: 'uppercase', fontWeight: 700 }}>{t('customer.rewardPointsLabel')}</div>
            <div style={{ fontSize: 16, fontWeight: 900 }}>{t('customer.ptsUnit', { points: currentUser.loyaltyPoints || 0 })}</div>
            <div style={{ fontSize: 10, opacity: .9 }}>{t('customer.approxPointsValue', { value: formatCurrency((currentUser.loyaltyPoints || 0) * 100) })}</div>
          </div>
        </div>
      </section>

      <section style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <strong style={{ fontSize: 13 }}>{activeTable?.name || t('customer.currentDineInTable')}</strong>
          <span style={{ fontSize: 11, color: '#64748b' }}>{activeTable?.area || t('customer.guestMode')}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#64748b' }}>
          <span>{t('customer.accumulatedBill')}</span><strong style={{ color: '#0f766e' }}>{formatCurrency(currentBill)}</strong>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 5, fontSize: 12, color: '#64748b' }}>
          <span>{t('customer.activeKitchenTickets')}</span><strong>{tableOrders.length}</strong>
        </div>
        <button onClick={onNavigateToMenu} style={{ marginTop: 10, width: '100%', padding: 9, color: '#0f766e', border: '1px solid #0f766e', borderRadius: 8, fontWeight: 700 }}>{t('customer.viewQrMenuBtn')}</button>
      </section>

      <section>
        <div style={{ display: 'flex', borderBottom: '1px solid #cbd5e1', marginBottom: 12 }}>
          <button onClick={() => setActiveTab('bookings')} style={{ padding: '8px 14px', color: activeTab === 'bookings' ? '#0f766e' : '#64748b', borderBottom: activeTab === 'bookings' ? '2px solid #0f766e' : 'none', fontWeight: 800 }}>{t('customer.tabReservations', { count: reservations.length })}</button>
          <button onClick={() => setActiveTab('history')} style={{ padding: '8px 14px', color: activeTab === 'history' ? '#0f766e' : '#64748b', borderBottom: activeTab === 'history' ? '2px solid #0f766e' : 'none', fontWeight: 800 }}>{t('customer.tabOrderActivity', { count: customerOrders.length })}</button>
          <button onClick={() => refreshCustomerData().catch(() => {})} style={{ marginLeft: 'auto', fontSize: 11, color: '#64748b' }}>{t('common.refresh')}</button>
        </div>

        {activeTab === 'bookings' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {!reservations.length && <p style={{ textAlign: 'center', padding: 20, color: '#94a3b8', fontSize: 13 }}>{t('customer.noActiveBookings')}</p>}
            {reservations.map((reservation) => (
              <article key={reservation.id} style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '12px 14px', display: 'grid', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}><Calendar size={14} color="#0f766e" />{formatDate(reservation.date)} · {reservation.time}</strong>
                  <span style={{ fontSize: 10, fontWeight: 800 }}>{translateStatus(reservation.status, 'reservationStatus')}</span>
                </div>
                <div style={{ fontSize: 11, color: '#64748b' }}>{reservation.tableId} · {reservation.partySize} guests · {reservation.code}</div>
                {reservation.specialRequest && <div style={{ fontSize: 11, color: '#64748b' }}>{reservation.specialRequest}</div>}
                {!['CANCELLED', 'COMPLETED'].includes(reservation.status) && <button onClick={() => cancelReservation(reservation.id)} style={{ justifySelf: 'end', color: '#b91c1c', fontSize: 11, fontWeight: 700 }}>{t('customer.cancelReservation')}</button>}
              </article>
            ))}
            <button onClick={onNavigateToReserve} style={{ marginTop: 6, padding: 10, background: '#0f766e', color: '#fff', borderRadius: 8, fontSize: 12, fontWeight: 800 }}>{t('customer.bookAnotherTableBtn')}</button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {!customerOrders.length && <p style={{ textAlign: 'center', padding: 20, color: '#94a3b8', fontSize: 13 }}>{t('customer.noOrdersYet')}</p>}
            {customerOrders.map((order) => (
              <article key={order.id} style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 12, display: 'grid', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 800 }}><span><ShoppingBag size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />{order.orderCode}</span><span>{formatCurrency(order.totalAmount)}</span></div>
                <div style={{ fontSize: 11, color: '#64748b' }}>{formatDate(order.createdAt)} · {order.tableId} · {translateStatus(order.status, 'orderStatus')}</div>
                <div style={{ fontSize: 11, color: '#475569' }}>{order.items.map((item) => `${item.quantity}× ${translateDishName(item.name)} (${translateStatus(item.status, 'orderItemStatus')})`).join(', ')}</div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

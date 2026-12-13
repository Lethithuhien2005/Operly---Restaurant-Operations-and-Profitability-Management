import React, { useMemo, useState } from 'react';
import { CalendarDays, CheckCircle2, Clock, Users } from 'lucide-react';
import { useMockStore } from '../../store/mockStore';
import { useLanguage } from '../../context/LanguageContext';
import { reservationsApi } from '../../api/client';
import { DemoQrCode } from '../cashier/DemoQrCode';

export const CustomerReservationWizard = ({ onReturnToMenu }) => {
  const { currentUser, tables, createReservation, requireAuth, showToast } = useMockStore();
  const { t, formatDate, formatCurrency } = useLanguage();
  const [partySize, setPartySize] = useState(2);
  const [bookingDate, setBookingDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [bookingTime, setBookingTime] = useState('19:00');
  const [tableDbId, setTableDbId] = useState('');
  const [specialRequest, setSpecialRequest] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState(null);
  const [isConfirmingDeposit, setIsConfirmingDeposit] = useState(false);

  const availableTables = useMemo(
    () => tables.filter((table) => table.dbId && table.status === 'Available' && table.capacity >= partySize),
    [tables, partySize],
  );

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!requireAuth('store.actions.bookReservation')) return;
    if (!tableDbId || !currentUser?.id) return;
    setIsSubmitting(true);
    try {
      const result = await createReservation({
        customerId: currentUser.id,
        customerName: currentUser.fullName,
        phone: currentUser.phone,
        partySize,
        date: bookingDate,
        time: bookingTime,
        tableDbId,
        specialRequest,
      });
      if (result) setConfirmedBooking(result);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (confirmedBooking && Number(confirmedBooking.depositAmount) > 0 && confirmedBooking.depositStatus !== 'PAID') {
    return (
      <div style={{ display: 'grid', placeItems: 'center', minHeight: '100%', padding: 24, overflowY: 'auto' }}>
        <div style={{ maxWidth: 440, width: '100%', background: '#fff', borderRadius: 18, padding: 28, textAlign: 'center', border: '1px solid #dbe5df' }}>
          <h2 style={{ fontSize: 20, fontWeight: 800, color: '#123b32' }}>{t('customer.depositPayment')}</h2>
          <p style={{ margin: '8px 0 14px', color: '#64748b', fontSize: 13 }}>Scan the QR code to transfer the deposit for {confirmedBooking.tableId}.</p>
          <DemoQrCode size={160} ariaLabel="Reservation deposit payment QR code" />
          <div style={{ margin: '14px 0', padding: 12, background: '#f0fdfa', borderRadius: 10 }}>
            <div style={{ color: '#64748b', fontSize: 12 }}>Deposit amount</div>
            <strong style={{ color: '#0f766e', fontSize: 22 }}>{formatCurrency(confirmedBooking.depositAmount)}</strong>
            <div style={{ marginTop: 4, color: '#64748b', fontSize: 11 }}>Transfer reference: {confirmedBooking.code}</div>
          </div>
          <p style={{ color: '#64748b', fontSize: 11, marginBottom: 14 }}>The deposit is calculated from party size and table capacity. Confirm after your transfer is complete.</p>
          <button
            disabled={isConfirmingDeposit}
            onClick={async () => {
              setIsConfirmingDeposit(true);
              try {
                const updated = await reservationsApi.confirmDeposit(confirmedBooking.id);
                setConfirmedBooking((previous) => ({ ...previous, depositStatus: updated.depositStatus }));
                showToast('Deposit transfer confirmed.');
              } catch (error) {
                showToast(error?.message || 'Could not confirm the deposit.');
              } finally {
                setIsConfirmingDeposit(false);
              }
            }}
            style={{ minHeight: 46, width: '100%', borderRadius: 9, background: isConfirmingDeposit ? '#94a3b8' : '#0f766e', color: '#fff', fontWeight: 800 }}
          >
            {isConfirmingDeposit ? t('common.loading') : 'I have transferred the deposit'}
          </button>
        </div>
      </div>
    );
  }

  if (confirmedBooking) {
    return (
      <div style={{ display: 'grid', placeItems: 'center', minHeight: '100%', padding: 24 }}>
        <div style={{ maxWidth: 420, width: '100%', background: '#fff', borderRadius: 18, padding: 28, textAlign: 'center', border: '1px solid #dbe5df' }}>
          <CheckCircle2 size={46} color="#0f766e" style={{ margin: '0 auto 14px' }} />
          <h2 style={{ fontSize: 20, fontWeight: 800, color: '#123b32' }}>{t('customer.reservationConfirmed', { name: currentUser?.fullName, count: confirmedBooking.partySize })}</h2>
          <p style={{ marginTop: 10, color: '#475569', fontSize: 14 }}>
            {formatDate(confirmedBooking.date)} · {confirmedBooking.time} · {confirmedBooking.tableId}
          </p>
          <p style={{ marginTop: 8, color: '#64748b', fontSize: 12 }}>{confirmedBooking.code}</p>
          <button onClick={onReturnToMenu} style={{ marginTop: 22, background: '#0f766e', color: '#fff', borderRadius: 9, padding: '11px 18px', fontWeight: 700 }}>
            {t('customer.viewQrMenuBtn')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} style={{ height: '100%', overflowY: 'auto', background: '#f8fafc', padding: 18, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <header>
        <h2 style={{ fontSize: 20, fontWeight: 800, color: '#123b32' }}>{t('customer.reserveTitle')}</h2>
        <p style={{ color: '#64748b', fontSize: 13, marginTop: 5 }}>{currentUser?.fullName} · {currentUser?.phone}</p>
      </header>

      <section style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 16, display: 'grid', gap: 14 }}>
        <label style={{ display: 'grid', gap: 6, fontSize: 12, fontWeight: 700, color: '#334155' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><CalendarDays size={15} />{t('customer.reserveDate')}</span>
          <input required type="date" min={new Date().toISOString().slice(0, 10)} value={bookingDate} onChange={(event) => setBookingDate(event.target.value)} style={{ padding: 10, border: '1px solid #cbd5e1', borderRadius: 8 }} />
        </label>
        <label style={{ display: 'grid', gap: 6, fontSize: 12, fontWeight: 700, color: '#334155' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Clock size={15} />{t('customer.reserveTime')}</span>
          <input required type="time" value={bookingTime} onChange={(event) => setBookingTime(event.target.value)} style={{ padding: 10, border: '1px solid #cbd5e1', borderRadius: 8 }} />
        </label>
        <label style={{ display: 'grid', gap: 6, fontSize: 12, fontWeight: 700, color: '#334155' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Users size={15} />{t('customer.partySize')}</span>
          <input required type="number" min="1" max="20" value={partySize} onChange={(event) => { setPartySize(Number(event.target.value)); setTableDbId(''); }} style={{ padding: 10, border: '1px solid #cbd5e1', borderRadius: 8 }} />
        </label>
        <label style={{ display: 'grid', gap: 6, fontSize: 12, fontWeight: 700, color: '#334155' }}>
          <span>Select a table</span>
          <select required value={tableDbId} onChange={(event) => setTableDbId(event.target.value)} style={{ padding: 10, border: '1px solid #cbd5e1', borderRadius: 8, background: '#fff' }}>
            <option value="">{availableTables.length ? 'Choose a table' : 'No available table has enough seats for this party size.'}</option>
            {availableTables.map((table) => <option key={table.dbId} value={table.dbId}>{table.name} · {table.capacity} seats · {table.area}</option>)}
          </select>
        </label>
        <label style={{ display: 'grid', gap: 6, fontSize: 12, fontWeight: 700, color: '#334155' }}>
          <span>{t('customer.specialRequests')}</span>
          <textarea value={specialRequest} onChange={(event) => setSpecialRequest(event.target.value)} maxLength={500} rows={3} style={{ padding: 10, border: '1px solid #cbd5e1', borderRadius: 8, resize: 'vertical' }} />
        </label>
      </section>

      <button type="submit" disabled={isSubmitting || !tableDbId} style={{ minHeight: 46, borderRadius: 9, background: isSubmitting || !tableDbId ? '#94a3b8' : '#0f766e', color: '#fff', fontWeight: 800, cursor: isSubmitting || !tableDbId ? 'not-allowed' : 'pointer' }}>
        {isSubmitting ? t('common.loading') : t('customer.btnConfirmReservation')}
      </button>
      {!availableTables.length && <p style={{ textAlign: 'center', color: '#b45309', fontSize: 12 }}>No available table has enough seats for this party size.</p>}
    </form>
  );
};

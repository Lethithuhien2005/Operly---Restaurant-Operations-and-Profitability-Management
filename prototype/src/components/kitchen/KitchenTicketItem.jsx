import React, { useState } from 'react';
import { Play, Check, AlertOctagon, Zap, Ban } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

export const KitchenTicketItem = ({
  item,
  ticketId,
  onAdvanceStatus,
  onOpenSpoilage,
  onSetPriority,
  onRejectItem
}) => {
  const {
    t,
    translateDishName,
    translateModifier,
    translateStation,
    translateStatus,
  } = useLanguage();
  const isCooking = item.status === 'Cooking';
  const isPending = item.status === 'Pending';
  const isReady = item.status === 'Ready';
  const isServed = item.status === 'Served';
  const isSpoiled = item.status === 'Spoiled';
  const isRejected = item.status === 'Rejected';
  const [rejectReason, setRejectReason] = useState('Out of ingredients');
  const [isRejecting, setIsRejecting] = useState(false);
  const reasonLabels = {
    'Out of ingredients': t('kitchen.rejectReasonIngredients'),
    'Kitchen overloaded': t('kitchen.rejectReasonOverloaded'),
    'Equipment issue': t('kitchen.rejectReasonEquipment'),
  };

  const isRefire = item.modifier && item.modifier.includes('[RE-FIRE');

  return (
    <div
      style={{
        backgroundColor: '#0f172a',
        padding: '12px',
        borderRadius: '8px',
        borderLeft: `5px solid ${
          isCooking
            ? '#f97316'
            : isReady
            ? '#22c55e'
            : isServed
            ? '#0284c7'
            : isSpoiled || isRejected
            ? '#ef4444'
            : '#64748b'
        }`,
        border: '1px solid #334155',
        borderLeftWidth: '5px',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        transition: 'all 0.15s ease'
      }}
    >
      {/* Dish Name & Status Pill */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
        <div style={{ flex: 1 }}>
          <div
            style={{
              fontSize: '15px',
              fontWeight: 800,
              color: isSpoiled ? '#94a3b8' : '#f8fafc',
              textDecoration: isSpoiled ? 'line-through' : 'none',
              lineHeight: 1.3
            }}
          >
            <span
              style={{
                display: 'inline-block',
                backgroundColor: isCooking ? '#f97316' : '#334155',
                color: '#fff',
                padding: '2px 7px',
                borderRadius: '5px',
                marginRight: '6px',
                fontSize: '13px',
                fontWeight: 900,
                fontFamily: 'var(--font-mono)'
              }}
            >
              {item.quantity}x
            </span>
            {translateDishName(item.name)}
            {item.isPriority && <span style={{ marginLeft: 7, color: '#fbbf24', fontSize: 10, fontWeight: 900 }}>{t('kitchen.priorityBadge')}</span>}
          </div>
          {isRejected && item.rejectionReason && <div style={{ color: '#fca5a5', fontSize: 11, marginTop: 5 }}>Rejected: {item.rejectionReason}</div>}

          {/* Modifier / Special Dietary Instruction Callout */}
          {item.modifier && item.modifier !== 'Default' && (
            <div
              style={{
                marginTop: '6px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                backgroundColor: isRefire ? 'rgba(239, 68, 68, 0.2)' : 'rgba(251, 191, 36, 0.15)',
                border: `1px solid ${isRefire ? '#ef4444' : '#f59e0b'}`,
                borderRadius: '6px',
                padding: '3px 8px',
                fontSize: '12px',
                fontWeight: 700,
                color: isRefire ? '#fca5a5' : '#fbbf24'
              }}
            >
              <span>{isRefire ? '🚨' : '📝'}</span>
              <span>{translateModifier(item.modifier)}</span>
            </div>
          )}

          {/* Station Sub-badge */}
          <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px', fontWeight: 600 }}>
            {translateStation(item.station)}
          </div>
        </div>

        {/* Current State Pill */}
        <span
          style={{
            backgroundColor: isCooking
              ? 'rgba(249, 115, 22, 0.2)'
              : isReady
              ? 'rgba(34, 197, 94, 0.2)'
              : isServed
              ? 'rgba(2, 132, 199, 0.2)'
              : isSpoiled || isRejected
              ? 'rgba(239, 68, 68, 0.2)'
              : 'rgba(100, 116, 139, 0.25)',
            color: isCooking
              ? '#fb923c'
              : isReady
              ? '#4ade80'
              : isServed
              ? '#38bdf8'
              : isSpoiled || isRejected
              ? '#f87171'
              : '#cbd5e1',
            border: `1px solid ${
              isCooking
                ? 'rgba(249, 115, 22, 0.4)'
                : isReady
                ? 'rgba(34, 197, 94, 0.4)'
                : isServed
                ? 'rgba(2, 132, 199, 0.4)'
              : isSpoiled || isRejected
                ? 'rgba(239, 68, 68, 0.4)'
                : 'rgba(100, 116, 139, 0.4)'
            }`,
            padding: '3px 8px',
            borderRadius: '6px',
            fontSize: '11px',
            fontWeight: 800,
            textTransform: 'uppercase',
            letterSpacing: '0.04em',
            whiteSpace: 'nowrap'
          }}
        >
          {translateStatus(isRejected ? 'REJECTED' : item.status, 'orderItemStatus')}
        </span>
      </div>

      {/* State Transition Actions with Ergonomic Touch Heights (>= 44px) */}
      <div style={{ display: 'flex', gap: '8px', marginTop: '4px', flexWrap: 'wrap', alignItems: 'center' }}>
        {(isPending || isCooking) && (
          <>
            <button onClick={() => onSetPriority?.(ticketId, item.id, !item.isPriority)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 40, padding: '7px 10px', borderRadius: 7, background: item.isPriority ? '#854d0e' : '#422006', color: '#fde68a', fontSize: 11, fontWeight: 800 }}>
              <Zap size={14} />{item.isPriority ? t('kitchen.removeRush') : t('kitchen.rushPriority')}
            </button>
            {!isRejecting ? (
              <button onClick={() => setIsRejecting(true)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 40, padding: '7px 10px', borderRadius: 7, background: '#7f1d1d', color: '#fff', fontSize: 11, fontWeight: 800 }}>
                <Ban size={13} />{t('kitchen.rejectItem')}
              </button>
            ) : (
              <div style={{ flex: '1 1 100%', display: 'flex', flexWrap: 'wrap', gap: 7, alignItems: 'center', padding: 8, borderRadius: 8, background: '#1e293b', border: '1px solid #7f1d1d' }}>
                <select value={rejectReason} onChange={(event) => setRejectReason(event.target.value)} aria-label={t('kitchen.rejectReasonLabel')} style={{ minHeight: 40, padding: '6px 8px', borderRadius: 7, fontSize: 11, flex: '1 1 180px' }}>
                  {Object.entries(reasonLabels).map(([reason, label]) => <option key={reason} value={reason}>{label}</option>)}
                </select>
                <button onClick={() => { onRejectItem?.(ticketId, item.id, rejectReason); setIsRejecting(false); }} style={{ minHeight: 40, padding: '7px 10px', borderRadius: 7, background: '#b91c1c', color: '#fff', fontSize: 11, fontWeight: 800 }}>{t('kitchen.confirmReject')}</button>
                <button onClick={() => setIsRejecting(false)} style={{ minHeight: 40, padding: '7px 10px', borderRadius: 7, background: '#334155', color: '#e2e8f0', fontSize: 11, fontWeight: 800 }}>{t('kitchen.cancelReject')}</button>
              </div>
            )}
          </>
        )}
        {isPending && (
          <button
            onClick={() => onAdvanceStatus(ticketId, item.id, 'Cooking')}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              backgroundColor: '#f97316',
              color: '#ffffff',
              minHeight: '44px',
              padding: '8px 14px',
              borderRadius: '8px',
              fontSize: '12px',
              fontWeight: 800,
              cursor: 'pointer',
              boxShadow: '0 2px 4px rgba(249, 115, 22, 0.3)',
              flex: 1
            }}
          >
            <Play size={15} fill="currentColor" />
            <span>{t('kitchen.startCookingBtn')}</span>
          </button>
        )}

        {isCooking && (
          <>
            <button
              onClick={() => onAdvanceStatus(ticketId, item.id, 'Ready')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                backgroundColor: '#16a34a',
                color: '#ffffff',
                minHeight: '44px',
                padding: '8px 14px',
                borderRadius: '8px',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer',
                boxShadow: '0 2px 4px rgba(22, 163, 74, 0.3)',
                flex: '1 1 120px'
              }}
            >
              <Check size={16} strokeWidth={3} />
              <span>{t('kitchen.bumpToReadyBtn')}</span>
            </button>

            <button
              onClick={() => onOpenSpoilage(ticketId, item)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                backgroundColor: '#334155',
                color: '#f8fafc',
                minHeight: '44px',
                padding: '8px 10px',
                borderRadius: '8px',
                fontSize: '11px',
                fontWeight: 700,
                cursor: 'pointer',
                border: '1px solid #475569'
              }}
              title={t('kitchen.spoilageBtnTitle')}
            >
              <AlertOctagon size={14} color="#f87171" />
              <span>{t('kitchen.spoilageBtn')}</span>
            </button>
          </>
        )}

        {isReady && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
            <div style={{ fontSize: '12px', color: '#4ade80', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span>✓</span>
              <span>{t('kitchen.awaitingWaiterPickup')}</span>
            </div>
          </div>
        )}

        {isServed && (
          <div style={{ fontSize: '12px', color: '#38bdf8', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span>✓</span>
            <span>{t('kitchen.deliveredToTable')}</span>
          </div>
        )}

        {isSpoiled && (
          <div style={{ fontSize: '12px', color: '#ef4444', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span>✕</span>
            <span>{t('kitchen.writtenOffSpoilage')}</span>
          </div>
        )}
      </div>
    </div>
  );
};

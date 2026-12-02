import React from 'react';
import { useLanguage } from '../../context/LanguageContext';

export const ManagerEmptyState = ({
  icon = '📋',
  title,
  description,
  actionLabel,
  onAction
}) => {
  const { t } = useLanguage();
  const displayTitle = title || t('managerPortal.emptyDefaultTitle');
  const displayDescription = description || t('managerPortal.emptyDefaultDesc');

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '40px 20px',
        textAlign: 'center',
        backgroundColor: '#f8fafc',
        border: '2px dashed #cbd5e1',
        borderRadius: '12px',
        margin: '12px 0'
      }}
    >
      <div style={{ fontSize: '36px', marginBottom: '10px' }}>{icon}</div>
      <div style={{ fontSize: '15px', fontWeight: 800, color: '#1e293b', marginBottom: '6px' }}>
        {displayTitle}
      </div>
      <div style={{ fontSize: '13px', color: '#64748b', maxWidth: '420px', lineHeight: 1.5 }}>
        {displayDescription}
      </div>
      {actionLabel && onAction && (
        <button
          onClick={onAction}
          style={{
            marginTop: '16px',
            backgroundColor: '#0f766e',
            color: '#ffffff',
            padding: '8px 18px',
            borderRadius: '6px',
            fontSize: '12px',
            fontWeight: 700,
            boxShadow: '0 2px 4px rgba(15, 118, 110, 0.2)'
          }}
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
};

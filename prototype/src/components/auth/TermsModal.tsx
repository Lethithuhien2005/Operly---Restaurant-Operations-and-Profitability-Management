import React from 'react';
import { X, ShieldCheck } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

export interface TermsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAccept?: () => void;
}

export const TermsModal: React.FC<TermsModalProps> = ({
  isOpen,
  onClose,
  onAccept
}) => {
  const { t } = useLanguage();

  if (!isOpen) return null;

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="terms-modal-title">
      <div className="modal-card auth-modal-card auth-terms-card">
        <div className="auth-modal-header">
          <div className="auth-modal-title-wrap">
            <div className="auth-modal-icon-badge">
              <ShieldCheck size={20} />
            </div>
            <div>
              <h2 id="terms-modal-title" className="auth-modal-title">{t('auth.termsAndConditions')}</h2>
              <p className="auth-modal-subtitle">
                {t('auth.termsSubtitle')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="auth-modal-close-btn"
            aria-label={t('auth.closeTermsModal')}
          >
            <X size={18} />
          </button>
        </div>

        <div className="auth-modal-body auth-terms-content">
          <section className="auth-terms-section">
            <h4>{t('auth.termsSec1Title')}</h4>
            <p>{t('auth.termsSec1Body')}</p>
          </section>

          <section className="auth-terms-section">
            <h4>{t('auth.termsSec2Title')}</h4>
            <p>{t('auth.termsSec2Body')}</p>
          </section>

          <section className="auth-terms-section">
            <h4>{t('auth.termsSec3Title')}</h4>
            <p>{t('auth.termsSec3Body')}</p>
          </section>

          <section className="auth-terms-section">
            <h4>{t('auth.termsSec4Title')}</h4>
            <p>{t('auth.termsSec4Body')}</p>
          </section>

          <section className="auth-terms-section">
            <h4>{t('auth.termsSec5Title')}</h4>
            <p>{t('auth.termsSec5Body')}</p>
          </section>
        </div>

        <div className="auth-modal-actions auth-terms-actions">
          <button
            type="button"
            onClick={onClose}
            className="auth-btn-secondary"
          >
            {t('common.close')}
          </button>
          {onAccept && (
            <button
              type="button"
              onClick={() => {
                onAccept();
                onClose();
              }}
              className="auth-btn-primary"
            >
              {t('auth.understandAndAgree')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

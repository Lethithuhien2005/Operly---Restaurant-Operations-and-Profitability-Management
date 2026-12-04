import React, { useState, useEffect } from 'react';
import { X, Mail, CheckCircle2, AlertCircle, ArrowLeft } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

export interface ForgotPasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialEmail?: string;
}

export const ForgotPasswordModal: React.FC<ForgotPasswordModalProps> = ({
  isOpen,
  onClose,
  initialEmail = ''
}) => {
  const { t } = useLanguage();
  const [email, setEmail] = useState(initialEmail);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setEmail(initialEmail);
      setError(null);
      setSubmitted(false);
      setIsSubmitting(false);
    }
  }, [isOpen, initialEmail]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();

    if (!trimmed) {
      setError(t('auth.enterEmailError'));
      return;
    }

    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    if (!emailRegex.test(trimmed)) {
      setError(t('auth.emailInvalid'));
      return;
    }

    setError(null);
    setIsSubmitting(true);

    // Simulate validation verification without fake backend calls
    setTimeout(() => {
      setIsSubmitting(false);
      setSubmitted(true);
    }, 400);
  };

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="forgot-password-title">
      <div className="modal-card auth-modal-card">
        <div className="auth-modal-header">
          <div className="auth-modal-title-wrap">
            <div className="auth-modal-icon-badge">
              <Mail size={20} />
            </div>
            <div>
              <h2 id="forgot-password-title" className="auth-modal-title">{t('auth.resetPasswordTitle')}</h2>
              <p className="auth-modal-subtitle">
                {t('auth.resetPasswordSubtitle')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="auth-modal-close-btn"
            aria-label={t('auth.closeDialog')}
          >
            <X size={18} />
          </button>
        </div>

        <div className="auth-modal-body">
          {submitted ? (
            <div className="auth-modal-success-state">
              <div className="auth-success-badge">
                <CheckCircle2 size={36} color="#0f766e" />
              </div>
              <h3 className="auth-success-title">{t('auth.instructionsDispatched')}</h3>
              <p className="auth-success-desc">
                {t('auth.resetEmailSentDesc', { email })}
              </p>
              <div className="auth-modal-note">
                <span className="auth-note-tag">{t('auth.prototypeNoteTag')}</span>
                <span>{t('auth.resetPrototypeNote')}</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="auth-btn-primary"
                style={{ width: '100%', marginTop: '16px' }}
              >
                {t('auth.backToSignIn')}
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate>
              {error && (
                <div className="auth-alert-banner is-error" role="alert">
                  <AlertCircle size={16} />
                  <span>{error}</span>
                </div>
              )}

              <div className="auth-field-group">
                <label htmlFor="reset-email" className="auth-label">
                  {t('auth.workPersonalEmail')}
                  <span className="auth-required-star">*</span>
                </label>
                <div className={`auth-input-wrapper ${error ? 'has-error' : ''}`}>
                  <span className="auth-input-prefix-icon" aria-hidden="true">
                    <Mail size={16} />
                  </span>
                  <input
                    id="reset-email"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder={t('auth.resetEmailPlaceholder')}
                    className="auth-input-element"
                    autoFocus
                  />
                </div>
              </div>

              <div className="auth-modal-actions">
                <button
                  type="button"
                  onClick={onClose}
                  className="auth-btn-secondary"
                  disabled={isSubmitting}
                >
                  <ArrowLeft size={16} />
                  <span>{t('common.cancel')}</span>
                </button>

                <button
                  type="submit"
                  className="auth-btn-primary"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? t('auth.verifying') : t('auth.sendResetLink')}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

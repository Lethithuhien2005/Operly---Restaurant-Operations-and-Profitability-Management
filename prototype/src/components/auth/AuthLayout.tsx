import React from 'react';
import { ArrowLeft, Sparkles, Shield, Zap } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

export interface AuthLayoutProps {
  children: React.ReactNode;
  title: string;
  subtitle: string;
  badgeText?: string;
  onNavigateHome?: () => void;
}

export const AuthLayout: React.FC<AuthLayoutProps> = ({
  children,
  title,
  subtitle,
  badgeText,
  onNavigateHome
}) => {
  const { t } = useLanguage();
  const resolvedBadge = badgeText ?? t('auth.cloudBadge');

  return (
    <div className="auth-viewport-wrapper">
      {/* Top utility bar to return to Prototype */}
      <div className="auth-top-nav">
        <button
          type="button"
          onClick={onNavigateHome}
          className="auth-back-link"
          title={t('auth.backToPrototypeTitle')}
        >
          <ArrowLeft size={16} />
          <span>{t('auth.backToPrototype')}</span>
        </button>

        <div className="auth-nav-meta">
          <span className="auth-live-indicator" />
          <span>{t('auth.systemOnline')}</span>
        </div>
      </div>

      <div className="auth-container">
        {/* Left Side: Brand Showcase Panel (Desktop & Tablet) */}
        <aside className="auth-branding-panel">
          <div className="auth-brand-content">
            <div className="auth-brand-badge-pill">
              <span className="auth-brand-emoji">🍽️</span>
              <span className="auth-brand-text">OPERLY</span>
              <span className="auth-badge-tag">{resolvedBadge}</span>
            </div>

            <h1 className="auth-hero-headline">
              {t('auth.heroHeadline')}
            </h1>

            <p className="auth-hero-subtext">
              {t('auth.heroSubtext')}
            </p>

            <div className="auth-feature-list">
              <div className="auth-feature-item">
                <div className="auth-feature-icon-box">
                  <Zap size={16} />
                </div>
                <div>
                  <div className="auth-feature-heading">{t('auth.featureSyncTitle')}</div>
                  <div className="auth-feature-desc">{t('auth.featureSyncDesc')}</div>
                </div>
              </div>

              <div className="auth-feature-item">
                <div className="auth-feature-icon-box">
                  <Sparkles size={16} />
                </div>
                <div>
                  <div className="auth-feature-heading">{t('auth.featureAiTitle')}</div>
                  <div className="auth-feature-desc">{t('auth.featureAiDesc')}</div>
                </div>
              </div>

              <div className="auth-feature-item">
                <div className="auth-feature-icon-box">
                  <Shield size={16} />
                </div>
                <div>
                  <div className="auth-feature-heading">{t('auth.featureRbacTitle')}</div>
                  <div className="auth-feature-desc">{t('auth.featureRbacDesc')}</div>
                </div>
              </div>
            </div>

            <div className="auth-brand-footer">
              <div className="auth-metric-pill">
                <strong>{t('auth.metricRoles')}</strong>
                <span>{t('auth.metricRolesSub')}</span>
              </div>
              <div className="auth-metric-pill">
                <strong>{t('auth.metricPaper')}</strong>
                <span>{t('auth.metricPaperSub')}</span>
              </div>
            </div>
          </div>
        </aside>

        {/* Right Side: Form Content Card */}
        <div className="auth-card-panel">
          <div className="auth-mobile-brand-header">
            <div className="auth-brand-tag-mini">
              <span style={{ fontSize: '18px' }}>🍽️</span>
              <span style={{ fontWeight: 800, fontSize: '15px', color: '#0f172a' }}>OPERLY</span>
              <span className="proto-badge" style={{ fontSize: '9px' }}>v1.0</span>
            </div>
          </div>

          <div className="auth-card-header">
            <h2 className="auth-page-title">{title}</h2>
            <p className="auth-page-subtitle">{subtitle}</p>
          </div>

          <div className="auth-form-wrapper">
            {children}
          </div>

          <div className="auth-security-footnote">
            <Shield size={13} style={{ color: '#0f766e' }} />
            <span>{t('auth.securityFootnote')}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

import React from 'react';
import {
  Store,
  ChefHat,
  ClipboardList,
  CreditCard,
  BarChart3,
  ShieldCheck,
  Languages,
  UserCircle,
  LogOut,
  LogIn,
  UserPlus,
  RotateCcw,
} from 'lucide-react';
import { useMockStore } from '../store/mockStore';
import { useLanguage } from '../context/LanguageContext';

const ROLE_ITEMS = [
  {
    key: 'customer',
    label: 'nav.customerQR',
    screenId: 'SCR-CUST-03',
    Icon: Store,
  },
  {
    key: 'kitchen',
    label: 'nav.kitchenKDS',
    screenId: 'SCR-KDS-01',
    Icon: ChefHat,
  },
  {
    key: 'waiter',
    label: 'nav.waiterFloor',
    screenId: 'SCR-WAIT-01',
    Icon: ClipboardList,
  },
  {
    key: 'cashier',
    label: 'nav.cashierPOS',
    screenId: 'SCR-POS-01',
    Icon: CreditCard,
  },
  {
    key: 'manager',
    label: 'nav.managerPortal',
    screenId: 'SCR-MGR-01',
    Icon: BarChart3,
  },
  {
    key: 'admin',
    label: 'nav.adminConsole',
    screenId: 'SCR-ADM-01',
    Icon: ShieldCheck,
  },
];

export const RoleSwitcherBar = () => {
  const {
    activeRole,
    setActiveRole,
    customerScreen,
    readyDishesList,
    tables,
    serviceCalls,
    resetAllPrototypeData,
    currentRoute,
    navigate,
    currentUser,
    logoutUser,
  } = useMockStore();

  const { language, toggleLanguage, t, translateRole } = useLanguage();

  const waiterNotificationCount =
    (readyDishesList?.length || 0) + (serviceCalls?.length || 0);

  const hasBillRequested =
    Array.isArray(tables) && tables.some((table) => table.billRequested);

  const handleRoleChange = (role) => {
    setActiveRole(role);

    if (currentRoute !== 'prototype') {
      navigate('prototype');
    }
  };

  const customerScreenId =
    customerScreen === 'menu'
      ? 'SCR-CUST-03'
      : customerScreen === 'progress'
        ? 'SCR-CUST-04'
        : customerScreen === 'reserve'
          ? 'SCR-CUST-01'
          : t('nav.loyaltyScreen');

  const userRole =
    typeof currentUser?.role === 'string'
      ? currentUser.role
      : currentUser?.role?.name || activeRole;

  return (
    <header className="proto-eval-harness">
      <div
        className="proto-brand-tag"
        onClick={() => navigate('prototype')}
        style={{ cursor: 'pointer' }}
        title={t('nav.brandTitle')}
      >
        <Store size={18} />
        <span>OPERLY</span>
        <span className="proto-badge">
          4.3 {t('nav.brandSubtitle')}
        </span>
      </div>

      <nav
        className="proto-role-tabs"
        aria-label={t('nav.roleSwitcherLabel')}
      >
        {ROLE_ITEMS.map(({ key, label, screenId, Icon }) => {
          const isActive =
            currentRoute === 'prototype' && activeRole === key;

          const displayScreenId =
            key === 'customer' ? customerScreenId : screenId;

          return (
            <button
              key={key}
              type="button"
              className={`proto-role-btn ${isActive ? 'active' : ''}`}
              onClick={() => handleRoleChange(key)}
              aria-pressed={isActive}
            >
              <Icon size={14} />
              <span>{t(label)}</span>

              {key === 'waiter' && waiterNotificationCount > 0 && (
                <span
                  style={{
                    backgroundColor: '#ef4444',
                    color: '#fff',
                    borderRadius: '9999px',
                    padding: '1px 6px',
                    fontSize: '10px',
                    fontWeight: 700,
                  }}
                  title={t('nav.waiterAlertTitle', {
                    readyCount: readyDishesList?.length || 0,
                    callCount: serviceCalls?.length || 0,
                  })}
                >
                  {waiterNotificationCount}
                </span>
              )}

              {key === 'cashier' && hasBillRequested && (
                <span
                  style={{
                    backgroundColor: '#f59e0b',
                    color: '#fff',
                    borderRadius: '9999px',
                    padding: '1px 6px',
                    fontSize: '10px',
                    fontWeight: 700,
                  }}
                  title={t('nav.billRequestedTitle')}
                >
                  {t('nav.billRequested')}
                </span>
              )}

              <span style={{ fontSize: '10px', opacity: 0.75 }}>
                ({displayScreenId})
              </span>
            </button>
          );
        })}

        <div
          style={{
            width: '1px',
            height: '20px',
            backgroundColor: '#334155',
            margin: '0 4px',
            alignSelf: 'center',
          }}
        />

        <button
          type="button"
          className="proto-role-btn"
          onClick={toggleLanguage}
          title={t(language === 'en' ? 'nav.switchToVi' : 'nav.switchToEn')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '5px',
            backgroundColor: '#1e293b',
            border: '1px solid #38bdf8',
            color: '#38bdf8',
            fontWeight: 800,
            fontSize: '11px',
            padding: '3px 8px',
            borderRadius: '6px',
            cursor: 'pointer',
          }}
        >
          <Languages size={14} />
          <span>{language === 'en' ? 'EN' : 'VI'}</span>
        </button>

        <div
          style={{
            width: '1px',
            height: '20px',
            backgroundColor: '#334155',
            margin: '0 4px',
            alignSelf: 'center',
          }}
        />

        {currentUser ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              marginLeft: '4px',
            }}
          >
            <span
              style={{
                fontSize: '11px',
                fontWeight: 600,
                color: '#38bdf8',
                backgroundColor: 'rgba(56, 189, 248, 0.1)',
                border: '1px solid rgba(56, 189, 248, 0.3)',
                borderRadius: '6px',
                padding: '4px 8px',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
              }}
              title={`${t('nav.signedInAs')} ${currentUser.fullName} (${currentUser.email || ''})`}
            >
              <UserCircle size={14} />
              <span>
                {currentUser.fullName?.split(' ')[0] || t('nav.defaultUser')}
              </span>
              <span
                style={{
                  fontSize: '9px',
                  opacity: 0.8,
                  textTransform: 'uppercase',
                }}
              >
                [{translateRole(userRole)}]
              </span>
            </span>

            <button
              type="button"
              className="proto-role-btn"
              onClick={logoutUser}
              title={t('nav.signOutTitle')}
              style={{ color: '#f87171' }}
            >
              <LogOut size={14} />
              <span>{t('nav.signOut')}</span>
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              className={`proto-role-btn ${currentRoute === 'login' ? 'active' : ''}`}
              onClick={() => navigate('login')}
              title={t('nav.loginTitle')}
            >
              <LogIn size={14} />
              <span>{t('nav.login')}</span>
              <span style={{ fontSize: '10px', opacity: 0.75 }}>
                (SCR-AUTH-01)
              </span>
            </button>

            <button
              type="button"
              className={`proto-role-btn ${currentRoute === 'signup' ? 'active' : ''}`}
              onClick={() => navigate('signup')}
              title={t('nav.signUpTitle')}
            >
              <UserPlus size={14} />
              <span>{t('auth.signUp')}</span>
              <span style={{ fontSize: '10px', opacity: 0.75 }}>
                (SCR-AUTH-02)
              </span>
            </button>
          </>
        )}
      </nav>

      <div className="proto-state-badges">
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span
            style={{
              height: '8px',
              width: '8px',
              borderRadius: '50%',
              backgroundColor: '#22c55e',
            }}
          />
          <span style={{ fontFamily: 'var(--font-mono)' }}>
            {t('nav.socketLabel')}
          </span>
        </div>

        <button
          type="button"
          className="proto-reset-btn"
          onClick={resetAllPrototypeData}
          title={t('nav.resetDataTitle')}
        >
          <RotateCcw size={13} />
          {' '}{t('nav.resetData')}
        </button>
      </div>
    </header>
  );
};

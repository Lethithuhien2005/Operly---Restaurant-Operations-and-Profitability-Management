import React from 'react';
import { useMockStore } from './store/mockStore';
import { RoleSwitcherBar } from './components/RoleSwitcherBar';
import { CustomerQRMenuScreen } from './screens/CustomerQRMenuScreen';
import { CustomerProgressScreen } from './screens/CustomerProgressScreen';
import { CustomerReservationScreen } from './screens/CustomerReservationScreen';
import { CustomerProfileScreen } from './screens/CustomerProfileScreen';
import { KitchenKDSScreen } from './screens/KitchenKDSScreen';
import { WaiterFloorScreen } from './screens/WaiterFloorScreen';
import { CashierPOSScreen } from './screens/CashierPOSScreen';
import { ManagerPortalScreen } from './screens/ManagerPortalScreen';
import { AdminConsoleScreen } from './screens/AdminConsoleScreen';
import { LoginScreen } from './screens/LoginScreen';
import { SignUpScreen } from './screens/SignUpScreen';

export const MainApp = () => {
  const { currentRoute, activeRole, currentUser, isAuthLoading, customerScreen, toastMessage } = useMockStore();
  const rawRole = currentUser?.frontendRole || (typeof currentUser?.role === 'string'
    ? currentUser.role
    : currentUser?.role?.name);
  const accountRole = String(rawRole || 'customer').toLowerCase();
  const normalizedAccountRole = accountRole === 'chef' ? 'kitchen' : accountRole;
  const effectiveRole = currentUser
    ? normalizedAccountRole === 'admin' ? activeRole : normalizedAccountRole
    : 'customer';

  return (
    <div className="proto-app-container">
      {/* Top Prototype Evaluation Switcher across all 6 roles */}
      <RoleSwitcherBar />

      {/* Main Viewport Container */}
      <main className="proto-viewport-wrapper">
        {isAuthLoading ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', minHeight: '60vh', color: '#5a6b52', fontWeight: 700, fontSize: 14 }}>
            Operly...
          </div>
        ) : (
          <>
        {currentRoute === 'login' && <LoginScreen />}
        {currentRoute === 'signup' && <SignUpScreen />}
        {currentRoute === 'prototype' && (
          <>
            {effectiveRole === 'customer' && (
              customerScreen === 'menu' ? (
                <CustomerQRMenuScreen />
              ) : customerScreen === 'progress' ? (
                <CustomerProgressScreen />
              ) : customerScreen === 'reserve' ? (
                <CustomerReservationScreen />
              ) : (
                <CustomerProfileScreen />
              )
            )}

            {effectiveRole === 'kitchen' && <KitchenKDSScreen />}

            {effectiveRole === 'waiter' && <WaiterFloorScreen />}

            {effectiveRole === 'cashier' && <CashierPOSScreen />}

            {effectiveRole === 'manager' && <ManagerPortalScreen />}

            {effectiveRole === 'admin' && <AdminConsoleScreen />}
          </>
        )}
          </>
        )}
      </main>

      {/* Floating System Event / Toast Banner */}
      {toastMessage && (
        <aside
          aria-live="polite"
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            backgroundColor: '#0f172a',
            color: '#f8fafc',
            border: '1px solid #38bdf8',
            padding: '12px 18px',
            borderRadius: '10px',
            boxShadow: '0 20px 25px -5px rgba(0,0,0,0.5)',
            fontSize: '13px',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            zIndex: 9999,
            animation: 'modalPop 0.2s ease-out'
          }}
        >
          <span style={{ fontSize: '16px' }}>⚡</span>
          <span>{toastMessage}</span>
        </aside>
      )}
    </div>
  );
};

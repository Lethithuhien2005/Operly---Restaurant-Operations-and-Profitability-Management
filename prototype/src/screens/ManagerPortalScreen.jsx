import React from 'react';
import { useMockStore } from '../store/mockStore';
import { useLanguage } from '../context/LanguageContext';
import {
  ManagerDashboardView,
  ManagerMenuPricingView,
  ManagerInventoryView,
  ManagerStaffShiftsView,
  ManagerPromotionsView,
  ManagerReservationsView,
  ManagerOrdersView,
} from '../components/manager/ManagerOperationsViews';
import { ManagerAIIntelligenceViews } from '../components/manager/ManagerAIIntelligenceViews';
import { ManagerApprovalsQueue } from '../components/manager/ManagerApprovalsQueue';
import { ManagerDetailDrawer } from '../components/manager/ManagerDetailDrawer';

export const ManagerPortalScreen = () => {
  const { currentUser, managerTab = 'dashboard', setManagerTab } = useMockStore();
  const { t } = useLanguage();

  const OPS_TABS = [
    { id: 'dashboard', label: t('managerPortal.navDashboard'), icon: '📊' },
    { id: 'menu', label: t('managerPortal.navMenu'), icon: '🍽️' },
    { id: 'inventory', label: t('managerPortal.navInventory'), icon: '📦' },
    { id: 'staff', label: t('managerPortal.navStaff'), icon: '👥' },
    { id: 'promotions', label: t('managerPortal.navPromotions'), icon: '🏷️' },
    { id: 'reservations', label: t('managerPortal.navReservations'), icon: '📅' },
    { id: 'approvals', label: 'Approval Queue', icon: 'AP' },
    { id: 'orders', label: t('managerPortal.navOrders'), icon: '🧾' },
  ];

  const AI_TABS = [
    { id: 'fi-dashboard', label: t('managerPortal.navFiHub'), icon: '🧠' },
    { id: 'fi-revenue-analytics', label: t('managerPortal.navFiRevAnalytics'), icon: '📈' },
    { id: 'fi-revenue-forecasting', label: t('managerPortal.navFiRevForecast'), icon: '🔮' },
    { id: 'fi-menu-demand', label: t('managerPortal.navFiMenuDemand'), icon: '🍲' },
    { id: 'fi-menu-profitability', label: t('managerPortal.navFiProfitability'), icon: '💰' },
    { id: 'fi-inventory-opt', label: t('managerPortal.navFiInventoryOpt'), icon: '🥕' },
    { id: 'fi-anomalies', label: t('managerPortal.navFiAnomalies'), icon: '⚠️' },
    { id: 'fi-recommendations', label: t('managerPortal.navFiRecommendations'), icon: '💡' },
  ];

  const isAITab = managerTab.startsWith('fi-');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: 'calc(100vh - 54px)', backgroundColor: '#f8f4e8' }}>
      {/* Manager Header */}
      <header
        style={{
          backgroundColor: '#263d1c',
          color: '#f8f4e8',
          padding: '12px 24px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          borderBottom: '2px solid #ead196',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: 18, fontWeight: 900, color: '#ead196' }}>
            {t('managerPortal.title')}
          </span>
          <span style={{ fontSize: 12, opacity: 0.9 }}>
            {t('managerPortal.headerSub')}
          </span>
        </div>
        <div style={{ fontSize: 12, color: '#ead196', fontWeight: 700 }}>
          {t('managerPortal.managerPrefix', {
            name: currentUser?.fullName || t('managerPortal.defaultManagerName'),
          })}
        </div>
      </header>

      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        {/* Sidebar */}
        <aside
          style={{
            width: 250,
            backgroundColor: '#263d1c',
            color: '#f8f4e8',
            padding: '16px 10px',
            display: 'flex',
            flexDirection: 'column',
            gap: 18,
            flexShrink: 0,
            borderRight: '1px solid rgba(234,209,150,0.25)',
          }}
        >
          <div>
            <div style={{ fontSize: 10, fontWeight: 800, color: '#ead196', padding: '0 8px 6px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              {t('managerPortal.sectionOps')}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              {OPS_TABS.map((tab) => {
                const active = managerTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setManagerTab(tab.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '8px 10px',
                      borderRadius: 8,
                      fontSize: 12,
                      fontWeight: active ? 800 : 600,
                      backgroundColor: active ? '#ead196' : 'transparent',
                      color: active ? '#263d1c' : '#f8f4e8',
                      textAlign: 'left',
                    }}
                  >
                    <span>{tab.icon}</span>
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div style={{ fontSize: 10, fontWeight: 800, color: '#ead196', padding: '0 8px 6px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              {t('managerPortal.sectionAi')}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              {AI_TABS.map((tab) => {
                const active = managerTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setManagerTab(tab.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '8px 10px',
                      borderRadius: 8,
                      fontSize: 12,
                      fontWeight: active ? 800 : 600,
                      backgroundColor: active ? '#ead196' : 'transparent',
                      color: active ? '#263d1c' : '#f8f4e8',
                      textAlign: 'left',
                    }}
                  >
                    <span>{tab.icon}</span>
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <main style={{ flex: 1, padding: 20, overflowY: 'auto' }}>
          {managerTab === 'dashboard' && <ManagerDashboardView onNavigateTab={setManagerTab} />}
          {managerTab === 'menu' && <ManagerMenuPricingView />}
          {managerTab === 'inventory' && <ManagerInventoryView />}
          {managerTab === 'staff' && <ManagerStaffShiftsView />}
          {managerTab === 'promotions' && <ManagerPromotionsView />}
          {managerTab === 'reservations' && <ManagerReservationsView />}
          {managerTab === 'orders' && <ManagerOrdersView />}
          {managerTab === 'approvals' && <>
            <ManagerApprovalsQueue />
            <ManagerDetailDrawer />
          </>}
          {isAITab && <ManagerAIIntelligenceViews activeTab={managerTab} onNavigateTab={setManagerTab} />}
        </main>
      </div>
    </div>
  );
};

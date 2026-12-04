import React, { useState, useEffect, useCallback } from 'react';
import { adminApi } from '../api/client';
import { useMockStore } from '../store/mockStore';
import { useLanguage } from '../context/LanguageContext';

import { FinancialIntelligenceDashboard } from '../components/admin/financial/FinancialIntelligenceDashboard';
import { RevenueAnalyticsView } from '../components/admin/financial/RevenueAnalyticsView';
import { RevenueForecastingView } from '../components/admin/financial/RevenueForecastingView';
import { MenuDemandForecastingView } from '../components/admin/financial/MenuDemandForecastingView';
import { MenuProfitabilityView } from '../components/admin/financial/MenuProfitabilityView';
import { IngredientDemandForecastingView } from '../components/admin/financial/IngredientDemandForecastingView';
import { InventoryOptimizationView } from '../components/admin/financial/InventoryOptimizationView';
import { LossAnomalyDetectionView } from '../components/admin/financial/LossAnomalyDetectionView';
import { RecommendationEngineView } from '../components/admin/financial/RecommendationEngineView';

const THEME = {
  green: '#263d1c',
  cream: '#f8f4e8',
  gold: '#ead196',
  card: '#ffffff',
  border: '#dfd6be',
  muted: '#5a6b52',
};

const ROLES = ['ADMIN', 'MANAGER', 'CASHIER', 'CHEF', 'WAITER', 'CUSTOMER'];

export const AdminConsoleScreen = () => {
  const { currentUser, adminTab = 'fi-dashboard', setAdminTab, showToast } = useMockStore();
  const {
    t,
    formatDateTime,
    formatNumber,
    translateRole,
    translatePermission,
    translateAuditAction,
    translateBackendText,
    translateApiError,
  } = useLanguage();

  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [selectedRoleId, setSelectedRoleId] = useState('');
  const [rolePermIds, setRolePermIds] = useState([]);
  const [config, setConfig] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditSearch, setAuditSearch] = useState('');
  const [auditAction, setAuditAction] = useState('All');

  const [newUser, setNewUser] = useState({
    fullName: '',
    phone: '',
    email: '',
    password: '',
    roleName: 'WAITER',
  });

  const loadUsers = useCallback(async () => {
    try {
      const data = await adminApi.getUsers();
      setUsers(Array.isArray(data) ? data : []);
    } catch (err) {
      showToast(t('adminConsole.failedLoadUsers', { error: translateApiError(err) }));
    }
  }, [showToast, t, translateApiError]);

  const loadRbac = useCallback(async () => {
    try {
      const [rList, pList] = await Promise.all([adminApi.getRoles(), adminApi.getPermissions()]);
      setRoles(rList || []);
      setPermissions(pList || []);
      if (rList?.length > 0 && !selectedRoleId) {
        setSelectedRoleId(rList[0].id);
        setRolePermIds((rList[0].permissions || []).map((p) => p.id));
      }
    } catch (err) {
      showToast(t('adminConsole.failedLoadRbac', { error: translateApiError(err) }));
    }
  }, [showToast, selectedRoleId, t, translateApiError]);

  const loadConfig = useCallback(async () => {
    try {
      const cfg = await adminApi.getConfig();
      setConfig(cfg);
    } catch (err) {
      showToast(t('adminConsole.failedLoadConfig', { error: translateApiError(err) }));
    }
  }, [showToast, t, translateApiError]);

  const loadAudits = useCallback(async () => {
    try {
      const logs = await adminApi.getAuditLogs({
        action: auditAction !== 'All' ? auditAction : undefined,
        search: auditSearch || undefined,
      });
      setAuditLogs(Array.isArray(logs) ? logs : []);
    } catch (err) {
      showToast(t('adminConsole.failedLoadAudits', { error: translateApiError(err) }));
    }
  }, [auditAction, auditSearch, showToast, t, translateApiError]);

  useEffect(() => {
    if (adminTab === 'users') loadUsers();
    else if (adminTab === 'rbac') loadRbac();
    else if (adminTab === 'config') loadConfig();
    else if (adminTab === 'audit') loadAudits();
  }, [adminTab, loadUsers, loadRbac, loadConfig, loadAudits]);

  const handleCreateUser = async (e) => {
    e.preventDefault();
    try {
      await adminApi.createUser(newUser);
      showToast(
        t('adminConsole.userCreatedToast', {
          name: newUser.fullName,
          role: translateRole(newUser.roleName),
        })
      );
      setNewUser({ fullName: '', phone: '', email: '', password: '', roleName: 'WAITER' });
      loadUsers();
    } catch (err) {
      showToast(t('adminConsole.createUserFailedToast', { error: translateApiError(err) }));
    }
  };

  const handleToggleUser = async (u) => {
    try {
      await adminApi.toggleUserStatus(u.id, !u.isActive);
      showToast(
        t('adminConsole.userStatusToast', {
          name: u.fullName,
          status: !u.isActive ? t('common.active') : t('common.suspended'),
        })
      );
      loadUsers();
    } catch (err) {
      showToast(t('adminConsole.statusUpdateFailedToast', { error: translateApiError(err) }));
    }
  };

  const handleChangeRole = async (userId, roleName) => {
    try {
      await adminApi.updateUser(userId, { roleName });
      showToast(t('adminConsole.roleUpdatedToast', { role: translateRole(roleName) }));
      loadUsers();
    } catch (err) {
      showToast(t('adminConsole.roleUpdateFailedToast', { error: translateApiError(err) }));
    }
  };

  const handleSelectRole = (role) => {
    setSelectedRoleId(role.id);
    setRolePermIds((role.permissions || []).map((p) => p.id));
  };

  const handleTogglePerm = (permId) => {
    setRolePermIds((prev) =>
      prev.includes(permId) ? prev.filter((id) => id !== permId) : [...prev, permId]
    );
  };

  const handleSaveRolePerms = async () => {
    if (!selectedRoleId) return;
    try {
      await adminApi.updateRolePermissions(selectedRoleId, rolePermIds);
      showToast({ key: 'adminConsole.permsSavedToast' });
      loadRbac();
    } catch (err) {
      showToast(t('adminConsole.permsSaveFailedToast', { error: translateApiError(err) }));
    }
  };

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    try {
      const updated = await adminApi.updateConfig(config);
      setConfig(updated);
      showToast({ key: 'adminConsole.configSavedToast' });
    } catch (err) {
      showToast(t('adminConsole.configSaveFailedToast', { error: translateApiError(err) }));
    }
  };

  const navItemsFinancial = [
    { id: 'fi-dashboard', label: t('adminConsole.fiDashboard'), icon: 'FI' },
    { id: 'fi-revenue-analytics', label: t('adminConsole.fiRevenueAnalytics'), icon: 'RA' },
    { id: 'fi-revenue-forecasting', label: t('adminConsole.fiRevenueForecasting'), icon: 'RF' },
    { id: 'fi-menu-demand', label: t('adminConsole.fiMenuDemand'), icon: 'MD' },
    { id: 'fi-menu-profitability', label: t('adminConsole.fiMenuProfitability'), icon: 'MP' },
    { id: 'fi-ingredient-demand', label: t('adminConsole.fiIngredientDemand'), icon: 'ID' },
    { id: 'fi-inventory-opt', label: t('adminConsole.fiInventoryOpt'), icon: 'IO' },
    { id: 'fi-anomalies', label: t('adminConsole.fiAnomalies'), icon: 'AL' },
    { id: 'fi-recommendations', label: t('adminConsole.fiRecommendations'), icon: 'RE' },
  ];

  const navItemsAdministration = [
    { id: 'users', label: t('adminConsole.navUsers'), icon: 'US' },
    { id: 'config', label: t('adminConsole.navConfig'), icon: 'SC' },
  ];

  const navItemsGovernance = [
    { id: 'rbac', label: t('adminConsole.rbacNav'), icon: 'RB' },
    { id: 'audit', label: t('adminConsole.auditNav'), icon: 'AU' },
  ];

  const navGroups = [
    { id: 'financial', label: t('adminConsole.sectionFinancial'), items: navItemsFinancial },
    { id: 'administration', label: t('adminConsole.sectionAdmin'), items: navItemsAdministration },
    { id: 'governance', label: t('adminConsole.sectionGovernance'), items: navItemsGovernance },
  ];

  const validTab = navGroups.some((group) =>
    group.items.some((item) => item.id === adminTab)
  ) ? adminTab : 'fi-dashboard';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: 'calc(100vh - 54px)', backgroundColor: THEME.cream }}>
      <header
        style={{
          backgroundColor: THEME.green,
          color: THEME.cream,
          padding: '12px 24px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          borderBottom: `2px solid ${THEME.gold}`,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: 18, fontWeight: 900, color: THEME.gold }}>
            {t('adminConsole.systemHeaderTitle')}
          </span>
          <span style={{ fontSize: 12, opacity: 0.9 }}>
            {t('adminConsole.systemHeaderSub')}
          </span>
        </div>
        <div style={{ fontSize: 12, color: THEME.gold, fontWeight: 700 }}>
          {t('adminConsole.adminPrefix', {
            name: currentUser?.fullName || t('adminConsole.defaultAdminName'),
          })}
        </div>
      </header>

      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        <aside
          style={{
            width: 240,
            backgroundColor: THEME.green,
            color: THEME.cream,
            padding: '16px 10px',
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            flexShrink: 0,
            borderRight: '1px solid rgba(234,209,150,0.25)',
          }}
        >
          {navGroups.map((group) => (
            <div key={group.id} style={{ marginBottom: 14 }}>
              <div
                style={{
                  fontSize: 10,
                  fontWeight: 800,
                  color: THEME.gold,
                  padding: '0 8px 6px',
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                }}
              >
                {group.label}
              </div>

              {group.items.map((item) => {
                const active = validTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setAdminTab(item.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: 8,
                      fontSize: 12,
                      fontWeight: active ? 800 : 600,
                      backgroundColor: active ? THEME.gold : 'transparent',
                      color: active ? THEME.green : THEME.cream,
                      textAlign: 'left',
                    }}
                  >
                    <span style={{ minWidth: 22, fontSize: 10, fontWeight: 800 }}>
                      {item.icon}
                    </span>
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </aside>

        <main style={{ flex: 1, padding: 20, overflowY: 'auto' }}>
          {/* Financial Intelligence Views */}
          {validTab === 'fi-dashboard' && (
            <FinancialIntelligenceDashboard onNavigate={(tab) => setAdminTab(tab)} />
          )}

          {validTab === 'fi-revenue-analytics' && <RevenueAnalyticsView />}
          {validTab === 'fi-revenue-forecasting' && <RevenueForecastingView />}
          {validTab === 'fi-menu-demand' && <MenuDemandForecastingView />}
          {validTab === 'fi-menu-profitability' && <MenuProfitabilityView />}
          {validTab === 'fi-ingredient-demand' && <IngredientDemandForecastingView />}
          {validTab === 'fi-inventory-opt' && <InventoryOptimizationView />}
          {validTab === 'fi-anomalies' && <LossAnomalyDetectionView />}
          {validTab === 'fi-recommendations' && <RecommendationEngineView />}

          {/* 1. User Accounts */}
          {validTab === 'users' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <form
                onSubmit={handleCreateUser}
                style={{
                  backgroundColor: THEME.card,
                  border: `1px solid ${THEME.border}`,
                  borderRadius: 12,
                  padding: 16,
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                  gap: 10,
                  alignItems: 'end',
                }}
              >
                <input required placeholder={t('adminConsole.fullNamePlaceholder')} value={newUser.fullName} onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })} style={{ padding: 8, borderRadius: 6, border: `1px solid ${THEME.border}` }} />
                <input required placeholder={t('adminConsole.phonePlaceholder')} value={newUser.phone} onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })} style={{ padding: 8, borderRadius: 6, border: `1px solid ${THEME.border}` }} />
                <input type="email" placeholder={t('adminConsole.emailPlaceholder')} value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} style={{ padding: 8, borderRadius: 6, border: `1px solid ${THEME.border}` }} />
                <input required type="password" placeholder={t('adminConsole.passwordPlaceholder')} value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} style={{ padding: 8, borderRadius: 6, border: `1px solid ${THEME.border}` }} />
                <select value={newUser.roleName} onChange={(e) => setNewUser({ ...newUser, roleName: e.target.value })} style={{ padding: 8, borderRadius: 6, border: `1px solid ${THEME.border}` }}>
                  {ROLES.map((r) => (
                    <option key={r} value={r}>{translateRole(r)}</option>
                  ))}
                </select>
                <button type="submit" style={{ backgroundColor: THEME.green, color: THEME.cream, padding: '9px 14px', borderRadius: 8, fontWeight: 800, fontSize: 13 }}>
                  {t('adminConsole.createAccountBtn')}
                </button>
              </form>

              <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 16, overflowX: 'auto' }}>
                <h3 style={{ fontSize: 15, fontWeight: 800, color: THEME.green, marginBottom: 12 }}>
                  {t('adminConsole.systemUsersTitle', { count: formatNumber(users.length) })}
                </h3>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ borderBottom: `2px solid ${THEME.border}`, textAlign: 'left', color: THEME.muted }}>
                      <th style={{ padding: 8 }}>{t('adminConsole.colFullName')}</th>
                      <th style={{ padding: 8 }}>{t('adminConsole.colEmail')}</th>
                      <th style={{ padding: 8 }}>{t('adminConsole.colPhone')}</th>
                      <th style={{ padding: 8 }}>{t('adminConsole.colRole')}</th>
                      <th style={{ padding: 8 }}>{t('common.status')}</th>
                      <th style={{ padding: 8 }}>{t('adminConsole.colAction')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u.id} style={{ borderBottom: `1px solid ${THEME.cream}` }}>
                        <td style={{ padding: 8, fontWeight: 700, color: THEME.green }}>{u.fullName}</td>
                        <td style={{ padding: 8 }}>{u.email || '—'}</td>
                        <td style={{ padding: 8 }}>{u.phone}</td>
                        <td style={{ padding: 8 }}>
                          <select
                            value={u.role}
                            onChange={(e) => handleChangeRole(u.id, e.target.value)}
                            style={{ padding: '4px 8px', borderRadius: 6, border: `1px solid ${THEME.border}`, fontWeight: 700, color: THEME.green }}
                          >
                            {ROLES.map((r) => (
                              <option key={r} value={r}>{translateRole(r)}</option>
                            ))}
                          </select>
                        </td>
                        <td style={{ padding: 8 }}>
                          <span style={{ padding: '2px 8px', borderRadius: 9999, fontSize: 11, fontWeight: 700, backgroundColor: u.isActive ? '#dcfce7' : '#fee2e2', color: u.isActive ? '#166534' : '#991b1b' }}>
                            {u.isActive ? t('common.active') : t('common.suspended')}
                          </span>
                        </td>
                        <td style={{ padding: 8 }}>
                          <button
                            onClick={() => handleToggleUser(u)}
                            style={{
                              backgroundColor: u.isActive ? '#fee2e2' : THEME.green,
                              color: u.isActive ? '#991b1b' : THEME.cream,
                              padding: '5px 10px',
                              borderRadius: 6,
                              fontSize: 11,
                              fontWeight: 700,
                            }}
                          >
                            {u.isActive ? t('adminConsole.suspendShortBtn') : t('adminConsole.activateShortBtn')}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 2. Roles & Permissions */}
          {validTab === 'rbac' && (
            <div style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: 16 }}>
              <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 14 }}>
                <h4 style={{ fontSize: 14, fontWeight: 800, color: THEME.green, marginBottom: 10 }}>
                  {t('adminConsole.rolesHeader')}
                </h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {roles.map((r) => {
                    const active = r.id === selectedRoleId;
                    return (
                      <button
                        key={r.id}
                        onClick={() => handleSelectRole(r)}
                        style={{
                          textAlign: 'left',
                          padding: '10px 12px',
                          borderRadius: 8,
                          backgroundColor: active ? THEME.green : THEME.cream,
                          color: active ? THEME.cream : THEME.green,
                          fontWeight: 700,
                          fontSize: 13,
                        }}
                      >
                        <div>{translateRole(r.name)}</div>
                        <div style={{ fontSize: 11, opacity: 0.8 }}>
                          {t('adminConsole.roleStatsLine', {
                            users: formatNumber(r.userCount),
                            perms: formatNumber(r.permissions?.length || 0),
                          })}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <h3 style={{ fontSize: 15, fontWeight: 800, color: THEME.green }}>
                    {t('adminConsole.permissionMatrixTitle', {
                      granted: formatNumber(rolePermIds.length),
                      total: formatNumber(permissions.length),
                    })}
                  </h3>
                  <button
                    onClick={handleSaveRolePerms}
                    style={{ backgroundColor: THEME.green, color: THEME.cream, padding: '8px 16px', borderRadius: 8, fontSize: 12, fontWeight: 800 }}
                  >
                    {t('adminConsole.savePermissionsBtn')}
                  </button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 8 }}>
                  {permissions.map((p) => {
                    const checked = rolePermIds.includes(p.id);
                    return (
                      <label
                        key={p.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '8px 10px',
                          borderRadius: 8,
                          border: `1px solid ${checked ? THEME.green : THEME.border}`,
                          backgroundColor: checked ? THEME.cream : '#fff',
                          cursor: 'pointer',
                          fontSize: 12,
                        }}
                      >
                        <input type="checkbox" checked={checked} onChange={() => handleTogglePerm(p.id)} />
                        <div>
                          <div style={{ fontWeight: 700, color: THEME.green }}>{p.code}</div>
                          <div style={{ fontSize: 11, color: THEME.muted }}>
                            {translatePermission(p.code, 'name', p.name)}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* 3. System Configuration */}
          {validTab === 'config' && config && (
            <form onSubmit={handleSaveConfig} style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 20, maxWidth: 720 }}>
              <h3 style={{ fontSize: 16, fontWeight: 800, color: THEME.green, marginBottom: 16 }}>
                {t('adminConsole.globalConfigTitle')}
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, color: THEME.muted }}>{t('adminConsole.restaurantNameLabel')}</label>
                  <input value={config.restaurantName} onChange={(e) => setConfig({ ...config, restaurantName: e.target.value })} style={{ width: '100%', padding: 8, borderRadius: 6, border: `1px solid ${THEME.border}`, marginTop: 4 }} />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, color: THEME.muted }}>{t('adminConsole.branchNameLabel')}</label>
                  <input value={config.branchName} onChange={(e) => setConfig({ ...config, branchName: e.target.value })} style={{ width: '100%', padding: 8, borderRadius: 6, border: `1px solid ${THEME.border}`, marginTop: 4 }} />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, color: THEME.muted }}>{t('adminConsole.vatLabel')}</label>
                  <input type="number" value={config.vatPercent} onChange={(e) => setConfig({ ...config, vatPercent: Number(e.target.value) })} style={{ width: '100%', padding: 8, borderRadius: 6, border: `1px solid ${THEME.border}`, marginTop: 4 }} />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, color: THEME.muted }}>{t('adminConsole.serviceChargeLabel')}</label>
                  <input type="number" value={config.serviceChargePercent} onChange={(e) => setConfig({ ...config, serviceChargePercent: Number(e.target.value) })} style={{ width: '100%', padding: 8, borderRadius: 6, border: `1px solid ${THEME.border}`, marginTop: 4 }} />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, color: THEME.muted }}>{t('adminConsole.sessionTimeoutLabel')}</label>
                  <input type="number" value={config.sessionTimeoutMinutes} onChange={(e) => setConfig({ ...config, sessionTimeoutMinutes: Number(e.target.value) })} style={{ width: '100%', padding: 8, borderRadius: 6, border: `1px solid ${THEME.border}`, marginTop: 4 }} />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, color: THEME.muted }}>{t('adminConsole.auditRetentionLabel')}</label>
                  <input type="number" value={config.auditRetentionDays} onChange={(e) => setConfig({ ...config, auditRetentionDays: Number(e.target.value) })} style={{ width: '100%', padding: 8, borderRadius: 6, border: `1px solid ${THEME.border}`, marginTop: 4 }} />
                </div>
              </div>
              <button type="submit" style={{ marginTop: 18, backgroundColor: THEME.green, color: THEME.cream, padding: '10px 18px', borderRadius: 8, fontWeight: 800, fontSize: 13 }}>
                {t('adminConsole.saveConfigBtn')}
              </button>
            </form>
          )}

          {/* 4. Audit Logs */}
          {validTab === 'audit' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <input
                  placeholder={t('adminConsole.searchAuditPlaceholder')}
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  style={{ flex: 1, padding: '8px 12px', borderRadius: 8, border: `1px solid ${THEME.border}` }}
                />
                <select value={auditAction} onChange={(e) => setAuditAction(e.target.value)} style={{ padding: '8px 12px', borderRadius: 8, border: `1px solid ${THEME.border}` }}>
                  <option value="All">{t('adminConsole.allActions')}</option>
                  <option value="USER_CREATED">{translateAuditAction('USER_CREATED')}</option>
                  <option value="USER_UPDATED">{translateAuditAction('USER_UPDATED')}</option>
                  <option value="USER_SUSPENDED">{translateAuditAction('USER_SUSPENDED')}</option>
                  <option value="USER_ACTIVATED">{translateAuditAction('USER_ACTIVATED')}</option>
                  <option value="ROLE_PERMISSIONS_UPDATED">{translateAuditAction('ROLE_PERMISSIONS_UPDATED')}</option>
                  <option value="SYSTEM_CONFIG_UPDATED">{translateAuditAction('SYSTEM_CONFIG_UPDATED')}</option>
                </select>
                <button onClick={loadAudits} style={{ backgroundColor: THEME.green, color: THEME.cream, padding: '8px 14px', borderRadius: 8, fontWeight: 700, fontSize: 12 }}>
                  {t('common.refresh')}
                </button>
              </div>

              <div style={{ backgroundColor: THEME.card, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 16, overflowX: 'auto' }}>
                <h3 style={{ fontSize: 15, fontWeight: 800, color: THEME.green, marginBottom: 10 }}>
                  {t('adminConsole.immutableAuditTitle', { count: formatNumber(auditLogs.length) })}
                </h3>
                {auditLogs.length === 0 ? (
                  <div style={{ fontSize: 13, color: THEME.muted }}>{t('adminConsole.noAuditEvents')}</div>
                ) : (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                    <thead>
                      <tr style={{ borderBottom: `2px solid ${THEME.border}`, textAlign: 'left', color: THEME.muted }}>
                        <th style={{ padding: 8 }}>{t('adminConsole.colTimestamp')}</th>
                        <th style={{ padding: 8 }}>{t('adminConsole.colActor')}</th>
                        <th style={{ padding: 8 }}>{t('adminConsole.colActionLabel')}</th>
                        <th style={{ padding: 8 }}>{t('adminConsole.colEntity')}</th>
                        <th style={{ padding: 8 }}>{t('adminConsole.colDetails')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {auditLogs.map((log) => (
                        <tr key={log.id} style={{ borderBottom: `1px solid ${THEME.cream}` }}>
                          <td style={{ padding: 8, fontSize: 12 }}>{formatDateTime(log.createdAt)}</td>
                          <td style={{ padding: 8, fontWeight: 700, color: THEME.green }}>
                            {log.user?.fullName || t('adminConsole.systemActor')}
                          </td>
                          <td style={{ padding: 8 }}>
                            <span style={{ backgroundColor: THEME.gold, color: THEME.green, padding: '2px 8px', borderRadius: 9999, fontSize: 11, fontWeight: 800 }}>
                              {translateAuditAction(log.action)}
                            </span>
                          </td>
                          <td style={{ padding: 8 }}>{translateBackendText(log.entityName)}</td>
                          <td style={{ padding: 8, fontSize: 12, color: THEME.muted }}>{JSON.stringify(log.newValues || {})}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

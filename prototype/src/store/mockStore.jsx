import React, { createContext, useContext, useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { getInitialRoute, updateBrowserUrl } from '../utils/router';
import { useLanguage } from '../context/LanguageContext';
import {
  authApi,
  menuApi,
  tablesApi,
  ordersApi,
  reservationsApi,
  kitchenApi,
  billingApi,
  approvalsApi,
  serviceCallsApi,
  tokenStorage,
} from '../api/client';

const normalizeList = (response) => Array.isArray(response)
  ? response
  : response?.items || response?.data?.items || response?.data || [];

const CUSTOMER_CART_STORAGE_PREFIX = 'operly_customer_cart_v1_';

const getUrlCartTableScope = () => {
  if (typeof window === 'undefined') return 'default';
  const params = new URLSearchParams(window.location.search);
  return (
    params.get('tableId') ||
    params.get('qrToken') ||
    params.get('qr') ||
    params.get('token') ||
    params.get('table') ||
    params.get('tableNumber') ||
    'default'
  );
};

const readStoredCustomerCart = (key) => {
  if (typeof window === 'undefined' || !key) return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const clearAllStoredCustomerCarts = () => {
  if (typeof window === 'undefined') return;
  try {
    const keysToDelete = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(CUSTOMER_CART_STORAGE_PREFIX)) {
        keysToDelete.push(k);
      }
    }
    keysToDelete.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // ignore storage errors
  }
};

const deduplicateServiceCalls = (calls) => {
  const seenIds = new Set();
  const seenMinuteKeys = new Set();
  return calls.filter((call) => {
    const idKey = call.id ? String(call.id) : null;
    const timestamp = call.createdAt ? new Date(call.createdAt).getTime() : NaN;
    const minute = Number.isFinite(timestamp) ? Math.floor(timestamp / 60000) : call.time || 'unknown';
    const minuteKey = `${call.dbTableId || call.tableId || ''}:${call.type || ''}:${minute}`;
    if ((idKey && seenIds.has(idKey)) || seenMinuteKeys.has(minuteKey)) return false;
    if (idKey) seenIds.add(idKey);
    seenMinuteKeys.add(minuteKey);
    return true;
  });
};

const toUiTableId = (tableNumber) => `T${String(tableNumber || '').padStart(2, '0')}`;
const getUserFrontendRole = (user) => {
  const rawRole = user?.frontendRole || (typeof user?.role === 'string' ? user.role : user?.role?.name);
  const normalized = String(rawRole || '').toLowerCase();
  return normalized === 'chef' ? 'kitchen' : normalized;
};
const mapApiTable = (table) => {
  const activeSession = table.status === 'AVAILABLE' ? null : table.diningSessions?.[0];
  return ({
  id: toUiTableId(table.tableNumber),
  dbId: table.id,
  name: toUiTableId(table.tableNumber),
  qrCodeToken: table.qrCodeToken,
  area: `Floor ${table.floor}`,
  floor: table.floor,
  capacity: table.capacity,
  status: table.status === 'AVAILABLE' ? 'Available'
    : table.status === 'OCCUPIED' ? 'Occupied'
      : table.status === 'RESERVED' ? 'Reserved' : 'Cleaning',
  guests: activeSession?.customerCount || 0,
  sessionId: activeSession?.id,
  sessionStartTime: activeSession?.startTime || null,
  orderId: activeSession?.orders?.[0]?.orderCode,
  mergeGroup: table.mergeGroup || null,
  isPrimaryMergedTable: Boolean(table.mergeGroup?.isPrimary),
  isSecondaryMergedTable: Boolean(table.mergeGroup && !table.mergeGroup.isPrimary),
  mergedIntoTableNumber: table.mergeGroup?.mergedIntoTableNumber || null,
  billAmount: table.status === 'AVAILABLE' ? 0 : Number(table.activeBillTotal ?? activeSession?.orders?.reduce(
    (sum, order) => sum + Number(order.totalAmount || 0),
    0,
  ) ?? 0),
  billRequested: false,
  });
};
const mapApiBillToCashierHistory = (bill) => ({
  id: bill.id,
  invoiceId: bill.billCode,
  orderId: bill.session?.sessionCode || bill.sessionId,
  tableCode: bill.tableCode || bill.session?.table?.tableNumber || null,
  tableName: bill.tableName || (bill.session?.table?.tableNumber
    ? `Table ${String(bill.session.table.tableNumber).replace(/^T/i, '').padStart(2, '0')}`
    : null),
  area: bill.areaName || bill.zoneName || (bill.session?.table ? `Floor ${bill.session.table.floor}` : null),
  areaName: bill.areaName || bill.zoneName || (bill.session?.table ? `Floor ${bill.session.table.floor}` : null),
  settledAt: new Date(bill.updatedAt || bill.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  cashierName: bill.cashier?.fullName || 'Cashier',
  subtotal: Number(bill.subtotalAmount || 0),
  discountAmount: Number(bill.discountAmount || 0),
  discountLabel: bill.discountLabel || bill.promotion?.name || bill.promotion?.code || (bill.loyaltyCustomer ? 'Loyalty Member' : ''),
  discountDetail: bill.discountLabel || bill.promotion?.name || bill.promotion?.code || (bill.loyaltyCustomer ? 'Loyalty Member' : ''),
  finalTotal: Number(bill.finalAmount || 0),
  paymentMethod: bill.payments?.[0]?.paymentMethod || 'CASH',
  paymentRef: bill.payments?.[0]?.transactionCode || '',
  paymentId: bill.payments?.find((payment) => payment.status === 'SUCCESS' || payment.status === 'REFUNDED')?.id,
  refundableAmount: (bill.payments || []).reduce((sum, payment) => {
    const paid = ['SUCCESS', 'REFUNDED'].includes(payment.status) ? Number(payment.amountPaid || 0) - Number(payment.changeAmount || 0) : 0;
    const refunded = (payment.refunds || []).reduce((total, refund) => total + Number(refund.amount || 0), 0);
    return sum + Math.max(0, paid - refunded);
  }, 0),
});

const mapApiKitchenTicket = (order) => ({
  id: order.orderId,
  dbId: order.orderId,
  sessionId: order.sessionId,
  ticketId: order.orderCode,
  orderId: order.orderCode,
  tableId: toUiTableId(order.tableNumber),
  tableDbId: order.tableId,
  area: `Floor ${order.floor}`,
  placedAt: new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  createdAt: order.createdAt,
  elapsedMinutes: Math.max(0, Math.floor((Date.now() - new Date(order.createdAt).getTime()) / 60000)),
  priority: (order.items || []).some((item) => item.isPriority) ? 'Rush' : null,
  items: (order.items || []).map((item) => ({
    id: item.itemId,
    dishId: item.menuItemId,
    name: item.dishName,
    quantity: item.quantity,
    modifier: item.notes || 'Default',
    notes: item.notes || '',
    station: item.categoryName || 'Kitchen',
    price: Number(item.unitPrice || 0),
    costPrice: Number(item.costPrice || 0),
    isPriority: Boolean(item.isPriority),
    rejectionReason: item.rejectionReason || '',
    status: item.status === 'PENDING' ? 'Pending'
      : item.status === 'COOKING' ? 'Cooking'
        : item.status === 'READY' ? 'Ready'
          : item.status === 'REJECTED' ? 'Rejected' : 'Served',
  })),
});

const mapApiOperationalOrder = (order) => ({
  id: order.id,
  dbId: order.id,
  orderDbId: order.id,
  sessionId: order.sessionId,
  ticketId: order.orderCode,
  orderId: order.orderCode,
  tableId: toUiTableId(order.session?.table?.tableNumber),
  tableDbId: order.session?.table?.id,
  area: order.session?.table ? `Floor ${order.session.table.floor}` : 'Main Hall',
  placedAt: new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  createdAt: order.createdAt,
  elapsedMinutes: Math.max(0, Math.floor((Date.now() - new Date(order.createdAt).getTime()) / 60000)),
  priority: (order.orderItems || []).some((item) => item.isPriority) ? 'Rush' : null,
  items: (order.orderItems || []).map((item) => ({
    id: item.id,
    dishId: item.menuItemId,
    name: item.menuItem?.name || 'Dish',
    quantity: item.quantity,
    modifier: item.notes || 'Default',
    notes: item.notes || '',
    station: 'Kitchen',
    price: Number(item.unitPrice || 0),
    isPriority: Boolean(item.isPriority),
    rejectionReason: item.rejectionReason || '',
    status: item.itemStatus === 'PENDING' ? 'Pending'
      : item.itemStatus === 'COOKING' ? 'Cooking'
        : item.itemStatus === 'READY' ? 'Ready'
          : item.itemStatus === 'REJECTED' ? 'Rejected' : 'Served',
  })),
});

const mapApiReservation = (reservation) => ({
  id: reservation.id,
  code: reservation.id.slice(0, 8).toUpperCase(),
  customerId: reservation.customerId,
  customerName: reservation.guestName,
  phone: reservation.guestPhone,
  partySize: reservation.partySize,
  date: new Date(reservation.reservationTime).toISOString().slice(0, 10),
  time: new Date(reservation.reservationTime).toTimeString().slice(0, 5),
  status: reservation.status,
  tableId: reservation.table?.tableNumber ? toUiTableId(reservation.table.tableNumber) : 'Unassigned',
  area: reservation.table ? `Floor ${reservation.table.floor}` : 'Unassigned',
  specialRequest: reservation.specialRequest || '',
  depositPaid: reservation.depositStatus === 'PAID' ? Number(reservation.depositAmount || 0) : 0,
  depositAmount: Number(reservation.depositAmount || 0),
  depositStatus: reservation.depositStatus || 'PENDING',
});

const mapApiOrder = (order) => ({
  id: order.id,
  orderCode: order.orderCode,
  placedAt: new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  createdAt: order.createdAt,
  tableId: order.session?.table?.tableNumber ? toUiTableId(order.session.table.tableNumber) : '',
  dbTableId: order.session?.table?.id,
  totalAmount: Number(order.totalAmount || 0),
  status: order.status,
  items: (order.orderItems || []).map((item) => ({
    id: item.id,
    dishId: item.menuItemId,
    name: item.menuItem?.name || 'Dish',
    quantity: item.quantity,
    modifier: item.notes || 'Default',
    status: item.itemStatus,
    station: '',
  })),
});

const mapApiServiceCall = (call) => ({
  id: call.id,
  dbTableId: call.tableId,
  tableId: call.table?.tableNumber ? toUiTableId(call.table.tableNumber) : '',
  type: call.type,
  text: call.note || (call.type === 'REQUEST_BILL' ? 'Customer requested bill / checkout' : 'Customer requested assistance'),
  textKey: call.note ? null : call.type === 'REQUEST_BILL' ? 'waiter.customerRequestedBill' : 'waiter.customerRequestedAssistance',
  createdAt: call.createdAt,
  time: new Date(call.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  status: call.status === 'PENDING' ? 'Pending' : 'Resolved',
  customerName: call.customer?.fullName,
});

const MockStoreContext = createContext(null);

export const MockStoreProvider = ({ children }) => {
  const langCtx = useLanguage();
  const langRef = useRef(langCtx);
  langRef.current = langCtx;
  const [currentUser, setCurrentUser] = useState(null);

  // Routing & Navigation State (Auth routes: /login, /signup, or / prototype)
  const [currentRoute, setCurrentRoute] = useState(() => {
    const initial = getInitialRoute();
    if (initial === 'prototype' && !tokenStorage.getAccess()) {
      return 'login';
    }
    return initial;
  });

  const navigate = (route) => {
    const safeRoute = currentUser && route !== 'prototype' ? 'prototype' : route;
    setCurrentRoute(safeRoute);
    updateBrowserUrl(safeRoute);
  };

  useEffect(() => {
    const handleUrlChange = () => {
      const requestedRoute = getInitialRoute();
      const safeRoute = currentUser && requestedRoute !== 'prototype' ? 'prototype' : requestedRoute;
      setCurrentRoute(safeRoute);
      if (safeRoute !== requestedRoute) updateBrowserUrl(safeRoute);
    };
    window.addEventListener('popstate', handleUrlChange);
    window.addEventListener('hashchange', handleUrlChange);
    return () => {
      window.removeEventListener('popstate', handleUrlChange);
      window.removeEventListener('hashchange', handleUrlChange);
    };
  }, [currentUser]);

  // Authentication & Role State (Always starts on Customer view unless authenticated as another role)
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [activeRole, setActiveRoleState] = useState('customer'); // 'customer' | 'kitchen' | 'waiter' | 'cashier' | 'manager' | 'admin'
  const setActiveRole = (requestedRole) => {
    const accountRole = getUserFrontendRole(currentUser);
    if (currentUser && accountRole !== 'admin' && requestedRole !== accountRole) {
      setActiveRoleState(accountRole);
      return;
    }
    setActiveRoleState(requestedRole);
  };
  const [customerScreen, setCustomerScreen] = useState('menu'); // 'menu' (SCR-CUST-03) | 'progress' (SCR-CUST-04) | 'reserve' (SCR-CUST-01) | 'profile'
  const [categories, setCategories] = useState([]);
  const [activePromotions, setActivePromotions] = useState([]);
  
  // Customer Reservations & Loyalty Member Profile
  const [reservations, setReservations] = useState([]);
  const activeMember = currentUser?.role === 'CUSTOMER' ? {
    id: currentUser.id,
    name: currentUser.fullName,
    phone: currentUser.phone,
    tier: currentUser.loyaltyTier,
    tierDiscountPct: currentUser.loyaltyDiscountPercent || 0,
    pointsBalance: currentUser.loyaltyPoints || 0,
  } : null;
  const [customerOrders, setCustomerOrders] = useState([]);

  // Manager Operational & AI Views State
  const [managerTab, setManagerTab] = useState('dashboard');
  const [managerApprovals, setManagerApprovals] = useState([]);
  const [teamRoster, setTeamRoster] = useState([]);
  const [selectedApproval, setSelectedApproval] = useState(null);
  const [isApprovalDrawerOpen, setIsApprovalDrawerOpen] = useState(false);
  const [recipeBOM, setRecipeBOM] = useState({ ingredients: [] });

  // Administrator Sub-Tabs (System Admin Only: Users, RBAC, Config, Audit)
  const [adminTab, setAdminTab] = useState('users');
  const [staffAccounts, setStaffAccounts] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);

  // Shared Customer Cart (SCR-CUST-03) persisted per table in localStorage
  const initialCartScope = getUrlCartTableScope();
  const [cartItems, setCartItems] = useState(() => readStoredCustomerCart(`${CUSTOMER_CART_STORAGE_PREFIX}${initialCartScope}`));
  const [tableSessionOverrides, setTableSessionOverrides] = useState({});

  // Tables State (SCR-WAIT-01)
  const [selectedCustomerTableDbId, setSelectedCustomerTableDbIdState] = useState(() => {
    if (typeof window === 'undefined') return '';
    try {
      return window.sessionStorage.getItem('operly_customer_selected_table_db_id') || '';
    } catch {
      return '';
    }
  });
  const setSelectedCustomerTableDbId = useCallback((dbId) => {
    const nextVal = dbId ? String(dbId) : '';
    setSelectedCustomerTableDbIdState(nextVal);
    if (typeof window !== 'undefined') {
      try {
        if (nextVal) {
          window.sessionStorage.setItem('operly_customer_selected_table_db_id', nextVal);
        } else {
          window.sessionStorage.removeItem('operly_customer_selected_table_db_id');
        }
      } catch {
        // ignore storage errors
      }
    }
  }, []);

  const [tables, setTables] = useState([]);
  const activeTable = useMemo(() => {
    const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
    const requestedId = params.get('tableId');
    const requestedToken = params.get('qrToken') || params.get('qr') || params.get('token');
    const requestedNumber = params.get('table') || params.get('tableNumber');
    let matched = null;
    if (requestedId) matched = tables.find((table) => table.dbId === requestedId);
    else if (requestedToken) matched = tables.find((table) => table.qrCodeToken === requestedToken);
    else if (requestedNumber) {
      const number = requestedNumber.match(/\d+/)?.[0];
      const normalized = number ? toUiTableId(number) : requestedNumber;
      matched = tables.find((table) => table.id === normalized);
    } else if (selectedCustomerTableDbId) {
      matched = tables.find((table) => table.dbId === selectedCustomerTableDbId) || null;
    } else {
      matched = null;
    }
    if (!matched) return matched;
    const overrideSessionId = tableSessionOverrides[matched.dbId];
    return overrideSessionId && !matched.sessionId
      ? { ...matched, status: 'OCCUPIED', sessionId: overrideSessionId }
      : matched;
  }, [tables, tableSessionOverrides, selectedCustomerTableDbId]);

  const activeCartStorageKey = `${CUSTOMER_CART_STORAGE_PREFIX}${activeTable?.dbId || selectedCustomerTableDbId || initialCartScope || 'default'}`;
  const loadedCartKeyRef = useRef(`${CUSTOMER_CART_STORAGE_PREFIX}${initialCartScope}`);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (loadedCartKeyRef.current !== activeCartStorageKey) {
      const prevKey = loadedCartKeyRef.current;
      const savedForNewTable = readStoredCustomerCart(activeCartStorageKey);
      const isInitialFallbackKey = prevKey === `${CUSTOMER_CART_STORAGE_PREFIX}default` || prevKey === `${CUSTOMER_CART_STORAGE_PREFIX}${initialCartScope}`;
      if (savedForNewTable.length > 0) {
        setCartItems(savedForNewTable);
      } else if (isInitialFallbackKey && cartItems.length > 0) {
        try {
          window.localStorage.setItem(activeCartStorageKey, JSON.stringify(cartItems));
          if (prevKey !== activeCartStorageKey) window.localStorage.removeItem(prevKey);
        } catch {
          // ignore storage errors
        }
      } else {
        setCartItems([]);
      }
      loadedCartKeyRef.current = activeCartStorageKey;
    }
  }, [activeCartStorageKey, initialCartScope]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      if (cartItems.length > 0) {
        window.localStorage.setItem(activeCartStorageKey, JSON.stringify(cartItems));
      } else {
        window.localStorage.removeItem(activeCartStorageKey);
      }
    } catch {
      // ignore storage quota errors
    }
  }, [cartItems, activeCartStorageKey]);

  // KDS Tickets (SCR-KDS-01)
  const [kdsTickets, setKdsTickets] = useState([]);

  // 86 Items State (SCR-KDS-02)
  const [menuItems, setMenuItems] = useState([]);

  // Active Diner Service Calls (Customer -> Waiter)
  const [serviceCalls, setServiceCalls] = useState([]);

  // Shared Transaction Metrics (Cashier -> Manager)
  const [dailyGrossSales, setDailyGrossSales] = useState(0);
  const [dailyTablesServed, setDailyTablesServed] = useState(0);

  // Cashier POS Specific States
  const [cashierSettledHistory, setCashierSettledHistory] = useState([]);
  const [cashierShiftSales, setCashierShiftSales] = useState(0);

  // Toast / System Event Simulation (reactive to active language)
  const [toastState, setToastState] = useState(null);

  const showToast = useCallback((messageOrSpec, params) => {
    const id = `${Date.now()}-${Math.random()}`;
    const payload =
      typeof messageOrSpec === 'object' && messageOrSpec !== null && !Array.isArray(messageOrSpec)
        ? { id, ...messageOrSpec }
        : typeof messageOrSpec === 'string' && params !== undefined
        ? { id, key: messageOrSpec, params }
        : typeof messageOrSpec === 'string' && /^[a-z][a-zA-Z0-9]*(\.[a-zA-Z0-9_]+)+$/.test(messageOrSpec)
        ? { id, key: messageOrSpec }
        : { id, rawText: messageOrSpec ? String(messageOrSpec) : '' };

    setToastState(payload);
    setTimeout(() => {
      setToastState((prev) => (prev && prev.id === id ? null : prev));
    }, 4000);
  }, []);

  const toastMessage = useMemo(() => {
    if (!toastState) return null;
    if (toastState.key) {
      const resolvedParams =
        typeof toastState.resolveParams === 'function'
          ? toastState.resolveParams(langCtx)
          : toastState.params;
      return langCtx.t(toastState.key, resolvedParams);
    }
    if (toastState.error !== undefined) {
      return langCtx.translateApiError(toastState.error);
    }
    if (toastState.rawText) {
      return toastState.rawText;
    }
    return null;
  }, [toastState, langCtx]);

  // Load public catalog (categories, dishes, tables) from backend REST API
  const loadPublicMenu = useCallback(async () => {
    const results = await Promise.allSettled([
      menuApi.getCategories(),
      menuApi.getDishes(),
      tablesApi.getTables(),
    ]);
    const [catResult, dishResult, tableResult] = results;
    if (catResult.status === 'fulfilled') setCategories(normalizeList(catResult.value));
    if (dishResult.status === 'fulfilled') {
      setMenuItems(normalizeList(dishResult.value).map((d) => ({
          id: d.id,
          name: d.name || '',
          category: d.category?.name || 'General',
          categoryId: d.categoryId || d.category?.id || '',
          price: Number(d.price || 0),
          costPrice: d.costPrice ? Number(d.costPrice) : Math.round(Number(d.price || 0) * 0.35),
          description: d.description || '',
          imageUrl: d.imageUrl || null,
          image: d.imageUrl || '🍽️',
          isAvailable: d.isAvailable !== false,
          is86: d.isAvailable === false,
          isRecommendable: Boolean(d.isRecommendable),
          prepTime: 15,
          rating: 4.8,
          tags: d.isRecommendable ? ['Chef Pick'] : [],
      })));
    }
    setTables(tableResult.status === 'fulfilled' ? normalizeList(tableResult.value).map(mapApiTable) : []);
    for (const result of results) {
      if (result.status === 'rejected') console.warn('[Operly] Failed to load Customer catalog data:', result.reason?.message || result.reason);
    }
  }, []);

  const refreshKitchenQueue = useCallback(async () => {
    if (!['kitchen', 'manager', 'admin'].includes(getUserFrontendRole(currentUser))) {
      throw new Error('Kitchen queue is only available to Chef, Manager, and Admin accounts.');
    }
    const response = await kitchenApi.getQueue();
    const tickets = normalizeList(response).map(mapApiKitchenTicket);
    setKdsTickets(tickets);
    return tickets;
  }, [currentUser]);

  const refreshWaiterFloorData = useCallback(async () => {
    const role = getUserFrontendRole(currentUser);
    const [tableResponse, serviceCallResponse] = await Promise.all([
      tablesApi.getTables(),
      serviceCallsApi.getServiceCalls({ status: 'PENDING' }),
    ]);
    let ticketResponse = null;
    if (role === 'waiter') {
      ticketResponse = { source: 'orders', data: await ordersApi.getOrders({ limit: 100 }) };
    } else if (['kitchen', 'manager', 'admin'].includes(role)) {
      ticketResponse = { source: 'kitchen', data: await kitchenApi.getQueue() };
    }
    const pendingCalls = deduplicateServiceCalls(normalizeList(serviceCallResponse).map(mapApiServiceCall));
    const pendingCallTables = new Set(pendingCalls.map((call) => call.tableId));
    const nextTables = normalizeList(tableResponse).map((table) => ({
      ...mapApiTable(table),
      billRequested: pendingCalls.some(
        (call) => call.tableId === toUiTableId(table.tableNumber) && call.type === 'REQUEST_BILL',
      ),
      hasPendingCall: pendingCallTables.has(toUiTableId(table.tableNumber)),
    }));
    const rawTables = normalizeList(tableResponse);
    const activeSessionIds = new Set(rawTables.flatMap((table) =>
      (table.diningSessions || []).map((session) => session.id),
    ));
    const rawTickets = ticketResponse ? normalizeList(ticketResponse.data) : [];
    const tickets = ticketResponse?.source === 'orders'
      ? rawTickets
          .filter((order) => activeSessionIds.has(order.sessionId) && order.status !== 'CANCELLED')
          .map(mapApiOperationalOrder)
      : ticketResponse?.source === 'kitchen'
        ? rawTickets.map(mapApiKitchenTicket)
        : null;
    setTables(nextTables);
    setServiceCalls(pendingCalls);
    if (tickets) setKdsTickets(tickets);
    return { tables: nextTables, serviceCalls: pendingCalls, tickets };
  }, [currentUser]);

  // Hydrate operational data for authenticated user
  const hydrateRoleData = useCallback(async (user) => {
    if (!user) return;
    const role = getUserFrontendRole(user) || 'customer';
    let roleTableData = [];
    try {
      if (['waiter', 'cashier', 'manager', 'admin'].includes(role)) {
        const tblRes = await tablesApi.getTables();
        roleTableData = normalizeList(tblRes);
        setTables(roleTableData.map(mapApiTable));
      }

      if (['manager', 'admin'].includes(role)) {
        const approvalData = await approvalsApi.list();
        setManagerApprovals(normalizeList(approvalData));
      }

      if (['customer', 'waiter', 'manager', 'admin'].includes(role)) {
        const resData = await reservationsApi.getReservations(role === 'customer' ? { customerId: user.id } : {});
        setReservations(normalizeList(resData).map(mapApiReservation));
      }

      if (role === 'customer') {
        const [orderResult, serviceCallResult] = await Promise.all([
          ordersApi.getOrders({ customerId: user.id }),
          serviceCallsApi.getServiceCalls(),
        ]);
        setCustomerOrders(normalizeList(orderResult).map(mapApiOrder));
        setServiceCalls(deduplicateServiceCalls(normalizeList(serviceCallResult).map(mapApiServiceCall)));
      }

      if (['kitchen', 'manager', 'admin'].includes(role)) {
        const queueRes = await kitchenApi.getQueue();
        setKdsTickets(normalizeList(queueRes).map(mapApiKitchenTicket));
      } else if (role === 'waiter') {
        const orderRes = await ordersApi.getOrders({ limit: 100 });
        const activeSessionIds = new Set(roleTableData.flatMap((table) =>
          (table.diningSessions || []).map((session) => session.id),
        ));
        setKdsTickets(normalizeList(orderRes)
          .filter((order) => activeSessionIds.has(order.sessionId) && order.status !== 'CANCELLED')
          .map(mapApiOperationalOrder));
      }

      if (['cashier', 'waiter', 'manager', 'admin'].includes(role)) {
        const promoRes = await billingApi.getActivePromotions().catch(() => []);
        setActivePromotions(Array.isArray(promoRes) ? promoRes : promoRes?.data || []);
      }

      if (role === 'cashier') {
        const shiftSummary = await billingApi.getShiftSummary();
        setCashierSettledHistory((shiftSummary.bills || []).map(mapApiBillToCashierHistory));
        setCashierShiftSales(Number(shiftSummary.salesTotal || 0));
      }

      if (['waiter', 'cashier', 'manager', 'admin'].includes(role)) {
        const serviceCallRes = await serviceCallsApi.getServiceCalls({ status: 'PENDING' });
        const pendingCalls = deduplicateServiceCalls(normalizeList(serviceCallRes).map(mapApiServiceCall));
        setServiceCalls(pendingCalls);
        if (role === 'cashier') {
          const tblRes = await tablesApi.getTables();
          setTables(normalizeList(tblRes).map((table) => ({
            ...mapApiTable(table),
            billRequested: pendingCalls.some(
              (call) => call.tableId === toUiTableId(table.tableNumber) && call.type === 'REQUEST_BILL',
            ),
          })));
        }
      }
    } catch (err) {
      console.warn('[Operly] Hydration warning:', err.message);
    }
  }, []);

  // Boot effect: load public menu & restore auth session if token exists
  useEffect(() => {
    let mounted = true;
    (async () => {
      await loadPublicMenu();
      const token = tokenStorage.getAccess();
      if (token) {
        try {
          const me = await authApi.getMe();
          if (mounted && me) {
            setCurrentUser(me);
            setActiveRoleState(getUserFrontendRole(me) || 'customer');
            if (getInitialRoute() !== 'prototype') navigate('prototype');
            await hydrateRoleData(me);
          }
        } catch {
          tokenStorage.clear();
          if (mounted) {
            setCurrentUser(null);
            setActiveRoleState('customer');
            if (getInitialRoute() === 'prototype') setCurrentRoute('login');
          }
        }
      }
      if (mounted) setIsAuthLoading(false);
    })();
    return () => {
      mounted = false;
    };
  }, [loadPublicMenu, hydrateRoleData]);

  const requireAuth = (actionKey = 'store.actions.default') => {
    if (!currentUser) {
      showToast({
        key: 'store.signInRequired',
        resolveParams: (l) => ({
          action: actionKey.startsWith('store.') ? l.t(actionKey) : actionKey,
        }),
      });
      navigate('login');
      return false;
    }
    return true;
  };

  const loginUser = async (identifier, password) => {
    const data = await authApi.login(identifier, password);
    tokenStorage.setTokens(data.accessToken, data.refreshToken);
    setCurrentUser(data.user);
    const targetRole = data.user.frontendRole || 'customer';
    setActiveRoleState(getUserFrontendRole(data.user) || targetRole);
    await hydrateRoleData(data.user);
    navigate('prototype');
    showToast({
      key: 'store.signedInAs',
      resolveParams: (l) => ({
        name: data.user.fullName,
        role: l.translateRole(data.user.role),
      }),
    });
    return data;
  };

  const registerUser = async (payload) => {
    const data = await authApi.register(payload);
    tokenStorage.setTokens(data.accessToken, data.refreshToken);
    setCurrentUser(data.user);
    setActiveRoleState(getUserFrontendRole(data.user) || 'customer');
    await hydrateRoleData(data.user);
    navigate('prototype');
    showToast({
      key: 'store.welcomeCreated',
      params: { name: data.user.fullName },
    });
    return data;
  };

  const logoutUser = async () => {
    try {
      if (tokenStorage.getAccess()) {
        await authApi.logout();
      }
    } catch {
      // ignore network error on logout
    }
    tokenStorage.clear();
    clearAllStoredCustomerCarts();
    setSelectedCustomerTableDbId('');
    setCartItems([]);
    setTableSessionOverrides({});
    setCurrentUser(null);
    setActiveRoleState('customer');
    setCustomerScreen('menu');
    navigate('login');
    showToast('store.loggedOut');
  };

  // Service Call Actions (Customer -> Waiter)
  const refreshCustomerData = useCallback(async () => {
    if (!currentUser || currentUser.role !== 'CUSTOMER') return;
    const [reservationResult, orderResult, serviceCallResult, profileResult, tableResult] = await Promise.all([
      reservationsApi.getReservations({ customerId: currentUser.id }),
      ordersApi.getOrders({ customerId: currentUser.id }),
      serviceCallsApi.getServiceCalls(),
      authApi.getMe(),
      tablesApi.getTables().catch(() => null),
    ]);
    setReservations(normalizeList(reservationResult).map(mapApiReservation));
    setCustomerOrders(normalizeList(orderResult).map(mapApiOrder));
    setServiceCalls(deduplicateServiceCalls(normalizeList(serviceCallResult).map(mapApiServiceCall)));
    setCurrentUser(profileResult);
    if (tableResult) {
      setTables(normalizeList(tableResult).map(mapApiTable));
    }
  }, [currentUser]);

  const createCustomerServiceCall = async (type, note) => {
    if (!requireAuth(type === 'REQUEST_BILL' ? 'store.actions.requestBill' : 'store.actions.callWaiter')) return null;
    if (!activeTable?.dbId) {
      showToast({ key: 'store.serviceCallFailed', rawText: 'No database table is selected. Open the menu through a valid table QR code.' });
      return null;
    }
    try {
      const created = await serviceCallsApi.createServiceCall({ tableId: activeTable.dbId, type, note });
      setServiceCalls((prev) => deduplicateServiceCalls([mapApiServiceCall(created), ...prev]));
      return created;
    } catch (err) {
      showToast({ key: 'store.serviceCallFailed', error: err });
      return null;
    }
  };

  const dismissServiceCall = async (callId) => {
    try {
      await serviceCallsApi.resolveServiceCall(callId);
      await refreshServiceCalls();
      showToast('store.serviceCallResolved');
    } catch (err) {
      showToast({ key: 'store.serviceCallFailed', error: err });
    }
  };

  const refreshServiceCalls = useCallback(async () => {
    const response = await serviceCallsApi.getServiceCalls({ status: 'PENDING' });
    const calls = deduplicateServiceCalls(normalizeList(response).map(mapApiServiceCall));
    setServiceCalls(calls);
    return calls;
  }, []);

  // Request escalation from Cashier to Manager Queue (Void Dish, Discount Override)
  const requestCashierApproval = async (payload) => {
    const result = await approvalsApi.create(payload);
    showToast({ key: 'store.approvalDispatched', resolveParams: (l) => ({ type: l.translateEnum('approvalType', payload.type), id: result.id }) });
    return result;
  };

  // Settle Cashier Invoice with full accounting & audit trail
  const settleCashierInvoice = async ({
    bill: invoiceBill,
    tableId,
    tableName,
    orderId,
    subtotal,
    discountAmount = 0,
    discountDetail = 'None',
    finalTotal,
    cashReceived,
    paymentMethod = 'VietQR',
    itemsCount = 1,
    paymentRef,
  }) => {
    const targetTable = tables.find((t) => t.id === tableId);
    if (!targetTable?.dbId || !invoiceBill?.id) {
      throw new Error('This table has no active backend dining session. Payment was not recorded.');
    }
    const mappedMethod = paymentMethod === 'Cash' ? 'CASH'
      : paymentMethod === 'MoMo' ? 'MOMO'
      : paymentMethod === 'VNPay' ? 'VNPAY' : 'BANK_TRANSFER';
    const amountToPay =
      paymentMethod === 'Cash'
        ? Number(cashReceived !== undefined && cashReceived !== null ? cashReceived : finalTotal ?? invoiceBill.finalAmount)
        : Number(finalTotal !== undefined && finalTotal !== null ? finalTotal : invoiceBill.finalAmount);

    const paymentResult = await billingApi.processPayment(invoiceBill.id, {
      paymentMethod: mappedMethod,
      amountPaid: Math.max(0, amountToPay),
      transactionCode: paymentRef || undefined,
    });
    const settledBill = { ...invoiceBill, ...(paymentResult.bill || {}) };
    const resolvedRemainingBalance = Math.max(0, Number(paymentResult.remainingBalance || 0));
    const isBillPaid = settledBill.status === 'PAID' || resolvedRemainingBalance <= 0 || Boolean(paymentResult.sessionClosed);

    if (isBillPaid) {
      const mergedMemberNums = new Set(
        (targetTable.mergeGroup?.memberTableNumbers || []).map((n) => String(n).toUpperCase()),
      );
      setTables((prev) =>
        prev.map((t) =>
          t.id === tableId || (mergedMemberNums.size > 0 && mergedMemberNums.has(String(t.id).toUpperCase()))
            ? {
                ...t,
                status: 'Cleaning',
                sessionId: null,
                orderId: null,
                billAmount: 0,
                billRequested: false,
                checkoutQueue: false,
                mergeGroup: null,
                isPrimaryMergedTable: false,
                isSecondaryMergedTable: false,
                mergedIntoTableNumber: null,
              }
            : t,
        ),
      );
    }

    const newInvoice = {
      billId: settledBill.id,
      invoiceId: settledBill.billCode,
      billStatus: settledBill.status || (isBillPaid ? 'PAID' : 'PARTIALLY_PAID'),
      sessionClosed: Boolean(paymentResult.sessionClosed || isBillPaid),
      orderId,
      tableName: tableName || targetTable.tableNumber,
      area: targetTable.area || 'Main Hall',
      settledAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      cashierName: currentUser?.fullName || 'Cashier',
      subtotal: Number(settledBill.subtotalAmount ?? settledBill.subtotal ?? subtotal),
      discountAmount: Number(settledBill.discountAmount ?? discountAmount),
      discountDetail,
      finalTotal: Number(finalTotal ?? settledBill.finalAmount),
      paymentMethod,
      itemsCount,
      paymentRef: paymentRef || paymentResult.payment?.transactionCode || '',
      remainingBalance: resolvedRemainingBalance,
    };

    const [tableResult, shiftResult] = await Promise.allSettled([
      tablesApi.getTables(),
      billingApi.getShiftSummary(),
    ]);
    if (tableResult.status === 'fulfilled') {
      setTables(normalizeList(tableResult.value).map(mapApiTable));
    }
    if (shiftResult.status === 'fulfilled') {
      setCashierSettledHistory((shiftResult.value.bills || []).map(mapApiBillToCashierHistory));
      setCashierShiftSales(Number(shiftResult.value.salesTotal || 0));
    }
    if (tableResult.status === 'rejected' || shiftResult.status === 'rejected') {
      showToast('Payment was recorded, but the live cashier data could not be refreshed.');
    }

    showToast({
      key: 'store.invoiceSettled',
      resolveParams: (l) => ({
        invoiceId: newInvoice.invoiceId,
        tableName: l.translateAreaOrFloor(newInvoice.tableName),
        method: l.translatePaymentMethod(paymentMethod),
      }),
    });
    return newInvoice;
  };

  // Enhanced Shared Table Cart Actions (SCR-CUST-03)
  const addToCart = (dish, modifierName = 'Default', addedBy = 'Guest-A (You)', quantity = 1, specialNotes = '') => {
    if (dish.is86) {
      showToast({
        key: 'store.cannotAdd86',
        resolveParams: (l) => ({ name: l.translateDishName(dish.name) }),
      });
      return;
    }
    setCartItems((prev) => {
      const existingIdx = prev.findIndex(
        (i) =>
          i.dishId === dish.id &&
          i.modifier === modifierName &&
          (i.specialNotes || '') === (specialNotes || '') &&
          i.addedBy === addedBy
      );
      if (existingIdx >= 0) {
        const updated = [...prev];
        updated[existingIdx] = {
          ...updated[existingIdx],
          quantity: updated[existingIdx].quantity + quantity
        };
        return updated;
      }
      const newItem = {
        id: `CART-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        dishId: dish.id,
        name: dish.name,
        price: dish.price,
        quantity,
        modifier: modifierName,
        specialNotes,
        addedBy
      };
      return [...prev, newItem];
    });
    showToast({
      key: 'store.addedToCart',
      resolveParams: (l) => ({
        qtyPrefix: quantity > 1 ? `${quantity}x ` : '',
        name: l.translateDishName(dish.name),
        table: l.translateAreaOrFloor('Table 05'),
      }),
    });
  };

  const updateCartItemQuantity = (cartItemId, delta) => {
    setCartItems((prev) =>
      prev
        .map((item) => {
          if (item.id !== cartItemId) return item;
          const newQty = item.quantity + delta;
          return newQty > 0 ? { ...item, quantity: newQty } : null;
        })
        .filter(Boolean)
    );
  };

  const removeFromCart = (cartItemId) => {
    setCartItems((prev) => prev.filter((item) => item.id !== cartItemId));
    showToast('store.removedFromCart');
  };

  const clearCart = () => {
    setCartItems([]);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(activeCartStorageKey);
        window.localStorage.removeItem(`${CUSTOMER_CART_STORAGE_PREFIX}default`);
      } catch {
        // ignore storage errors
      }
    }
  };

  // Table Reservation Actions (SCR-CUST-01 & SCR-CUST-02)
  const createReservation = async (newRes) => {
    if (!requireAuth('store.actions.bookReservation')) return null;

    const isoTime = new Date(`${newRes.date || new Date().toISOString().slice(0, 10)}T${newRes.time || '19:00'}:00`).toISOString();
    try {
      const createdApi = await reservationsApi.createReservation({
        customerId: currentUser.id,
        guestName: newRes.customerName || currentUser.fullName,
        guestPhone: newRes.phone || currentUser.phone,
        ...(newRes.email ? { email: newRes.email } : {}),
        partySize: Number(newRes.partySize || 2),
        reservationTime: isoTime,
        tableId: newRes.tableDbId || undefined,
        specialRequest: newRes.specialRequest || undefined,
      });
      const created = {
        ...mapApiReservation(createdApi),
        email: createdApi.email || newRes.email || null,
      };
      await refreshCustomerData();
      showToast({
        key: 'store.reservationConfirmed',
        params: { name: created.customerName, count: created.partySize },
      });
      return created;
    } catch (err) {
      showToast({
        key: 'store.reservationFailed',
        resolveParams: (l) => ({ error: l.translateApiError(err) }),
      });
      return null;
    }
  };

  const cancelReservation = async (resId) => {
    if (!requireAuth('store.actions.cancelReservation')) return;
    try {
      await reservationsApi.cancelReservation(resId, 'Cancelled by user');
      await refreshCustomerData();
      showToast('store.reservationCancelled');
    } catch (err) {
      showToast({
        key: 'store.reservationCancelFailed',
        resolveParams: (l) => ({ error: l.translateApiError(err) }),
      });
    }
  };

  const submitCustomerOrder = async () => {
    if (!requireAuth('store.actions.submitOrder')) return;
    if (cartItems.length === 0) return;

    if (!activeTable?.dbId) {
      showToast('customer.selectTableRequiredToast');
      return;
    }
    try {
      const createdOrder = await ordersApi.createOrder({
        tableId: activeTable.dbId,
        items: cartItems.map((item) => ({
          menuItemId: item.dishId,
          quantity: item.quantity,
          notes: [item.modifier, item.specialNotes].filter((value) => value && value !== 'Default').join(' | ') || undefined,
        })),
      });
      const newSessionId = createdOrder?.sessionId || createdOrder?.session?.id || null;
      if (newSessionId) {
        setTableSessionOverrides((prev) => ({ ...prev, [activeTable.dbId]: newSessionId }));
        setTables((prev) =>
          prev.map((table) =>
            table.dbId === activeTable.dbId
              ? { ...table, status: 'OCCUPIED', sessionId: newSessionId }
              : table,
          ),
        );
      }
      const [orders, profile, tableListResult] = await Promise.all([
        ordersApi.getOrders({ customerId: currentUser.id }),
        authApi.getMe(),
        tablesApi.getTables().catch(() => null),
      ]);
      setCustomerOrders(normalizeList(orders).map(mapApiOrder));
      setCurrentUser(profile);
      if (tableListResult) {
        const mappedTables = normalizeList(tableListResult).map((tbl) => {
          const mapped = mapApiTable(tbl);
          if (mapped.dbId === activeTable.dbId && !mapped.sessionId && newSessionId) {
            return { ...mapped, status: 'OCCUPIED', sessionId: newSessionId };
          }
          return mapped;
        });
        setTables(mappedTables);
      }
      clearCart();
      showToast({ key: 'store.orderSentToKitchen', params: { orderId: createdOrder.orderCode } });
      setCustomerScreen('progress');
    } catch (err) {
      showToast({ key: 'store.orderSubmissionFailed', error: err });
    }
  };

  // KDS State Transitions (FR-006)
  const advanceTicketItemStatus = async (ticketId, itemId, nextStatus) => {
    const backendStatus =
      nextStatus === 'Cooking'
        ? 'COOKING'
        : nextStatus === 'Ready'
        ? 'READY'
        : nextStatus === 'Served'
        ? 'SERVED'
        : 'PENDING';

    try {
      await kitchenApi.updateItemStatus(itemId, backendStatus);
      await refreshKitchenQueue();
    } catch (err) {
      showToast({ key: 'store.kdsUpdateFailed', error: err });
      return;
    }

    if (nextStatus === 'Cooking') {
      showToast('store.kdsCooking', { ticketId });
    } else if (nextStatus === 'Ready') {
      showToast('store.kdsReadyAlert', { ticketId });
    }
  };

  // Bulk bump all items on a ticket to target status (Cooking or Ready)
  const bumpAllTicketItems = async (ticketId, targetStatus = 'Ready') => {
    const ticket = kdsTickets.find((item) => item.ticketId === ticketId);
    if (!ticket) return;
    const fromStatus = targetStatus === 'Cooking' ? 'Pending' : 'Cooking';
    const itemIds = ticket.items.filter((item) => item.status === fromStatus).map((item) => item.id);
    if (!itemIds.length) return;
    const itemStatus = targetStatus === 'Cooking' ? 'COOKING' : 'READY';
    try {
      await kitchenApi.batchUpdateItemStatuses(itemIds, itemStatus);
      await refreshKitchenQueue();
      if (targetStatus === 'Ready') showToast('store.bumpAllReady', { ticketId });
      else showToast({
        key: 'store.bumpAllStatus',
        resolveParams: (ctx) => ({ ticketId, status: ctx.translateStatus(targetStatus) }),
      });
    } catch (err) {
      showToast({ key: 'store.kdsUpdateFailed', error: err });
    }
  };

  const prioritizeTicketItem = async (ticketId, itemId, isPriority = true) => {
    const ticket = kdsTickets.find((item) => item.ticketId === ticketId);
    const orderId = ticket?.orderDbId || ticket?.dbId;
    if (!orderId) return;
    try {
      await ordersApi.setItemPriority(orderId, itemId, isPriority);
      await refreshKitchenQueue();
    } catch (error) {
      showToast({ key: 'store.kdsUpdateFailed', error });
    }
  };

  const rejectTicketItem = async (_ticketId, itemId, reason) => {
    if (!reason) return;
    try {
      await kitchenApi.updateItemStatus(itemId, 'REJECTED', reason);
      await refreshKitchenQueue();
      showToast('Kitchen rejected an item. The waiter and customer will see the reason.');
    } catch (error) {
      showToast({ key: 'store.kdsUpdateFailed', error });
    }
  };

  // Kitchen Spoilage Logger & Re-fire handler (SCR-KDS-03 & Journey 3 Step 7)
  const logSpoilage = async (_ticketId, itemId, reason, quantity, _costImpact, notes = '', shouldRefire = true) => {
    const target = kdsTickets.flatMap((ticket) => ticket.items).find((item) => item.id === itemId);
    try {
      const log = await kitchenApi.createSpoilageLog({
        orderItemId: itemId,
        quantity,
        reason,
        notes,
        refire: shouldRefire,
      });
      await refreshKitchenQueue();
      showToast({
        key: 'store.spoilageLogged',
        resolveParams: (ctx) => ({
          name: ctx.translateDishName(target?.name || log.orderItem?.menuItem?.name || 'Dish'),
          reason: ctx.translateBackendText(reason),
          cost: ctx.formatCurrency(Number(log.costImpact || 0)),
          outcome: ctx.t(shouldRefire ? 'store.spoilageRefireOutcome' : 'store.spoilageWrittenOffOutcome'),
        }),
      });
      return true;
    } catch (err) {
      showToast({ key: 'store.kdsUpdateFailed', error: err });
      return false;
    }
  };

  // 86 Out of stock toggle (SCR-KDS-02)
  const toggle86Item = async (dishId) => {
    const target = menuItems.find((d) => d.id === dishId);
    const nextIs86 = target ? !target.is86 : true;
    try {
      await menuApi.toggleAvailability(dishId, !nextIs86);
    } catch (err) {
      showToast({
        key: 'store.toggle86Failed',
        resolveParams: (ctx) => ({ error: ctx.translateApiError(err) }),
      });
      return;
    }

    setMenuItems((prev) =>
      prev.map((dish) => {
        if (dish.id !== dishId) return dish;
        const new86 = !dish.is86;
        return {
          ...dish,
          isAvailable: !new86,
          is86: new86,
          disabledReason: new86 ? 'Disabled by Kitchen Staff' : null
        };
      })
    );
    showToast({
      key: 'store.toggle86Success',
      resolveParams: (ctx) => ({
        name: ctx.translateDishName(target?.name || dishId),
      }),
    });
  };

  // Waiter Actions (SCR-WAIT-01, SCR-WAIT-03)
  const readyDishesList = useMemo(() => {
    const list = [];
    kdsTickets.forEach((ticket) => {
      ticket.items.forEach((item) => {
        if (item.status === 'Ready' || item.status === 'Rejected') {
          list.push({
            ticketId: ticket.ticketId,
            orderDbId: ticket.orderDbId || ticket.dbId,
            tableId: ticket.tableId,
            orderId: ticket.orderId,
            item
          });
        }
      });
    });
    return list;
  }, [kdsTickets]);

  const markItemServed = async (orderId, itemId) => {
    try {
      await ordersApi.updateOrderItemStatus(orderId, itemId, 'SERVED');
      await refreshWaiterFloorData();
      showToast('store.markServedSuccess');
    } catch (err) {
      showToast({ key: 'store.markServedFailed', error: err });
    }
  };

  const resetTableToAvailable = async (tableId) => {
    const target = tables.find((t) => t.id === tableId);
    if (target?.dbId) {
      try {
        await tablesApi.updateTableStatus(target.dbId, 'AVAILABLE');
        await refreshWaiterFloorData();
      } catch (err) {
        showToast({
          key: 'store.tableResetFailed',
          resolveParams: (ctx) => ({ error: ctx.translateApiError(err) }),
        });
        return;
      }
    }
    showToast({
      key: 'store.tableResetSuccess',
      resolveParams: (ctx) => ({
        table: ctx.translateAreaOrFloor(tableId),
      }),
    });
  };

  // Manager BOM Actions (SCR-MGR-02)
  const updateBOMQuantity = (ingredientId, newQty) => {
    setRecipeBOM((prev) => {
      const updatedIngs = prev.ingredients.map((ing) => {
        if (ing.id !== ingredientId) return ing;
        const lineCost = Math.round(newQty * ing.unitCost);
        return { ...ing, quantity: newQty, lineCost };
      });
      return { ...prev, ingredients: updatedIngs };
    });
  };

  // Approval requests are persisted by the backend.
  const approveRequest = async (id, notes = '') => {
    try {
      await approvalsApi.process(id, 'APPROVED', notes);
      setManagerApprovals(normalizeList(await approvalsApi.list()));
      setSelectedApproval(null);
    } catch (error) {
      showToast(error?.message || 'Could not approve request.');
    }
  };

  const rejectRequest = async (id, notes = '') => {
    try {
      await approvalsApi.process(id, 'REJECTED', notes);
      setManagerApprovals(normalizeList(await approvalsApi.list()));
      setSelectedApproval(null);
    } catch (error) {
      showToast(error?.message || 'Could not reject request.');
    }
  };
  const openApprovalDrawer = (approval) => {
    setSelectedApproval(approval);
    setIsApprovalDrawerOpen(true);
  };

  const closeApprovalDrawer = () => {
    setIsApprovalDrawerOpen(false);
    setSelectedApproval(null);
  };

  // Manager Duty Roster Actions
  const updateStaffShiftStatus = (staffId, newStatus) => {
    setTeamRoster((prev) =>
      prev.map((stf) => (stf.id === staffId ? { ...stf, status: newStatus } : stf))
    );
    showToast({
      key: 'store.staffStatusUpdated',
      resolveParams: (ctx) => ({
        staffId,
        status: ctx.translateStatus(newStatus, 'dutyStatus'),
      }),
    });
  };

  // Administrator Actions (SCR-ADM-01 & SCR-ADM-02)
  const toggleStaffStatus = (staffId) => {
    setStaffAccounts((prev) =>
      prev.map((staff) => {
        if (staff.id !== staffId) return staff;
        const isCurrentlyActive = staff.status === 'Active';
        const newStatus = isCurrentlyActive ? 'SUSPENDED' : 'Active';
        const newTokenVersion = isCurrentlyActive ? staff.tokenVersion + 1 : staff.tokenVersion;

        // Auto-log to audit trail if suspended
        if (isCurrentlyActive) {
          const newLog = {
            id: `LOG-${Date.now()}`,
            timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
            actorId: 'ADM-KHOA-01',
            actionCategory: 'USER_SUSPENDED',
            clientIp: '192.168.1.10',
            details: `Suspended Staff ID: ${staff.id} (${staff.name})`
          };
          setAuditLogs((logs) => [newLog, ...logs]);
          showToast('store.adminSuspendedUser', { name: staff.name, version: newTokenVersion });
        } else {
          showToast('store.adminReactivatedUser', { name: staff.name });
        }

        return {
          ...staff,
          status: newStatus,
          tokenVersion: newTokenVersion
        };
      })
    );
  };

  return (
    <MockStoreContext.Provider
      value={{
        currentUser,
        isAuthLoading,
        loginUser,
        registerUser,
        logoutUser,
        requireAuth,
        categories,
        activePromotions,
        loadPublicMenu,
        hydrateRoleData,
        activeRole,
        setActiveRole,
        customerScreen,
        setCustomerScreen,
        reservations,
        activeMember,
        managerTab,
        setManagerTab,
        managerApprovals,
        teamRoster,
        selectedApproval,
        isApprovalDrawerOpen,
        approveRequest,
        rejectRequest,
        openApprovalDrawer,
        closeApprovalDrawer,
        updateStaffShiftStatus,
        recipeBOM,
        updateBOMQuantity,
        adminTab,
        setAdminTab,
        staffAccounts,
        auditLogs,
        toggleStaffStatus,
        cartItems,
        addToCart,
        updateCartItemQuantity,
        removeFromCart,
        clearCart,
        createReservation,
        cancelReservation,
        submitCustomerOrder,
        tables,
        setTables,
        activeTable,
        selectedCustomerTableDbId,
        setSelectedCustomerTableDbId,
        customerOrders,
        refreshCustomerData,
        createCustomerServiceCall,
        refreshServiceCalls,
        refreshKitchenQueue,
        refreshWaiterFloorData,
        kdsTickets,
        advanceTicketItemStatus,
        bumpAllTicketItems,
        prioritizeTicketItem,
        rejectTicketItem,
        logSpoilage,
        menuItems,
        toggle86Item,
        readyDishesList,
        markItemServed,
        resetTableToAvailable,
        toastMessage,
        showToast,
        serviceCalls,
        dismissServiceCall,
        dailyGrossSales,
        dailyTablesServed,
        cashierSettledHistory,
        setCashierSettledHistory,
        cashierShiftSales,
        setCashierShiftSales,
        requestCashierApproval,
        settleCashierInvoice,
        currentRoute,
        setCurrentRoute,
        navigate
      }}
    >
      {children}
    </MockStoreContext.Provider>
  );
};

export const useMockStore = () => {
  const context = useContext(MockStoreContext);
  if (!context) {
    throw new Error('useMockStore must be used within MockStoreProvider');
  }
  return context;
};

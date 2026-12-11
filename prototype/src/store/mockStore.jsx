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
  serviceCallsApi,
  tokenStorage,
} from '../api/client';
import {
  MOCK_COUPONS,
  MOCK_RECIPE_BOM,
  MOCK_STAFF_ACCOUNTS,
  MOCK_AUDIT_LOGS,
  MOCK_MANAGER_METRICS,
  MOCK_MANAGER_APPROVALS,
  MOCK_TEAM_DUTY_ROSTER,
  MOCK_CASHIER_SETTLED_HISTORY
} from '../mock/data';

const normalizeList = (response) => Array.isArray(response)
  ? response
  : response?.items || response?.data?.items || response?.data || [];

const toUiTableId = (tableNumber) => `T${String(tableNumber || '').padStart(2, '0')}`;
const mapApiTable = (table) => ({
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
  guests: table.diningSessions?.[0]?.customerCount || 0,
  sessionId: table.diningSessions?.[0]?.id,
  orderId: table.diningSessions?.[0]?.orders?.[0]?.orderCode,
  billAmount: table.diningSessions?.[0]?.orders?.reduce(
    (sum, order) => sum + Number(order.totalAmount || 0),
    0,
  ) || 0,
  billRequested: false,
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
  priority: null,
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
    status: item.status === 'PENDING' ? 'Pending'
      : item.status === 'COOKING' ? 'Cooking'
        : item.status === 'READY' ? 'Ready'
          : item.status === 'REJECTED' ? 'Spoiled' : 'Served',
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
  depositPaid: Number(reservation.depositAmount || 0),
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
  text: call.note || call.type,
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

  // Routing & Navigation State (Auth routes: /login, /signup, or / prototype)
  const [currentRoute, setCurrentRoute] = useState(getInitialRoute);

  const navigate = (route) => {
    setCurrentRoute(route);
    updateBrowserUrl(route);
  };

  useEffect(() => {
    const handleUrlChange = () => {
      setCurrentRoute(getInitialRoute());
    };
    window.addEventListener('popstate', handleUrlChange);
    window.addEventListener('hashchange', handleUrlChange);
    return () => {
      window.removeEventListener('popstate', handleUrlChange);
      window.removeEventListener('hashchange', handleUrlChange);
    };
  }, []);

  // Authentication & Role State (Always starts on Customer view unless authenticated as another role)
  const [currentUser, setCurrentUser] = useState(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [activeRole, setActiveRole] = useState('customer'); // 'customer' | 'kitchen' | 'waiter' | 'cashier' | 'manager' | 'admin'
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

  // Shared Customer Cart (SCR-CUST-03)
  const [cartItems, setCartItems] = useState([]);

  // Tables State (SCR-WAIT-01)
  const [tables, setTables] = useState([]);
  const activeTable = useMemo(() => {
    const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
    const requestedId = params.get('tableId');
    const requestedToken = params.get('qrToken') || params.get('qr') || params.get('token');
    const requestedNumber = params.get('table') || params.get('tableNumber');
    if (requestedId) return tables.find((table) => table.dbId === requestedId);
    if (requestedToken) {
      const tokenMatch = tables.find((table) => table.qrCodeToken === requestedToken);
      return tokenMatch;
    }
    if (requestedNumber) {
      const number = requestedNumber.match(/\d+/)?.[0];
      const normalized = number ? toUiTableId(number) : requestedNumber;
      return tables.find((table) => table.id === normalized);
    }
    return tables.find((table) => table.id === 'T05') || tables[0];
  }, [tables]);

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
    const response = await kitchenApi.getQueue();
    const tickets = normalizeList(response).map(mapApiKitchenTicket);
    setKdsTickets(tickets);
    return tickets;
  }, []);

  const refreshWaiterFloorData = useCallback(async () => {
    const [tableResponse, serviceCallResponse, queueResponse] = await Promise.all([
      tablesApi.getTables(),
      serviceCallsApi.getServiceCalls({ status: 'PENDING' }),
      kitchenApi.getQueue(),
    ]);
    const pendingCalls = normalizeList(serviceCallResponse).map(mapApiServiceCall);
    const pendingCallTables = new Set(pendingCalls.map((call) => call.tableId));
    const nextTables = normalizeList(tableResponse).map((table) => ({
      ...mapApiTable(table),
      billRequested: pendingCalls.some(
        (call) => call.tableId === toUiTableId(table.tableNumber) && call.type === 'REQUEST_BILL',
      ),
      hasPendingCall: pendingCallTables.has(toUiTableId(table.tableNumber)),
    }));
    const tickets = normalizeList(queueResponse).map(mapApiKitchenTicket);
    setTables(nextTables);
    setServiceCalls(pendingCalls);
    setKdsTickets(tickets);
    return { tables: nextTables, serviceCalls: pendingCalls, tickets };
  }, []);

  // Hydrate operational data for authenticated user
  const hydrateRoleData = useCallback(async (user) => {
    if (!user) return;
    const role = user.frontendRole || 'customer';
    try {
      if (['waiter', 'cashier', 'manager', 'admin'].includes(role)) {
        const tblRes = await tablesApi.getTables();
        setTables(normalizeList(tblRes).map(mapApiTable));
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
        setServiceCalls(normalizeList(serviceCallResult).map(mapApiServiceCall));
      }

      if (['kitchen', 'waiter', 'manager', 'cashier'].includes(role)) {
        const queueRes = await kitchenApi.getQueue();
        setKdsTickets(normalizeList(queueRes).map(mapApiKitchenTicket));
      }

      if (['cashier', 'waiter', 'manager'].includes(role)) {
        const promoRes = await billingApi.getActivePromotions().catch(() => []);
        setActivePromotions(Array.isArray(promoRes) ? promoRes : promoRes?.data || []);
      }

      if (['cashier', 'manager'].includes(role)) {
        const billRes = await billingApi.getBills();
        const billList = Array.isArray(billRes) ? billRes : billRes?.data || [];
        const paidBills = billList.filter((b) => b.status === 'PAID');
        setCashierSettledHistory(
          paidBills.map((b) => ({
            invoiceId: b.billCode,
            orderId: b.session?.sessionCode || b.sessionId,
            tableName: b.session?.table?.tableNumber || 'Table',
            area: b.session?.table ? `Floor ${b.session.table.floor}` : 'Main Hall',
            settledAt: new Date(b.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            cashierName: b.cashier?.fullName || 'Cashier',
            subtotal: Number(b.subtotalAmount),
            discountAmount: Number(b.discountAmount),
            finalTotal: Number(b.finalAmount),
            paymentMethod: b.payments?.[0]?.paymentMethod || 'CASH',
          }))
        );
      }

      if (['waiter', 'cashier', 'manager', 'admin'].includes(role)) {
        const serviceCallRes = await serviceCallsApi.getServiceCalls({ status: 'PENDING' });
        setServiceCalls(normalizeList(serviceCallRes).map(mapApiServiceCall));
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
            setActiveRole(me.frontendRole || 'customer');
            await hydrateRoleData(me);
          }
        } catch {
          tokenStorage.clear();
          if (mounted) {
            setCurrentUser(null);
            setActiveRole('customer');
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
    setActiveRole(targetRole);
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
    setActiveRole(data.user.frontendRole || 'customer');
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
    setCurrentUser(null);
    setActiveRole('customer');
    setCustomerScreen('menu');
    navigate('prototype');
    showToast('store.loggedOut');
  };

  // Service Call Actions (Customer -> Waiter)
  const refreshCustomerData = useCallback(async () => {
    if (!currentUser || currentUser.role !== 'CUSTOMER') return;
    const [reservationResult, orderResult, serviceCallResult, profileResult] = await Promise.all([
      reservationsApi.getReservations({ customerId: currentUser.id }),
      ordersApi.getOrders({ customerId: currentUser.id }),
      serviceCallsApi.getServiceCalls(),
      authApi.getMe(),
    ]);
    setReservations(normalizeList(reservationResult).map(mapApiReservation));
    setCustomerOrders(normalizeList(orderResult).map(mapApiOrder));
    setServiceCalls(normalizeList(serviceCallResult).map(mapApiServiceCall));
    setCurrentUser(profileResult);
  }, [currentUser]);

  const createCustomerServiceCall = async (type, note) => {
    if (!requireAuth(type === 'REQUEST_BILL' ? 'store.actions.requestBill' : 'store.actions.callWaiter')) return null;
    if (!activeTable?.dbId) {
      showToast({ key: 'store.serviceCallFailed', rawText: 'No database table is selected. Open the menu through a valid table QR code.' });
      return null;
    }
    try {
      const created = await serviceCallsApi.createServiceCall({ tableId: activeTable.dbId, type, note });
      setServiceCalls((prev) => [mapApiServiceCall(created), ...prev]);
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
    const calls = normalizeList(response).map(mapApiServiceCall);
    setServiceCalls(calls);
    return calls;
  }, []);

  // Settlement Recording (Cashier -> Manager & Admin Audit Trail)
  const recordSettlement = (amount, tableId, method = 'VietQR') => {
    setDailyGrossSales((prev) => prev + amount);
    setDailyTablesServed((prev) => prev + 1);

    // Append to Admin Audit Log (Task G)
    const newLog = {
      id: `LOG-${Date.now()}`,
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
      actorId: 'CSH-MAI-01',
      actionCategory: 'BILL_SETTLED',
      clientIp: '192.168.1.50',
      details: `Settled bill for ${tableId} (${amount.toLocaleString()} VND via ${method})`
    };
    setAuditLogs((logs) => [newLog, ...logs]);
  };

  // Request escalation from Cashier to Manager Queue (Void Dish, Discount Override)
  const requestCashierApproval = ({ type, category, urgency = 'High', title, table, amount, reason, details }) => {
    const newId = `APP-${Math.floor(110 + Math.random() * 880)}`;
    const currentTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const newApproval = {
      id: newId,
      type: type || 'Void Dish',
      category: category || (type === 'Void Dish' ? 'Billing' : 'Policy'),
      urgency: urgency || 'High',
      title: title || `${type} for ${table || 'Table'}`,
      requester: 'Mai Le',
      requesterRole: 'Cashier',
      timestamp: currentTime,
      table: table || 'Table 08',
      amount: amount || 0,
      reason: reason || 'Cashier requested managerial override',
      status: 'Pending',
      details: details || `POS Terminal escalation dispatched at ${currentTime}. Awaiting Manager authorization.`
    };
    setManagerApprovals((prev) => [newApproval, ...prev]);
    showToast({
      key: 'store.approvalDispatched',
      resolveParams: (l) => ({
        type: l.translateEnum('approvalType', newApproval.type),
        id: newId,
      }),
    });
    return newApproval;
  };

  // Settle Cashier Invoice with full accounting & audit trail
  const settleCashierInvoice = async ({
    tableId,
    tableName,
    orderId,
    subtotal,
    discountAmount = 0,
    discountDetail = 'None',
    finalTotal,
    paymentMethod = 'VietQR',
    itemsCount = 1,
    paymentRef
  }) => {
    const targetTable = tables.find((t) => t.id === tableId);
    const matchingTicket = kdsTickets.find((kt) => kt.tableId === tableId && kt.sessionId);
    let backendBillCode = null;

    if (matchingTicket?.sessionId) {
      try {
        const bill = await billingApi.createBill({ sessionId: matchingTicket.sessionId });
        backendBillCode = bill.billCode;
        const mappedMethod =
          paymentMethod === 'Cash'
            ? 'CASH'
            : paymentMethod === 'MoMo'
            ? 'MOMO'
            : paymentMethod === 'VNPay'
            ? 'VNPAY'
            : 'BANK_TRANSFER';
        await billingApi.processPayment(bill.id, {
          paymentMethod: mappedMethod,
          amountPaid: Number(bill.finalAmount || finalTotal),
          transactionCode: paymentRef || undefined,
        });
      } catch (err) {
        console.warn('[Operly] Backend bill settlement warning:', err.message);
      }
    }

    if (targetTable?.dbId) {
      tablesApi.updateTableStatus(targetTable.dbId, 'CLEANING').catch(() => {});
    }

    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const newInvoice = {
      invoiceId: backendBillCode || `INV-${dateStr}-${Math.floor(100 + Math.random() * 900)}`,
      orderId: orderId || `ORD-${Math.floor(1050 + Math.random() * 50)}`,
      tableName: tableName || `Table ${tableId}`,
      area: targetTable?.area || 'Main Hall',
      settledAt: timeStr,
      cashierName: currentUser?.fullName || 'Cashier',
      subtotal,
      discountAmount,
      discountDetail,
      finalTotal,
      paymentMethod,
      itemsCount,
      paymentRef: paymentRef || `${paymentMethod.toUpperCase()}-${Math.floor(100000 + Math.random() * 900000)}`
    };

    setCashierSettledHistory((prev) => [newInvoice, ...prev]);
    setCashierShiftSales((prev) => prev + finalTotal);
    recordSettlement(finalTotal, tableName || tableId, paymentMethod);

    // Transition table to Cleaning
    setTables((prev) =>
      prev.map((t) =>
        t.id === tableId
          ? {
              ...t,
              status: 'Cleaning',
              billAmount: null,
              billRequested: false,
              checkoutQueue: false,
              note: 'Settled (Needs sanitize & busing)'
            }
          : t
      )
    );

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
        partySize: Number(newRes.partySize || 2),
        reservationTime: isoTime,
        tableId: newRes.tableDbId || undefined,
        specialRequest: newRes.specialRequest || undefined,
      });
      const created = mapApiReservation(createdApi);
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
      showToast({ key: 'store.orderSubmissionFailed', rawText: 'No valid table QR context was found. Scan a table QR code and try again.' });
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
      const [orders, profile] = await Promise.all([
        ordersApi.getOrders({ customerId: currentUser.id }),
        authApi.getMe(),
      ]);
      setCustomerOrders(normalizeList(orders).map(mapApiOrder));
      setCurrentUser(profile);
      setCartItems([]);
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
        if (item.status === 'Ready') {
          list.push({
            ticketId: ticket.ticketId,
            tableId: ticket.tableId,
            orderId: ticket.orderId,
            item
          });
        }
      });
    });
    return list;
  }, [kdsTickets]);

  const markItemServed = async (ticketId, itemId) => {
    try {
      await kitchenApi.updateItemStatus(itemId, 'SERVED');
      await refreshKitchenQueue();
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

  // Manager Approval Actions (Optimistic UI + Toast Feedback)
  const approveRequest = (id, notes = '') => {
    const target = managerApprovals.find((a) => a.id === id);
    if (!target) return;
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const decisionNotes = notes.trim() || 'Approved by Duty Manager';

    setManagerApprovals((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              status: 'Approved',
              processedAt: nowTime,
              processedBy: 'Nam Hoang (Manager)',
              notes: decisionNotes
            }
          : item
      )
    );

    setSelectedApproval((prev) =>
      prev && prev.id === id
        ? {
            ...prev,
            status: 'Approved',
            processedAt: nowTime,
            processedBy: 'Nam Hoang (Manager)',
            notes: decisionNotes
          }
        : prev
    );

    // Append to immutable audit trail (SCR-ADM-02)
    const newLog = {
      id: `LOG-${Date.now()}`,
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
      actorId: 'MGR-NAM-01',
      actionCategory: 'MANAGER_APPROVAL',
      clientIp: '192.168.1.15',
      details: `Approved ${target.type} (${target.title}) | Urgency: ${target.urgency} | Notes: ${decisionNotes}`
    };
    setAuditLogs((logs) => [newLog, ...logs]);

    showToast({
      key: 'store.requestApproved',
      resolveParams: (ctx) => ({
        type: ctx.translateBackendText(target.type),
        id: target.id,
      }),
    });
  };

  const rejectRequest = (id, notes = '') => {
    const target = managerApprovals.find((a) => a.id === id);
    if (!target) return;
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const decisionNotes = notes.trim() || 'Rejected by Duty Manager (Policy Violation)';

    setManagerApprovals((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              status: 'Rejected',
              processedAt: nowTime,
              processedBy: 'Nam Hoang (Manager)',
              notes: decisionNotes
            }
          : item
      )
    );

    setSelectedApproval((prev) =>
      prev && prev.id === id
        ? {
            ...prev,
            status: 'Rejected',
            processedAt: nowTime,
            processedBy: 'Nam Hoang (Manager)',
            notes: decisionNotes
          }
        : prev
    );

    const newLog = {
      id: `LOG-${Date.now()}`,
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
      actorId: 'MGR-NAM-01',
      actionCategory: 'MANAGER_REJECTION',
      clientIp: '192.168.1.15',
      details: `Rejected ${target.type} (${target.title}) | Notes: ${decisionNotes}`
    };
    setAuditLogs((logs) => [newLog, ...logs]);

    showToast({
      key: 'store.requestRejected',
      resolveParams: (ctx) => ({
        type: ctx.translateBackendText(target.type),
        id: target.id,
      }),
    });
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

  // Simulate incoming urgent approval request
  const addSimulatedUrgentApproval = () => {
    const newId = `APP-${Math.floor(105 + Math.random() * 90)}`;
    const samples = [
      {
        type: 'Void Dish',
        category: 'Billing',
        urgency: 'High',
        title: 'Void Dish: Vegan Mushroom Hotpot (Table T07)',
        requester: 'Van B',
        requesterRole: 'Waiter',
        table: 'Table 07',
        amount: 220000,
        reason: 'Guest changed selection to Seafood Hotpot before cooking began',
        details: 'Order #ORD-1049. Kitchen confirmed preparation not started; zero food waste incurred.'
      },
      {
        type: 'Discount Override',
        category: 'Policy',
        urgency: 'Critical',
        title: 'VIP Birthday Voucher 45% Override (Table T02)',
        requester: 'Mai Le',
        requesterRole: 'Cashier',
        table: 'Table 02',
        amount: 540000,
        reason: 'VIP Diamond member birthday month voucher attached',
        details: 'Exceeds standard 40% discount cap (PRD Rule 7). Requires Manager passcode override to release POS settlement.'
      },
      {
        type: 'Urgent Procurement',
        category: 'Inventory',
        urgency: 'Critical',
        title: 'Urgent Requisition: 10 Bottles Red Wine Cabernet',
        requester: 'Thao Vy Pham',
        requesterRole: 'Bartender',
        supplier: 'Wine Import VN',
        amount: 3200000,
        reason: 'Bar stock depleted due to 2 unexpected walk-in banquet tables',
        details: 'Supplier dispatch ready within 30 minutes upon purchase authorization.'
      }
    ];

    const pick = samples[Math.floor(Math.random() * samples.length)];
    const newReq = {
      ...pick,
      id: newId,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      status: 'Pending'
    };

    setManagerApprovals((prev) => [newReq, ...prev]);
    showToast({
      key: 'store.urgentManagerAlert',
      resolveParams: (ctx) => ({
        type: ctx.translateBackendText(pick.type),
        id: newId,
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

  // Reset entire state back to mock baseline
  const resetAllPrototypeData = () => {
    void loadPublicMenu();
    setKdsTickets([]);
    setRecipeBOM(MOCK_RECIPE_BOM);
    setStaffAccounts(MOCK_STAFF_ACCOUNTS);
    setAuditLogs(MOCK_AUDIT_LOGS);
    setCartItems([]);
    setServiceCalls([]);
    setDailyGrossSales(MOCK_MANAGER_METRICS.grossSales);
    setDailyTablesServed(MOCK_MANAGER_METRICS.tablesServed);
    setCustomerScreen('menu');
    setManagerTab('overview');
    setManagerApprovals(MOCK_MANAGER_APPROVALS);
    setTeamRoster(MOCK_TEAM_DUTY_ROSTER);
    setSelectedApproval(null);
    setIsApprovalDrawerOpen(false);
    setAdminTab('fi-dashboard');
    setReservations([]);
    setCustomerOrders([]);
    setCashierSettledHistory(MOCK_CASHIER_SETTLED_HISTORY);
    setCashierShiftSales(18450000);
    showToast('store.prototypeReset');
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
        addSimulatedUrgentApproval,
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
        customerOrders,
        refreshCustomerData,
        createCustomerServiceCall,
        refreshServiceCalls,
        refreshKitchenQueue,
        refreshWaiterFloorData,
        kdsTickets,
        advanceTicketItemStatus,
        bumpAllTicketItems,
        logSpoilage,
        menuItems,
        toggle86Item,
        readyDishesList,
        markItemServed,
        resetTableToAvailable,
        resetAllPrototypeData,
        toastMessage,
        showToast,
        serviceCalls,
        dismissServiceCall,
        dailyGrossSales,
        dailyTablesServed,
        recordSettlement,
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

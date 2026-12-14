import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useMockStore } from '../store/mockStore';
import { useLanguage } from '../context/LanguageContext';
import { billingApi, ordersApi, approvalsApi } from '../api/client';

const PAID_SPLIT_ITEMS_STORAGE_KEY = 'operly_cashier_paid_split_items_v1';

const readPaidSplitItemsMap = () => {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return {};
    const raw = window.sessionStorage.getItem(PAID_SPLIT_ITEMS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
};

const writePaidSplitItemsMap = (map) => {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    window.sessionStorage.setItem(PAID_SPLIT_ITEMS_STORAGE_KEY, JSON.stringify(map || {}));
  } catch {
    // Ignore storage quota / private mode failures
  }
};

const summarizeBill = (bill) => {
  if (!bill) return null;
  const effectivePaid = (bill.payments || [])
    .filter((p) => p.status === 'SUCCESS')
    .reduce((sum, p) => sum + Math.max(0, Number(p.amountPaid || 0) - Number(p.changeAmount || 0)), 0);
  const finalAmount = Number(bill.finalAmount ?? bill.subtotalAmount ?? 0);
  const remainingBalance =
    bill.remainingBalance !== undefined
      ? Math.max(0, Number(bill.remainingBalance))
      : Math.max(0, finalAmount - effectivePaid);
  const paidAmount =
    bill.remainingBalance !== undefined
      ? Math.max(0, finalAmount - remainingBalance)
      : effectivePaid;
  return {
    ...bill,
    paidAmount,
    remainingBalance,
  };
};

// Modular Cashier Components
import { CashierHeader } from '../components/cashier/CashierHeader';
import { CashierBillQueue } from '../components/cashier/CashierBillQueue';
import { CashierInvoicePanel } from '../components/cashier/CashierInvoicePanel';
import { CashierSettlementPanel } from '../components/cashier/CashierSettlementPanel';
import { CashierPaymentModal } from '../components/cashier/CashierPaymentModal';
import { CashierReceiptModal } from '../components/cashier/CashierReceiptModal';
import { CashierApprovalRequestModal } from '../components/cashier/CashierApprovalRequestModal';
import { CashierHistoryDrawer } from '../components/cashier/CashierHistoryDrawer';
import { StaffShiftAttendanceControl } from '../components/StaffShiftAttendanceControl';

/**
 * CashierPOSScreen (SCR-POS-01)
 * High-performance, 3-column orchestrator for Cashier POS billing terminal.
 * Connects 9 modular sub-components with shared store state, enforces
 * PRD Rule 6 (cooking blocker) and PRD Rule 7 (40% discount cap),
 * and provides seamless escalation to Manager Approvals Queue.
 */
export const CashierPOSScreen = () => {
  const { t, formatCurrency, translateDishName } = useLanguage();
  const {
    currentUser,
    tables,
    kdsTickets,
    menuItems,
    activePromotions,
    cashierSettledHistory,
    setCashierSettledHistory,
    cashierShiftSales,
    setCashierShiftSales,
    settleCashierInvoice,
    requestCashierApproval,
    refreshWaiterFloorData,
    showToast
  } = useMockStore();

  // Active table selection
  const [selectedTableId, setSelectedTableId] = useState('T08');

  // Customer Loyalty & Coupon state
  const [memberProfile, setMemberProfile] = useState(null);
  const [appliedCoupon, setAppliedCoupon] = useState(() =>
    activePromotions?.[0]
      ? {
          code: activePromotions[0].code,
          discountPct: activePromotions[0].discountPercent || 0,
          discountAmount: Number(activePromotions[0].discountAmount || 0),
          minOrder: Number(activePromotions[0].minOrderAmount || 0),
        }
      : null
  );

  // Modals and Drawers visibility
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [isApprovalModalOpen, setIsApprovalModalOpen] = useState(false);
  const [isHistoryDrawerOpen, setIsHistoryDrawerOpen] = useState(false);
  const [isSplitBillOpen, setIsSplitBillOpen] = useState(false);
  const [splitMode, setSplitMode] = useState('guests');
  const [splitGuestCount, setSplitGuestCount] = useState(2);
  const [splitItemQuantities, setSplitItemQuantities] = useState({});
  const [paymentTargetAmount, setPaymentTargetAmount] = useState(null);
  const [paidItemQuantitiesByBillId, setPaidItemQuantitiesByBillId] = useState(() => readPaidSplitItemsMap());
  const [pendingSplitItemAllocation, setPendingSplitItemAllocation] = useState(null);

  useEffect(() => {
    writePaidSplitItemsMap(paidItemQuantitiesByBillId);
  }, [paidItemQuantitiesByBillId]);

  // Modal payload payloads
  const [approvalModalData, setApprovalModalData] = useState({});
  const [activeReceiptData, setActiveReceiptData] = useState(null);
  const [sendingEInvoiceIds, setSendingEInvoiceIds] = useState({});
  const [sentEInvoiceEmails, setSentEInvoiceEmails] = useState({});
  const [pendingBill, setPendingBill] = useState(null);
  const [isPreparingBill, setIsPreparingBill] = useState(false);
  const [sessionOrders, setSessionOrders] = useState([]);
  const [sessionBillsBySessionId, setSessionBillsBySessionId] = useState({});
  const [approvals, setApprovals] = useState([]);

  useEffect(() => {
    const refresh = () => refreshWaiterFloorData().catch((error) => {
      console.warn('[Operly] Cashier live data refresh failed:', error?.message);
    });
    refresh();
    const timer = window.setInterval(refresh, 10000);
    return () => window.clearInterval(timer);
  }, [refreshWaiterFloorData]);

  // Tables awaiting settlement (Occupied, billRequested, or checkoutQueue)
  const settlementTables = useMemo(() => {
    return tables.filter(
      (t) => !t.isSecondaryMergedTable && (t.status === 'Occupied' || t.checkoutQueue || t.billRequested)
    );
  }, [tables]);

  const activeTableId = settlementTables.some((t) => t.id === selectedTableId)
    ? selectedTableId
    : settlementTables[0]?.id || selectedTableId;

  const selectedTable = tables.find((t) => t.id === activeTableId) || tables[0];

  const activeSessionIds = useMemo(
    () => tables.filter((table) => table.sessionId && table.status !== 'Available').map((table) => table.sessionId),
    [tables],
  );
  const activeSessionKey = activeSessionIds.join(',');

  const refreshSessionBills = useCallback(async () => {
    const sessionIds = [...new Set(activeSessionIds)];
    if (sessionIds.length === 0) {
      setSessionBillsBySessionId({});
      return {};
    }
    const responses = await Promise.all(
      sessionIds.map((sessionId) => billingApi.getBills({ sessionId })),
    );
    const nextMap = {};
    const closedBillIds = [];
    responses.forEach((res, idx) => {
      const sid = sessionIds[idx];
      const list = Array.isArray(res) ? res : res?.data || [];
      list.forEach((bill) => {
        if (bill?.id && ['PAID', 'VOIDED', 'CANCELLED'].includes(bill.status)) {
          closedBillIds.push(bill.id);
        }
      });
      const activeBill = list.find((bill) => ['UNPAID', 'PARTIALLY_PAID'].includes(bill.status));
      if (activeBill) {
        nextMap[sid] = summarizeBill(activeBill);
      }
    });
    if (closedBillIds.length > 0) {
      setPaidItemQuantitiesByBillId((prev) => {
        let changed = false;
        const next = { ...prev };
        closedBillIds.forEach((billId) => {
          if (next[billId]) {
            delete next[billId];
            changed = true;
          }
        });
        return changed ? next : prev;
      });
    }
    setSessionBillsBySessionId(nextMap);
    return nextMap;
  }, [activeSessionKey]);

  useEffect(() => {
    const sessionId = selectedTable?.sessionId;
    if (!sessionId) {
      setPendingBill(null);
      return;
    }
    const knownBill = sessionBillsBySessionId[sessionId];
    setPendingBill(knownBill || null);
  }, [selectedTable?.sessionId, sessionBillsBySessionId]);

  const refreshApprovals = useCallback(async () => {
    try {
      const res = await approvalsApi.list();
      const list = Array.isArray(res) ? res : res?.data || res?.items || [];
      setApprovals(list);
    } catch {
      // ignore approval polling error if offline
    }
  }, []);

  useEffect(() => {
    const sessionIds = new Set(activeSessionIds);
    setSessionOrders([]);
    if (sessionIds.size === 0) {
      setSessionBillsBySessionId({});
      refreshApprovals();
      return undefined;
    }
    let cancelled = false;
    const refreshOrdersAndBills = async () => {
      try {
        const [orderResponses] = await Promise.all([
          Promise.all(
            [...sessionIds].map((sessionId) => ordersApi.getOrders({ sessionId, limit: 100 })),
          ),
          refreshSessionBills().catch(() => null),
          refreshApprovals().catch(() => null),
        ]);
        const orders = orderResponses.flatMap((response) =>
          Array.isArray(response) ? response : response?.data || [],
        );
        if (!cancelled) setSessionOrders(orders);
      } catch (error) {
        if (!cancelled) showToast(error?.message || 'Could not load this table’s order items.');
      }
    };
    refreshOrdersAndBills();
    const timer = window.setInterval(refreshOrdersAndBills, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeSessionKey, refreshSessionBills, refreshApprovals, showToast]);

  // Load billable line items from the active dining session's orders API.
  // The kitchen queue omits served items, so it is not a billing source.
  const getTableInvoiceItems = (tableId) => {
    const sessionId = tables.find((table) => table.id === tableId)?.sessionId;
    if (!sessionId) return [];
    return sessionOrders
    .filter((order) => order.sessionId === sessionId && order.status !== 'CANCELLED')
    .flatMap((order) => (order.orderItems || [])
      .filter((item) => !['CANCELLED', 'VOIDED', 'REJECTED'].includes(item.itemStatus))
      .map((item) => ({
        id: item.id,
        name: item.menuItem?.name || 'Dish',
        quantity: item.quantity,
        price: Number(item.unitPrice || 0),
        status: item.itemStatus === 'SERVED' ? 'Served'
          : item.itemStatus === 'READY' ? 'Ready'
            : item.itemStatus === 'COOKING' ? 'Cooking'
              : 'Pending',
        modifier: item.notes || '',
      })));
  };

  const invoiceItems = getTableInvoiceItems(activeTableId);
  const subtotal = invoiceItems.reduce((acc, item) => acc + item.price * item.quantity, 0);

  const remainingSplitItems = useMemo(() => {
    const paidMap = pendingBill?.id ? (paidItemQuantitiesByBillId[pendingBill.id] || {}) : {};
    return invoiceItems
      .map((item) => {
        const paidQty = Math.max(0, Number(paidMap[item.id] || 0));
        const remainingQty = Math.max(0, Number(item.quantity || 0) - paidQty);
        return {
          ...item,
          paidQty,
          remainingQty,
        };
      })
      .filter((item) => item.remainingQty > 0);
  }, [invoiceItems, pendingBill?.id, paidItemQuantitiesByBillId]);

  // Check if any line items are currently cooking or pending
  const hasUnservedCooking = invoiceItems.some(
    (item) => item.status === 'Cooking' || item.status === 'Pending'
  );

  // Match Manager Approvals (Discount Override & Void Dish) strictly scoped to the selected active session
  const selectedTableApprovals = useMemo(() => {
    if (!selectedTable?.sessionId || !Array.isArray(approvals) || approvals.length === 0) return [];
    const activeSessionId = String(selectedTable.sessionId).toLowerCase();
    const targetCode = String(selectedTable.id || '').toUpperCase();
    const targetDigits = targetCode.match(/\d+/)?.[0]?.padStart(2, '0');

    const matchingSessionOrders = sessionOrders.filter((o) => o.sessionId === selectedTable.sessionId);
    const earliestOrderMs = matchingSessionOrders.reduce((min, o) => {
      const tMs = o.session?.startTime
        ? new Date(o.session.startTime).getTime()
        : o.createdAt
          ? new Date(o.createdAt).getTime()
          : Infinity;
      return Number.isFinite(tMs) && tMs < min ? tMs : min;
    }, Infinity);
    const sessionStartMs = selectedTable.sessionStartTime
      ? new Date(selectedTable.sessionStartTime).getTime()
      : Number.isFinite(earliestOrderMs)
        ? earliestOrderMs
        : null;

    return approvals
      .filter((req) => {
        if (req.sessionId) {
          return String(req.sessionId).toLowerCase() === activeSessionId;
        }

        const ts = req.timestamp ? new Date(req.timestamp).getTime() : 0;
        if (sessionStartMs !== null && Number.isFinite(ts) && ts < sessionStartMs) {
          return false;
        }

        const reqCode = String(req.tableCode || '').toUpperCase();
        if (reqCode && targetCode && reqCode === targetCode) return true;

        const src = `${req.table || ''} ${req.title || ''}`.toUpperCase();
        if (targetCode && src.includes(targetCode)) return true;
        if (targetDigits) {
          const parenMatch = src.match(/\(([^)]+)\)\s*$/);
          const token = parenMatch ? parenMatch[1] : String(req.table || '');
          const num = token.match(/\d+/)?.[0]?.padStart(2, '0');
          return Boolean(num && num === targetDigits);
        }
        return false;
      })
      .sort(
        (a, b) =>
          new Date(b.processedAt || b.timestamp || 0).getTime() -
          new Date(a.processedAt || a.timestamp || 0).getTime(),
      );
  }, [approvals, selectedTable, sessionOrders]);

  const discountApprovals = useMemo(
    () => selectedTableApprovals.filter((r) => /discount|giảm giá/i.test(`${r.type || ''} ${r.title || ''}`)),
    [selectedTableApprovals],
  );
  const voidApprovals = useMemo(
    () => selectedTableApprovals.filter((r) => /void|hủy món/i.test(`${r.type || ''} ${r.title || ''}`)),
    [selectedTableApprovals],
  );

  const latestDiscountApproval = discountApprovals[0] || null;
  const approvedDiscountApproval =
    discountApprovals.find((r) => String(r.status || '').toUpperCase() === 'APPROVED') || null;
  const rejectedDiscountApproval =
    latestDiscountApproval && String(latestDiscountApproval.status || '').toUpperCase() === 'REJECTED'
      ? latestDiscountApproval
      : null;

  const latestVoidApproval = voidApprovals[0] || null;
  const approvedVoidApproval =
    latestVoidApproval && String(latestVoidApproval.status || '').toUpperCase() === 'APPROVED'
      ? latestVoidApproval
      : null;
  const rejectedVoidApproval =
    latestVoidApproval && String(latestVoidApproval.status || '').toUpperCase() === 'REJECTED'
      ? latestVoidApproval
      : null;

  // Discount calculations (PRD Rule 7: 40% cap unless Manager Override approved)
  const memberDiscountPct = memberProfile ? memberProfile.tierDiscountPct : 0;
  const couponDiscountPct = appliedCoupon ? appliedCoupon.discountPct : 0;
  const rawTotalDiscountPct = memberDiscountPct + couponDiscountPct;
  const overridePct = approvedDiscountApproval?.extractedDiscountPct ?? null;
  const overrideFixedAmt = approvedDiscountApproval?.extractedDiscountAmount ?? null;
  const hasManagerDiscountOverride = Boolean(approvedDiscountApproval);
  const overrideDiscountAmount = hasManagerDiscountOverride
    ? overridePct !== null
      ? Math.round((subtotal * Math.min(100, Number(overridePct))) / 100)
      : Math.min(subtotal, Math.round(Number(overrideFixedAmt || 0)))
    : 0;
  const effectiveDiscountPct = hasManagerDiscountOverride
    ? overridePct !== null
      ? Number(overridePct)
      : subtotal > 0
        ? Math.round((overrideDiscountAmount / subtotal) * 100)
        : 0
    : Math.min(rawTotalDiscountPct, 40);
  const totalDiscountAmount = hasManagerDiscountOverride
    ? overrideDiscountAmount
    : Math.round((subtotal * effectiveDiscountPct) / 100);
  const totalPayable = Math.max(0, subtotal - totalDiscountAmount);
  const roundedPayable = Math.round(totalPayable / 1000) * 1000;

  const resolveOrCreateActiveBill = async (sessionId) => {
    const existingRes = await billingApi.getBills({ sessionId });
    const existingList = Array.isArray(existingRes) ? existingRes : existingRes?.data || [];
    const activeBill = existingList.find((bill) => ['UNPAID', 'PARTIALLY_PAID'].includes(bill.status));
    if (activeBill?.id) {
      const normalized = summarizeBill(activeBill);
      setPendingBill(normalized);
      setSessionBillsBySessionId((prev) => ({ ...prev, [sessionId]: normalized }));
      return normalized;
    }

    const eligibleCouponCode =
      !hasManagerDiscountOverride && appliedCoupon?.code && subtotal >= Number(appliedCoupon.minOrder || 0)
        ? appliedCoupon.code
        : undefined;
    const createdBill = summarizeBill(await billingApi.createBill({
      sessionId,
      ...(eligibleCouponCode ? { promotionCode: eligibleCouponCode } : {}),
      ...(memberProfile?.id ? { customerId: memberProfile.id } : {}),
    }));
    setPendingBill(createdBill);
    setSessionBillsBySessionId((prev) => ({ ...prev, [sessionId]: createdBill }));
    return createdBill;
  };

  // Handler: Initiate Payment Flow
  const handleProceedPayment = async () => {
    if (hasUnservedCooking) {
      showToast('cashier.blockedCookingToast');
      return;
    }
    const sessionId = selectedTable?.sessionId || kdsTickets.find((ticket) => ticket.tableId === activeTableId)?.sessionId;
    if (!sessionId) {
      showToast('cashier.noActiveSessionToast');
      return;
    }
    setIsPreparingBill(true);
    try {
      await resolveOrCreateActiveBill(sessionId);
      setPendingSplitItemAllocation(null);
      setPaymentTargetAmount(computedPayableAmount);
      setIsPaymentModalOpen(true);
    } catch (error) {
      showToast(error?.message || t('cashier.couldNotCreateBillToast'));
    } finally {
      setIsPreparingBill(false);
    }
  };

  const handleOpenSplitBill = async () => {
    if (hasUnservedCooking) return showToast('cashier.blockedCookingToast');
    const sessionId = selectedTable?.sessionId || kdsTickets.find((ticket) => ticket.tableId === activeTableId)?.sessionId;
    if (!sessionId) return showToast('cashier.noActiveSessionToast');
    setIsPreparingBill(true);
    try {
      await resolveOrCreateActiveBill(sessionId);
    } catch (error) {
      showToast(error?.message || t('cashier.couldNotCreateSplitBillToast'));
      return;
    } finally {
      setIsPreparingBill(false);
    }
    setPendingSplitItemAllocation(null);
    setSplitItemQuantities({});
    setSplitMode('guests');
    setIsSplitBillOpen(true);
  };

  const startSplitPayment = () => {
    const billSubtotal = Number(subtotal || pendingBill?.subtotalAmount || 0);
    const billDiscount = Number(totalDiscountAmount || 0);
    const balance = Number(computedPayableAmount || 0);
    let amount = 0;
    if (splitMode === 'guests') {
      setPendingSplitItemAllocation(null);
      amount = Math.min(balance, Math.round(balance / Math.max(1, Number(splitGuestCount))));
    } else {
      const selectedQuantities = {};
      const selectedSubtotal = remainingSplitItems.reduce((sum, item) => {
        const requested = Math.floor(Number(splitItemQuantities[item.id] || 0));
        const clamped = Math.max(0, Math.min(item.remainingQty, requested));
        if (clamped > 0) {
          selectedQuantities[item.id] = clamped;
        }
        return sum + item.price * clamped;
      }, 0);
      const discountedShare = selectedSubtotal - (billSubtotal ? billDiscount * selectedSubtotal / billSubtotal : 0);
      amount = Math.min(balance, Math.round(discountedShare));
      if (amount > 0 && pendingBill?.id) {
        setPendingSplitItemAllocation({ billId: pendingBill.id, quantities: selectedQuantities });
      }
    }
    if (amount <= 0) {
      setPendingSplitItemAllocation(null);
      return showToast('cashier.invalidSplitShareToast');
    }
    setPaymentTargetAmount(amount);
    setIsSplitBillOpen(false);
    setIsPaymentModalOpen(true);
  };

  // Handler: Confirm Payment Settlement
  const handleConfirmPayment = async ({ method, amountPaid, cashReceived, changeDue, paymentRef }) => {

    const discountDetail = hasManagerDiscountOverride
      ? `Manager Override (${effectiveDiscountPct}%)`
      : memberProfile && appliedCoupon
      ? `${memberProfile.tier} (${memberDiscountPct}%) + ${appliedCoupon.code} (${couponDiscountPct}%) [Capped 40%]`
      : memberProfile
      ? `${memberProfile.tier} Member (${memberDiscountPct}%)`
      : appliedCoupon
      ? `${appliedCoupon.code} Voucher (${couponDiscountPct}%)`
      : 'None';

    try {
      const newInvoice = await settleCashierInvoice({
        bill: pendingBill,
        tableId: activeTableId,
        tableName: selectedTable.name,
        orderId: selectedTable.orderId,
        subtotal,
        discountAmount: totalDiscountAmount,
        discountDetail,
        finalTotal: amountPaid,
        cashReceived,
        changeDue,
        paymentMethod: method,
        itemsCount: invoiceItems.length,
        paymentRef,
      });

      setIsPaymentModalOpen(false);
      const isFullyPaid =
        newInvoice.remainingBalance <= 0 ||
        newInvoice.billStatus === 'PAID' ||
        Boolean(newInvoice.sessionClosed);

      if (!isFullyPaid && pendingBill) {
        if (pendingSplitItemAllocation?.billId === pendingBill.id) {
          const allocated = pendingSplitItemAllocation.quantities || {};
          setPaidItemQuantitiesByBillId((prev) => {
            const currentBillMap = prev[pendingBill.id] || {};
            const nextBillMap = { ...currentBillMap };
            Object.entries(allocated).forEach(([itemId, qty]) => {
              const numericQty = Number(qty || 0);
              if (numericQty > 0) {
                nextBillMap[itemId] = Number(nextBillMap[itemId] || 0) + numericQty;
              }
            });
            return {
              ...prev,
              [pendingBill.id]: nextBillMap,
            };
          });
        }
        const updatedPartialBill = summarizeBill({
          ...pendingBill,
          remainingBalance: newInvoice.remainingBalance,
          status: 'PARTIALLY_PAID',
        });
        setPendingBill(updatedPartialBill);
        if (pendingBill.sessionId) {
          setSessionBillsBySessionId((prev) => ({ ...prev, [pendingBill.sessionId]: updatedPartialBill }));
        }
      } else {
        const settledBillId = pendingBill?.id || pendingSplitItemAllocation?.billId;
        const settledSessionId = pendingBill?.sessionId || selectedTable?.sessionId;
        if (settledBillId) {
          setPaidItemQuantitiesByBillId((prev) => {
            if (!prev[settledBillId]) return prev;
            const next = { ...prev };
            delete next[settledBillId];
            return next;
          });
        }
        if (settledSessionId) {
          setSessionBillsBySessionId((prev) => {
            if (!prev[settledSessionId]) return prev;
            const next = { ...prev };
            delete next[settledSessionId];
            return next;
          });
          setSessionOrders((prev) => prev.filter((order) => order.sessionId !== settledSessionId));
        }
        setPendingBill(null);
      }
      setPendingSplitItemAllocation(null);
      await Promise.allSettled([
        refreshSessionBills(),
        refreshWaiterFloorData(),
      ]);
      setPaymentTargetAmount(null);
      setActiveReceiptData({
        ...newInvoice,
        items: invoiceItems,
        cashReceived,
        changeDue,
        member: memberProfile
      });
      setIsReceiptModalOpen(true);
    } catch (error) {
      showToast(error?.message || 'Payment failed. No payment was recorded.');
    }
  };

  // Handler: Open Void Dish escalation modal
  const handleRequestVoidDish = (itemData) => {
    setApprovalModalData({
      type: 'Void Dish',
      table: itemData.table || selectedTable.name,
      sessionId: selectedTable?.sessionId,
      orderId: itemData.orderId || selectedTable.orderId,
      item: itemData.item
    });
    setIsApprovalModalOpen(true);
  };

  // Handler: Open Discount Override escalation modal
  const handleRequestDiscountOverride = (overrideData) => {
    setApprovalModalData({
      type: 'Discount Override',
      table: overrideData.table || selectedTable.name,
      sessionId: selectedTable?.sessionId,
      orderId: overrideData.orderId || selectedTable.orderId,
      subtotal: overrideData.subtotal || subtotal
    });
    setIsApprovalModalOpen(true);
  };

  // Handler: Submit escalation to Manager Queue
  const handleApprovalSubmit = async (payload) => {
    try {
      await requestCashierApproval(payload);
      await refreshApprovals();
      setIsApprovalModalOpen(false);
    } catch (error) {
      showToast(error?.message || 'Could not send approval request.');
    }
  };

  const handleSendEInvoice = async (recipientEmail) => {
    const billId = activeReceiptData?.billId;
    if (!billId) {
      showToast('This receipt has no backend bill ID, so an e-invoice cannot be sent.');
      return;
    }
    setSendingEInvoiceIds((current) => ({ ...current, [billId]: true }));
    try {
      await billingApi.sendEInvoice(billId, recipientEmail);
      setSentEInvoiceEmails((current) => ({ ...current, [billId]: recipientEmail }));
      showToast(`E-invoice sent to ${recipientEmail}`);
    } catch (error) {
      showToast(error?.message || 'Unable to send e-invoice. Check the email address and SMTP settings.');
    } finally {
      setSendingEInvoiceIds((current) => ({ ...current, [billId]: false }));
    }
  };

  // Handler: View past receipt from History drawer
  const handleSelectHistoryReceipt = async (historyInv) => {
    try {
      const bill = await billingApi.getBill(historyInv.id);
      setActiveReceiptData({
      billId: bill.id,
      invoiceId: historyInv.invoiceId,
      orderId: historyInv.orderId,
      tableName: historyInv.tableName,
      area: historyInv.area,
      cashierName: historyInv.cashierName,
      items: (bill.session?.orders || []).flatMap((order) => order.orderItems || [])
      .filter((item) => !['CANCELLED', 'VOIDED', 'REJECTED'].includes(item.itemStatus))
      .map((item) => ({
        name: item.menuItem?.name || 'Item', quantity: item.quantity,
        price: Number(item.unitPrice || 0), status: item.itemStatus || 'SERVED',
      })),
      subtotal: historyInv.subtotal,
      discountAmount: historyInv.discountAmount,
      discountDetail: historyInv.discountDetail,
      finalTotal: historyInv.finalTotal,
      paymentMethod: historyInv.paymentMethod,
      paymentRef: historyInv.paymentRef,
      cashReceived: historyInv.finalTotal,
      changeDue: 0,
      member: bill.loyaltyCustomer ? {
        id: bill.loyaltyCustomer.id,
        name: bill.loyaltyCustomer.fullName,
        email: bill.loyaltyCustomer.email,
        tier: bill.loyaltyCustomer.loyaltyTier,
      } : null
      });
      setIsHistoryDrawerOpen(false);
      setIsReceiptModalOpen(true);
    } catch (error) {
      showToast(error?.message || 'Unable to load this receipt.');
    }
  };

  const handleHistoryRefund = async (historyInv, payload) => {
    try {
      await billingApi.createRefund(historyInv.paymentId, payload);
      const summary = await billingApi.getShiftSummary();
      setCashierSettledHistory((summary.bills || []).map((bill) => ({
        ...bill,
        invoiceId: bill.billCode,
        id: bill.id,
        tableName: bill.tableName,
        tableCode: bill.tableCode,
        area: bill.areaName,
        areaName: bill.areaName,
        settledAt: new Date(bill.updatedAt || bill.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        cashierName: bill.cashier?.fullName || 'Cashier',
        subtotal: Number(bill.subtotalAmount || 0),
        discountAmount: Number(bill.discountAmount || 0),
        discountLabel: bill.discountLabel || '',
        discountDetail: bill.discountLabel || '',
        finalTotal: Number(bill.finalAmount || 0),
        paymentMethod: bill.payments?.[0]?.paymentMethod || 'CASH',
        paymentRef: bill.payments?.[0]?.transactionCode || '',
        paymentId: bill.payments?.find((payment) => ['SUCCESS', 'REFUNDED'].includes(payment.status))?.id,
        refundableAmount: (bill.payments || []).reduce((total, payment) => total + Math.max(0, Number(payment.amountPaid || 0) - Number(payment.changeAmount || 0) - (payment.refunds || []).reduce((r, refund) => r + Number(refund.amount || 0), 0)), 0),
      })));
      setCashierShiftSales(Number(summary.salesTotal || 0));
      await refreshWaiterFloorData();
      showToast('Refund recorded. The shift total and audit log have been updated.');
      return true;
    } catch (error) {
      showToast(error?.message || 'Could not refund this transaction.');
      return false;
    }
  };

  const getTablePaymentSummary = (tableId) => {
    const tbl = tables.find((table) => table.id === tableId);
    const summary = tbl?.sessionId ? sessionBillsBySessionId[tbl.sessionId] : null;
    if (!summary) return null;
    return {
      status: summary.status,
      paidAmount: Number(summary.paidAmount || 0),
      discountAmount: Number(summary.discountAmount || 0),
      remainingBalance: Number(summary.remainingBalance ?? summary.finalAmount ?? 0),
      finalAmount: Number(summary.finalAmount ?? 0),
    };
  };

  const selectedPaymentSummary = getTablePaymentSummary(activeTableId);
  const alreadyPaidAmountOnSelected = Math.max(0, Number(selectedPaymentSummary?.paidAmount || 0));
  const totalAfterDiscountOnSelected = Math.max(0, subtotal - totalDiscountAmount);
  const rawPayableOnSelected = Math.max(0, totalAfterDiscountOnSelected - alreadyPaidAmountOnSelected);
  const computedPayableAmount =
    alreadyPaidAmountOnSelected > 0 || hasManagerDiscountOverride
      ? Math.round(rawPayableOnSelected)
      : Math.round(rawPayableOnSelected / 1000) * 1000;

  const splitModalRemainingBalance = computedPayableAmount;
  const splitModalPaidAmount = alreadyPaidAmountOnSelected;

  return (
    <div className="pos-screen-layout device-desktop">
      {/* 1. Header Bar */}
      <CashierHeader
        cashierName={currentUser?.fullName}
        shiftTotal={cashierShiftSales}
        pendingCount={settlementTables.length}
        onOpenHistory={() => setIsHistoryDrawerOpen(true)}
        attendanceControl={<StaffShiftAttendanceControl />}
      />

      {/* 2. 3-Column POS Desktop Layout */}
      <div className="pos-3col-grid">
        {/* Column 1 (Left): Billing Queue */}
        <CashierBillQueue
          tables={tables}
          selectedTableId={activeTableId}
          onSelectTable={setSelectedTableId}
          getTableInvoiceItems={getTableInvoiceItems}
          getTablePaymentSummary={getTablePaymentSummary}
        />

        {/* Column 2 (Middle): Active Invoice & Line Items */}
        <CashierInvoicePanel
          selectedTable={selectedTable}
          invoiceItems={invoiceItems}
          onRequestVoidDish={handleRequestVoidDish}
          onRequestDiscountOverride={handleRequestDiscountOverride}
          approvedDiscountApproval={approvedDiscountApproval}
          rejectedDiscountApproval={rejectedDiscountApproval}
          approvedVoidApproval={approvedVoidApproval}
          rejectedVoidApproval={rejectedVoidApproval}
        />

        {/* Column 3 (Right): Settlement, Member, Vouchers & Payment CTA */}
        <CashierSettlementPanel
          subtotal={subtotal}
          hasUnservedCooking={hasUnservedCooking}
          paidAmount={alreadyPaidAmountOnSelected}
          remainingBalance={null}
          approvedDiscountApproval={approvedDiscountApproval}
          rejectedDiscountApproval={rejectedDiscountApproval}
          memberProfile={memberProfile}
          setMemberProfile={setMemberProfile}
          appliedCoupon={appliedCoupon}
          setAppliedCoupon={setAppliedCoupon}
          onProceedPayment={handleProceedPayment}
          onSplitBill={handleOpenSplitBill}
          onRequestDiscountOverride={handleRequestDiscountOverride}
          activePromotions={activePromotions}
        />
      </div>

      {/* 3. Payment Modal (4 Tabs: Cash, Card, VietQR, e-Wallet) */}
      {isSplitBillOpen && (
        <div className="modal-overlay" style={{ zIndex: 1300 }} onClick={() => setIsSplitBillOpen(false)}>
          <div className="modal-card" onClick={(event) => event.stopPropagation()} style={{ width: 'min(520px, 94vw)', maxHeight: '85vh', overflowY: 'auto', padding: 20 }}>
            <h3 style={{ fontSize: 18, fontWeight: 900, marginBottom: 6 }}>{t('cashier.splitBillAction')}</h3>
            <p style={{ color: '#64748b', fontSize: 12, marginBottom: 12 }}>{t('cashier.splitBillDesc')}</p>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', borderRadius: 8, background: '#f0fdfa', border: '1px solid #99f6e4', marginBottom: 14, fontSize: 12 }}>
              <span style={{ fontWeight: 700, color: '#0f766e' }}>
                {t('cashier.splitModalRemainingLabel')} <strong>{formatCurrency(splitModalRemainingBalance)}</strong>
              </span>
              {splitModalPaidAmount > 0 && (
                <span style={{ fontSize: 11, fontWeight: 700, color: '#0369a1' }}>
                  {t('cashier.collectedShortLabel', { amount: formatCurrency(splitModalPaidAmount) })}
                </span>
              )}
            </div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
              <button onClick={() => setSplitMode('guests')} style={{ flex: 1, padding: 9, borderRadius: 7, background: splitMode === 'guests' ? '#0f766e' : '#e2e8f0', color: splitMode === 'guests' ? '#fff' : '#334155', fontWeight: 800 }}>
                {t('cashier.splitEqualByGuests')}
              </button>
              <button onClick={() => setSplitMode('items')} style={{ flex: 1, padding: 9, borderRadius: 7, background: splitMode === 'items' ? '#0f766e' : '#e2e8f0', color: splitMode === 'items' ? '#fff' : '#334155', fontWeight: 800 }}>
                {t('cashier.splitByDishes')}
              </button>
            </div>
            {splitMode === 'guests' ? (
              <label style={{ display: 'grid', gap: 6, fontSize: 12, fontWeight: 700 }}>
                {t('cashier.splitGuestCountLabel')}
                <input type="number" min="2" max="30" value={splitGuestCount} onChange={(event) => setSplitGuestCount(Math.max(2, Number(event.target.value)))} style={{ padding: 9, border: '1px solid #cbd5e1', borderRadius: 7 }} />
              </label>
            ) : remainingSplitItems.length === 0 ? (
              <div style={{ padding: 12, borderRadius: 8, background: '#f8fafc', border: '1px dashed #cbd5e1', color: '#475569', fontSize: 12, lineHeight: 1.5 }}>
                {t('cashier.allSplitDishesAllocatedNote')}
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 7, maxHeight: 300, overflowY: 'auto' }}>
                {remainingSplitItems.map((item) => (
                  <label key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: 8, background: '#f8fafc', borderRadius: 7, fontSize: 12 }}>
                    <span>
                      {translateDishName(item.name)} · {formatCurrency(item.price)} × {item.remainingQty}
                      {item.paidQty > 0 && (
                        <span style={{ marginLeft: 6, color: '#0369a1', fontWeight: 700 }}>
                          {t('cashier.splitPaidCountShort', { count: item.paidQty })}
                        </span>
                      )}
                    </span>
                    <input
                      type="number"
                      min="0"
                      max={item.remainingQty}
                      value={splitItemQuantities[item.id] ?? ''}
                      onChange={(event) => {
                        const raw = event.target.value;
                        if (raw === '') {
                          setSplitItemQuantities((previous) => ({ ...previous, [item.id]: '' }));
                          return;
                        }
                        const clamped = Math.max(0, Math.min(item.remainingQty, Math.floor(Number(raw) || 0)));
                        setSplitItemQuantities((previous) => ({ ...previous, [item.id]: String(clamped) }));
                      }}
                      style={{ width: 72, padding: 6, border: '1px solid #cbd5e1', borderRadius: 6 }}
                    />
                  </label>
                ))}
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
              <button onClick={() => setIsSplitBillOpen(false)} style={{ padding: '9px 13px', borderRadius: 7, background: '#e2e8f0' }}>{t('common.cancel')}</button>
              <button
                onClick={startSplitPayment}
                disabled={splitMode === 'items' && remainingSplitItems.length === 0}
                style={{
                  padding: '9px 13px',
                  borderRadius: 7,
                  background: '#0f766e',
                  color: '#fff',
                  fontWeight: 800,
                  opacity: splitMode === 'items' && remainingSplitItems.length === 0 ? 0.5 : 1,
                  cursor: splitMode === 'items' && remainingSplitItems.length === 0 ? 'not-allowed' : 'pointer',
                }}
              >
                {t('cashier.payThisShareBtn')}
              </button>
            </div>
          </div>
        </div>
      )}
      <CashierPaymentModal
        isOpen={isPaymentModalOpen}
        onClose={() => {
          setIsPaymentModalOpen(false);
          setPaymentTargetAmount(null);
          setPendingSplitItemAllocation(null);
        }}
        totalPayable={paymentTargetAmount ?? computedPayableAmount}
        tableName={selectedTable.name}
        orderId={selectedTable.orderId || 'ORD-1045'}
        onConfirmPayment={handleConfirmPayment}
        isProcessing={isPreparingBill}
      />

      {/* 4. Thermal Receipt Modal (80mm POS Slip Simulation) */}
      <CashierReceiptModal
        isOpen={isReceiptModalOpen}
        onClose={() => setIsReceiptModalOpen(false)}
        invoiceData={activeReceiptData}
        onPrintThermal={() => showToast('cashier.thermalPrintedToast')}
        onSendEInvoice={handleSendEInvoice}
        isSendingEInvoice={Boolean(sendingEInvoiceIds[activeReceiptData?.billId])}
        sentEmail={sentEInvoiceEmails[activeReceiptData?.billId] || ''}
      />

      {/* 5. Approval Escalation Modal (Void / Discount Override -> Manager) */}
      <CashierApprovalRequestModal
        isOpen={isApprovalModalOpen}
        onClose={() => setIsApprovalModalOpen(false)}
        initialData={approvalModalData}
        onSubmitApproval={handleApprovalSubmit}
      />

      {/* 6. Shift Settled Bills History Drawer */}
      <CashierHistoryDrawer
        isOpen={isHistoryDrawerOpen}
        onClose={() => setIsHistoryDrawerOpen(false)}
        history={cashierSettledHistory}
        onSelectReceipt={handleSelectHistoryReceipt}
        onRefund={handleHistoryRefund}
      />
    </div>
  );
};

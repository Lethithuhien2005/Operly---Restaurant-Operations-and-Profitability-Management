import React, { useCallback, useEffect, useState } from 'react';
import { attendanceApi, staffApi } from '../api/client';
import { useLanguage } from '../context/LanguageContext';
import { useMockStore } from '../store/mockStore';

const localDateString = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

const unwrap = (result) => Array.isArray(result) ? result : result?.data || [];

export const StaffShiftAttendanceControl = () => {
  const { currentUser, showToast } = useMockStore();
  const { t, formatDateTime, translateEnum } = useLanguage();
  const [assignment, setAssignment] = useState(null);
  const [attendance, setAttendance] = useState(null);
  const [status, setStatus] = useState('NOT_CLOCKED_IN');
  const [busy, setBusy] = useState(false);

  const fetchStatus = useCallback(async () => {
    if (!currentUser?.id) return;
    const date = localDateString();
    const [statusResult, scheduleResult, attendanceResult] = await Promise.all([
      attendanceApi.getMyStatus().catch(() => null),
      staffApi.getSchedule(currentUser.id, { fromDate: date, toDate: date }).catch(() => []),
      attendanceApi.getMine({ limit: 50 }).catch(() => []),
    ]);

    if (statusResult && (statusResult.status === 'CLOCKED_IN' || statusResult.isClockedIn || statusResult.activeAttendance)) {
      const active = statusResult.activeAttendance || null;
      setAssignment(statusResult.currentAssignment || active?.shiftAssignment || null);
      setAttendance(active);
      setStatus(active ? 'CLOCKED_IN' : 'NOT_CLOCKED_IN');
      return;
    }

    const shifts = unwrap(scheduleResult);
    const todayAssignment = shifts.find((item) => localDateStringFor(item.assignedDate) === date) || null;
    const records = unwrap(attendanceResult);
    const currentPunch = statusResult ? null : (records.find((item) => !item.checkOutTime) || null);
    const resolvedAssignment = statusResult?.currentAssignment || currentPunch?.shiftAssignment || todayAssignment || null;
    const openAttendance = currentPunch || (!statusResult ? resolvedAssignment?.attendances?.find((item) => !item.checkOutTime) : null) || null;
    setAssignment(resolvedAssignment);
    setAttendance(openAttendance);
    setStatus(openAttendance ? 'CLOCKED_IN' : 'NOT_CLOCKED_IN');
  }, [currentUser?.id]);

  useEffect(() => {
    fetchStatus().catch((error) => showToast(error?.message || t('attendance.loadFailed')));
  }, [fetchStatus, showToast, t]);

  const handleClick = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (status === 'CLOCKED_IN' && attendance) {
        await attendanceApi.clockOut(attendance.id, { posTerminalOverride: true, locationSource: 'POS_TERMINAL' });
        setStatus('NOT_CLOCKED_IN');
        setAttendance(null);
        showToast(t('attendance.checkedOut'));
      } else {
        const position = navigator.geolocation
          ? await new Promise((resolve) => navigator.geolocation.getCurrentPosition(
              resolve,
              () => resolve(null),
              { enableHighAccuracy: false, maximumAge: 60000, timeout: 1500 },
            ))
          : null;
        await attendanceApi.clockIn({
          ...(assignment?.id ? { shiftAssignmentId: assignment.id } : {}),
          ...(position?.coords ? { latitude: position.coords.latitude, longitude: position.coords.longitude } : {}),
          posTerminalOverride: true,
          locationSource: 'POS_TERMINAL',
        });
        showToast(t('attendance.checkedIn'));
      }
      await fetchStatus();
    } catch (error) {
      if (error?.status === 409 || /already been clocked in/i.test(error?.message || '')) {
        await fetchStatus().catch(() => null);
        showToast(t('attendance.alreadyClockedInSynced'));
      } else {
        showToast(error?.message || t('attendance.updateFailed'));
      }
    } finally {
      setBusy(false);
    }
  };

  const shiftLabel = assignment?.shift?.name
    ? translateEnum('shift', assignment.shift.name)
    : t('attendance.noShiftToday');

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '7px 10px', border: `1px solid ${attendance ? '#fbbf24' : '#5eead4'}`, borderRadius: 9, background: attendance ? 'rgba(180,83,9,.28)' : 'rgba(15,118,110,.3)', boxShadow: '0 3px 12px rgba(0,0,0,.18)' }}>
      <div style={{ display: 'grid', gap: 2, minWidth: 0 }}>
        <span style={{ color: '#fff', fontSize: 11, fontWeight: 900, lineHeight: 1.2 }}>{shiftLabel}</span>
        <span style={{ color: attendance ? '#fde68a' : '#99f6e4', fontSize: 10, fontWeight: 700, lineHeight: 1.2 }}>
          {attendance
            ? t('attendance.checkedInAt', { time: formatDateTime(attendance.checkInTime) })
            : assignment
              ? t('attendance.shift', { name: shiftLabel, start: assignment.shift?.startTime || '—', end: assignment.shift?.endTime || '—' })
              : t('attendance.adHocShift')}
        </span>
      </div>
      <button
        type="button"
        onClick={handleClick}
        disabled={busy}
        title={assignment ? t('attendance.shift', { name: shiftLabel, start: assignment.shift?.startTime || '', end: assignment.shift?.endTime || '' }) : t('attendance.adHocShift')}
        style={{ border: '1px solid rgba(255,255,255,.45)', borderRadius: 7, padding: '8px 11px', color: '#fff', background: attendance ? '#b45309' : '#0f766e', fontSize: 11, fontWeight: 900, whiteSpace: 'nowrap', opacity: busy ? .65 : 1, cursor: busy ? 'wait' : 'pointer' }}
      >
        {busy ? t('attendance.saving') : attendance ? t('attendance.checkOut') : t('attendance.checkIn')}
      </button>
    </div>
  );
};

const localDateStringFor = (value) => {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

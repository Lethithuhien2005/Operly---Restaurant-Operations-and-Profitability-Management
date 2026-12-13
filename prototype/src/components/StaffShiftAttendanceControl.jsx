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
  const { t, formatDateTime } = useLanguage();
  const [assignment, setAssignment] = useState(null);
  const [attendance, setAttendance] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!currentUser?.id) return;
    const date = localDateString();
    const [scheduleResult, attendanceResult] = await Promise.all([
      staffApi.getSchedule(currentUser.id, { fromDate: date, toDate: date }),
      attendanceApi.getMine({ date, limit: 100 }),
    ]);
    const shifts = unwrap(scheduleResult);
    const todayAssignment = shifts.find((item) => localDateStringFor(item.assignedDate) === date) || null;
    const records = unwrap(attendanceResult);
    const currentPunch = records.find((item) => !item.checkOutTime);
    const resolvedAssignment = todayAssignment || currentPunch?.shiftAssignment || null;
    setAssignment(resolvedAssignment);
    setAttendance(currentPunch && (!resolvedAssignment || currentPunch.shiftAssignmentId === resolvedAssignment.id)
      ? currentPunch
      : resolvedAssignment?.attendances?.find((item) => !item.checkOutTime) || null);
  }, [currentUser?.id]);

  useEffect(() => {
    load().catch((error) => showToast(error?.message || t('attendance.loadFailed')));
  }, [load, showToast, t]);

  const handleClick = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (attendance) {
        await attendanceApi.clockOut(attendance.id, { posTerminalOverride: true, locationSource: 'POS_TERMINAL' });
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
      await load();
    } catch (error) {
      showToast(error?.message || t('attendance.updateFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '7px 10px', border: `1px solid ${attendance ? '#fbbf24' : '#5eead4'}`, borderRadius: 9, background: attendance ? 'rgba(180,83,9,.28)' : 'rgba(15,118,110,.3)', boxShadow: '0 3px 12px rgba(0,0,0,.18)' }}>
      <div style={{ display: 'grid', gap: 2, minWidth: 0 }}>
        <span style={{ color: '#fff', fontSize: 11, fontWeight: 900, lineHeight: 1.2 }}>{assignment?.shift?.name || t('attendance.noShiftToday')}</span>
        <span style={{ color: attendance ? '#fde68a' : '#99f6e4', fontSize: 10, fontWeight: 700, lineHeight: 1.2 }}>
          {attendance
            ? t('attendance.checkedInAt', { time: formatDateTime(attendance.checkInTime) })
            : assignment
              ? t('attendance.shift', { name: assignment.shift?.name || t('attendance.checkIn'), start: assignment.shift?.startTime || '—', end: assignment.shift?.endTime || '—' })
              : t('attendance.adHocShift')}
        </span>
      </div>
      <button
        type="button"
        onClick={handleClick}
        disabled={busy}
        title={assignment ? t('attendance.shift', { name: assignment.shift?.name || '', start: assignment.shift?.startTime || '', end: assignment.shift?.endTime || '' }) : t('attendance.adHocShift')}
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

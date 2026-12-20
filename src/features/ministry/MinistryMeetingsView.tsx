import React, { useEffect, useState, useCallback } from 'react';
import {
  CalendarDays,
  Plus,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Users,
  BarChart3,
  FileText,
  Trash2,
  X,
  Save,
  CheckCheck,
  MapPin,
  Layers,
  RefreshCw,
  HeartHandshake,
  Building2,
} from 'lucide-react';
import api from '../../lib/axios';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { toast } from '../../components/ui/Toast';
import { resolveFileUrl } from '../../lib/config';
import { flattenMinistryTree } from '../../lib/ministryTree';

const MEETING_TYPES: Record<string, { label: string; color: string }> = {
  RAPAT: { label: 'Rapat Koordinasi', color: 'bg-blue-100 text-blue-700' },
  LATIHAN: { label: 'Latihan Pelayanan', color: 'bg-purple-100 text-purple-700' },
  DOA: { label: 'Persekutuan Doa', color: 'bg-emerald-100 text-emerald-700' },
  PEMBINAAN: { label: 'Pembinaan Pengerja', color: 'bg-amber-100 text-amber-700' },
  EVALUASI: { label: 'Evaluasi Pelayanan', color: 'bg-rose-100 text-rose-700' },
  LAINNYA: { label: 'Pertemuan Lainnya', color: 'bg-gray-100 text-gray-700' },
};

const ATTENDANCE_STATUSES = [
  { value: 'PRESENT', label: 'Hadir', activeClass: 'bg-emerald-600 text-white border-emerald-600' },
  { value: 'LATE', label: 'Terlambat', activeClass: 'bg-amber-500 text-white border-amber-500' },
  { value: 'EXCUSED', label: 'Izin', activeClass: 'bg-blue-600 text-white border-blue-600' },
  { value: 'ABSENT', label: 'Alpha', activeClass: 'bg-red-600 text-white border-red-600' },
];

export default function MinistryMeetingsView() {
  const [subTab, setSubTab] = useState<'meetings' | 'monitoring'>('meetings');
  const [ministries, setMinistries] = useState<any[]>([]);
  const [facilities, setFacilities] = useState<any[]>([]);
  const [creatingVisitFor, setCreatingVisitFor] = useState<string | null>(null);
  const [selectedMinistryId, setSelectedMinistryId] = useState<string>('');
  const [includeSubUnitsFilter, setIncludeSubUnitsFilter] = useState<boolean>(true);
  const [daysRange, setDaysRange] = useState<number>(90);

  // Meetings list
  const [meetings, setMeetings] = useState<any[]>([]);
  const [loadingMeetings, setLoadingMeetings] = useState<boolean>(true);

  // Monitoring analytics
  const [analytics, setAnalytics] = useState<any>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState<boolean>(false);

  // Create Meeting Modal
  const [createOpen, setCreateOpen] = useState<boolean>(false);
  const [creating, setCreating] = useState<boolean>(false);
  const [form, setForm] = useState({
    ministryId: '',
    title: '',
    meetingType: 'RAPAT',
    date: new Date().toISOString().split('T')[0],
    startTime: '19:00',
    endTime: '21:00',
    location: '',
    agenda: '',
    includeSubUnits: false,
    facilityId: '',
  });

  // Attendance & Minutes Drawer/Modal
  const [activeMeeting, setActiveMeeting] = useState<any>(null);
  const [loadingDetail, setLoadingDetail] = useState<boolean>(false);
  const [attendanceDraft, setAttendanceDraft] = useState<Record<string, { status: string; notes: string }>>({});
  const [minutesDraft, setMinutesDraft] = useState<string>('');
  const [savingAttendance, setSavingAttendance] = useState<boolean>(false);

  const fetchMinistries = useCallback(async () => {
    try {
      const [minRes, facRes] = await Promise.allSettled([
        api.get('/ministry'),
        api.get('/facility/rooms'),
      ]);
      if (minRes.status === 'fulfilled' && Array.isArray(minRes.value.data)) {
        setMinistries(minRes.value.data);
      }
      if (facRes.status === 'fulfilled' && Array.isArray(facRes.value.data)) {
        setFacilities(facRes.value.data.filter((f: any) => f.isActive !== false));
      }
    } catch {
      // handled silently
    }
  }, []);

  const handleSchedulePastoralVisit = async (worker: any) => {
    setCreatingVisitFor(worker.memberId);
    try {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      await api.post('/pastoral/visitations', {
        memberId: worker.memberId,
        visitorName: 'Tim Pastoral / Ketua Bidang',
        visitDate: tomorrow.toISOString(),
        type: 'HOME',
        status: 'PLANNED',
        purpose: `Tindak lanjut penggembalaan pengerja (${worker.consecutiveAbsences}× tidak hadir pertemuan berturut-turut)`,
        notes: `Dibuat otomatis dari Monitoring Kehadiran Pengerja (kehadiran ${worker.attendanceRate}% dalam ${daysRange} hari terakhir).`,
      });
      toast.success(`Tugas kunjungan pastoral untuk ${worker.name} berhasil dijadwalkan di modul Pastoral Care!`);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Gagal membuat jadwal kunjungan pastoral.');
    } finally {
      setCreatingVisitFor(null);
    }
  };

  const fetchMeetings = useCallback(async () => {
    setLoadingMeetings(true);
    try {
      const params: any = {};
      if (selectedMinistryId) {
        params.ministryId = selectedMinistryId;
        params.includeSubUnits = includeSubUnitsFilter ? 'true' : 'false';
      }
      const res = await api.get('/ministry/meetings', { params });
      setMeetings(Array.isArray(res.data) ? res.data : []);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Gagal memuat daftar pertemuan');
    } finally {
      setLoadingMeetings(false);
    }
  }, [selectedMinistryId, includeSubUnitsFilter]);

  const fetchAnalytics = useCallback(async () => {
    setLoadingAnalytics(true);
    try {
      const params: any = { days: daysRange };
      if (selectedMinistryId) params.ministryId = selectedMinistryId;
      const res = await api.get('/ministry/meetings/analytics', { params });
      setAnalytics(res.data);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Gagal memuat monitoring kehadiran');
    } finally {
      setLoadingAnalytics(false);
    }
  }, [selectedMinistryId, daysRange]);

  useEffect(() => {
    fetchMinistries();
  }, [fetchMinistries]);

  useEffect(() => {
    if (subTab === 'meetings') fetchMeetings();
    else fetchAnalytics();
  }, [subTab, fetchMeetings, fetchAnalytics]);

  const openCreateModal = () => {
    setForm({
      ministryId: selectedMinistryId || ministries[0]?.id || '',
      title: '',
      meetingType: 'RAPAT',
      date: new Date().toISOString().split('T')[0],
      startTime: '19:00',
      endTime: '21:00',
      location: '',
      agenda: '',
      includeSubUnits: false,
      facilityId: '',
    });
    setCreateOpen(true);
  };

  const handleCreateMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.ministryId || !form.title.trim()) {
      toast.error('Unit pelayanan dan judul pertemuan wajib diisi.');
      return;
    }

    setCreating(true);
    try {
      const res = await api.post('/ministry/meetings', form);
      toast.success('Pertemuan berhasil dibuat! Silakan isi absensi pengerja.');
      setCreateOpen(false);
      await fetchMeetings();
      if (res.data?.id) {
        openMeetingAttendance(res.data.id);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Gagal membuat pertemuan.');
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteMeeting = async (id: string, title: string) => {
    if (!confirm(`Hapus pertemuan "${title}" beserta seluruh data absensinya?`)) return;
    try {
      await api.delete(`/ministry/meetings/${id}`);
      toast.success('Pertemuan berhasil dihapus.');
      if (activeMeeting?.id === id) setActiveMeeting(null);
      await fetchMeetings();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Gagal menghapus pertemuan.');
    }
  };

  const openMeetingAttendance = async (meetingId: string) => {
    setLoadingDetail(true);
    try {
      const res = await api.get(`/ministry/meetings/${meetingId}`);
      const detail = res.data;
      setActiveMeeting(detail);
      setMinutesDraft(detail.minutes || '');

      const draft: Record<string, { status: string; notes: string }> = {};
      const existingMap = new Map<string, any>();
      (detail.attendances || []).forEach((a: any) => existingMap.set(a.memberId, a));

      (detail.eligibleMembers || []).forEach((em: any) => {
        const existing = existingMap.get(em.memberId);
        draft[em.memberId] = {
          status: existing?.status || 'ABSENT',
          notes: existing?.notes || '',
        };
      });
      setAttendanceDraft(draft);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Gagal memuat detail pertemuan');
    } finally {
      setLoadingDetail(false);
    }
  };

  const markAllPresent = () => {
    setAttendanceDraft((prev) => {
      const next: Record<string, { status: string; notes: string }> = {};
      Object.entries(prev).forEach(([memberId, val]) => {
        next[memberId] = { ...val, status: 'PRESENT' };
      });
      return next;
    });
  };

  const handleSaveAttendanceAndMinutes = async () => {
    if (!activeMeeting) return;
    setSavingAttendance(true);
    try {
      const records = Object.entries(attendanceDraft).map(([memberId, val]) => ({
        memberId,
        status: val.status,
        notes: val.notes || null,
      }));

      await Promise.all([
        api.post(`/ministry/meetings/${activeMeeting.id}/attendance`, { records }),
        api.put(`/ministry/meetings/${activeMeeting.id}`, { minutes: minutesDraft }),
      ]);

      toast.success('Absensi pengerja & notulensi pertemuan berhasil disimpan!');
      setActiveMeeting(null);
      await fetchMeetings();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Gagal menyimpan absensi.');
    } finally {
      setSavingAttendance(false);
    }
  };

  const formatDate = (dateStr: string) => {
    try {
      return new Date(dateStr).toLocaleDateString('id-ID', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Controls Bar */}
      <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {/* Sub-tab Switcher */}
          <div className="flex bg-gray-100 p-1 rounded-xl">
            <button
              onClick={() => setSubTab('meetings')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                subTab === 'meetings' ? 'bg-white text-blue-600 shadow-xs' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" /> Daftar Pertemuan & Absensi
            </button>
            <button
              onClick={() => setSubTab('monitoring')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                subTab === 'monitoring' ? 'bg-white text-blue-600 shadow-xs' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" /> Monitoring Kehadiran Pengerja
            </button>
          </div>

          {/* Ministry Filter */}
          <select
            className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm bg-white"
            value={selectedMinistryId}
            onChange={(e) => setSelectedMinistryId(e.target.value)}
          >
            <option value="">Semua Unit Pelayanan</option>
            {flattenMinistryTree(ministries).map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>

          {subTab === 'meetings' && selectedMinistryId && (
            <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-600 cursor-pointer px-2">
              <input
                type="checkbox"
                checked={includeSubUnitsFilter}
                onChange={(e) => setIncludeSubUnitsFilter(e.target.checked)}
                className="rounded border-gray-300 text-blue-600"
              />
              Sertakan Sub-Unit
            </label>
          )}

          {subTab === 'monitoring' && (
            <select
              className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm bg-white"
              value={daysRange}
              onChange={(e) => setDaysRange(Number(e.target.value))}
            >
              <option value={30}>30 Hari Terakhir</option>
              <option value={90}>90 Hari Terakhir</option>
              <option value={180}>6 Bulan Terakhir</option>
              <option value={365}>1 Tahun Terakhir</option>
            </select>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => (subTab === 'meetings' ? fetchMeetings() : fetchAnalytics())}
          >
            <RefreshCw className="w-4 h-4" />
          </Button>
          <Button size="sm" onClick={openCreateModal} disabled={ministries.length === 0}>
            <Plus className="w-4 h-4 mr-1.5" /> Buat Pertemuan
          </Button>
        </div>
      </div>

      {/* SUB-TAB 1: MEETINGS LIST */}
      {subTab === 'meetings' ? (
        loadingMeetings ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-14 text-center text-gray-500">
            Memuat daftar pertemuan unit pelayanan...
          </div>
        ) : meetings.length === 0 ? (
          <div className="bg-white rounded-2xl border-2 border-dashed border-gray-200 p-14 text-center">
            <CalendarDays className="w-12 h-12 text-blue-400 mx-auto mb-3" />
            <h4 className="font-bold text-gray-900">Belum Ada Pertemuan Tercatat</h4>
            <p className="text-sm text-gray-500 mt-1 max-w-md mx-auto">
              Catat rapat koordinasi, latihan pelayanan, atau persekutuan doa per bidang/tim untuk memonitor kehadiran pengerja.
            </p>
            {ministries.length > 0 && (
              <Button className="mt-4" onClick={openCreateModal}>
                <Plus className="w-4 h-4 mr-1.5" /> Buat Pertemuan Pertama
              </Button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {meetings.map((m) => {
              const typeMeta = MEETING_TYPES[m.meetingType] || MEETING_TYPES.LAINNYA;
              const s = m.summary || { present: 0, late: 0, excused: 0, absent: 0, totalRecorded: 0, attendanceRate: 0 };

              return (
                <div
                  key={m.id}
                  className="bg-white rounded-2xl border border-gray-200 shadow-xs hover:shadow-md transition-all p-5 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${typeMeta.color}`}>
                        {typeMeta.label}
                      </span>
                      <button
                        onClick={() => handleDeleteMeeting(m.id, m.title)}
                        className="p-1 text-gray-400 hover:text-red-600 rounded-md"
                        title="Hapus Pertemuan"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <h4 className="font-bold text-gray-900 text-base leading-snug">{m.title}</h4>
                    <p className="text-xs font-semibold text-blue-700 mt-1 flex items-center gap-1">
                      <Layers className="w-3.5 h-3.5" />
                      {m.ministry?.name}
                      {m.includeSubUnits && (
                        <span className="text-[10px] bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded ml-1">
                          + Sub-Unit
                        </span>
                      )}
                    </p>

                    <div className="mt-3 space-y-1 text-xs text-gray-500">
                      <p className="flex items-center gap-1.5">
                        <CalendarDays className="w-3.5 h-3.5 text-gray-400" />
                        {formatDate(m.date)}
                        {(m.startTime || m.endTime) && (
                          <span className="text-gray-700 font-medium">
                            • {m.startTime || '--:--'} - {m.endTime || '--:--'}
                          </span>
                        )}
                      </p>
                      {m.location && (
                        <p className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-gray-400" />
                          {m.location}
                        </p>
                      )}
                    </div>

                    {/* Attendance Summary Bar */}
                    <div className="mt-4 pt-3 border-t border-gray-100">
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="text-gray-500 font-medium">Kehadiran Pengerja</span>
                        <span className="font-bold text-gray-900">
                          {s.totalRecorded > 0 ? `${s.attendanceRate}%` : 'Belum diabsen'}
                        </span>
                      </div>
                      <div className="h-2 w-full bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 rounded-full transition-all"
                          style={{ width: `${s.attendanceRate}%` }}
                        />
                      </div>
                      {s.totalRecorded > 0 && (
                        <div className="flex items-center gap-2.5 mt-2 text-[11px] font-semibold">
                          <span className="text-emerald-700">Hadir: {s.present}</span>
                          {s.late > 0 && <span className="text-amber-600">Telat: {s.late}</span>}
                          {s.excused > 0 && <span className="text-blue-600">Izin: {s.excused}</span>}
                          {s.absent > 0 && <span className="text-red-600">Alpha: {s.absent}</span>}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-gray-100">
                    <Button
                      size="sm"
                      className="w-full"
                      variant={s.totalRecorded > 0 ? 'outline' : 'primary'}
                      onClick={() => openMeetingAttendance(m.id)}
                    >
                      <CheckCircle2 className="w-4 h-4 mr-1.5" />
                      {s.totalRecorded > 0 ? 'Kelola Absensi & Notulensi' : 'Input Absensi Pengerja'}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        /* SUB-TAB 2: MONITORING ANALYTICS */
        loadingAnalytics || !analytics ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-14 text-center text-gray-500">
            Menghitung rekap kehadiran pengerja...
          </div>
        ) : (
          <div className="space-y-5">
            {/* KPI Banner */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs flex items-center gap-4">
                <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
                  <CalendarDays className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-gray-500 uppercase">Total Pertemuan</p>
                  <h3 className="text-2xl font-bold text-gray-900">{analytics.overview.totalMeetings}</h3>
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs flex items-center gap-4">
                <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-gray-500 uppercase">Rata-Rata Kehadiran</p>
                  <h3 className="text-2xl font-bold text-gray-900">
                    {analytics.overview.overallAttendanceRate}%
                  </h3>
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs flex items-center gap-4">
                <div className="p-3 bg-purple-50 text-purple-600 rounded-xl">
                  <Users className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-gray-500 uppercase">Total Absensi Tercatat</p>
                  <h3 className="text-2xl font-bold text-gray-900">{analytics.overview.totalRecords}</h3>
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs flex items-center gap-4">
                <div className="p-3 bg-red-50 text-red-600 rounded-xl">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-gray-500 uppercase">Perlu Disapa (3×+ Alpha)</p>
                  <h3 className="text-2xl font-bold text-red-600">
                    {analytics.overview.pastoralAlertCount}
                  </h3>
                </div>
              </div>
            </div>

            {/* Per-Unit Roll-up */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
              <div className="p-4 border-b border-gray-100 bg-gray-50/70">
                <h4 className="font-bold text-sm text-gray-900">Rekap Kehadiran per Unit / Sub-Unit</h4>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-gray-50 text-xs uppercase text-gray-500 border-b border-gray-100">
                    <tr>
                      <th className="px-4 py-3">Unit Pelayanan</th>
                      <th className="px-4 py-3 text-center">Anggota</th>
                      <th className="px-4 py-3 text-center">Pertemuan</th>
                      <th className="px-4 py-3 text-center">Hadir / Telat</th>
                      <th className="px-4 py-3 text-center">Izin</th>
                      <th className="px-4 py-3 text-center">Alpha</th>
                      <th className="px-4 py-3">Tingkat Kehadiran</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {analytics.byUnit.map((u: any) => (
                      <tr key={u.ministryId} className="hover:bg-gray-50/60">
                        <td className="px-4 py-3 font-bold text-gray-900">{u.name}</td>
                        <td className="px-4 py-3 text-center text-gray-600">{u.memberCount}</td>
                        <td className="px-4 py-3 text-center text-gray-600">{u.meetingsCount}</td>
                        <td className="px-4 py-3 text-center text-emerald-700 font-semibold">
                          {u.present + u.late}
                        </td>
                        <td className="px-4 py-3 text-center text-blue-600 font-semibold">{u.excused}</td>
                        <td className="px-4 py-3 text-center text-red-600 font-semibold">{u.absent}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <div className="w-24 h-2 bg-gray-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-emerald-500 rounded-full"
                                style={{ width: `${u.attendanceRate}%` }}
                              />
                            </div>
                            <span className="text-xs font-bold text-gray-800">{u.attendanceRate}%</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Per-Worker Monitoring */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
              <div className="p-4 border-b border-gray-100 bg-gray-50/70">
                <h4 className="font-bold text-sm text-gray-900">Monitoring Keaktifan per Pengerja</h4>
                <p className="text-xs text-gray-500">
                  Pengerja yang tidak hadir (Alpha) 3× berturut-turut ditandai otomatis untuk perhatian pastoral.
                </p>
              </div>
              {analytics.byWorker.length === 0 ? (
                <div className="p-10 text-center text-sm text-gray-500">
                  Belum ada data absensi pengerja pada periode ini.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-gray-50 text-xs uppercase text-gray-500 border-b border-gray-100">
                      <tr>
                        <th className="px-4 py-3">Nama Pengerja</th>
                        <th className="px-4 py-3 text-center">Total</th>
                        <th className="px-4 py-3 text-center">Hadir</th>
                        <th className="px-4 py-3 text-center">Telat</th>
                        <th className="px-4 py-3 text-center">Izin</th>
                        <th className="px-4 py-3 text-center">Alpha</th>
                        <th className="px-4 py-3">Persentase</th>
                        <th className="px-4 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {analytics.byWorker.map((w: any) => (
                        <tr key={w.memberId} className="hover:bg-gray-50/60">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-full bg-blue-50 text-blue-700 font-bold text-xs flex items-center justify-center overflow-hidden shrink-0">
                                {w.photoUrl ? (
                                  <img
                                    src={resolveFileUrl(w.photoUrl)}
                                    alt={w.name}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  w.name.charAt(0)
                                )}
                              </div>
                              <div>
                                <p className="font-bold text-gray-900">{w.name}</p>
                                <p className="text-[11px] text-gray-500">{w.phone || '-'}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-center font-semibold">{w.totalMeetings}</td>
                          <td className="px-4 py-3 text-center text-emerald-700 font-bold">{w.present}</td>
                          <td className="px-4 py-3 text-center text-amber-600 font-semibold">{w.late}</td>
                          <td className="px-4 py-3 text-center text-blue-600 font-semibold">{w.excused}</td>
                          <td className="px-4 py-3 text-center text-red-600 font-bold">{w.absent}</td>
                          <td className="px-4 py-3 font-bold text-gray-900">{w.attendanceRate}%</td>
                          <td className="px-4 py-3">
                            {w.needsPastoralCare ? (
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-red-100 text-red-700">
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  Perlu Disapa ({w.consecutiveAbsences}× Alpha)
                                </span>
                                <button
                                  type="button"
                                  disabled={creatingVisitFor === w.memberId}
                                  onClick={() => handleSchedulePastoralVisit(w)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-50"
                                >
                                  <HeartHandshake className="w-3.5 h-3.5" />
                                  {creatingVisitFor === w.memberId ? 'Menjadwalkan...' : 'Jadwalkan Kunjungan'}
                                </button>
                              </div>
                            ) : w.attendanceRate >= 80 ? (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700">
                                Aktif
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-700">
                                Cukup Aktif
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )
      )}

      {/* Modal: Create Meeting */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-gray-100">
            <div className="p-5 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
              <h3 className="font-bold text-lg text-gray-900">Buat Pertemuan Unit Pelayanan</h3>
              <button onClick={() => setCreateOpen(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateMeeting} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Unit Pelayanan <span className="text-red-500">*</span>
                  </label>
                  <select
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                    value={form.ministryId}
                    onChange={(e) => setForm({ ...form, ministryId: e.target.value })}
                    required
                  >
                    <option value="">-- Pilih Unit --</option>
                    {flattenMinistryTree(ministries).map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Jenis Pertemuan</label>
                  <select
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                    value={form.meetingType}
                    onChange={(e) => setForm({ ...form, meetingType: e.target.value })}
                  >
                    {Object.entries(MEETING_TYPES).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Judul Pertemuan <span className="text-red-500">*</span>
                </label>
                <Input
                  placeholder="Contoh: Rapat Koordinasi Bulanan / Latihan Musik Minggu"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  required
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Tanggal</label>
                  <Input
                    type="date"
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Jam Mulai</label>
                  <Input
                    type="time"
                    value={form.startTime}
                    onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Jam Selesai</label>
                  <Input
                    type="time"
                    value={form.endTime}
                    onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                  />
                </div>
              </div>

              {facilities.length > 0 && (
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1 flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5 text-blue-600" />
                    Booking Ruangan Fasilitas (Opsional — Otomatis Cek Bentrok)
                  </label>
                  <select
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                    value={form.facilityId}
                    onChange={(e) => {
                      const facId = e.target.value;
                      const fac = facilities.find((f) => f.id === facId);
                      setForm({
                        ...form,
                        facilityId: facId,
                        location: fac ? fac.name : form.location,
                      });
                    }}
                  >
                    <option value="">-- Tidak Booking Ruangan --</option>
                    {facilities.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name} {f.capacity ? `(Kapasitas ${f.capacity})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Lokasi / Ruang</label>
                <Input
                  placeholder="Contoh: Ruang Rapat Lt. 2 / Zoom"
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Agenda Singkat</label>
                <textarea
                  rows={2}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  placeholder="Pokok bahasan pertemuan..."
                  value={form.agenda}
                  onChange={(e) => setForm({ ...form, agenda: e.target.value })}
                />
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.includeSubUnits}
                  onChange={(e) => setForm({ ...form, includeSubUnits: e.target.checked })}
                  className="mt-0.5 rounded border-gray-300 text-indigo-600"
                />
                <span className="text-xs text-indigo-950 leading-snug">
                  <strong>Sertakan Anggota Sub-Unit di Bawahnya</strong>
                  <br />
                  <span className="text-indigo-700">
                    Cocok untuk rapat koordinasi Gembala / Ketua Bidang agar seluruh pengerja di sub-unit turunannya otomatis masuk daftar absensi.
                  </span>
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
                  Batal
                </Button>
                <Button type="submit" disabled={creating}>
                  {creating ? 'Menyimpan...' : 'Buat & Buka Absensi'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Attendance Checklist & Meeting Minutes */}
      {(activeMeeting || loadingDetail) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl overflow-hidden border border-gray-100 flex flex-col max-h-[92vh]">
            {loadingDetail || !activeMeeting ? (
              <div className="p-16 text-center text-gray-500">Memuat daftar absensi pengerja...</div>
            ) : (
              <>
                <div className="p-5 border-b border-gray-100 bg-gray-50 flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-lg text-gray-900">{activeMeeting.title}</h3>
                    <p className="text-xs text-gray-500 mt-0.5">
                      <strong>{activeMeeting.ministry?.name}</strong> • {formatDate(activeMeeting.date)}
                      {activeMeeting.startTime ? ` (${activeMeeting.startTime} - ${activeMeeting.endTime || ''})` : ''}
                      {activeMeeting.includeSubUnits ? ' • Termasuk Sub-Unit' : ''}
                    </p>
                  </div>
                  <button onClick={() => setActiveMeeting(null)} className="text-gray-400 hover:text-gray-600">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-5 overflow-y-auto space-y-5 flex-1">
                  {/* Checklist Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-bold text-sm text-gray-900 flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-blue-600" />
                      Absensi Pengerja ({activeMeeting.eligibleMembers?.length || 0} orang)
                    </h4>
                    {(activeMeeting.eligibleMembers?.length || 0) > 0 && (
                      <Button size="sm" variant="outline" onClick={markAllPresent}>
                        <CheckCheck className="w-4 h-4 mr-1.5 text-emerald-600" />
                        Tandai Semua Hadir
                      </Button>
                    )}
                  </div>

                  {(activeMeeting.eligibleMembers?.length || 0) === 0 ? (
                    <div className="p-8 text-center border-2 border-dashed border-gray-200 rounded-xl text-sm text-gray-500">
                      Belum ada anggota/pengerja terdaftar di unit ini. Tambahkan anggota terlebih dahulu melalui tab <strong>Struktur Organisasi</strong>.
                    </div>
                  ) : (
                    <div className="divide-y divide-gray-100 border border-gray-200 rounded-xl overflow-hidden">
                      {activeMeeting.eligibleMembers.map((em: any) => {
                        const fullName = `${em.member.firstName} ${em.member.lastName || ''}`.trim();
                        const current = attendanceDraft[em.memberId] || { status: 'ABSENT', notes: '' };

                        return (
                          <div
                            key={em.memberId}
                            className="p-3.5 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="font-bold text-sm text-gray-900">{fullName}</p>
                              <div className="flex flex-wrap gap-1 mt-0.5">
                                {em.units.map((u: any, idx: number) => (
                                  <span
                                    key={idx}
                                    className="text-[10px] font-semibold bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full"
                                  >
                                    {u.ministryName} • {u.role}
                                  </span>
                                ))}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <div className="flex items-center gap-1">
                                {ATTENDANCE_STATUSES.map((st) => {
                                  const isSelected = current.status === st.value;
                                  return (
                                    <button
                                      key={st.value}
                                      type="button"
                                      onClick={() =>
                                        setAttendanceDraft((prev) => ({
                                          ...prev,
                                          [em.memberId]: { ...current, status: st.value },
                                        }))
                                      }
                                      className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors ${
                                        isSelected
                                          ? st.activeClass
                                          : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                                      }`}
                                    >
                                      {st.label}
                                    </button>
                                  );
                                })}
                              </div>
                              <input
                                type="text"
                                placeholder="Catatan..."
                                className="w-32 px-2.5 py-1 border border-gray-200 rounded-lg text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                                value={current.notes}
                                onChange={(e) =>
                                  setAttendanceDraft((prev) => ({
                                    ...prev,
                                    [em.memberId]: { ...current, notes: e.target.value },
                                  }))
                                }
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Meeting Minutes / Notulensi */}
                  <div>
                    <label className="text-sm font-bold text-gray-900 flex items-center gap-1.5 mb-1.5">
                      <FileText className="w-4 h-4 text-blue-600" />
                      Notulensi & Keputusan Rapat
                    </label>
                    <textarea
                      rows={4}
                      className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      placeholder="Catat hasil diskusi, keputusan rapat, dan tindak lanjut..."
                      value={minutesDraft}
                      onChange={(e) => setMinutesDraft(e.target.value)}
                    />
                  </div>
                </div>

                <div className="p-4 border-t border-gray-100 bg-gray-50 flex justify-end gap-2">
                  <Button variant="ghost" onClick={() => setActiveMeeting(null)} disabled={savingAttendance}>
                    Batal
                  </Button>
                  <Button onClick={handleSaveAttendanceAndMinutes} disabled={savingAttendance}>
                    <Save className="w-4 h-4 mr-1.5" />
                    {savingAttendance ? 'Menyimpan...' : 'Simpan Absensi & Notulensi'}
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import {
  Database,
  Download,
  Upload,
  Copy,
  CheckCircle,
  AlertTriangle,
  ShieldCheck,
  Loader2,
  ArrowRight,
  FileJson,
  RefreshCw,
} from 'lucide-react';
import api from '../../lib/axios';
import { toast } from '../../components/ui/Toast';

type UtilityTab = 'TENANT_BACKUP' | 'COPY_TENANT' | 'PLATFORM_SQL';

interface TenantItem {
  id: string;
  name: string;
  status?: string;
}

interface ScopesState {
  includeMaster: boolean;
  includeMembers: boolean;
  includeTransactions: boolean;
  includeUsers: boolean;
}

const DEFAULT_SCOPES: ScopesState = {
  includeMaster: true,
  includeMembers: true,
  includeTransactions: true,
  includeUsers: false, // Default: admin users are NOT overwritten unless explicitly checked
};

const SuperAdminBackupPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<UtilityTab>('TENANT_BACKUP');
  const [tenants, setTenants] = useState<TenantItem[]>([]);
  const [loadingTenants, setLoadingTenants] = useState(true);

  // Full Platform SQL Backup State
  const [isBackingUpSql, setIsBackingUpSql] = useState(false);
  const [sqlError, setSqlError] = useState<string | null>(null);
  const [sqlSuccess, setSqlSuccess] = useState(false);

  // Per-Tenant Backup State
  const [backupTenantId, setBackupTenantId] = useState('');
  const [downloadingTenant, setDownloadingTenant] = useState(false);

  // Per-Tenant Restore State
  const [restoreTenantId, setRestoreTenantId] = useState('');
  const [restoreFileName, setRestoreFileName] = useState('');
  const [restoreSnapshot, setRestoreSnapshot] = useState<any>(null);
  const [restoreScopes, setRestoreScopes] = useState<ScopesState>({ ...DEFAULT_SCOPES });
  const [restoreConfirmText, setRestoreConfirmText] = useState('');
  const [restoring, setRestoring] = useState(false);
  const [restoreResult, setRestoreResult] = useState<any>(null);

  // Copy Tenant A -> B State
  const [sourceTenantId, setSourceTenantId] = useState('');
  const [targetTenantId, setTargetTenantId] = useState('');
  const [copyScopes, setCopyScopes] = useState<ScopesState>({ ...DEFAULT_SCOPES });
  const [copyConfirmText, setCopyConfirmText] = useState('');
  const [copying, setCopying] = useState(false);
  const [copyResult, setCopyResult] = useState<any>(null);

  const fetchTenants = async () => {
    setLoadingTenants(true);
    try {
      const res = await api.get('/super-admin/tenants');
      const list = Array.isArray(res.data) ? res.data : res.data?.tenants || [];
      setTenants(list);
    } catch (err) {
      console.error('Failed to fetch tenants:', err);
    } finally {
      setLoadingTenants(false);
    }
  };

  useEffect(() => {
    fetchTenants();
  }, []);

  // 1. Platform Full SQL Backup
  const handleSqlBackup = async () => {
    setIsBackingUpSql(true);
    setSqlError(null);
    setSqlSuccess(false);

    try {
      const response = await api.get('/super-admin/backup-db', { responseType: 'blob' });
      const blob = new Blob([response.data], { type: 'application/sql' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;

      const contentDisposition = response.headers['content-disposition'];
      let filename = `backup-db-${new Date().toISOString().slice(0, 10)}.sql`;
      if (contentDisposition) {
        const match = contentDisposition.match(/filename="(.+)"/);
        if (match?.[1]) filename = match[1];
      }

      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      link.parentNode?.removeChild(link);
      window.URL.revokeObjectURL(url);

      setSqlSuccess(true);
      toast.success('Backup SQL seluruh platform berhasil diunduh.');
    } catch {
      setSqlError('Gagal mencadangkan database. Pastikan server database sedang aktif dan coba lagi.');
    } finally {
      setIsBackingUpSql(false);
    }
  };

  // 2. Export Single Tenant JSON Snapshot
  const handleTenantBackup = async () => {
    if (!backupTenantId) {
      toast.error('Silakan pilih tenant terlebih dahulu.');
      return;
    }
    setDownloadingTenant(true);
    try {
      const response = await api.get(`/super-admin/tenants/${backupTenantId}/backup`, {
        responseType: 'blob',
      });
      const blob = new Blob([response.data], { type: 'application/json' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const dateStr = new Date().toISOString().slice(0, 10);
      link.setAttribute('download', `eklesia-tenant-${backupTenantId}-${dateStr}.json`);
      document.body.appendChild(link);
      link.click();
      link.parentNode?.removeChild(link);
      window.URL.revokeObjectURL(url);
      toast.success(`Backup tenant "${backupTenantId}" berhasil diunduh.`);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Gagal mengunduh backup tenant.');
    } finally {
      setDownloadingTenant(false);
    }
  };

  // Handle JSON file upload & parse preview
  const handleRestoreFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setRestoreResult(null);
    if (!file) {
      setRestoreFileName('');
      setRestoreSnapshot(null);
      return;
    }
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed?.meta || !parsed?.data) {
        throw new Error('Struktur file JSON bukan backup tenant Eklesia yang valid.');
      }
      setRestoreFileName(file.name);
      setRestoreSnapshot(parsed);
      if (!restoreTenantId && parsed.meta.sourceTenantId) {
        const exists = tenants.some((t) => t.id === parsed.meta.sourceTenantId);
        if (exists) setRestoreTenantId(parsed.meta.sourceTenantId);
      }
    } catch (err: any) {
      setRestoreFileName('');
      setRestoreSnapshot(null);
      toast.error(err.message || 'Gagal membaca file backup JSON.');
    }
  };

  // 3. Execute Restore Tenant
  const handleExecuteRestore = async () => {
    if (!restoreTenantId || !restoreSnapshot) {
      toast.error('Pilih tenant target dan unggah file backup JSON terlebih dahulu.');
      return;
    }
    if (restoreConfirmText.trim() !== restoreTenantId) {
      toast.error(`Ketik "${restoreTenantId}" persis untuk mengonfirmasi penimpaan data.`);
      return;
    }

    setRestoring(true);
    setRestoreResult(null);
    try {
      const res = await api.post(`/super-admin/tenants/${restoreTenantId}/restore`, {
        snapshot: restoreSnapshot,
        scopes: restoreScopes,
      });
      setRestoreResult(res.data);
      setRestoreConfirmText('');
      toast.success(`Restore data ke tenant "${res.data.targetTenantName}" berhasil!`);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Gagal melakukan restore data tenant.');
    } finally {
      setRestoring(false);
    }
  };

  // 4. Execute Copy Tenant A -> B
  const handleExecuteCopy = async () => {
    if (!sourceTenantId || !targetTenantId) {
      toast.error('Pilih Tenant Sumber (A) dan Tenant Tujuan (B).');
      return;
    }
    if (sourceTenantId === targetTenantId) {
      toast.error('Tenant Sumber dan Tenant Tujuan tidak boleh sama.');
      return;
    }
    if (copyConfirmText.trim() !== targetTenantId) {
      toast.error(`Ketik "${targetTenantId}" persis untuk mengonfirmasi penimpaan data.`);
      return;
    }

    setCopying(true);
    setCopyResult(null);
    try {
      const res = await api.post('/super-admin/tenants/copy', {
        sourceTenantId,
        targetTenantId,
        scopes: copyScopes,
      });
      setCopyResult(res.data);
      setCopyConfirmText('');
      toast.success(
        `Berhasil menyalin data dari "${res.data.sourceTenantName}" ke "${res.data.targetTenantName}"!`
      );
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Gagal menyalin data antar tenant.');
    } finally {
      setCopying(false);
    }
  };

  const renderScopeCheckboxes = (
    scopes: ScopesState,
    setScopes: React.Dispatch<React.SetStateAction<ScopesState>>
  ) => (
    <div className="space-y-2.5">
      <p className="text-xs font-bold text-gray-700 uppercase tracking-wider">
        Ruang Lingkup Data (Mode Timpa / Replace)
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <label className="flex items-start gap-2.5 p-3 rounded-xl border border-gray-200 bg-gray-50/70 cursor-pointer hover:bg-white">
          <input
            type="checkbox"
            checked={scopes.includeMaster}
            onChange={(e) => setScopes({ ...scopes, includeMaster: e.target.checked })}
            className="mt-0.5 rounded text-blue-600"
          />
          <span className="text-xs leading-snug">
            <strong className="text-gray-900 block">Struktur & Master Data</strong>
            <span className="text-gray-500">Rayon, Kategori Keuangan, Struktur Organisasi, Fasilitas, Ibadah, Template.</span>
          </span>
        </label>

        <label className="flex items-start gap-2.5 p-3 rounded-xl border border-gray-200 bg-gray-50/70 cursor-pointer hover:bg-white">
          <input
            type="checkbox"
            checked={scopes.includeMembers}
            onChange={(e) => setScopes({ ...scopes, includeMembers: e.target.checked })}
            className="mt-0.5 rounded text-blue-600"
          />
          <span className="text-xs leading-snug">
            <strong className="text-gray-900 block">Data Jemaat & Kelompok</strong>
            <span className="text-gray-500">Jemaat, Keluarga (KKJ), Sakramen, Kelompok Sel, Anggota Pelayanan.</span>
          </span>
        </label>

        <label className="flex items-start gap-2.5 p-3 rounded-xl border border-gray-200 bg-gray-50/70 cursor-pointer hover:bg-white">
          <input
            type="checkbox"
            checked={scopes.includeTransactions}
            onChange={(e) => setScopes({ ...scopes, includeTransactions: e.target.checked })}
            className="mt-0.5 rounded text-blue-600"
          />
          <span className="text-xs leading-snug">
            <strong className="text-gray-900 block">Transaksi & Aktivitas</strong>
            <span className="text-gray-500">Keuangan, Anggaran, Acara, Pertemuan Unit, Absensi, Pastoral, Dokumen.</span>
          </span>
        </label>

        <label className="flex items-start gap-2.5 p-3 rounded-xl border border-amber-200 bg-amber-50/50 cursor-pointer hover:bg-amber-50">
          <input
            type="checkbox"
            checked={scopes.includeUsers}
            onChange={(e) => setScopes({ ...scopes, includeUsers: e.target.checked })}
            className="mt-0.5 rounded text-amber-600"
          />
          <span className="text-xs leading-snug">
            <strong className="text-amber-900 block">Timpa Akun User Admin (Opsional)</strong>
            <span className="text-amber-700">Default tidak dicentang. Akun Super Admin & Billing tidak akan terhapus.</span>
          </span>
        </label>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Backup, Recovery & Data Utility</h1>
          <p className="text-gray-500 text-sm mt-1">
            Kelola backup per tenant, restore snapshot JSON, salin data antar tenant, serta backup SQL penuh.
          </p>
        </div>
        <button
          onClick={fetchTenants}
          disabled={loadingTenants}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-gray-200 bg-white rounded-xl hover:bg-gray-50 text-gray-700 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingTenants ? 'animate-spin' : ''}`} />
          Muat Ulang Tenant ({tenants.length})
        </button>
      </div>

      {/* Navigation Tabs */}
      <div className="flex border-b border-gray-200 bg-white rounded-t-2xl px-2 overflow-x-auto">
        {[
          { id: 'TENANT_BACKUP', label: 'Backup & Restore Tenant', icon: FileJson },
          { id: 'COPY_TENANT', label: 'Copy Tenant A → B', icon: Copy },
          { id: 'PLATFORM_SQL', label: 'Backup Platform (Full SQL)', icon: Database },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as UtilityTab)}
            className={`flex items-center gap-2 px-5 py-3.5 text-sm font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === tab.id
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            <tab.icon className="w-4 h-4" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: BACKUP & RESTORE TENANT */}
      {activeTab === 'TENANT_BACKUP' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Card 1A: Export Backup Tenant */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-6 space-y-5 h-fit">
            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl">
                <Download className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-gray-900 text-base">1. Backup Data Tenant Tertentu</h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Unduh salinan lengkap data 1 gereja dalam format JSON Snapshot terstruktur.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1.5">Pilih Tenant</label>
              <select
                value={backupTenantId}
                onChange={(e) => setBackupTenantId(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm bg-white"
              >
                <option value="">-- Pilih Gereja / Tenant --</option>
                {tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.id})
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={handleTenantBackup}
              disabled={!backupTenantId || downloadingTenant}
              className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {downloadingTenant ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Menyiapkan Snapshot JSON...
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" /> Unduh Backup Tenant (.json)
                </>
              )}
            </button>

            <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-600 space-y-1">
              <p className="font-bold text-gray-800 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" /> Data yang Tercakup:
              </p>
              <p>
                Master Rayon, Kategori Keuangan, Struktur Organisasi, Jemaat, Keluarga (KKJ), Sakramen, Kelompok Sel, Acara & Registrasi, Keuangan, Anggaran, Pertemuan & Absensi Pengerja, Pastoral Care, Fasilitas, Dokumen, Template, dan User Admin.
              </p>
            </div>
          </div>

          {/* Card 1B: Restore Backup Tenant */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-6 space-y-5">
            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-amber-50 text-amber-600 rounded-xl">
                <Upload className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-gray-900 text-base">2. Restore Data Tenant (Mode Timpa)</h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Unggah file backup `.json` untuk memulihkan data ke tenant tujuan secara atomik (rollback otomatis bila gagal).
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">File Snapshot Backup (.json)</label>
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleRestoreFileChange}
                  className="w-full text-xs border border-gray-300 rounded-xl p-2 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-blue-50 file:text-blue-700 file:font-bold"
                />
              </div>

              {restoreSnapshot && (
                <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 text-xs space-y-1.5">
                  <p className="font-bold text-blue-900">
                    Pratinjau File: {restoreFileName}
                  </p>
                  <p className="text-blue-800">
                    Asal: <strong>{restoreSnapshot.meta.sourceTenantName}</strong> ({restoreSnapshot.meta.sourceTenantId}) •{' '}
                    {new Date(restoreSnapshot.meta.exportedAt).toLocaleString('id-ID')}
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <span className="px-2 py-0.5 bg-white rounded-md font-semibold text-gray-700">
                      Jemaat: {restoreSnapshot.meta.counts?.members ?? 0}
                    </span>
                    <span className="px-2 py-0.5 bg-white rounded-md font-semibold text-gray-700">
                      Keluarga: {restoreSnapshot.meta.counts?.families ?? 0}
                    </span>
                    <span className="px-2 py-0.5 bg-white rounded-md font-semibold text-gray-700">
                      Unit Org: {restoreSnapshot.meta.counts?.ministries ?? 0}
                    </span>
                    <span className="px-2 py-0.5 bg-white rounded-md font-semibold text-gray-700">
                      Keuangan: {restoreSnapshot.meta.counts?.financialRecords ?? 0}
                    </span>
                    <span className="px-2 py-0.5 bg-white rounded-md font-semibold text-gray-700">
                      Acara: {restoreSnapshot.meta.counts?.events ?? 0}
                    </span>
                    <span className="px-2 py-0.5 bg-white rounded-md font-semibold text-gray-700">
                      User Admin: {restoreSnapshot.meta.counts?.users ?? 0}
                    </span>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Tenant Tujuan Restore</label>
                <select
                  value={restoreTenantId}
                  onChange={(e) => {
                    setRestoreTenantId(e.target.value);
                    setRestoreConfirmText('');
                  }}
                  className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm bg-white"
                >
                  <option value="">-- Pilih Tenant Tujuan --</option>
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.id})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {renderScopeCheckboxes(restoreScopes, setRestoreScopes)}

            {restoreTenantId && (
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 space-y-2">
                <p className="text-xs font-bold text-red-800 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  Konfirmasi Penimpaan Data: Ketik ID tenant <code className="bg-white px-1.5 py-0.5 rounded">{restoreTenantId}</code>
                </p>
                <input
                  type="text"
                  placeholder={`Ketik ${restoreTenantId} di sini...`}
                  value={restoreConfirmText}
                  onChange={(e) => setRestoreConfirmText(e.target.value)}
                  className="w-full px-3 py-2 border border-red-300 rounded-lg text-sm bg-white"
                />
              </div>
            )}

            <button
              onClick={handleExecuteRestore}
              disabled={!restoreTenantId || !restoreSnapshot || restoreConfirmText.trim() !== restoreTenantId || restoring}
              className="w-full py-3 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {restoring ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Memulihkan Data Tenant...
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" /> Jalankan Restore (Timpa Data Tujuan)
                </>
              )}
            </button>

            {restoreResult && (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <CheckCircle className="w-4 h-4 text-emerald-600" />
                  Restore ke {restoreResult.targetTenantName} Selesai!
                </p>
                <p>
                  Jemaat: {restoreResult.restoredCounts?.members ?? 0} • Keluarga: {restoreResult.restoredCounts?.families ?? 0} • Unit Org: {restoreResult.restoredCounts?.ministries ?? 0} • Keuangan: {restoreResult.restoredCounts?.financialRecords ?? 0}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: COPY TENANT A -> TENANT B */}
      {activeTab === 'COPY_TENANT' && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-6 max-w-4xl space-y-6">
          <div className="flex items-start gap-3">
            <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
              <Copy className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-gray-900 text-lg">Copy Data dari Tenant A ke Tenant B</h3>
              <p className="text-xs text-gray-500 mt-0.5">
                Salin struktur, master data, jemaat, atau seluruh aktivitas dari 1 gereja ke gereja lain dengan pemetaan UUID otomatis (mode timpa di Tenant B, tanpa memengaruhi Tenant A).
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-11 gap-4 items-end">
            <div className="md:col-span-5">
              <label className="block text-xs font-bold text-gray-700 mb-1.5">Tenant Sumber (A)</label>
              <select
                value={sourceTenantId}
                onChange={(e) => setSourceTenantId(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm bg-white"
              >
                <option value="">-- Pilih Tenant Sumber --</option>
                {tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.id})
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-1 flex justify-center pb-2.5 text-indigo-500">
              <ArrowRight className="w-5 h-5" />
            </div>

            <div className="md:col-span-5">
              <label className="block text-xs font-bold text-gray-700 mb-1.5">Tenant Tujuan (B — Akan Ditimpa)</label>
              <select
                value={targetTenantId}
                onChange={(e) => {
                  setTargetTenantId(e.target.value);
                  setCopyConfirmText('');
                }}
                className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm bg-white"
              >
                <option value="">-- Pilih Tenant Tujuan --</option>
                {tenants
                  .filter((t) => t.id !== sourceTenantId)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.id})
                    </option>
                  ))}
              </select>
            </div>
          </div>

          {renderScopeCheckboxes(copyScopes, setCopyScopes)}

          {targetTenantId && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 space-y-2">
              <p className="text-xs font-bold text-red-800 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Data pada ruang lingkup terpilih di Tenant Tujuan akan ditimpa! Ketik{' '}
                <code className="bg-white px-1.5 py-0.5 rounded">{targetTenantId}</code> untuk melanjutkan:
              </p>
              <input
                type="text"
                placeholder={`Ketik ${targetTenantId} di sini...`}
                value={copyConfirmText}
                onChange={(e) => setCopyConfirmText(e.target.value)}
                className="w-full px-3 py-2 border border-red-300 rounded-lg text-sm bg-white"
              />
            </div>
          )}

          <button
            onClick={handleExecuteCopy}
            disabled={
              !sourceTenantId ||
              !targetTenantId ||
              sourceTenantId === targetTenantId ||
              copyConfirmText.trim() !== targetTenantId ||
              copying
            }
            className="w-full py-3.5 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {copying ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Menyalin Data Tenant A → Tenant B...
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" /> Salin Data Sekarang (Mode Timpa)
              </>
            )}
          </button>

          {copyResult && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1">
              <p className="font-bold flex items-center gap-1.5">
                <CheckCircle className="w-4 h-4 text-emerald-600" />
                Berhasil menyalin data dari {copyResult.sourceTenantName} → {copyResult.targetTenantName}!
              </p>
              <p>
                Rayon: {copyResult.restoredCounts?.rayons ?? 0} • Unit Org: {copyResult.restoredCounts?.ministries ?? 0} • Jemaat: {copyResult.restoredCounts?.members ?? 0} • Keluarga: {copyResult.restoredCounts?.families ?? 0} • Keuangan: {copyResult.restoredCounts?.financialRecords ?? 0} • Acara: {copyResult.restoredCounts?.events ?? 0}
              </p>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: FULL PLATFORM SQL BACKUP */}
      {activeTab === 'PLATFORM_SQL' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="p-6 md:p-8 space-y-6">
              <div className="flex items-start gap-4">
                <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
                  <Database className="h-6 w-6" />
                </div>
                <div className="space-y-1">
                  <h3 className="font-bold text-gray-900 text-lg">Cadangkan Seluruh Database PostgreSQL</h3>
                  <p className="text-sm text-gray-500 leading-relaxed">
                    Mengumpulkan seluruh tabel database semua tenant menjadi 1 file SQL lengkap untuk keperluan disaster recovery tingkat platform.
                  </p>
                </div>
              </div>

              <div className="border-t border-gray-100 pt-6 space-y-4">
                {sqlError && (
                  <div className="p-4 bg-red-50 border border-red-100 rounded-xl flex items-start gap-3 text-red-700 text-sm">
                    <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
                    <p>{sqlError}</p>
                  </div>
                )}

                {sqlSuccess && (
                  <div className="p-4 bg-green-50 border border-green-100 rounded-xl flex items-start gap-3 text-green-700 text-sm">
                    <CheckCircle className="h-5 w-5 shrink-0 mt-0.5" />
                    <p>Backup SQL seluruh platform berhasil diunduh ke perangkat Anda.</p>
                  </div>
                )}

                <button
                  onClick={handleSqlBackup}
                  disabled={isBackingUpSql}
                  className="w-full py-3.5 px-6 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-2 transition-all shadow-sm cursor-pointer"
                >
                  {isBackingUpSql ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" />
                      Memproses Backup SQL...
                    </>
                  ) : (
                    <>
                      <Download className="h-5 w-5" />
                      Unduh Full Database Backup (.sql)
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="bg-blue-50/60 border border-blue-100 rounded-2xl p-6 space-y-3 h-fit">
            <h4 className="font-bold text-blue-900 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-blue-600" />
              Tips Keamanan Backup
            </h4>
            <ul className="text-xs text-blue-800 space-y-2 list-disc list-inside">
              <li>Simpan file backup di penyimpanan terenkripsi (Google Drive / penyimpanan lokal aman).</li>
              <li>Untuk pemulihan 1 gereja saja tanpa mengganggu gereja lain, gunakan tab <strong>Backup & Restore Tenant</strong>.</li>
              <li>Untuk kloning template atau demo ke gereja baru, gunakan tab <strong>Copy Tenant A → B</strong>.</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};

export default SuperAdminBackupPage;

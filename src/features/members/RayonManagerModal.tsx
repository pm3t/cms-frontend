import React, { useEffect, useState } from 'react';
import { X, Plus, Edit3, Trash2, RefreshCw, Layers, Users, Home, Check } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import api from '../../lib/axios';
import { toast } from '../../components/ui/Toast';
import { notifyRayonsUpdated, type RayonItem } from '../../components/ui/RayonSelect';
import { RAYON_PALETTE } from './mapUtils';

interface RayonManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onChanged?: () => void;
}

export default function RayonManagerModal({
  isOpen,
  onClose,
  onChanged,
}: RayonManagerModalProps) {
  const [rayons, setRayons] = useState<RayonItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [saving, setSaving] = useState(false);

  // Add / Edit form
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [coordinatorName, setCoordinatorName] = useState('');
  const [coordinatorPhone, setCoordinatorPhone] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState(RAYON_PALETTE[0]);

  const fetchRayons = async () => {
    setLoading(true);
    try {
      const res = await api.get('/members/rayons', { params: { includeInactive: 'true' } });
      setRayons(Array.isArray(res.data) ? res.data : []);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Gagal memuat daftar Master Rayon');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchRayons();
    }
  }, [isOpen]);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setCode('');
    setCoordinatorName('');
    setCoordinatorPhone('');
    setDescription('');
    setColor(RAYON_PALETTE[rayons.length % RAYON_PALETTE.length]);
  };

  const startEdit = (r: RayonItem) => {
    setEditingId(r.id);
    setName(r.name);
    setCode(r.code || '');
    setCoordinatorName(r.coordinatorName || '');
    setCoordinatorPhone(r.coordinatorPhone || '');
    setDescription(r.description || '');
    setColor(r.color || RAYON_PALETTE[0]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Nama rayon wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        code: code.trim() || null,
        coordinatorName: coordinatorName.trim() || null,
        coordinatorPhone: coordinatorPhone.trim() || null,
        description: description.trim() || null,
        color,
      };

      if (editingId) {
        await api.patch(`/members/rayons/${editingId}`, payload);
        toast.success('Master Rayon berhasil diperbarui (data jemaat & keluarga otomatis tersinkron).');
      } else {
        await api.post('/members/rayons', payload);
        toast.success(`Rayon "${payload.name}" berhasil ditambahkan.`);
      }

      resetForm();
      await fetchRayons();
      notifyRayonsUpdated();
      onChanged?.();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Gagal menyimpan rayon.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (r: RayonItem) => {
    if (
      !confirm(
        `Hapus "${r.name}" dari Master Rayon? Data jemaat yang sudah tercatat tidak akan ikut terhapus.`
      )
    ) {
      return;
    }
    try {
      await api.delete(`/members/rayons/${r.id}`);
      toast.success(`Rayon "${r.name}" berhasil dihapus.`);
      if (editingId === r.id) resetForm();
      await fetchRayons();
      notifyRayonsUpdated();
      onChanged?.();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Gagal menghapus rayon.');
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await api.post('/members/rayons/sync');
      const count = res.data?.importedCount || 0;
      if (count > 0) {
        toast.success(`${count} rayon dari data jemaat/keluarga berhasil diimpor ke Master Rayon.`);
      } else {
        toast.info('Semua rayon dari data jemaat sudah tercatat di Master Rayon.');
      }
      await fetchRayons();
      notifyRayonsUpdated();
      onChanged?.();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Gagal sinkronisasi rayon.');
    } finally {
      setSyncing(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm animate-in fade-in">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl overflow-hidden border border-gray-100 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-5 border-b border-gray-100 bg-gray-50/70 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
              <Layers className="w-5 h-5 text-blue-600" />
              Master Data Rayon / Sektor Wilayah
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Daftarkan rayon resmi gereja agar pilihan di form jemaat, keluarga, dan peta konsisten tanpa salah ketik.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto grid grid-cols-1 lg:grid-cols-5 gap-6 flex-1">
          {/* Left: Form */}
          <form onSubmit={handleSubmit} className="lg:col-span-2 space-y-3 bg-gray-50 p-4 rounded-xl border border-gray-200 h-fit">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-gray-900">
                {editingId ? 'Edit Rayon' : 'Tambah Rayon Baru'}
              </h4>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  Batal Edit
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Nama Rayon / Sektor <span className="text-red-500">*</span>
              </label>
              <Input
                placeholder="Contoh: Rayon 1 - Bintaro"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Kode (Opsional)</label>
                <Input
                  placeholder="Contoh: R1"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">No. HP Koordinator</label>
                <Input
                  placeholder="0812..."
                  value={coordinatorPhone}
                  onChange={(e) => setCoordinatorPhone(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Nama Koordinator Rayon</label>
              <Input
                placeholder="Contoh: Bpk. Hendra Wijaya"
                value={coordinatorName}
                onChange={(e) => setCoordinatorName(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Keterangan Wilayah</label>
              <Input
                placeholder="Contoh: Sektor 1 s/d Sektor 5"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1.5">Warna Penanda Peta</label>
              <div className="flex flex-wrap gap-2">
                {RAYON_PALETTE.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setColor(hex)}
                    className={`w-6 h-6 rounded-full flex items-center justify-center border-2 transition-transform ${
                      color === hex ? 'border-gray-900 scale-110' : 'border-white shadow-xs'
                    }`}
                    style={{ backgroundColor: hex }}
                    title={hex}
                  >
                    {color === hex && <Check className="w-3.5 h-3.5 text-white" />}
                  </button>
                ))}
              </div>
            </div>

            <Button type="submit" disabled={saving} className="w-full mt-2">
              <Plus className="w-4 h-4 mr-1.5" />
              {saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Tambah Rayon'}
            </Button>
          </form>

          {/* Right: List */}
          <div className="lg:col-span-3 flex flex-col">
            <div className="flex items-center justify-between mb-3 gap-2">
              <h4 className="text-sm font-bold text-gray-900">
                Daftar Rayon ({rayons.length})
              </h4>
              <Button variant="outline" size="sm" onClick={handleSync} disabled={syncing}>
                <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${syncing ? 'animate-spin' : ''}`} />
                Impor dari Data Jemaat
              </Button>
            </div>

            {loading ? (
              <div className="p-10 text-center text-sm text-gray-500">Memuat Master Rayon...</div>
            ) : rayons.length === 0 ? (
              <div className="p-8 text-center border-2 border-dashed border-gray-200 rounded-xl text-sm text-gray-500">
                Belum ada Master Rayon. Tambahkan di formulir sebelah kiri atau klik{' '}
                <strong>Impor dari Data Jemaat</strong> untuk menarik nama rayon yang sudah ada.
              </div>
            ) : (
              <div className="space-y-2.5 overflow-y-auto pr-1 max-h-[430px]">
                {rayons.map((r) => (
                  <div
                    key={r.id}
                    className="p-3.5 rounded-xl border border-gray-200 bg-white hover:shadow-xs transition-all flex items-start justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className="w-3.5 h-3.5 rounded-full mt-1 shrink-0 border border-white shadow-xs"
                        style={{ backgroundColor: r.color || '#2563eb' }}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm text-gray-900">{r.name}</span>
                          {r.code && (
                            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-gray-100 text-gray-600">
                              {r.code}
                            </span>
                          )}
                        </div>
                        {r.coordinatorName && (
                          <p className="text-xs text-gray-600 mt-0.5">
                            Koordinator: <strong>{r.coordinatorName}</strong>
                            {r.coordinatorPhone ? ` (${r.coordinatorPhone})` : ''}
                          </p>
                        )}
                        {r.description && (
                          <p className="text-xs text-gray-500 mt-0.5">{r.description}</p>
                        )}
                        <div className="flex items-center gap-3 mt-1.5 text-[11px] text-gray-500 font-medium">
                          <span className="flex items-center gap-1">
                            <Users className="w-3 h-3 text-blue-500" />
                            {r.memberCount ?? 0} jemaat
                          </span>
                          <span className="flex items-center gap-1">
                            <Home className="w-3 h-3 text-emerald-500" />
                            {r.familyCount ?? 0} keluarga
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => startEdit(r)}
                        className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                        title="Edit Rayon"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(r)}
                        className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        title="Hapus Rayon"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-gray-100 bg-gray-50 flex justify-end">
          <Button variant="outline" onClick={onClose}>
            Tutup
          </Button>
        </div>
      </div>
    </div>
  );
}

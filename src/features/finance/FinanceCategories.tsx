import React, { useState, useEffect } from 'react';
import { Plus, Pencil, Trash2, Globe, Lock, CheckCircle2, XCircle, Tag, X } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import api from '../../lib/axios';

interface FinanceCategory {
    id: string;
    name: string;
    code?: string | null;
    type: 'OFFERING' | 'EXPENSE';
    description?: string | null;
    isPublic: boolean;
    isActive: boolean;
    sortOrder: number;
}

export default function FinanceCategories() {
    const [categories, setCategories] = useState<FinanceCategory[]>([]);
    const [loading, setLoading] = useState(true);
    const [filterType, setFilterType] = useState<'OFFERING' | 'EXPENSE'>('OFFERING');

    // Modal state
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingCategory, setEditingCategory] = useState<FinanceCategory | null>(null);
    const [submitting, setSubmitting] = useState(false);

    const [form, setForm] = useState({
        name: '',
        code: '',
        type: 'OFFERING' as 'OFFERING' | 'EXPENSE',
        description: '',
        isPublic: true,
        isActive: true,
    });

    const fetchCategories = async () => {
        setLoading(true);
        try {
            const res = await api.get('/finance/categories');
            setCategories(res.data);
        } catch (err) {
            console.error('Failed to fetch categories', err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchCategories();
    }, []);

    const filtered = categories.filter((c) => c.type === filterType);

    const openCreateModal = () => {
        setEditingCategory(null);
        setForm({
            name: '',
            code: '',
            type: filterType,
            description: '',
            isPublic: filterType === 'OFFERING',
            isActive: true,
        });
        setIsModalOpen(true);
    };

    const openEditModal = (cat: FinanceCategory) => {
        setEditingCategory(cat);
        setForm({
            name: cat.name,
            code: cat.code || '',
            type: cat.type,
            description: cat.description || '',
            isPublic: cat.isPublic,
            isActive: cat.isActive,
        });
        setIsModalOpen(true);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!form.name.trim()) return;
        setSubmitting(true);
        try {
            const payload = {
                name: form.name.trim(),
                code: form.code.trim() || null,
                type: form.type,
                description: form.description.trim() || null,
                isPublic: form.type === 'OFFERING' ? form.isPublic : false,
                isActive: form.isActive,
            };
            if (editingCategory) {
                await api.put(`/finance/categories/${editingCategory.id}`, payload);
            } else {
                await api.post('/finance/categories', payload);
            }
            setIsModalOpen(false);
            fetchCategories();
        } catch (err: any) {
            alert(err.response?.data?.error || 'Gagal menyimpan kategori');
        } finally {
            setSubmitting(false);
        }
    };

    const handleToggleActive = async (cat: FinanceCategory) => {
        try {
            await api.put(`/finance/categories/${cat.id}`, { isActive: !cat.isActive });
            fetchCategories();
        } catch (err: any) {
            alert(err.response?.data?.error || 'Gagal mengubah status kategori');
        }
    };

    const handleTogglePublic = async (cat: FinanceCategory) => {
        try {
            await api.put(`/finance/categories/${cat.id}`, { isPublic: !cat.isPublic });
            fetchCategories();
        } catch (err: any) {
            alert(err.response?.data?.error || 'Gagal mengubah visibilitas portal');
        }
    };

    const handleDelete = async (cat: FinanceCategory) => {
        if (!confirm(`Hapus kategori "${cat.name}"? Histori transaksi lama tidak akan terhapus, namun kategori ini tidak lagi muncul di pilihan baru.`)) return;
        try {
            await api.delete(`/finance/categories/${cat.id}`);
            fetchCategories();
        } catch (err: any) {
            alert(err.response?.data?.error || 'Gagal menghapus kategori');
        }
    };

    return (
        <div className="space-y-5">
            {/* Header + Type Switcher */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-5 rounded-xl border border-gray-100 shadow-sm">
                <div>
                    <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                        <Tag className="w-5 h-5 text-green-600" />
                        Kategori Keuangan Gereja
                    </h3>
                    <p className="text-xs text-gray-500 mt-1">
                        Sesuaikan jenis persembahan & pengeluaran gereja Anda. Kategori persembahan bertanda <strong>Publik</strong> otomatis tampil di Portal Persembahan Online.
                    </p>
                </div>
                <Button onClick={openCreateModal} className="bg-green-600 hover:bg-green-700 text-white shrink-0">
                    <Plus className="w-4 h-4 mr-1.5" />
                    Tambah Kategori
                </Button>
            </div>

            {/* Sub-tabs Offering vs Expense */}
            <div className="flex gap-2">
                <button
                    type="button"
                    onClick={() => setFilterType('OFFERING')}
                    className={`px-4 py-2 rounded-xl text-sm font-semibold border transition-all cursor-pointer ${
                        filterType === 'OFFERING'
                            ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                            : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                    }`}
                >
                    Persembahan (Offering)
                    <span className={`ml-2 px-2 py-0.5 rounded-full text-xs ${filterType === 'OFFERING' ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-600'}`}>
                        {categories.filter((c) => c.type === 'OFFERING').length}
                    </span>
                </button>
                <button
                    type="button"
                    onClick={() => setFilterType('EXPENSE')}
                    className={`px-4 py-2 rounded-xl text-sm font-semibold border transition-all cursor-pointer ${
                        filterType === 'EXPENSE'
                            ? 'bg-red-600 text-white border-red-600 shadow-sm'
                            : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                    }`}
                >
                    Pengeluaran (Expense)
                    <span className={`ml-2 px-2 py-0.5 rounded-full text-xs ${filterType === 'EXPENSE' ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-600'}`}>
                        {categories.filter((c) => c.type === 'EXPENSE').length}
                    </span>
                </button>
            </div>

            {/* Table */}
            <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm whitespace-nowrap">
                        <thead className="bg-gray-50/80 text-gray-600 font-semibold border-b border-gray-100">
                            <tr>
                                <th className="px-5 py-3.5">Kode</th>
                                <th className="px-5 py-3.5">Nama Kategori</th>
                                <th className="px-5 py-3.5">Keterangan</th>
                                {filterType === 'OFFERING' && (
                                    <th className="px-5 py-3.5">Portal Online</th>
                                )}
                                <th className="px-5 py-3.5">Status</th>
                                <th className="px-5 py-3.5 text-right">Aksi</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {loading ? (
                                <tr>
                                    <td colSpan={filterType === 'OFFERING' ? 6 : 5} className="px-6 py-10 text-center text-gray-500">
                                        Memuat kategori...
                                    </td>
                                </tr>
                            ) : filtered.length === 0 ? (
                                <tr>
                                    <td colSpan={filterType === 'OFFERING' ? 6 : 5} className="px-6 py-10 text-center text-gray-500">
                                        Belum ada kategori. Klik "Tambah Kategori" untuk membuat.
                                    </td>
                                </tr>
                            ) : (
                                filtered.map((cat) => (
                                    <tr key={cat.id} className={`hover:bg-gray-50/50 transition-colors ${!cat.isActive ? 'opacity-60' : ''}`}>
                                        <td className="px-5 py-3.5 font-mono text-xs text-gray-500">
                                            {cat.code || '-'}
                                        </td>
                                        <td className="px-5 py-3.5 font-bold text-gray-900">
                                            {cat.name}
                                        </td>
                                        <td className="px-5 py-3.5 text-gray-500 text-xs max-w-xs truncate">
                                            {cat.description || '-'}
                                        </td>
                                        {filterType === 'OFFERING' && (
                                            <td className="px-5 py-3.5">
                                                <button
                                                    type="button"
                                                    onClick={() => handleTogglePublic(cat)}
                                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                                                        cat.isPublic
                                                            ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                                            : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                                                    }`}
                                                    title="Klik untuk ubah visibilitas di Portal Persembahan Online"
                                                >
                                                    {cat.isPublic ? (
                                                        <>
                                                            <Globe className="w-3.5 h-3.5" /> Publik
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Lock className="w-3.5 h-3.5" /> Internal
                                                        </>
                                                    )}
                                                </button>
                                            </td>
                                        )}
                                        <td className="px-5 py-3.5">
                                            <button
                                                type="button"
                                                onClick={() => handleToggleActive(cat)}
                                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                                                    cat.isActive
                                                        ? 'bg-green-100 text-green-700 hover:bg-green-200'
                                                        : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                                                }`}
                                                title="Klik untuk aktif/nonaktifkan"
                                            >
                                                {cat.isActive ? (
                                                    <>
                                                        <CheckCircle2 className="w-3.5 h-3.5" /> Aktif
                                                    </>
                                                ) : (
                                                    <>
                                                        <XCircle className="w-3.5 h-3.5" /> Nonaktif
                                                    </>
                                                )}
                                            </button>
                                        </td>
                                        <td className="px-5 py-3.5 text-right">
                                            <div className="flex items-center justify-end gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() => openEditModal(cat)}
                                                    className="p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                                                    title="Edit Kategori"
                                                >
                                                    <Pencil className="w-4 h-4" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleDelete(cat)}
                                                    className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                                    title="Hapus Kategori"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Modal Tambah / Edit Kategori */}
            {isModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden border border-gray-100">
                        <div className="flex justify-between items-center p-5 border-b border-gray-100">
                            <h3 className="text-lg font-bold text-gray-900">
                                {editingCategory ? 'Edit Kategori Keuangan' : 'Tambah Kategori Keuangan'}
                            </h3>
                            <button
                                type="button"
                                onClick={() => setIsModalOpen(false)}
                                className="text-gray-400 hover:bg-gray-100 p-1.5 rounded-full transition-colors cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="p-5 space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Tipe Transaksi</label>
                                <div className="grid grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setForm({ ...form, type: 'OFFERING', isPublic: true })}
                                        className={`py-2 px-3 rounded-lg border text-sm font-semibold transition-all cursor-pointer ${
                                            form.type === 'OFFERING'
                                                ? 'bg-blue-50 border-blue-500 text-blue-700'
                                                : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                                        }`}
                                    >
                                        Persembahan (Offering)
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setForm({ ...form, type: 'EXPENSE', isPublic: false })}
                                        className={`py-2 px-3 rounded-lg border text-sm font-semibold transition-all cursor-pointer ${
                                            form.type === 'EXPENSE'
                                                ? 'bg-red-50 border-red-500 text-red-700'
                                                : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                                        }`}
                                    >
                                        Pengeluaran (Expense)
                                    </button>
                                </div>
                            </div>

                            <div className="grid grid-cols-3 gap-3">
                                <div className="col-span-2">
                                    <label className="block text-sm font-medium text-gray-700 mb-1">
                                        Nama Kategori <span className="text-red-500">*</span>
                                    </label>
                                    <input
                                        required
                                        type="text"
                                        value={form.name}
                                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                                        placeholder="mis. Persepuluhan, Misi, Pelean Ia"
                                        className="w-full px-3.5 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-green-500 focus:outline-none"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Kode Pos</label>
                                    <input
                                        type="text"
                                        value={form.code}
                                        onChange={(e) => setForm({ ...form, code: e.target.value })}
                                        placeholder="mis. 401"
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-mono focus:ring-2 focus:ring-green-500 focus:outline-none"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Keterangan (Opsional)</label>
                                <textarea
                                    rows={2}
                                    value={form.description}
                                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                                    placeholder="Penjelasan singkat peruntukan kategori ini..."
                                    className="w-full px-3.5 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-green-500 focus:outline-none"
                                />
                            </div>

                            {form.type === 'OFFERING' && (
                                <label className="flex items-start gap-2.5 p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={form.isPublic}
                                        onChange={(e) => setForm({ ...form, isPublic: e.target.checked })}
                                        className="mt-0.5 h-4 w-4 rounded text-emerald-600 focus:ring-emerald-500"
                                    />
                                    <span className="text-xs text-gray-700">
                                        <strong className="text-emerald-800 block">Tampilkan di Portal Persembahan Online</strong>
                                        Jemaat dapat memilih kategori ini saat memberi persembahan lewat halaman publik.
                                    </span>
                                </label>
                            )}

                            <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
                                <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>
                                    Batal
                                </Button>
                                <Button type="submit" disabled={submitting} className="bg-green-600 hover:bg-green-700 text-white">
                                    {submitting ? 'Menyimpan...' : 'Simpan'}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}

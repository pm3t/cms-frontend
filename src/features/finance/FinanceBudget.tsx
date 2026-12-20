import React, { useState, useEffect } from 'react';
import api from '../../lib/axios';
import { PieChart, AlertCircle, Edit2, Plus, Network, X } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Pagination } from '../../components/ui/Pagination';
import { toast } from '../../components/ui/Toast';
import { flattenMinistryTree } from '../../lib/ministryTree';

export default function FinanceBudget() {
    const [year, setYear] = useState(new Date().getFullYear());
    const [month, setMonth] = useState<number | ''>(new Date().getMonth() + 1);
    const [variances, setVariances] = useState<any[]>([]);
    const [ministryReport, setMinistryReport] = useState<any[]>([]);
    const [ministries, setMinistries] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);

    // Add Budget Modal
    const [addOpen, setAddOpen] = useState(false);
    const [newCategory, setNewCategory] = useState('');
    const [newAmount, setNewAmount] = useState('');
    const [newMinistryId, setNewMinistryId] = useState('');

    const fetchVariance = async () => {
        setLoading(true);
        try {
            const params: any = { year };
            if (month) params.month = month;
            const [varRes, minRepRes, minListRes] = await Promise.allSettled([
                api.get('/finance/advanced/budgets/variance', { params }),
                api.get('/finance/by-ministry', { params: { year } }),
                api.get('/ministry'),
            ]);
            if (varRes.status === 'fulfilled') setVariances(Array.isArray(varRes.value.data) ? varRes.value.data : []);
            if (minRepRes.status === 'fulfilled') setMinistryReport(Array.isArray(minRepRes.value.data) ? minRepRes.value.data : []);
            if (minListRes.status === 'fulfilled' && Array.isArray(minListRes.value.data)) setMinistries(minListRes.value.data);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchVariance();
    }, [year, month]);

    const handleSetBudget = async (category: string, amount: number, ministryId?: string) => {
        try {
            await api.post('/finance/advanced/budgets', {
                year,
                month: month || undefined,
                category,
                amount,
                ministryId: ministryId || null,
            });
            toast.success(`Anggaran "${category}" berhasil disimpan.`);
            fetchVariance();
        } catch (err: any) {
            toast.error(err.response?.data?.error || 'Gagal memperbarui anggaran');
        }
    };

    const handleCreateBudgetSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newCategory.trim() || !newAmount) return;
        await handleSetBudget(newCategory.trim(), parseFloat(newAmount), newMinistryId);
        setAddOpen(false);
        setNewCategory('');
        setNewAmount('');
        setNewMinistryId('');
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-4 rounded-xl border border-gray-100 shadow-sm">
                <div className="flex items-center gap-4">
                    <div className="p-2 bg-blue-50 rounded-lg text-blue-600">
                        <PieChart className="w-5 h-5" />
                    </div>
                    <div>
                        <h3 className="font-bold text-gray-900">Anggaran vs Realisasi (Budget vs Actuals)</h3>
                        <p className="text-xs text-gray-500">Pantau efisiensi penggunaan anggaran gereja dan realisasi per bidang</p>
                    </div>
                </div>
                <div className="flex flex-wrap gap-2">
                    <select value={year} onChange={e => setYear(parseInt(e.target.value))} className="text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white">
                        {[2024, 2025, 2026, 2027].map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                    <select value={month} onChange={e => setMonth(e.target.value ? parseInt(e.target.value) : '')} className="text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white">
                        <option value="">Setahun Penuh</option>
                        {Array.from({ length: 12 }, (_, i) => (
                            <option key={i + 1} value={i + 1}>
                                {new Date(0, i).toLocaleString('id-ID', { month: 'long' })}
                            </option>
                        ))}
                    </select>
                    <Button size="sm" onClick={() => setAddOpen(true)}>
                        <Plus className="w-4 h-4 mr-1" /> Tambah Anggaran
                    </Button>
                </div>
            </div>

            {/* Realisasi Keuangan per Bidang (Org Structure Integration) */}
            {ministryReport.length > 0 && (
                <div className="bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-gray-100 bg-blue-50/50 flex items-center justify-between">
                        <h4 className="font-bold text-sm text-gray-900 flex items-center gap-2">
                            <Network className="w-4 h-4 text-blue-600" />
                            Laporan Realisasi Keuangan per Bidang / Departemen ({year})
                        </h4>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left">
                            <thead className="bg-gray-50 text-xs uppercase text-gray-500 border-b border-gray-100">
                                <tr>
                                    <th className="px-4 py-3">Bidang / Unit</th>
                                    <th className="px-4 py-3 text-right">Anggaran</th>
                                    <th className="px-4 py-3 text-right">Pemasukan</th>
                                    <th className="px-4 py-3 text-right">Pengeluaran</th>
                                    <th className="px-4 py-3 text-right">Sisa Anggaran</th>
                                    <th className="px-4 py-3">Serapan</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {ministryReport.map((item) => (
                                    <tr key={item.ministryId} className="hover:bg-gray-50/60">
                                        <td className="px-4 py-3 font-bold text-gray-900">{item.name}</td>
                                        <td className="px-4 py-3 text-right font-semibold">Rp {item.budgeted.toLocaleString('id-ID')}</td>
                                        <td className="px-4 py-3 text-right text-emerald-700 font-semibold">Rp {item.income.toLocaleString('id-ID')}</td>
                                        <td className="px-4 py-3 text-right text-rose-600 font-semibold">Rp {item.expense.toLocaleString('id-ID')}</td>
                                        <td className={`px-4 py-3 text-right font-bold ${item.remaining < 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                                            Rp {item.remaining.toLocaleString('id-ID')}
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="flex items-center gap-2">
                                                <div className="w-20 h-2 bg-gray-100 rounded-full overflow-hidden">
                                                    <div
                                                        className={`h-full rounded-full ${item.utilizationPct > 100 ? 'bg-red-500' : item.utilizationPct > 80 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                                                        style={{ width: `${Math.min(item.utilizationPct, 100)}%` }}
                                                    />
                                                </div>
                                                <span className="text-xs font-bold text-gray-700">{item.utilizationPct}%</span>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            <div className="grid grid-cols-1 gap-4">
                {loading ? (
                    <div className="p-10 text-center text-sm text-gray-500 bg-white rounded-xl border border-gray-100">
                        Memuat data anggaran...
                    </div>
                ) : (
                    variances.slice((currentPage - 1) * pageSize, currentPage * pageSize).map(v => (
                        <div key={v.category} className="bg-white rounded-xl border border-gray-100 p-5 shadow-sm">
                            <div className="flex justify-between items-center mb-4">
                                <h4 className="font-bold text-gray-900">{v.category}</h4>
                                <div className="flex items-center gap-2">
                                    <span className={`text-xs font-bold px-2 py-1 rounded-full ${
                                        v.percentUsed > 100 ? 'bg-red-100 text-red-700' :
                                        v.percentUsed > 80 ? 'bg-yellow-100 text-yellow-700' : 'bg-green-100 text-green-700'
                                    }`}>
                                        {v.percentUsed.toFixed(1)}% Terpakai
                                    </span>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                <div className="space-y-1">
                                    <p className="text-xs font-medium text-gray-400 uppercase">Dianggarkan</p>
                                    <div className="flex items-center gap-2">
                                        <span className="font-bold text-gray-900">Rp {v.budgeted.toLocaleString('id-ID')}</span>
                                        <button onClick={() => {
                                            const newAmt = prompt(`Ubah anggaran untuk ${v.category}:`, v.budgeted.toString());
                                            if (newAmt !== null) handleSetBudget(v.category, parseFloat(newAmt));
                                        }} className="p-1 hover:bg-gray-100 rounded text-gray-400">
                                            <Edit2 className="w-3 h-3" />
                                        </button>
                                    </div>
                                </div>
                                <div className="space-y-1">
                                    <p className="text-xs font-medium text-gray-400 uppercase">Realisasi Pengeluaran</p>
                                    <p className="font-bold text-gray-900">Rp {v.actual.toLocaleString('id-ID')}</p>
                                </div>
                                <div className="space-y-1">
                                    <p className="text-xs font-medium text-gray-400 uppercase">Sisa</p>
                                    <p className={`font-bold ${v.variance < 0 ? 'text-red-600' : 'text-green-600'}`}>
                                        Rp {v.variance.toLocaleString('id-ID')}
                                    </p>
                                </div>
                            </div>

                            <div className="mt-4 w-full bg-gray-100 rounded-full h-2 overflow-hidden">
                                <div
                                    className={`h-2 transition-all duration-500 ${
                                        v.percentUsed > 100 ? 'bg-red-500' :
                                        v.percentUsed > 80 ? 'bg-yellow-500' : 'bg-green-500'
                                    }`}
                                    style={{ width: `${Math.min(v.percentUsed, 100)}%` }}
                                />
                            </div>
                        </div>
                    ))
                )}

                <Pagination
                    currentPage={currentPage}
                    totalPages={Math.ceil(variances.length / pageSize)}
                    onPageChange={setCurrentPage}
                    totalRecords={variances.length}
                    pageSize={pageSize}
                    onPageSizeChange={setPageSize}
                />

                {!loading && variances.length === 0 && (
                    <div className="text-center py-12 bg-gray-50 rounded-2xl border-2 border-dashed border-gray-200">
                        <AlertCircle className="w-10 h-10 text-gray-300 mx-auto mb-3" />
                        <p className="text-gray-500 font-medium">Belum ada data anggaran untuk periode ini.</p>
                        <Button onClick={() => setAddOpen(true)} variant="outline" className="mt-4">
                            <Plus className="w-4 h-4 mr-1" /> Tambah Anggaran Pertama
                        </Button>
                    </div>
                )}
            </div>

            {/* Add Budget Modal */}
            {addOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-xs">
                    <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
                        <div className="p-5 border-b border-gray-100 flex items-center justify-between">
                            <h3 className="font-bold text-gray-900">Tambah Anggaran</h3>
                            <button onClick={() => setAddOpen(false)} className="text-gray-400 hover:text-gray-600">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <form onSubmit={handleCreateBudgetSubmit} className="p-5 space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-gray-700 mb-1">Nama Kategori Anggaran *</label>
                                <input
                                    required
                                    type="text"
                                    placeholder="Contoh: Operasional Bidang Pemuda"
                                    value={newCategory}
                                    onChange={(e) => setNewCategory(e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-gray-700 mb-1">Nominal Anggaran (Rp) *</label>
                                <input
                                    required
                                    type="number"
                                    min="0"
                                    placeholder="5000000"
                                    value={newAmount}
                                    onChange={(e) => setNewAmount(e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                                />
                            </div>
                            {ministries.length > 0 && (
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">Bidang / Departemen (Opsional)</label>
                                    <select
                                        value={newMinistryId}
                                        onChange={(e) => setNewMinistryId(e.target.value)}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                                    >
                                        <option value="">-- Umum / Gereja Pusat --</option>
                                        {flattenMinistryTree(ministries).map((m) => (
                                            <option key={m.id} value={m.id}>{m.label}</option>
                                        ))}
                                    </select>
                                </div>
                            )}
                            <div className="flex justify-end gap-2 pt-2">
                                <Button type="button" variant="ghost" onClick={() => setAddOpen(false)}>Batal</Button>
                                <Button type="submit">Simpan Anggaran</Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}

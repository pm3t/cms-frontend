import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Users, Plus, Edit2, Trash2, Network } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import api from '../../lib/axios';
import { toast } from '../../components/ui/Toast';
import { flattenMinistryTree } from '../../lib/ministryTree';

export default function SmallGroupDashboard() {
    const [groups, setGroups] = useState<any[]>([]);
    const [ministries, setMinistries] = useState<any[]>([]);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingGroup, setEditingGroup] = useState<any | null>(null);
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [type, setType] = useState('CELL_GROUP');
    const [meetingSchedule, setMeetingSchedule] = useState('');
    const [location, setLocation] = useState('');
    const [ministryId, setMinistryId] = useState('');

    const navigate = useNavigate();

    useEffect(() => {
        fetchGroups();
        api.get('/ministry')
            .then(res => {
                if (Array.isArray(res.data)) setMinistries(res.data);
            })
            .catch(() => {
                // Ministry module may not be enabled on lower plans — keep dropdown optional
            });
    }, []);

    const fetchGroups = () => {
        api.get('/groups')
            .then(res => setGroups(Array.isArray(res.data) ? res.data : []))
            .catch(console.error);
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const payload = {
                name,
                description,
                type,
                meetingSchedule,
                location,
                ministryId: ministryId || null,
            };
            if (editingGroup) {
                await api.put(`/groups/${editingGroup.id}`, payload);
                toast.success('Kelompok sel berhasil diperbarui.');
            } else {
                await api.post('/groups', payload);
                toast.success('Kelompok sel berhasil dibuat.');
            }
            setIsModalOpen(false);
            setEditingGroup(null);
            fetchGroups();
        } catch (err: any) {
            toast.error(err.response?.data?.error || (editingGroup ? 'Gagal memperbarui kelompok' : 'Gagal membuat kelompok'));
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm('Yakin ingin menghapus kelompok sel ini?')) return;
        try {
            await api.delete(`/groups/${id}`);
            toast.success('Kelompok sel berhasil dihapus.');
            fetchGroups();
        } catch (err: any) {
            toast.error(err.response?.data?.error || 'Gagal menghapus kelompok');
        }
    };

    const openNewModal = () => {
        setEditingGroup(null);
        setName('');
        setDescription('');
        setType('CELL_GROUP');
        setMeetingSchedule('');
        setLocation('');
        setMinistryId('');
        setIsModalOpen(true);
    };

    const openEditModal = (group: any) => {
        setEditingGroup(group);
        setName(group.name);
        setDescription(group.description || '');
        setType(group.type);
        setMeetingSchedule(group.meetingSchedule || '');
        setLocation(group.location || '');
        setMinistryId(group.ministryId || '');
        setIsModalOpen(true);
    };

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <div>
                    <h2 className="text-2xl font-bold text-gray-900 border-b-2 border-primary-500 pb-1 inline-block">
                        Kelompok Sel (Small Groups)
                    </h2>
                    <p className="text-gray-500 text-sm mt-2">
                        Kelola kelompok sel, persekutuan wilayah, dan tautannya ke struktur organisasi gereja.
                    </p>
                </div>
                <Button onClick={openNewModal}>
                    <Plus className="w-4 h-4 mr-2" />
                    Buat Kelompok Baru
                </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {groups.map(g => (
                    <div key={g.id} className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 hover:shadow-md transition-shadow cursor-pointer" onClick={() => navigate(`/small-groups/${g.id}`)}>
                        <div className="flex justify-between items-start mb-3">
                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5 mb-2">
                                    <span className="text-xs font-bold text-primary-600 bg-primary-50 px-2 py-0.5 rounded-md">
                                        {g.type.replace('_', ' ')}
                                    </span>
                                    {g.ministry && (
                                        <span className="text-[11px] font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md inline-flex items-center gap-1">
                                            <Network className="w-3 h-3" />
                                            {g.ministry.name}
                                        </span>
                                    )}
                                </div>
                                <h3 className="font-semibold text-gray-900 text-lg truncate">{g.name}</h3>
                            </div>
                            <div className="flex gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                                <button onClick={() => openEditModal(g)} className="p-1.5 text-gray-500 hover:bg-gray-100 rounded" title="Edit Kelompok">
                                    <Edit2 className="w-4 h-4" />
                                </button>
                                <button onClick={() => handleDelete(g.id)} className="p-1.5 text-red-500 hover:bg-red-50 rounded" title="Hapus Kelompok">
                                    <Trash2 className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                        <p className="text-sm text-gray-500 line-clamp-2 mb-4 h-10">{g.description || 'Belum ada deskripsi'}</p>
                        
                        <div className="pt-4 border-t border-gray-50 flex items-center justify-between text-sm">
                            <div className="flex items-center text-gray-600">
                                <Users className="w-4 h-4 mr-1.5" />
                                <span>{g._count?.members || 0} Anggota</span>
                            </div>
                            {g.meetingSchedule && (
                                <span className="text-gray-500 truncate max-w-[140px]">{g.meetingSchedule}</span>
                            )}
                        </div>
                    </div>
                ))}
                {groups.length === 0 && (
                    <div className="col-span-full py-12 text-center text-gray-500 bg-white rounded-xl border border-dashed border-gray-200">
                        Belum ada kelompok sel. Klik "Buat Kelompok Baru" untuk menambahkan.
                    </div>
                )}
            </div>

            {/* Create / Edit Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl w-full max-w-md shadow-xl overflow-hidden">
                        <div className="flex justify-between items-center p-5 border-b border-gray-100">
                            <h3 className="font-bold text-gray-900">{editingGroup ? 'Edit Kelompok Sel' : 'Buat Kelompok Sel Baru'}</h3>
                            <button onClick={() => { setIsModalOpen(false); setEditingGroup(null); }} className="text-gray-400 hover:bg-gray-100 p-1.5 rounded-full">✕</button>
                        </div>
                        <form onSubmit={handleSave} className="p-5 space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Nama Kelompok</label>
                                <input required type="text" value={name} onChange={e => setName(e.target.value)} placeholder="Contoh: Komsel Bintaro Sektor 1" className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500" />
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Jenis</label>
                                    <select value={type} onChange={e => setType(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-primary-500">
                                        <option value="CELL_GROUP">Cell Group / Komsel</option>
                                        <option value="FELLOWSHIP">Persekutuan (Fellowship)</option>
                                        <option value="COMMISSION">Komisi</option>
                                        <option value="MINISTRY">Pelayanan</option>
                                    </select>
                                </div>
                                {ministries.length > 0 && (
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Bidang / Unit Induk</label>
                                        <select value={ministryId} onChange={e => setMinistryId(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-primary-500">
                                            <option value="">-- Tidak Ditautkan --</option>
                                            {flattenMinistryTree(ministries).map(m => (
                                                <option key={m.id} value={m.id}>{m.label}</option>
                                            ))}
                                        </select>
                                    </div>
                                )}
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Deskripsi</label>
                                <textarea rows={2} value={description} onChange={e => setDescription(e.target.value)} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500" />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Jadwal Pertemuan</label>
                                <input type="text" value={meetingSchedule} onChange={e => setMeetingSchedule(e.target.value)} placeholder="Contoh: Setiap Jumat 19:00" className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500" />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Lokasi</label>
                                <input type="text" value={location} onChange={e => setLocation(e.target.value)} placeholder="Contoh: Rumah Bpk. Andi, Bintaro" className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500" />
                            </div>
                            <div className="flex justify-end gap-2 pt-2">
                                <Button type="button" variant="ghost" onClick={() => { setIsModalOpen(false); setEditingGroup(null); }}>Batal</Button>
                                <Button type="submit">Simpan</Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}

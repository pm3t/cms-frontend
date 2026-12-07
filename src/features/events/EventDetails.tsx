import { useState, useEffect } from 'react';
import api from '../../lib/axios';
import { useParams, Link } from 'react-router-dom';
import { ChevronLeft, CheckCircle, XCircle, Trash2, Bell, Calendar, Clock, MapPin, ExternalLink, Ban, RotateCcw, Download } from 'lucide-react';
import * as XLSX from 'xlsx';
import { Button } from '../../components/ui/Button';

export default function EventDetails() {
    const { id } = useParams();
    const [event, setEvent] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [sendingReminders, setSendingReminders] = useState(false);

    const fetchDetails = async () => {
        try {
            const res = await api.get(`/events/${id}`);
            setEvent(res.data);
        } catch (error) {
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchDetails();
    }, [id]);

    const handleCheckIn = async (regId: string, currentStatus: string) => {
        const newStatus = currentStatus === 'ATTENDED' ? 'REGISTERED' : 'ATTENDED';
        try {
            await api.patch(`/events/${id}/registrations/${regId}/checkin`, { status: newStatus });
            fetchDetails();
        } catch (err) {
            alert('Failed to check in');
        }
    };

    const handleToggleCancel = async (regId: string, currentStatus: string) => {
        const isCancelled = currentStatus === 'CANCELLED';
        const confirmMsg = isCancelled
            ? 'Pulihkan pendaftaran ini kembali aktif (REGISTERED)?'
            : 'Batalkan pendaftaran ini (status akan menjadi CANCELLED)?';
        if (!confirm(confirmMsg)) return;

        try {
            await api.patch(`/events/${id}/registrations/${regId}/checkin`, {
                status: isCancelled ? 'REGISTERED' : 'CANCELLED'
            });
            fetchDetails();
        } catch {
            alert('Gagal mengubah status pendaftaran');
        }
    };

    const handleDeleteReg = async (regId: string, name: string) => {
        if (!confirm(`Hapus pendaftar "${name}" secara permanen dari database? Data yang dihapus tidak dapat dipulihkan.`)) return;
        try {
            await api.delete(`/events/${id}/registrations/${regId}`);
            fetchDetails();
        } catch (err: any) {
            alert(err.response?.data?.error || 'Gagal menghapus pendaftar');
        }
    };

    const handleExportExcel = () => {
        if (!event?.registrations || event.registrations.length === 0) {
            alert('Belum ada data pendaftar untuk di-export.');
            return;
        }

        const dataToExport = event.registrations.map((reg: any, index: number) => ({
            'No#': index + 1,
            'Nama': reg.name || '',
            'Email': reg.email || '',
            'No.HP': reg.phone || '',
        }));

        const worksheet = XLSX.utils.json_to_sheet(dataToExport);
        worksheet['!cols'] = [
            { wch: 8 },
            { wch: 30 },
            { wch: 30 },
            { wch: 20 },
        ];

        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Registrants');

        const safeTitle = (event.title || 'Event').replace(/[^a-zA-Z0-9_-]+/g, '_');
        const timestamp = new Date().toISOString().split('T')[0];
        XLSX.writeFile(workbook, `Registrants_${safeTitle}_${timestamp}.xlsx`);
    };

    const handleSendReminders = async () => {
        if (!confirm('Send reminder emails to all confirmed and waitlisted registrants?')) return;
        setSendingReminders(true);
        try {
            const res = await api.post(`/events/${id}/remind-all`, {});
            alert(`Reminders sent successfully to ${res.data.count} people!`);
        } catch (err) {
            alert('Failed to send reminders.');
        } finally {
            setSendingReminders(false);
        }
    };

    if (loading) return <div className="p-8 text-center text-gray-500">Loading details...</div>;
    if (!event) return <div className="p-8 text-center text-red-500">Event not found</div>;

    const registered = event.registrations.filter((r: any) => r.status === 'REGISTERED').length;
    const waitlisted = event.registrations.filter((r: any) => r.status === 'WAITLISTED').length;
    const attended = event.registrations.filter((r: any) => r.status === 'ATTENDED').length;

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start sm:items-center gap-4">
                    <Link to="/events" className="p-2 bg-white rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 shrink-0">
                        <ChevronLeft className="w-5 h-5" />
                    </Link>
                    <div>
                        <h2 className="text-2xl font-bold text-gray-900">{event.title}</h2>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-gray-500 text-sm mt-1.5">
                            <span className="flex items-center gap-1.5">
                                <Calendar className="w-4 h-4 text-indigo-500" />
                                {new Date(event.startDate).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                            </span>
                            <span className="flex items-center gap-1.5 font-medium text-indigo-800 bg-indigo-50 px-2 py-0.5 rounded text-xs">
                                <Clock className="w-3.5 h-3.5 text-indigo-600" />
                                {new Date(event.startDate).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace('.', ':')} - {new Date(event.endDate).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace('.', ':')} WIB
                            </span>
                            {event.location && (
                                <span className="flex items-center gap-1 text-xs text-gray-500">
                                    <MapPin className="w-3.5 h-3.5 text-gray-400" />
                                    {event.location}
                                </span>
                            )}
                        </div>
                    </div>
                </div>
                <div className="flex items-center gap-2 self-start sm:self-auto">
                    <a
                        href={`/register-event/${event.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 shadow-sm transition-colors"
                        title="Buka Public Registration Link"
                    >
                        <ExternalLink className="w-4 h-4 text-indigo-600" />
                        <span>Public Link</span>
                    </a>
                    <Button
                        onClick={handleSendReminders}
                        disabled={sendingReminders || event.registrations.length === 0}
                        variant="outline"
                        className="bg-white border-blue-200 text-blue-700 hover:bg-blue-50"
                    >
                        <Bell className="w-4 h-4 mr-2" />
                        {sendingReminders ? 'Sending...' : 'Send Reminders'}
                    </Button>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 text-center">
                    <p className="text-sm font-medium text-gray-500">Capacity</p>
                    <p className="text-3xl font-bold text-gray-900 mt-2">{event.capacity || 'Unlimited'}</p>
                </div>
                <div className="bg-blue-50 rounded-xl shadow-sm border border-blue-100 p-5 text-center">
                    <p className="text-sm font-medium text-blue-600">Registered</p>
                    <p className="text-3xl font-bold text-blue-900 mt-2">{registered}</p>
                </div>
                <div className="bg-orange-50 rounded-xl shadow-sm border border-orange-100 p-5 text-center">
                    <p className="text-sm font-medium text-orange-600">Waitlisted</p>
                    <p className="text-3xl font-bold text-orange-900 mt-2">{waitlisted}</p>
                </div>
                <div className="bg-green-50 rounded-xl shadow-sm border border-green-100 p-5 text-center">
                    <p className="text-sm font-medium text-green-600">Attended (Checked In)</p>
                    <p className="text-3xl font-bold text-green-900 mt-2">{attended}</p>
                </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="p-5 border-b border-gray-100 flex flex-wrap justify-between items-center gap-3 bg-gray-50/50">
                    <h3 className="font-semibold text-gray-800">Registrants ({event.registrations.length})</h3>
                    <Button
                        onClick={handleExportExcel}
                        disabled={event.registrations.length === 0}
                        variant="outline"
                        size="sm"
                        className="bg-white border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                    >
                        <Download className="w-4 h-4 mr-1.5" />
                        Export Excel
                    </Button>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm whitespace-nowrap">
                        <thead className="bg-gray-50/80 text-gray-600 font-medium">
                            <tr>
                                <th className="px-5 py-4">Name</th>
                                <th className="px-5 py-4">Contact</th>
                                <th className="px-5 py-4">Status</th>
                                <th className="px-5 py-4">Check-in Time</th>
                                <th className="px-5 py-4 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {event.registrations.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="px-6 py-12 text-center text-gray-500">No registrations yet.</td>
                                </tr>
                            ) : (
                                event.registrations.map((reg: any) => (
                                    <tr key={reg.id} className="hover:bg-gray-50/50">
                                        <td className="px-5 py-4 font-semibold text-gray-900">{reg.name}</td>
                                        <td className="px-5 py-4 text-gray-500 text-xs">
                                            {reg.email && <div>{reg.email}</div>}
                                            {reg.phone && <div>{reg.phone}</div>}
                                            {!reg.email && !reg.phone && '-'}
                                        </td>
                                        <td className="px-5 py-4">
                                            <span className={`px-2.5 py-1 rounded-full text-xs font-bold \${
                                                reg.status === 'ATTENDED' ? 'bg-green-100 text-green-700' :
                                                reg.status === 'REGISTERED' ? 'bg-blue-100 text-blue-700' :
                                                reg.status === 'WAITLISTED' ? 'bg-orange-100 text-orange-700' :
                                                'bg-red-100 text-red-700'
                                            }`}>
                                                {reg.status}
                                            </span>
                                        </td>
                                        <td className="px-5 py-4 text-gray-500 text-xs">
                                            {reg.checkInTime ? new Date(reg.checkInTime).toLocaleTimeString('id-ID') : '-'}
                                        </td>
                                        <td className="px-5 py-4 text-right">
                                            <div className="flex items-center justify-end gap-1.5">
                                                {reg.status !== 'CANCELLED' && (
                                                    <Button
                                                        variant={reg.status === 'ATTENDED' ? 'outline' : 'primary'}
                                                        size="sm"
                                                        onClick={() => handleCheckIn(reg.id, reg.status)}
                                                        className={reg.status === 'ATTENDED' ? 'text-gray-600' : 'bg-green-600 hover:bg-green-700 border-none'}
                                                    >
                                                        {reg.status === 'ATTENDED' ? <XCircle className="w-4 h-4 mr-1" /> : <CheckCircle className="w-4 h-4 mr-1" />}
                                                        {reg.status === 'ATTENDED' ? 'Undo Check-in' : 'Check In'}
                                                    </Button>
                                                )}

                                                {/* Batalkan atau Pulihkan */}
                                                <button
                                                    onClick={() => handleToggleCancel(reg.id, reg.status)}
                                                    className={`p-1.5 rounded transition-colors ${
                                                        reg.status === 'CANCELLED'
                                                            ? 'text-indigo-600 hover:bg-indigo-50 hover:text-indigo-700'
                                                            : 'text-gray-400 hover:text-amber-600 hover:bg-amber-50'
                                                    }`}
                                                    title={reg.status === 'CANCELLED' ? 'Pulihkan Pendaftaran' : 'Batalkan Pendaftaran'}
                                                >
                                                    {reg.status === 'CANCELLED' ? (
                                                        <RotateCcw className="w-4 h-4" />
                                                    ) : (
                                                        <Ban className="w-4 h-4" />
                                                    )}
                                                </button>

                                                {/* Hapus Permanen dari Database */}
                                                <button
                                                    onClick={() => handleDeleteReg(reg.id, reg.name)}
                                                    className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                                                    title="Hapus Permanen dari Database"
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
        </div>
    );
}

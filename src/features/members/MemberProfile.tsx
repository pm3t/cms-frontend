import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { ArrowLeft, Camera, Users, BookOpen, Save, Trash2, Plus, ShieldCheck, MapPin, UserCheck, Home, Printer } from 'lucide-react';
import api from '../../lib/axios';
import { resolveFileUrl } from '../../lib/config';
import LocationPickerModal from './LocationPickerModal';
import RayonSelect from '../../components/ui/RayonSelect';
import { flattenMinistryTree } from '../../lib/ministryTree';

export default function MemberProfile() {
    const { id } = useParams();
    const navigate = useNavigate();

    const [member, setMember] = useState<any>(null);
    const [families, setFamilies] = useState<any[]>([]);
    const [availableSkills, setAvailableSkills] = useState<any[]>([]);
    const [uploadingPhoto, setUploadingPhoto] = useState(false);
    const photoInputRef = useRef<HTMLInputElement>(null);

    // Tab State
    const [activeTab, setActiveTab] = useState<'profile' | 'family' | 'sacraments' | 'skills'>('profile');
    const [loading, setLoading] = useState(true);
    const [loadingSkills, setLoadingSkills] = useState(false);

    // Feature availability (detected from API responses)
    const [hasMinistryFeature, setHasMinistryFeature] = useState<boolean | null>(null);

    const [sacramentForm, setSacramentForm] = useState({ type: 'BAPTISM', date: '', location: '', pastorName: '' });
    const [newFamilyName, setNewFamilyName] = useState('');
    const [selectedSkillId, setSelectedSkillId] = useState('');
    const [proficiency, setProficiency] = useState<number>(3);
    const [newMobilePassword, setNewMobilePassword] = useState('');

    // Grant Web Admin Access Modal
    const [grantAdminOpen, setGrantAdminOpen] = useState(false);
    const [grantingAdmin, setGrantingAdmin] = useState(false);
    const [ministriesForScope, setMinistriesForScope] = useState<any[]>([]);
    const [grantForm, setGrantForm] = useState({
        email: '',
        roleName: '',
        scopedMinistryId: '',
        password: '',
    });

    // Editing State
    const [isEditing, setIsEditing] = useState(false);
    const [editForm, setEditForm] = useState<any>({
        firstName: '',
        lastName: '',
        referenceNumber: '',
        gender: 'M',
        birthDate: '',
        address: '',
        email: '',
        phone: '',
        memberType: 'MEMBER',
        status: 'ACTIVE',
        category: 'ADULT',
        isPrivate: false,
        rayon: '',
        district: '',
        city: '',
        postalCode: '',
        latitude: null,
        longitude: null,
    });
    const [pickerModalOpen, setPickerModalOpen] = useState(false);
    const [ageRules, setAgeRules] = useState<any[]>([]);

    useEffect(() => {
        api.get('/tenant/profile')
            .then(res => {
                if (res.data?.ageGroupRules && Array.isArray(res.data.ageGroupRules)) {
                    setAgeRules(res.data.ageGroupRules);
                }
            })
            .catch(err => console.error('Failed to fetch age group rules:', err));
    }, []);

    const calculateCategory = (birthDateStr: string) => {
        if (!birthDateStr) return editForm.category;
        const birthDate = new Date(birthDateStr);
        if (isNaN(birthDate.getTime())) return editForm.category;

        const today = new Date();
        let age = today.getFullYear() - birthDate.getFullYear();
        const m = today.getMonth() - birthDate.getMonth();
        if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
            age--;
        }

        const rules = ageRules.length > 0 ? ageRules : [
            { category: 'CHILDREN', minAge: 0, maxAge: 12, label: 'Anak' },
            { category: 'YOUTH', minAge: 13, maxAge: 20, label: 'Remaja/Youth' },
            { category: 'ADULT', minAge: 21, maxAge: 59, label: 'Dewasa' },
            { category: 'ELDERLY', minAge: 60, maxAge: 150, label: 'Lansia' }
        ];

        const matched = rules.find((r: any) => age >= r.minAge && age <= r.maxAge);
        return matched ? matched.category : 'ADULT';
    };

    const handleBirthDateChange = (dateVal: string) => {
        const calculatedCat = calculateCategory(dateVal);
        setEditForm((prev: any) => ({
            ...prev,
            birthDate: dateVal,
            category: calculatedCat
        }));
    };

    const fetchData = async () => {
        if (!id) return;
        try {
            const [memRes, famRes] = await Promise.allSettled([
                api.get(`/members/${id}`),
                api.get('/members/families/all'),
            ]);

            // Member data is critical — fail if it can't be loaded
            if (memRes.status === 'rejected') throw memRes.reason;
            setMember(memRes.value.data);
            setEditForm({
                firstName: memRes.value.data.firstName || '',
                lastName: memRes.value.data.lastName || '',
                referenceNumber: memRes.value.data.referenceNumber || '',
                gender: memRes.value.data.gender || 'M',
                birthDate: memRes.value.data.birthDate ? new Date(memRes.value.data.birthDate).toISOString().split('T')[0] : '',
                address: memRes.value.data.address || '',
                email: memRes.value.data.email || '',
                phone: memRes.value.data.phone || '',
                memberType: memRes.value.data.memberType || 'MEMBER',
                status: memRes.value.data.status || 'ACTIVE',
                category: memRes.value.data.category || 'ADULT',
                isPrivate: memRes.value.data.isPrivate || false,
                rayon: memRes.value.data.rayon || '',
                district: memRes.value.data.district || '',
                city: memRes.value.data.city || '',
                postalCode: memRes.value.data.postalCode || '',
                latitude: memRes.value.data.latitude ?? null,
                longitude: memRes.value.data.longitude ?? null,
            });

            // Families — non-critical, default to empty list
            if (famRes.status === 'fulfilled' && Array.isArray(famRes.value.data)) {
                setFamilies(famRes.value.data);
            }

            setLoading(false);
        } catch (err) {
            console.error(err);
            alert("Failed to load member profile.");
            navigate('/members');
        }
    };

    // Lazy-load skills only when the Skills tab is opened
    const fetchSkills = async () => {
        if (availableSkills.length > 0 || hasMinistryFeature === false) return;
        setLoadingSkills(true);
        try {
            const res = await api.get('/ministry/skills');
            setAvailableSkills(res.data);
            setHasMinistryFeature(true);
        } catch (err: any) {
            const status = err?.response?.status;
            if (status === 403) {
                // Plan doesn't include ministry_management — hide the tab
                setHasMinistryFeature(false);
            } else {
                console.error('[MemberProfile] Failed to load skills:', err.message);
            }
        } finally {
            setLoadingSkills(false);
        }
    };

    const handleTabChange = (tab: 'profile' | 'family' | 'sacraments' | 'skills') => {
        setActiveTab(tab);
        if (tab === 'skills') fetchSkills();
    };

    const handleOpenGrantAdmin = () => {
        setGrantForm({
            email: member.email || '',
            roleName: '',
            scopedMinistryId: '',
            password: '',
        });
        api.get('/ministry').then((res) => {
            if (Array.isArray(res.data)) setMinistriesForScope(res.data);
        }).catch(() => {});
        setGrantAdminOpen(true);
    };

    const handleGrantAdminSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!grantForm.email.trim()) {
            alert('Email wajib diisi untuk login Web Admin.');
            return;
        }
        setGrantingAdmin(true);
        try {
            const fullName = `${member.firstName} ${member.lastName || ''}`.trim();
            await api.post('/users', {
                memberId: member.id,
                name: fullName,
                email: grantForm.email.trim(),
                roleName: grantForm.roleName.trim() || undefined,
                scopedMinistryId: grantForm.scopedMinistryId || null,
                ...(grantForm.password.trim() ? { password: grantForm.password.trim() } : {}),
            });
            alert(`Akses Web Admin berhasil diberikan kepada ${fullName} (1 password untuk Web & Mobile)!`);
            setGrantAdminOpen(false);
            await fetchData();
        } catch (err: any) {
            alert(err.response?.data?.error || 'Gagal memberikan akses Web Admin.');
        } finally {
            setGrantingAdmin(false);
        }
    };

    const handlePromoteToMember = async () => {
        if (!confirm(`Ubah tipe keanggotaan "${member.firstName} ${member.lastName || ''}" menjadi Jemaat tetap?`)) return;
        try {
            await api.patch(`/members/${id}`, { memberType: 'MEMBER' });
            alert('Berhasil diubah menjadi Jemaat!');
            fetchData();
        } catch (err: any) {
            alert('Gagal mengubah tipe keanggotaan: ' + (err.response?.data?.error || err.message));
        }
    };

    const handleSaveProfile = async () => {
        if (!editForm.firstName.trim()) {
            alert('First name is required');
            return;
        }
        try {
            const payload = {
                ...editForm,
                birthDate: editForm.birthDate ? new Date(editForm.birthDate).toISOString() : null,
                referenceNumber: editForm.referenceNumber || null
            };
            await api.patch(`/members/${id}`, payload);
            alert('Profile updated successfully!');
            setIsEditing(false);
            fetchData();
        } catch (err: any) {
            alert('Failed to save profile: ' + (err.response?.data?.error || err.message));
        }
    };

    useEffect(() => {
        fetchData();
    }, [id, navigate]);

    const handleUpdatePicture = () => {
        photoInputRef.current?.click();
    };

    const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setUploadingPhoto(true);
        try {
            const form = new FormData();
            form.append('photo', file);
            const res = await api.post(
                `/members/${id}/photo`,
                form,
                {
                    headers: {
                        'Content-Type': 'multipart/form-data'
                    }
                }
            );
            setMember((prev: any) => ({ ...prev, photoUrl: res.data.photoUrl }));
        } catch (err: any) {
            alert('Gagal upload foto: ' + (err.response?.data?.error || err.message));
        } finally {
            setUploadingPhoto(false);
            if (photoInputRef.current) photoInputRef.current.value = '';
        }
    };

    const handleAssignFamily = async (e: React.ChangeEvent<HTMLSelectElement>) => {
        try {
            const famId = e.target.value || null;
            await api.patch(`/members/${id}`, { familyId: famId });
            alert('Family updated');
            fetchData();
        } catch (err) {
            console.error(err);
        }
    };

    const handleSetAsHead = async () => {
        if (!member.familyId) return;
        try {
            await api.patch(`/members/families/${member.familyId}`, { headOfFamilyId: member.id, name: member.family.name });
            alert('Set as Family Head successfully!');
            fetchData();
        } catch (err) {
            console.error(err);
        }
    };

    const handleAddSacrament = async () => {
        try {
            await api.post(`/members/${id}/sacraments`, sacramentForm);
            alert('Sacrament record added!');
            fetchData();
        } catch (err) {
            console.error(err);
        }
    };

    const handleAddSkill = async () => {
        if (!selectedSkillId) return;
        try {
            await api.post(`/ministry/skills/members/${id}`, { skillId: selectedSkillId, proficiency });
            setSelectedSkillId(''); // Reset selection
            fetchData();
        } catch (err) {
            console.error(err);
            alert('Failed to add skill');
        }
    };

    const handleRemoveSkill = async (skillId: string) => {
        if (!window.confirm('Remove this skill?')) return;
        try {
            await api.delete(`/ministry/skills/members/${id}/${skillId}`);
            fetchData();
        } catch (err) {
            console.error(err);
            alert('Failed to remove skill');
        }
    };

    const handleCreateFamily = async () => {
        if (!newFamilyName.trim()) return;
        try {
            const res = await api.post(`/members/families/create`, { name: newFamilyName });
            alert(`Family "${res.data.name}" created! Now you can assign members to it.`);
            fetchData();
        } catch (err) {
            console.error(err);
            alert("Errors creating family.");
        }
    };

    const handleResetMobilePassword = async () => {
        if (!newMobilePassword || newMobilePassword.length < 6) {
            alert('Password minimal 6 karakter');
            return;
        }
        try {
            await api.post(`/members/${id}/reset-password`, { password: newMobilePassword });
            alert('Password mobile berhasil diupdate/reset!');
            setNewMobilePassword('');
            fetchData();
        } catch (err: any) {
            alert('Gagal mereset password: ' + (err.response?.data?.error || err.message));
        }
    };


    if (loading || !member) return <div className="p-8 text-center text-gray-500">Loading Member Profile...</div>;

    return (
        <div className="max-w-4xl mx-auto space-y-6">
            <button onClick={() => navigate('/members')} className="flex items-center text-sm font-medium text-gray-500 hover:text-gray-900 transition-colors">
                <ArrowLeft className="w-4 h-4 mr-1" /> Back to Directory
            </button>

            {/* Header / Meta Card */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="h-32 bg-gradient-to-r from-primary-500 to-primary-700"></div>
                <div className="px-8 pb-8 flex flex-col sm:flex-row gap-6 items-start -mt-12">
                    <div className="relative group">
                        <div className="w-24 h-24 rounded-2xl bg-white p-1 border border-gray-200 shadow-sm relative">
                            {member.photoUrl ? (
                                <img
                                    src={resolveFileUrl(member.photoUrl)}
                                    alt="Avatar"
                                    className="w-full h-full rounded-xl object-cover"
                                />
                            ) : (
                                <div className="w-full h-full rounded-xl bg-primary-100 flex items-center justify-center text-primary-600 font-bold text-2xl">
                                    {member.firstName.charAt(0)}
                                </div>
                            )}
                            <button
                                onClick={handleUpdatePicture}
                                disabled={uploadingPhoto}
                                className="absolute inset-0 bg-black/50 hidden group-hover:flex items-center justify-center rounded-xl text-white transition-all cursor-pointer disabled:opacity-60"
                            >
                                {uploadingPhoto ? (
                                    <span className="text-xs font-semibold">Uploading...</span>
                                ) : (
                                    <Camera className="w-6 h-6" />
                                )}
                            </button>
                        </div>
                        {/* Hidden file input */}
                        <input
                            ref={photoInputRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/gif"
                            className="hidden"
                            onChange={handlePhotoFileChange}
                        />
                    </div>
                    <div className="flex-1 mt-14 sm:mt-0 pt-2">
                        <h1 className="text-2xl font-bold text-gray-900">{member.firstName} {member.lastName}</h1>
                        <p className="text-gray-500 font-medium">{member.email || 'No email registered'} • {member.phone || 'No phone'}</p>

                        <div className="flex flex-wrap items-center gap-2 mt-3">
                            <span className={`px-3 py-1 text-xs font-bold rounded-full ${
                                (member.memberType || 'MEMBER') === 'MEMBER'
                                    ? 'bg-indigo-100 text-indigo-700'
                                    : member.memberType === 'SYMPATHIZER'
                                        ? 'bg-amber-100 text-amber-800'
                                        : 'bg-purple-100 text-purple-700'
                            }`}>
                                {(member.memberType || 'MEMBER') === 'MEMBER'
                                    ? 'Jemaat'
                                    : member.memberType === 'SYMPATHIZER'
                                        ? 'Simpatisan'
                                        : 'Tamu'}
                            </span>
                            <span className="px-3 py-1 bg-green-100 text-green-700 text-xs font-bold rounded-full">{member.status}</span>
                            <span className="px-3 py-1 bg-blue-100 text-blue-700 text-xs font-bold rounded-full">{member.category}</span>
                            {(member.memberType === 'SYMPATHIZER' || member.memberType === 'VISITOR') && (
                                <button
                                    type="button"
                                    onClick={handlePromoteToMember}
                                    className="inline-flex items-center gap-1.5 px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-full shadow-xs transition-colors cursor-pointer"
                                >
                                    <UserCheck className="w-3.5 h-3.5" />
                                    Jadikan Jemaat
                                </button>
                            )}
                            {member.adminUser ? (
                                member.status !== 'ACTIVE' ? (
                                    <span className="inline-flex items-center gap-1 px-3 py-1 bg-red-100 text-red-700 text-xs font-bold rounded-full">
                                        <ShieldCheck className="w-3.5 h-3.5" />
                                        Akses Web Admin Diblokir (Nonaktif)
                                    </span>
                                ) : (
                                    <span className="inline-flex items-center gap-1 px-3 py-1 bg-emerald-100 text-emerald-800 text-xs font-bold rounded-full">
                                        <ShieldCheck className="w-3.5 h-3.5" />
                                        Web Admin: {member.adminUser.role?.name || 'Aktif'}
                                    </span>
                                )
                            ) : (
                                member.status === 'ACTIVE' && (
                                    <button
                                        type="button"
                                        onClick={handleOpenGrantAdmin}
                                        className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-full shadow-xs transition-colors cursor-pointer"
                                    >
                                        <ShieldCheck className="w-3.5 h-3.5" />
                                        Beri Akses Web Admin
                                    </button>
                                )
                            )}
                        </div>
                    </div>
                </div>

                {/* Tabs */}
                <div className="flex border-t border-gray-100 px-4">
                    <button onClick={() => handleTabChange('profile')} className={`px-4 py-3 font-medium text-sm flex items-center gap-2 border-b-2 transition-colors ${activeTab === 'profile' ? 'border-primary-500 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-800'}`}>
                        Detail Profil
                    </button>
                    {/* Tab Keluarga disembunyikan (pengelolaan keluarga melalui menu Keluarga / KKJ) */}
                    <button onClick={() => handleTabChange('sacraments')} className={`px-4 py-3 font-medium text-sm flex items-center gap-2 border-b-2 transition-colors ${activeTab === 'sacraments' ? 'border-primary-500 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-800'}`}>
                        <BookOpen className="w-4 h-4" /> Sakramen
                    </button>
                    {/* Only show Skills tab if ministry_management is available (not false = unknown or true) */}
                    {hasMinistryFeature !== false && (
                        <button onClick={() => handleTabChange('skills')} className={`px-4 py-3 font-medium text-sm flex items-center gap-2 border-b-2 transition-colors ${activeTab === 'skills' ? 'border-primary-500 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-800'}`}>
                            <ShieldCheck className="w-4 h-4" /> Talenta & Pelayanan
                        </button>
                    )}
                </div>
            </div>

            {/* Tab Body */}
            {activeTab === 'profile' && (
                <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 animate-in fade-in space-y-6">
                    <div className="flex justify-between items-center border-b pb-3">
                        <h3 className="text-lg font-bold text-gray-900">Informasi Pribadi</h3>
                        {!isEditing ? (
                            <Button onClick={() => setIsEditing(true)}>Edit Profil</Button>
                        ) : (
                            <div className="flex gap-2">
                                <Button variant="ghost" onClick={() => {
                                    setIsEditing(false);
                                    setEditForm({
                                        firstName: member.firstName || '',
                                        lastName: member.lastName || '',
                                        referenceNumber: member.referenceNumber || '',
                                        gender: member.gender || 'M',
                                        birthDate: member.birthDate ? new Date(member.birthDate).toISOString().split('T')[0] : '',
                                        address: member.address || '',
                                        email: member.email || '',
                                        phone: member.phone || '',
                                        memberType: member.memberType || 'MEMBER',
                                        status: member.status || 'ACTIVE',
                                        category: member.category || 'ADULT',
                                        isPrivate: member.isPrivate || false,
                                        rayon: member.rayon || '',
                                        district: member.district || '',
                                        city: member.city || '',
                                        postalCode: member.postalCode || '',
                                        latitude: member.latitude ?? null,
                                        longitude: member.longitude ?? null,
                                    });
                                }}>Batal</Button>
                                <Button onClick={handleSaveProfile} className="flex items-center gap-1">
                                    <Save className="w-4 h-4" /> Simpan
                                </Button>
                            </div>
                        )}
                    </div>

                    <div className="grid grid-cols-2 gap-6">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">First Name *</label>
                            <Input 
                                value={isEditing ? editForm.firstName : member.firstName} 
                                onChange={e => setEditForm({ ...editForm, firstName: e.target.value })}
                                readOnly={!isEditing} 
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Last Name</label>
                            <Input 
                                value={isEditing ? editForm.lastName : (member.lastName || '')} 
                                onChange={e => setEditForm({ ...editForm, lastName: e.target.value })}
                                readOnly={!isEditing} 
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">No. Induk Jemaat (Referensi)</label>
                            <Input 
                                value={isEditing ? editForm.referenceNumber : (member.referenceNumber || '')} 
                                onChange={e => setEditForm({ ...editForm, referenceNumber: e.target.value })}
                                readOnly={!isEditing} 
                                placeholder="e.g. NIK-12345"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Gender</label>
                            {isEditing ? (
                                <select
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-primary-500 focus:outline-none"
                                    value={editForm.gender}
                                    onChange={e => setEditForm({ ...editForm, gender: e.target.value })}
                                >
                                    <option value="M">Laki-Laki (M)</option>
                                    <option value="F">Perempuan (F)</option>
                                </select>
                            ) : (
                                <Input value={member.gender === 'M' ? 'Laki-Laki (M)' : 'Perempuan (F)'} readOnly />
                            )}
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Birth Date</label>
                            {isEditing ? (
                                <Input 
                                    type="date"
                                    value={editForm.birthDate} 
                                    onChange={e => handleBirthDateChange(e.target.value)}
                                />
                            ) : (
                                <Input value={member.birthDate ? new Date(member.birthDate).toLocaleDateString('id-ID') : 'Not specified'} readOnly />
                            )}
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
                            {isEditing ? (
                                <div>
                                    <select
                                        className={`w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-primary-500 focus:outline-none ${editForm.birthDate ? 'bg-gray-50 text-gray-500 cursor-not-allowed' : ''}`}
                                        value={editForm.category}
                                        onChange={e => !editForm.birthDate && setEditForm({ ...editForm, category: e.target.value })}
                                        disabled={!!editForm.birthDate}
                                    >
                                        <option value="ADULT">Dewasa (Adult)</option>
                                        <option value="CHILDREN">Anak (Children)</option>
                                        <option value="YOUTH">Remaja (Youth)</option>
                                        <option value="ELDERLY">Lansia (Elderly)</option>
                                    </select>
                                    {editForm.birthDate && (
                                        <span className="text-[11px] text-blue-600 mt-0.5 block">Kalkulasi otomatis dari Tgl Lahir</span>
                                    )}
                                </div>
                            ) : (
                                <Input value={member.category} readOnly />
                            )}
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                            <Input 
                                value={isEditing ? editForm.email : (member.email || '')} 
                                onChange={e => setEditForm({ ...editForm, email: e.target.value })}
                                readOnly={!isEditing} 
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
                            <Input 
                                value={isEditing ? editForm.phone : (member.phone || '')} 
                                onChange={e => setEditForm({ ...editForm, phone: e.target.value })}
                                readOnly={!isEditing} 
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Tipe Keanggotaan</label>
                            {isEditing ? (
                                <select
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-primary-500 focus:outline-none"
                                    value={editForm.memberType || 'MEMBER'}
                                    onChange={e => setEditForm({ ...editForm, memberType: e.target.value })}
                                >
                                    <option value="MEMBER">Jemaat</option>
                                    <option value="SYMPATHIZER">Simpatisan</option>
                                    <option value="VISITOR">Tamu / Pengunjung Baru</option>
                                </select>
                            ) : (
                                <Input
                                    value={
                                        (member.memberType || 'MEMBER') === 'MEMBER'
                                            ? 'Jemaat'
                                            : member.memberType === 'SYMPATHIZER'
                                                ? 'Simpatisan'
                                                : 'Tamu / Pengunjung Baru'
                                    }
                                    readOnly
                                />
                            )}
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                            {isEditing ? (
                                <select
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-primary-500 focus:outline-none"
                                    value={editForm.status}
                                    onChange={e => setEditForm({ ...editForm, status: e.target.value })}
                                >
                                    <option value="ACTIVE">Active</option>
                                    <option value="INACTIVE">Inactive</option>
                                    <option value="CANDIDATE">Candidate / Calon</option>
                                    <option value="GUEST">Guest / Tamu</option>
                                </select>
                            ) : (
                                <Input value={member.status} readOnly />
                            )}
                        </div>
                        <div className="col-span-2">
                            <label className="block text-sm font-medium text-gray-700 mb-1">Address</label>
                            <Input 
                                value={isEditing ? editForm.address : (member.address || '')} 
                                onChange={e => setEditForm({ ...editForm, address: e.target.value })}
                                readOnly={!isEditing} 
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Rayon / Sektor Wilayah</label>
                            {isEditing ? (
                                <RayonSelect
                                    value={editForm.rayon}
                                    onChange={val => setEditForm({ ...editForm, rayon: val })}
                                />
                            ) : (
                                <Input
                                    value={member.rayon || ''}
                                    readOnly
                                    placeholder="Belum ditentukan"
                                />
                            )}
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Kecamatan (District)</label>
                            <Input 
                                value={isEditing ? editForm.district : (member.district || '')} 
                                onChange={e => setEditForm({ ...editForm, district: e.target.value })}
                                readOnly={!isEditing} 
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Kota / Kabupaten</label>
                            <Input 
                                value={isEditing ? editForm.city : (member.city || '')} 
                                onChange={e => setEditForm({ ...editForm, city: e.target.value })}
                                readOnly={!isEditing} 
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Kode Pos</label>
                            <Input 
                                value={isEditing ? editForm.postalCode : (member.postalCode || '')} 
                                onChange={e => setEditForm({ ...editForm, postalCode: e.target.value })}
                                readOnly={!isEditing} 
                            />
                        </div>
                        <div className="col-span-2 p-4 bg-gray-50 rounded-xl border border-gray-200 flex items-center justify-between">
                            <div>
                                <h4 className="text-xs font-bold text-gray-700 uppercase tracking-wider">Koordinat Peta (Geolocated Pin)</h4>
                                <p className="text-sm font-medium text-gray-900 mt-0.5">
                                    {member.latitude !== null && member.longitude !== null
                                        ? `Lat: ${member.latitude}, Lng: ${member.longitude}`
                                        : 'Belum ada koordinat peta tersimpan'}
                                </p>
                            </div>
                            <Button variant="outline" size="sm" onClick={() => setPickerModalOpen(true)}>
                                <MapPin className="w-4 h-4 mr-1.5 text-blue-600" />
                                {member.latitude !== null ? 'Ubah Posisi Peta' : 'Tetapkan di Peta'}
                            </Button>
                        </div>
                        <div className="col-span-2">
                            <label className="flex items-center gap-2 text-sm text-gray-700 font-medium">
                                <input 
                                    type="checkbox" 
                                    disabled={!isEditing}
                                    checked={isEditing ? editForm.isPrivate : member.isPrivate}
                                    onChange={e => setEditForm({ ...editForm, isPrivate: e.target.checked })}
                                    className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                                />
                                Private Profile (Hidden from public directory)
                            </label>
                        </div>
                    </div>

                    {/* Reset Mobile Password Section */}
                    <div className="pt-6 border-t border-gray-100">
                        <h4 className="text-md font-bold text-gray-900 mb-1">Mobile Account Security</h4>
                        <p className="text-sm text-gray-500 mb-4">
                            {member.passwordHash 
                                ? 'Anggota ini memiliki akun mobile aktif. Anda dapat mereset password mereka di sini.' 
                                : 'Anggota ini belum memiliki password akun mobile. Anda dapat mengatur password baru di sini.'
                            }
                        </p>
                        <div className="flex items-center gap-3 max-w-md">
                            <Input 
                                type="password" 
                                placeholder="Masukkan password baru (min 6 karakter)..." 
                                value={newMobilePassword} 
                                onChange={e => setNewMobilePassword(e.target.value)}
                            />
                            <Button 
                                onClick={handleResetMobilePassword} 
                                disabled={!newMobilePassword || newMobilePassword.length < 6}
                                variant="outline"
                                className="shrink-0"
                            >
                                Reset Password
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            {activeTab === 'family' && (
                <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-6 animate-in fade-in">
                    <h3 className="text-lg font-bold text-gray-900 border-b pb-3">Hubungan Keluarga & Rumah Tangga</h3>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="p-5 border border-gray-200 rounded-xl bg-gray-50">
                            <div>
                                <label className="block text-sm font-semibold text-gray-700 mb-2">Gabungkan ke Kelompok Keluarga</label>
                                <select
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                                    value={member.familyId || ''}
                                    onChange={handleAssignFamily}
                                >
                                    <option value="">-- Belum Tergabung (Individu) --</option>
                                    {families.map(f => (
                                        <option key={f.id} value={f.id}>{f.name}</option>
                                    ))}
                                </select>
                                <p className="text-xs text-gray-500 mt-2">Menghubungkan ke keluarga akan menyinkronkan data Kartu Keluarga Jemaat (KKJ).</p>
                            </div>

                            <div className="pt-4 mt-4 border-t border-gray-200">
                                <label className="block text-sm font-semibold text-gray-700 mb-2">Atau Buat Keluarga Baru</label>
                                <div className="flex gap-2">
                                    <Input placeholder="Contoh: Keluarga Panjaitan" value={newFamilyName} onChange={e => setNewFamilyName(e.target.value)} />
                                    <Button onClick={handleCreateFamily} disabled={!newFamilyName.trim()}>Buat</Button>
                                </div>
                            </div>
                        </div>

                        {member.familyId && member.family && (
                            <div className="p-5 border border-blue-200 rounded-xl bg-blue-50 relative overflow-hidden flex flex-col justify-between">
                                <div className="absolute right-0 top-0 w-24 h-24 bg-blue-100 rounded-full blur-2xl -mr-10 -mt-10"></div>
                                <div>
                                    <div className="flex items-center justify-between">
                                        <h4 className="font-bold text-blue-900 text-base">{member.family.name}</h4>
                                        {member.family.kkjNumber && (
                                            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-blue-200/80 text-blue-900">
                                                {member.family.kkjNumber}
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-xs text-blue-800 mt-1">
                                        Kedudukan dalam KKJ: <strong className="uppercase">{member.familyRole || 'Anggota'}</strong> {member.familyRelation && `(${member.familyRelation})`}
                                    </p>
                                    <div className="text-sm mt-2">
                                        {member.family.headOfFamilyId === member.id ? (
                                            <span className="text-blue-700 font-bold items-center flex"><ShieldCheck className="w-4 h-4 mr-1 text-blue-600" /> Kepala Rohani / Keluarga</span>
                                        ) : (
                                            <Button variant="outline" size="sm" className="mt-1 bg-white border-blue-300 text-blue-700 text-xs" onClick={handleSetAsHead}>
                                                Jadikan Kepala Keluarga
                                            </Button>
                                        )}
                                    </div>
                                </div>
                                <div className="mt-4 pt-3 border-t border-blue-200/70 flex items-center gap-2">
                                    <Link
                                        to={`/members/families/${member.familyId}`}
                                        className="text-xs font-bold text-blue-700 hover:text-blue-900 bg-white px-3 py-1.5 rounded-lg border border-blue-200 shadow-sm flex items-center gap-1"
                                    >
                                        <Home className="w-3.5 h-3.5" /> Kelola KKJ
                                    </Link>
                                    <Link
                                        to={`/members/families/${member.familyId}/print`}
                                        className="text-xs font-bold text-indigo-700 hover:text-indigo-900 bg-white px-3 py-1.5 rounded-lg border border-indigo-200 shadow-sm flex items-center gap-1"
                                    >
                                        <Printer className="w-3.5 h-3.5" /> Cetak Lembar KKJ
                                    </Link>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {activeTab === 'sacraments' && (
                <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden animate-in fade-in">
                    <div className="p-6 border-b border-gray-100">
                        <h3 className="text-lg font-bold text-gray-900">Ministry & Sacraments Timeline</h3>
                        <p className="text-sm text-gray-500 mt-1">Maintain an official record of Baptism, Confirmation (Sidi), and more.</p>
                    </div>

                    <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-8">
                        <div>
                            {member.sacraments.length === 0 ? (
                                <div className="p-6 text-center border-2 border-dashed border-gray-200 rounded-xl text-gray-500">
                                    No records found.
                                </div>
                            ) : (
                                <div className="pl-4 border-l-2 border-gray-200 space-y-6">
                                    {member.sacraments.map((s: any) => (
                                        <div key={s.id} className="relative">
                                            <div className="absolute -left-[21px] top-1 w-3 h-3 bg-primary-500 rounded-full ring-4 ring-white"></div>
                                            <h4 className="font-bold text-gray-900">{s.type}</h4>
                                            <p className="text-sm font-medium text-gray-600">{new Date(s.date).toLocaleDateString()}</p>
                                            {s.church && <p className="text-sm text-gray-500">{s.church}</p>}
                                            <div className="mt-2 text-xs text-red-500 cursor-pointer font-medium hover:underline flex items-center">
                                                <Trash2 className="w-3 h-3 mr-1" /> Remove Record
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div className="bg-gray-50 p-5 border border-gray-100 rounded-xl">
                            <h4 className="font-semibold text-sm mb-4">Add New Sacrament</h4>
                            <div className="space-y-3">
                                <select
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                                    value={sacramentForm.type}
                                    onChange={e => setSacramentForm({ ...sacramentForm, type: e.target.value })}
                                >
                                    <option value="BAPTISM">Baptism / Baptis</option>
                                    <option value="CONFIRMATION">Confirmation / Sidi</option>
                                </select>
                                <Input type="date" value={sacramentForm.date} onChange={e => setSacramentForm({ ...sacramentForm, date: e.target.value })} />
                                <Input placeholder="Location / Church Name" value={sacramentForm.location} onChange={e => setSacramentForm({ ...sacramentForm, location: e.target.value })} />
                                <Input placeholder="Officiating Pastor" value={sacramentForm.pastorName} onChange={e => setSacramentForm({ ...sacramentForm, pastorName: e.target.value })} />
                                <Button className="w-full" onClick={handleAddSacrament} disabled={!sacramentForm.date}>
                                    <Plus className="w-4 h-4 mr-2" /> Save Record
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
            {activeTab === 'skills' && (
                <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden animate-in fade-in">
                    <div className="p-6 border-b border-gray-100 flex justify-between items-center">
                        <div>
                            <h3 className="text-lg font-bold text-gray-900">Skills & Talents</h3>
                            <p className="text-sm text-gray-500 mt-1">Manage the member's capabilities for ministry recruitment.</p>
                        </div>
                    </div>

                    {loadingSkills ? (
                        <div className="p-10 text-center text-gray-400">Loading skills...</div>
                    ) : (
                        <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-8">
                            <div>
                                {!member.skills || member.skills.length === 0 ? (
                                    <div className="p-6 text-center border-2 border-dashed border-gray-200 rounded-xl text-gray-500">
                                        No skills recorded yet.
                                    </div>
                                ) : (
                                    <div className="space-y-3">
                                        {member.skills.map((ms: any) => (
                                            <div key={ms.skill.id} className="flex justify-between items-center p-3 bg-gray-50 border border-gray-200 rounded-xl">
                                                <div>
                                                    <h4 className="font-bold text-gray-900">{ms.skill.name}</h4>
                                                    <p className="text-xs text-gray-500">Proficiency: {ms.proficiency} / 5</p>
                                                </div>
                                                <Button variant="ghost" size="sm" onClick={() => handleRemoveSkill(ms.skill.id)} className="text-red-500 hover:text-red-700 hover:bg-red-50">
                                                    <Trash2 className="w-4 h-4" />
                                                </Button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <div className="bg-gray-50 p-5 border border-gray-100 rounded-xl h-fit">
                                <h4 className="font-semibold text-sm mb-4">Add Skill</h4>
                                <div className="space-y-3">
                                    <div>
                                        <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Select Skill</label>
                                        <select
                                            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                                            value={selectedSkillId}
                                            onChange={e => setSelectedSkillId(e.target.value)}
                                        >
                                            <option value="">-- Choose --</option>
                                            {availableSkills.map(sk => (
                                                <option key={sk.id} value={sk.id}>{sk.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Proficiency Level (1-5)</label>
                                        <input
                                            type="range"
                                            min="1" max="5"
                                            className="w-full"
                                            value={proficiency}
                                            onChange={e => setProficiency(Number(e.target.value))}
                                        />
                                        <div className="text-center font-bold text-primary-600 mt-1">{proficiency}</div>
                                    </div>
                                    <Button className="w-full mt-4" onClick={handleAddSkill} disabled={!selectedSkillId}>
                                        <Plus className="w-4 h-4 mr-2" /> Add Skill
                                    </Button>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            )}
            {/* Location Picker Modal */}
            <LocationPickerModal
                isOpen={pickerModalOpen}
                onClose={() => setPickerModalOpen(false)}
                onSave={async (locData) => {
                    try {
                        await api.patch(`/members/${id}/location`, locData);
                        await fetchData();
                    } catch (err: any) {
                        alert('Gagal menyimpan lokasi: ' + (err.response?.data?.error || err.message));
                    }
                }}
                initialData={{
                    latitude: member.latitude,
                    longitude: member.longitude,
                    address: member.address || '',
                    rayon: member.rayon || '',
                    district: member.district || '',
                    city: member.city || '',
                    postalCode: member.postalCode || '',
                    name: `${member.firstName} ${member.lastName || ''}`
                }}
            />

            {/* Grant Web Admin Access Modal */}
            {grantAdminOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-xs">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-gray-100">
                        <div className="p-5 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
                            <div>
                                <h3 className="font-bold text-lg text-gray-900 flex items-center gap-2">
                                    <ShieldCheck className="w-5 h-5 text-emerald-600" />
                                    Beri Akses Web Admin
                                </h3>
                                <p className="text-xs text-gray-500 mt-0.5">
                                    Tautkan <strong>{member.firstName} {member.lastName || ''}</strong> dengan 1 password untuk Web Admin & Mobile App.
                                </p>
                            </div>
                        </div>

                        <form onSubmit={handleGrantAdminSubmit} className="p-5 space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-gray-700 mb-1">Email Login *</label>
                                <Input
                                    type="email"
                                    required
                                    placeholder="email@gereja.org"
                                    value={grantForm.email}
                                    onChange={(e) => setGrantForm({ ...grantForm, email: e.target.value })}
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-gray-700 mb-1">Jabatan / Peran (Opsional)</label>
                                <Input
                                    placeholder="Contoh: Ketua Bidang Musik, Bendahara"
                                    value={grantForm.roleName}
                                    onChange={(e) => setGrantForm({ ...grantForm, roleName: e.target.value })}
                                />
                            </div>
                            {ministriesForScope.length > 0 && (
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">Batasi Akses ke Bidang / Unit (Opsional)</label>
                                    <select
                                        value={grantForm.scopedMinistryId}
                                        onChange={(e) => setGrantForm({ ...grantForm, scopedMinistryId: e.target.value })}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                                    >
                                        <option value="">-- Akses Semua Bidang --</option>
                                        {flattenMinistryTree(ministriesForScope).map((m) => (
                                            <option key={m.id} value={m.id}>{m.label}</option>
                                        ))}
                                    </select>
                                </div>
                            )}
                            <div>
                                <label className="block text-xs font-bold text-gray-700 mb-1">
                                    Password (Kosongkan jika sudah punya password Mobile App)
                                </label>
                                <Input
                                    type="password"
                                    placeholder="Minimal 6 karakter"
                                    value={grantForm.password}
                                    onChange={(e) => setGrantForm({ ...grantForm, password: e.target.value })}
                                />
                                <p className="text-[11px] text-gray-500 mt-1">
                                    Jika diisi, password ini otomatis berlaku untuk login Web Admin maupun Aplikasi Mobile. Hak akses detail per modul dapat diatur kapan saja di menu Manajemen User.
                                </p>
                            </div>
                            <div className="flex justify-end gap-2 pt-2">
                                <Button type="button" variant="ghost" onClick={() => setGrantAdminOpen(false)} disabled={grantingAdmin}>
                                    Batal
                                </Button>
                                <Button type="submit" disabled={grantingAdmin}>
                                    {grantingAdmin ? 'Memproses...' : 'Aktifkan Akses Web Admin'}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}

import React, { useState } from 'react';
import { Network, CalendarDays, Users, ClipboardList, Calendar, Sparkles } from 'lucide-react';
import OrgStructureView from './OrgStructureView';
import MinistryMeetingsView from './MinistryMeetingsView';
import MinistryGroups from './MinistryGroups';
import VolunteerBoard from './VolunteerBoard';
import ServiceRoster from './ServiceRoster';
import SkillDatabase from './SkillDatabase';

type Tab = 'ORG_TREE' | 'MEETINGS' | 'GROUPS' | 'VOLUNTEERS' | 'ROSTER' | 'TALENTS';

export default function MinistryDashboard() {
    const [activeTab, setActiveTab] = useState<Tab>('ORG_TREE');

    const tabs = [
        { id: 'ORG_TREE', name: 'Struktur Organisasi', icon: Network },
        { id: 'MEETINGS', name: 'Pertemuan & Absensi', icon: CalendarDays },
        { id: 'GROUPS', name: 'Daftar Unit', icon: Users },
        { id: 'VOLUNTEERS', name: 'Rekrutmen Relawan', icon: ClipboardList },
        { id: 'ROSTER', name: 'Jadwal Pelayanan', icon: Calendar },
        { id: 'TALENTS', name: 'Database Talenta', icon: Sparkles },
    ];

    return (
        <div className="space-y-6 print:space-y-0">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 print:hidden">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900">Manajemen Pelayanan & Struktur Gereja</h1>
                    <p className="text-sm text-gray-500">
                        Kelola struktur pohon departemen/bidang, pertemuan & absensi pengerja, relawan, dan jadwal ibadah.
                    </p>
                </div>
            </div>

            {/* Tab Navigation */}
            <div className="flex border-b border-gray-200 overflow-x-auto no-scrollbar bg-white rounded-t-xl px-2 print:hidden">
                {tabs.map((tab) => (
                    <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id as Tab)}
                        className={`flex items-center gap-2 px-5 py-4 text-sm font-bold border-b-2 transition-colors whitespace-nowrap ${
                            activeTab === tab.id
                                ? 'border-blue-600 text-blue-600'
                                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                        }`}
                    >
                        <tab.icon className={`w-4 h-4 ${activeTab === tab.id ? 'text-blue-600' : 'text-gray-400'}`} />
                        {tab.name}
                    </button>
                ))}
            </div>

            <div className="bg-white p-6 rounded-b-xl shadow-sm border border-t-0 border-gray-100 print:p-0 print:border-none print:shadow-none">
                {activeTab === 'ORG_TREE' && <OrgStructureView />}
                {activeTab === 'MEETINGS' && <MinistryMeetingsView />}
                {activeTab === 'GROUPS' && <MinistryGroups />}
                {activeTab === 'VOLUNTEERS' && <VolunteerBoard />}
                {activeTab === 'ROSTER' && <ServiceRoster />}
                {activeTab === 'TALENTS' && <SkillDatabase />}
            </div>
        </div>
    );
}

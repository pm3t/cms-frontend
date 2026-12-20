import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Network,
  ListTree,
  Plus,
  Edit3,
  Trash2,
  Users,
  ChevronDown,
  ChevronRight,
  Printer,
  UserCheck,
  X,
  CalendarCheck,
  RefreshCw,
  Home,
  ExternalLink,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Info,
} from 'lucide-react';
import api from '../../lib/axios';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { toast } from '../../components/ui/Toast';
import { resolveFileUrl } from '../../lib/config';
import { flattenMinistryTree } from '../../lib/ministryTree';

export const UNIT_TYPE_META: Record<
  string,
  { label: string; badge: string; border: string; headerBg: string }
> = {
  PASTORAL: {
    label: 'Gembala / Pimpinan',
    badge: 'bg-amber-100 text-amber-800 border-amber-200',
    border: 'border-amber-300',
    headerBg: 'bg-amber-50/70',
  },
  COUNCIL: {
    label: 'Majelis / Badan Pengurus',
    badge: 'bg-purple-100 text-purple-800 border-purple-200',
    border: 'border-purple-300',
    headerBg: 'bg-purple-50/70',
  },
  DIVISION: {
    label: 'Bidang',
    badge: 'bg-blue-100 text-blue-800 border-blue-200',
    border: 'border-blue-300',
    headerBg: 'bg-blue-50/70',
  },
  DEPARTMENT: {
    label: 'Departemen / Komisi',
    badge: 'bg-teal-100 text-teal-800 border-teal-200',
    border: 'border-teal-300',
    headerBg: 'bg-teal-50/70',
  },
  TEAM: {
    label: 'Tim / Seksi Pelayanan',
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    border: 'border-emerald-300',
    headerBg: 'bg-emerald-50/70',
  },
};

export const MEMBER_ROLES = [
  { value: 'KETUA', label: 'Ketua' },
  { value: 'WAKIL', label: 'Wakil' },
  { value: 'SEKRETARIS', label: 'Sekretaris' },
  { value: 'BENDAHARA', label: 'Bendahara' },
  { value: 'ANGGOTA', label: 'Anggota' },
];

export interface OrgNode {
  id: string;
  name: string;
  description?: string | null;
  parentId?: string | null;
  unitType: string;
  leaderId?: string | null;
  allowRoster: boolean;
  sortOrder: number;
  leader?: {
    id: string;
    firstName: string;
    lastName?: string | null;
    photoUrl?: string | null;
    phone?: string | null;
    email?: string | null;
  } | null;
  members: Array<{
    id: string;
    memberId: string;
    role: string;
    member: {
      id: string;
      firstName: string;
      lastName?: string | null;
      photoUrl?: string | null;
      phone?: string | null;
      email?: string | null;
    };
  }>;
  smallGroups?: Array<{
    id: string;
    name: string;
    type: string;
    meetingSchedule?: string | null;
    location?: string | null;
    _count?: {
      members: number;
      meetings: number;
    };
  }>;
  _count?: {
    members: number;
    children: number;
    meetings: number;
    smallGroups?: number;
  };
  children: OrgNode[];
}

export default function OrgStructureView() {
  const navigate = useNavigate();
  const [roots, setRoots] = useState<OrgNode[]>([]);
  const [flatUnits, setFlatUnits] = useState<OrgNode[]>([]);
  const [allMembers, setAllMembers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'chart' | 'tree'>('chart');
  const [showSmallGroups, setShowSmallGroups] = useState<boolean>(true);
  const [zoom, setZoom] = useState<number>(1);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());
  const chartContentRef = useRef<HTMLDivElement>(null);

  const handlePrintChart = () => {
    if (viewMode !== 'chart') {
      window.print();
      return;
    }

    const prevZoom = zoom;
    const el = chartContentRef.current;
    if (el) {
      // Measure unscaled dimensions
      const naturalWidth = el.scrollWidth / (prevZoom || 1);
      const naturalHeight = el.scrollHeight / (prevZoom || 1);
      // A4 landscape printable area (~281mm x 194mm at 96dpi ≈ 1040px x 650px leaving room for title)
      const scaleX = naturalWidth > 0 ? 1020 / naturalWidth : 1;
      const scaleY = naturalHeight > 0 ? 630 / naturalHeight : 1;
      const fitScale = Math.max(0.35, Math.min(1, scaleX, scaleY));
      setZoom(Number(fitScale.toFixed(3)));
    }

    const restoreZoom = () => {
      setZoom(prevZoom);
      window.removeEventListener('afterprint', restoreZoom);
    };
    window.addEventListener('afterprint', restoreZoom);

    setTimeout(() => {
      window.print();
    }, 120);
  };

  // Unit Create/Edit Modal
  const [unitModalOpen, setUnitModalOpen] = useState(false);
  const [editingUnit, setEditingUnit] = useState<OrgNode | null>(null);
  const [unitForm, setUnitForm] = useState({
    name: '',
    description: '',
    parentId: '',
    unitType: 'DIVISION',
    leaderId: '',
    allowRoster: true,
    sortOrder: 0,
  });
  const [savingUnit, setSavingUnit] = useState(false);

  // Members & Roles Modal
  const [selectedUnitForMembers, setSelectedUnitForMembers] = useState<OrgNode | null>(null);
  const [newMemberId, setNewMemberId] = useState('');
  const [newMemberRole, setNewMemberRole] = useState('ANGGOTA');
  const [memberSearch, setMemberSearch] = useState('');

  const fetchOrgData = useCallback(async () => {
    setLoading(true);
    try {
      const [treeRes, membersRes] = await Promise.allSettled([
        api.get('/ministry/org-tree'),
        api.get('/members', { params: { limit: 1000 } }),
      ]);

      if (treeRes.status === 'fulfilled') {
        setRoots(treeRes.value.data?.roots || []);
        const flat = treeRes.value.data?.flat || [];
        setFlatUnits(flat);

        // Keep selectedUnitForMembers fresh if open
        setSelectedUnitForMembers((prev) =>
          prev ? flat.find((u: OrgNode) => u.id === prev.id) || null : null
        );
      }

      if (membersRes.status === 'fulfilled') {
        const raw = membersRes.value.data;
        const list = Array.isArray(raw) ? raw : raw?.data || raw?.members || [];
        setAllMembers(list);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Gagal memuat struktur organisasi');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOrgData();
  }, [fetchOrgData]);

  const openCreateUnit = (parentId = '', suggestedType = 'DIVISION') => {
    setEditingUnit(null);
    setUnitForm({
      name: '',
      description: '',
      parentId,
      unitType: suggestedType,
      leaderId: '',
      allowRoster: suggestedType === 'TEAM' || suggestedType === 'DEPARTMENT',
      sortOrder: 0,
    });
    setUnitModalOpen(true);
  };

  const openEditUnit = (unit: OrgNode) => {
    setEditingUnit(unit);
    setUnitForm({
      name: unit.name,
      description: unit.description || '',
      parentId: unit.parentId || '',
      unitType: unit.unitType || 'TEAM',
      leaderId: unit.leaderId || '',
      allowRoster: unit.allowRoster ?? true,
      sortOrder: unit.sortOrder ?? 0,
    });
    setUnitModalOpen(true);
  };

  const handleSaveUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unitForm.name.trim()) {
      toast.error('Nama unit wajib diisi.');
      return;
    }

    setSavingUnit(true);
    try {
      const payload = {
        name: unitForm.name.trim(),
        description: unitForm.description.trim() || null,
        parentId: unitForm.parentId || null,
        unitType: unitForm.unitType,
        leaderId: unitForm.leaderId || null,
        allowRoster: unitForm.allowRoster,
        sortOrder: Number(unitForm.sortOrder) || 0,
      };

      if (editingUnit) {
        await api.put(`/ministry/${editingUnit.id}`, payload);
        toast.success(`Unit "${payload.name}" berhasil diperbarui.`);
      } else {
        await api.post('/ministry', payload);
        toast.success(`Unit "${payload.name}" berhasil ditambahkan ke struktur.`);
      }
      setUnitModalOpen(false);
      await fetchOrgData();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Gagal menyimpan unit.');
    } finally {
      setSavingUnit(false);
    }
  };

  const handleDeleteUnit = async (unit: OrgNode) => {
    const hasKids = unit.children && unit.children.length > 0;
    const msg = hasKids
      ? `Hapus unit "${unit.name}"? Sub-unit di bawahnya akan otomatis dinaikkan ke induk di atasnya.`
      : `Hapus unit "${unit.name}" dari struktur organisasi?`;
    if (!confirm(msg)) return;

    try {
      await api.delete(`/ministry/${unit.id}`);
      toast.success(`Unit "${unit.name}" berhasil dihapus.`);
      await fetchOrgData();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Gagal menghapus unit.');
    }
  };

  const handleAddMemberToUnit = async () => {
    if (!selectedUnitForMembers || !newMemberId) return;
    try {
      await api.post('/ministry/members', {
        ministryId: selectedUnitForMembers.id,
        memberId: newMemberId,
        role: newMemberRole,
      });
      toast.success('Anggota berhasil ditambahkan ke unit.');
      setNewMemberId('');
      setNewMemberRole('ANGGOTA');
      await fetchOrgData();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Gagal menambahkan anggota.');
    }
  };

  const handleChangeMemberRole = async (unitId: string, memberId: string, role: string) => {
    try {
      await api.patch(`/ministry/${unitId}/members/${memberId}`, { role });
      toast.success('Peran anggota diperbarui.');
      await fetchOrgData();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Gagal memperbarui peran.');
    }
  };

  const handleRemoveMemberFromUnit = async (unitId: string, memberId: string, name: string) => {
    if (!confirm(`Keluarkan ${name} dari unit ini?`)) return;
    try {
      await api.delete(`/ministry/${unitId}/members/${memberId}`);
      toast.success(`${name} dikeluarkan dari unit.`);
      await fetchOrgData();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Gagal mengeluarkan anggota.');
    }
  };

  const toggleCollapse = (id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const getNextSuggestedType = (parentType: string) => {
    if (parentType === 'PASTORAL') return 'DIVISION';
    if (parentType === 'COUNCIL') return 'DIVISION';
    if (parentType === 'DIVISION') return 'DEPARTMENT';
    return 'TEAM';
  };

  // Recursive Visual Org Chart Card Renderer
  const renderOrgNodeCard = (node: OrgNode) => {
    const meta = UNIT_TYPE_META[node.unitType] || UNIT_TYPE_META.TEAM;
    const isCollapsed = collapsedIds.has(node.id);
    const linkedSmallGroups = showSmallGroups ? node.smallGroups || [] : [];
    const childUnits = node.children || [];
    const totalBranches = childUnits.length + linkedSmallGroups.length;
    const hasChildren = totalBranches > 0;
    const leaderName = node.leader
      ? `${node.leader.firstName} ${node.leader.lastName || ''}`.trim()
      : null;

    return (
      <div key={node.id} className="flex flex-col items-center">
        {/* Node Card */}
        <div
          className={`w-64 bg-white rounded-2xl border-2 shadow-sm hover:shadow-md transition-all overflow-hidden ${meta.border}`}
        >
          {/* Card Top Type Strip */}
          <div className={`px-3.5 py-2 border-b border-gray-100 flex items-center justify-between ${meta.headerBg}`}>
            <span className={`text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full border ${meta.badge}`}>
              {meta.label}
            </span>
            <div className="flex items-center gap-0.5 print:hidden">
              <button
                onClick={() => openCreateUnit(node.id, getNextSuggestedType(node.unitType))}
                className="p-1 text-gray-500 hover:text-blue-600 hover:bg-white rounded-md transition-colors"
                title="Tambah Sub-Unit di bawah ini"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => openEditUnit(node)}
                className="p-1 text-gray-500 hover:text-amber-600 hover:bg-white rounded-md transition-colors"
                title="Edit Unit"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => handleDeleteUnit(node)}
                className="p-1 text-gray-500 hover:text-red-600 hover:bg-white rounded-md transition-colors"
                title="Hapus Unit"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Card Body */}
          <div className="p-3.5">
            <h4 className="font-bold text-gray-900 text-sm leading-snug">{node.name}</h4>
            {node.description && (
              <p className="text-[11px] text-gray-500 mt-1 line-clamp-2">{node.description}</p>
            )}

            {/* Leader / Penanggung Jawab */}
            <div className="mt-3 pt-2.5 border-t border-gray-100 flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-xs overflow-hidden shrink-0">
                {node.leader?.photoUrl ? (
                  <img
                    src={resolveFileUrl(node.leader.photoUrl)}
                    alt={leaderName || ''}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  leaderName?.charAt(0) || <UserCheck className="w-4 h-4 text-gray-400" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-semibold text-gray-400 uppercase">Penanggung Jawab</p>
                <p className="text-xs font-bold text-gray-800 truncate">
                  {leaderName || 'Belum ditentukan'}
                </p>
              </div>
            </div>

            {/* Footer Actions */}
            <div className="mt-3 pt-2 border-t border-gray-100 flex items-center justify-between text-[11px]">
              <button
                onClick={() => setSelectedUnitForMembers(node)}
                className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:text-blue-800"
              >
                <Users className="w-3.5 h-3.5" />
                {node._count?.members ?? node.members.length} Anggota
              </button>

              <div className="flex items-center gap-1.5">
                {node.allowRoster && (
                  <span
                    className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded"
                    title="Aktif di Jadwal Pelayanan (Service Roster)"
                  >
                    <CalendarCheck className="w-3 h-3" /> Roster
                  </span>
                )}
                {hasChildren && (
                  <button
                    onClick={() => toggleCollapse(node.id)}
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold print:hidden"
                  >
                    {isCollapsed ? (
                      <>
                        <ChevronRight className="w-3 h-3" /> +{totalBranches}
                      </>
                    ) : (
                      <ChevronDown className="w-3 h-3" />
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Connector & Children */}
        {hasChildren && !isCollapsed && (
          <div className="flex flex-col items-center">
            {/* Vertical stem down from parent */}
            <div style={{ width: '2px', height: '28px', backgroundColor: '#94a3b8' }} />

            {/* Children Row (Sub-Units + Linked Small Groups) */}
            <div className="flex items-start">
              {childUnits.map((child, idx) => {
                const isFirst = idx === 0;
                const isLast = idx === totalBranches - 1;
                const isOnly = totalBranches === 1;

                return (
                  <div key={child.id} className="flex flex-col items-center px-3 relative">
                    {!isOnly && (
                      <div
                        style={{
                          position: 'absolute',
                          top: 0,
                          height: '2px',
                          backgroundColor: '#94a3b8',
                          left: isFirst ? '50%' : 0,
                          right: isLast ? '50%' : 0,
                        }}
                      />
                    )}
                    <div style={{ width: '2px', height: '24px', backgroundColor: '#94a3b8' }} />
                    <div
                      style={{
                        width: '8px',
                        height: '8px',
                        borderRadius: '9999px',
                        backgroundColor: '#64748b',
                        marginTop: '-4px',
                        marginBottom: '-4px',
                        zIndex: 1,
                      }}
                    />
                    {renderOrgNodeCard(child)}
                  </div>
                );
              })}

              {linkedSmallGroups.map((sg, sgIdx) => {
                const idx = childUnits.length + sgIdx;
                const isFirst = idx === 0;
                const isLast = idx === totalBranches - 1;
                const isOnly = totalBranches === 1;

                return (
                  <div key={`sg-${sg.id}`} className="flex flex-col items-center px-3 relative">
                    {!isOnly && (
                      <div
                        style={{
                          position: 'absolute',
                          top: 0,
                          height: '2px',
                          backgroundColor: '#94a3b8',
                          left: isFirst ? '50%' : 0,
                          right: isLast ? '50%' : 0,
                        }}
                      />
                    )}
                    <div
                      style={{
                        width: '2px',
                        height: '24px',
                        borderLeft: '2px dashed #6366f1',
                      }}
                    />
                    <div
                      style={{
                        width: '8px',
                        height: '8px',
                        borderRadius: '9999px',
                        backgroundColor: '#6366f1',
                        marginTop: '-4px',
                        marginBottom: '-4px',
                        zIndex: 1,
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => navigate(`/small-groups/${sg.id}`)}
                      className="w-56 text-left bg-white rounded-2xl border-2 border-dashed border-indigo-300 shadow-xs hover:shadow-md hover:border-indigo-500 transition-all overflow-hidden group cursor-pointer"
                    >
                      <div className="px-3 py-1.5 bg-indigo-50/80 border-b border-indigo-100 flex items-center justify-between">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-700 inline-flex items-center gap-1">
                          <Home className="w-3 h-3" /> Small Group
                        </span>
                        <ExternalLink className="w-3 h-3 text-indigo-400 group-hover:text-indigo-600 print:hidden" />
                      </div>
                      <div className="p-3">
                        <h4 className="font-bold text-gray-900 text-sm leading-snug truncate">{sg.name}</h4>
                        {sg.meetingSchedule && (
                          <p className="text-[11px] text-gray-500 mt-1 truncate">{sg.meetingSchedule}</p>
                        )}
                        <div className="mt-2.5 pt-2 border-t border-gray-100 flex items-center justify-between text-[11px] text-indigo-700 font-semibold">
                          <span className="inline-flex items-center gap-1">
                            <Users className="w-3 h-3" /> {sg._count?.members ?? 0} Anggota
                          </span>
                          <span className="text-[10px] text-gray-400">
                            {sg._count?.meetings ?? 0} pertemuan
                          </span>
                        </div>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  // Recursive Collapsible Tree Row Renderer
  const renderTreeRow = (node: OrgNode, depth = 0) => {
    const meta = UNIT_TYPE_META[node.unitType] || UNIT_TYPE_META.TEAM;
    const linkedSmallGroups = showSmallGroups ? node.smallGroups || [] : [];
    const hasChildren = (node.children && node.children.length > 0) || linkedSmallGroups.length > 0;
    const isCollapsed = collapsedIds.has(node.id);
    const leaderName = node.leader
      ? `${node.leader.firstName} ${node.leader.lastName || ''}`.trim()
      : 'Belum ditentukan';

    return (
      <div key={node.id}>
        <div
          className="flex flex-wrap items-center justify-between gap-3 py-3 px-4 border-b border-gray-100 hover:bg-gray-50/80 transition-colors"
          style={{ paddingLeft: `${depth * 28 + 16}px` }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {hasChildren ? (
              <button
                onClick={() => toggleCollapse(node.id)}
                className="p-1 rounded hover:bg-gray-200 text-gray-500"
              >
                {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
            ) : (
              <span className="w-6 inline-block text-center text-gray-300">•</span>
            )}
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${meta.badge}`}>
              {meta.label}
            </span>
            <div className="min-w-0">
              <p className="font-bold text-sm text-gray-900 truncate">{node.name}</p>
              <p className="text-xs text-gray-500 truncate">
                Penanggung Jawab: <strong className="text-gray-700">{leaderName}</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setSelectedUnitForMembers(node)}
              className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 text-xs font-bold hover:bg-blue-100 flex items-center gap-1"
            >
              <Users className="w-3.5 h-3.5" />
              {node._count?.members ?? node.members.length} Anggota
            </button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => openCreateUnit(node.id, getNextSuggestedType(node.unitType))}
            >
              <Plus className="w-3.5 h-3.5 mr-1" /> Sub-Unit
            </Button>
            <button
              onClick={() => openEditUnit(node)}
              className="p-1.5 text-gray-500 hover:text-amber-600 hover:bg-amber-50 rounded-lg"
              title="Edit"
            >
              <Edit3 className="w-4 h-4" />
            </button>
            <button
              onClick={() => handleDeleteUnit(node)}
              className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg"
              title="Hapus"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {hasChildren && !isCollapsed && (
          <>
            {node.children.map((child) => renderTreeRow(child, depth + 1))}
            {linkedSmallGroups.map((sg) => (
              <div
                key={`sg-row-${sg.id}`}
                onClick={() => navigate(`/small-groups/${sg.id}`)}
                className="flex flex-wrap items-center justify-between gap-3 py-2.5 px-4 border-b border-gray-100 bg-indigo-50/30 hover:bg-indigo-50/70 transition-colors cursor-pointer"
                style={{ paddingLeft: `${(depth + 1) * 28 + 16}px` }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-6 inline-block text-center text-indigo-300">↳</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border bg-indigo-100 text-indigo-700 border-indigo-200 inline-flex items-center gap-1 shrink-0">
                    <Home className="w-3 h-3" /> Small Group
                  </span>
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-gray-900 truncate">{sg.name}</p>
                    {sg.meetingSchedule && (
                      <p className="text-xs text-gray-500 truncate">{sg.meetingSchedule}</p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 text-xs font-semibold text-indigo-700">
                  <span className="px-2.5 py-1 rounded-lg bg-white border border-indigo-200 inline-flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" /> {sg._count?.members ?? 0} Anggota
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 text-indigo-400" />
                </div>
              </div>
            ))}
          </>
        )}
      </div>
    );
  };

  const filteredAddableMembers = allMembers.filter((m) => {
    if (!selectedUnitForMembers) return false;
    const alreadyIn = selectedUnitForMembers.members.some((mm) => mm.memberId === m.id);
    if (alreadyIn) return false;
    if (!memberSearch.trim()) return true;
    const full = `${m.firstName} ${m.lastName || ''}`.toLowerCase();
    return full.includes(memberSearch.toLowerCase());
  });

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h3 className="text-lg font-bold text-gray-900">Struktur Organisasi & Departemen Gereja</h3>
          <p className="text-xs text-gray-500">
            Susun hirarki pohon dari Gembala Sidang, Wakil Gembala, Bidang, hingga Tim Pelayanan beserta pengurusnya.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-gray-100 p-1 rounded-xl">
            <button
              onClick={() => setViewMode('chart')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                viewMode === 'chart' ? 'bg-white text-blue-600 shadow-xs' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Network className="w-3.5 h-3.5" /> Bagan Visual
            </button>
            <button
              onClick={() => setViewMode('tree')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                viewMode === 'tree' ? 'bg-white text-blue-600 shadow-xs' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <ListTree className="w-3.5 h-3.5" /> Daftar Pohon
            </button>
          </div>

          <button
            onClick={() => setShowSmallGroups((prev) => !prev)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
              showSmallGroups
                ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
            }`}
          >
            <Home className="w-3.5 h-3.5" />
            Small Group: {showSmallGroups ? 'Tampil' : 'Sembunyi'}
          </button>

          <Button variant="outline" size="sm" onClick={handlePrintChart}>
            <Printer className="w-4 h-4 mr-1.5" /> Cetak Bagan
          </Button>
          <Button variant="outline" size="sm" onClick={fetchOrgData} disabled={loading}>
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </Button>
          <Button size="sm" onClick={() => openCreateUnit('', roots.length === 0 ? 'PASTORAL' : 'DIVISION')}>
            <Plus className="w-4 h-4 mr-1.5" /> Tambah Unit Pucuk
          </Button>
        </div>
      </div>

      {/* Main Content */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-16 text-center text-gray-500">
          Memuat struktur organisasi gereja...
        </div>
      ) : roots.length === 0 ? (
        <div className="bg-white rounded-2xl border-2 border-dashed border-gray-200 p-14 text-center">
          <Network className="w-12 h-12 text-blue-400 mx-auto mb-3" />
          <h4 className="text-base font-bold text-gray-900">Belum Ada Struktur Organisasi</h4>
          <p className="text-sm text-gray-500 mt-1 max-w-md mx-auto">
            Mulai dari pucuk hirarki (misalnya <strong>Gembala Sidang</strong>), lalu tambahkan Wakil Gembala, Bidang, Departemen, dan Tim Pelayanan di bawahnya.
          </p>
          <Button className="mt-5" onClick={() => openCreateUnit('', 'PASTORAL')}>
            <Plus className="w-4 h-4 mr-1.5" /> Buat Unit Pucuk (Gembala Sidang)
          </Button>
        </div>
      ) : viewMode === 'chart' ? (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden print:border-none print:shadow-none">
          {/* Chart Canvas Top Bar (Zoom & Hierarchy Hint) */}
          <div className="px-4 py-2.5 border-b border-gray-100 bg-gray-50/70 flex flex-wrap items-center justify-between gap-2 print:hidden">
            <div className="flex items-center gap-2 text-xs text-gray-600">
              {roots.length > 1 ? (
                <span className="inline-flex items-center gap-1.5 text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg font-medium">
                  <Info className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                  Terdapat {roots.length} unit sejajar di pucuk. Klik ikon <strong>Edit (✏️)</strong> pada unit lalu pilih <strong>Berada di Bawah (Induk)</strong> untuk menghubungkan garis hirarki.
                </span>
              ) : (
                <span>Gunakan scroll horizontal atau tombol zoom jika bagan melebar.</span>
              )}
            </div>

            <div className="flex items-center gap-1 bg-white border border-gray-200 rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.1).toFixed(2)))}
                className="p-1.5 text-gray-600 hover:bg-gray-100 rounded-md"
                title="Perkecil"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 text-xs font-bold text-gray-700 min-w-[44px] text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.3, +(z + 0.1).toFixed(2)))}
                className="p-1.5 text-gray-600 hover:bg-gray-100 rounded-md"
                title="Perbesar"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              {zoom !== 1 && (
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-md"
                  title="Reset 100%"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Print-only Header */}
          <div className="hidden print:block text-center pb-3 mb-2 border-b border-gray-300">
            <h2 className="text-lg font-extrabold text-gray-900 uppercase tracking-wide">
              Bagan Struktur Organisasi Gereja
            </h2>
            <p className="text-[11px] text-gray-500">
              Dicetak pada{' '}
              {new Date().toLocaleDateString('id-ID', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
            </p>
          </div>

          {/* Scrollable Org Chart Canvas (w-fit mx-auto prevents left-side flex clipping!) */}
          <div className="overflow-x-auto overflow-y-auto p-6 bg-slate-50/40 print:bg-white print:p-0 print:overflow-visible">
            <div
              ref={chartContentRef}
              className="w-fit mx-auto py-4 px-4 print:py-1 print:px-0"
              style={{
                zoom: zoom as any,
              }}
            >
              <div className="flex items-start gap-8">
                {roots.map((root) => renderOrgNodeCard(root))}
              </div>
            </div>
          </div>

          <style>{`
            @media print {
              @page {
                size: A4 landscape;
                margin: 8mm;
              }
              body {
                background: white !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }
            }
          `}</style>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
          {roots.map((root) => renderTreeRow(root, 0))}
        </div>
      )}

      {/* Modal: Create / Edit Unit */}
      {unitModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-gray-100">
            <div className="p-5 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
              <h3 className="font-bold text-lg text-gray-900">
                {editingUnit ? 'Edit Unit Organisasi' : 'Tambah Unit Organisasi / Pelayanan'}
              </h3>
              <button onClick={() => setUnitModalOpen(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveUnit} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Nama Unit / Jabatan <span className="text-red-500">*</span>
                </label>
                <Input
                  placeholder="Contoh: Gembala Sidang / Bidang Musik & Pujian"
                  value={unitForm.name}
                  onChange={(e) => setUnitForm({ ...unitForm, name: e.target.value })}
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Tipe Unit</label>
                  <select
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                    value={unitForm.unitType}
                    onChange={(e) => setUnitForm({ ...unitForm, unitType: e.target.value })}
                  >
                    {Object.entries(UNIT_TYPE_META).map(([key, cfg]) => (
                      <option key={key} value={key}>
                        {cfg.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Berada di Bawah (Induk)</label>
                  <select
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                    value={unitForm.parentId}
                    onChange={(e) => setUnitForm({ ...unitForm, parentId: e.target.value })}
                  >
                    <option value="">-- Pucuk Hirarki (Tanpa Induk) --</option>
                    {flattenMinistryTree(flatUnits, editingUnit?.id).map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.label} ({UNIT_TYPE_META[u.item.unitType]?.label || u.item.unitType})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-gray-700 mb-1">Penanggung Jawab Utama</label>
                  <select
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                    value={unitForm.leaderId}
                    onChange={(e) => setUnitForm({ ...unitForm, leaderId: e.target.value })}
                  >
                    <option value="">-- Pilih Jemaat / Pengerja --</option>
                    {allMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.firstName} {m.lastName || ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Urutan Tampil</label>
                  <Input
                    type="number"
                    value={unitForm.sortOrder}
                    onChange={(e) => setUnitForm({ ...unitForm, sortOrder: Number(e.target.value) })}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Deskripsi / Tugas Pokok</label>
                <textarea
                  rows={2}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  placeholder="Ringkasan tanggung jawab bidang atau tim pelayanan..."
                  value={unitForm.description}
                  onChange={(e) => setUnitForm({ ...unitForm, description: e.target.value })}
                />
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-gray-50 border border-gray-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={unitForm.allowRoster}
                  onChange={(e) => setUnitForm({ ...unitForm, allowRoster: e.target.checked })}
                  className="mt-0.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="text-xs text-gray-700 leading-snug">
                  <strong>Aktif di Jadwal Pelayanan (Service Roster)</strong>
                  <br />
                  <span className="text-gray-500">
                    Matikan untuk unit struktural murni (misal Gembala / Bendahara Umum) agar tidak muncul di dropdown jadwal ibadah.
                  </span>
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="ghost" onClick={() => setUnitModalOpen(false)}>
                  Batal
                </Button>
                <Button type="submit" disabled={savingUnit}>
                  {savingUnit ? 'Menyimpan...' : 'Simpan Unit'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Manage Unit Members & Roles */}
      {selectedUnitForMembers && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden border border-gray-100 flex flex-col max-h-[90vh]">
            <div className="p-5 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-lg text-gray-900">
                  Pengurus & Anggota — {selectedUnitForMembers.name}
                </h3>
                <p className="text-xs text-gray-500">
                  Atur peran pengerja (Ketua, Wakil, Sekretaris, Bendahara, Anggota) di unit ini.
                </p>
              </div>
              <button
                onClick={() => setSelectedUnitForMembers(null)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5 flex-1">
              {/* Add Member Bar */}
              <div className="p-4 rounded-xl bg-blue-50/60 border border-blue-100 space-y-2.5">
                <p className="text-xs font-bold text-blue-900">Tambah Pengurus / Pengerja</p>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <div className="sm:col-span-5">
                    <Input
                      placeholder="Filter nama jemaat..."
                      value={memberSearch}
                      onChange={(e) => setMemberSearch(e.target.value)}
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <select
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                      value={newMemberId}
                      onChange={(e) => setNewMemberId(e.target.value)}
                    >
                      <option value="">-- Pilih Jemaat --</option>
                      {filteredAddableMembers.slice(0, 100).map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.firstName} {m.lastName || ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <select
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                      value={newMemberRole}
                      onChange={(e) => setNewMemberRole(e.target.value)}
                    >
                      {MEMBER_ROLES.map((r) => (
                        <option key={r.value} value={r.value}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="flex justify-end">
                  <Button size="sm" onClick={handleAddMemberToUnit} disabled={!newMemberId}>
                    <Plus className="w-4 h-4 mr-1" /> Tambahkan
                  </Button>
                </div>
              </div>

              {/* Existing Members List */}
              {selectedUnitForMembers.members.length === 0 ? (
                <div className="p-8 text-center border-2 border-dashed border-gray-200 rounded-xl text-sm text-gray-500">
                  Belum ada anggota/pengerja di unit ini.
                </div>
              ) : (
                <div className="divide-y divide-gray-100 border border-gray-200 rounded-xl overflow-hidden">
                  {selectedUnitForMembers.members.map((mm) => {
                    const fullName = `${mm.member.firstName} ${mm.member.lastName || ''}`.trim();
                    const isLeader = selectedUnitForMembers.leaderId === mm.memberId;

                    return (
                      <div key={mm.id} className="p-3.5 bg-white flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-full bg-gray-100 text-gray-700 flex items-center justify-center font-bold text-xs overflow-hidden shrink-0">
                            {mm.member.photoUrl ? (
                              <img
                                src={resolveFileUrl(mm.member.photoUrl)}
                                alt={fullName}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              fullName.charAt(0)
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="font-bold text-sm text-gray-900 truncate">{fullName}</p>
                              {isLeader && (
                                <span className="text-[10px] font-bold bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded-full">
                                  PJ Utama
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-gray-500">{mm.member.phone || mm.member.email || '-'}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <select
                            className="px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs font-semibold bg-white"
                            value={mm.role}
                            onChange={(e) =>
                              handleChangeMemberRole(selectedUnitForMembers.id, mm.memberId, e.target.value)
                            }
                          >
                            {MEMBER_ROLES.map((r) => (
                              <option key={r.value} value={r.value}>
                                {r.label}
                              </option>
                            ))}
                            {!MEMBER_ROLES.some((r) => r.value === mm.role) && (
                              <option value={mm.role}>{mm.role}</option>
                            )}
                          </select>
                          <button
                            onClick={() =>
                              handleRemoveMemberFromUnit(selectedUnitForMembers.id, mm.memberId, fullName)
                            }
                            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                            title="Keluarkan dari unit"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="p-4 border-t border-gray-100 bg-gray-50 flex justify-end">
              <Button variant="outline" onClick={() => setSelectedUnitForMembers(null)}>
                Selesai
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

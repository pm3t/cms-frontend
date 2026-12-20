import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import {
  MapPin,
  Search,
  Users,
  Building2,
  CheckCircle2,
  AlertCircle,
  Layers,
  Map,
  List,
  Edit3,
  ExternalLink,
  RefreshCw,
  Palette,
  Pentagon,
  CircleDot,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react';
import api from '../../lib/axios';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import LocationPickerModal from './LocationPickerModal';
import RayonManagerModal from './RayonManagerModal';
import { resolveFileUrl } from '../../lib/config';
import {
  UNASSIGNED_RAYON,
  UNASSIGNED_COLOR,
  normalizeRayon,
  buildRayonColorMap,
  computeConvexHull,
  expandPolygon,
  clusterMembers,
} from './mapUtils';

// Color map for Member Categories
const CATEGORY_COLORS: Record<string, { label: string; bg: string; border: string; text: string; pinHex: string }> = {
  ADULT: { label: 'Dewasa (Adult)', bg: 'bg-blue-100', border: 'border-blue-500', text: 'text-blue-700', pinHex: '#2563eb' },
  YOUTH: { label: 'Remaja (Youth)', bg: 'bg-purple-100', border: 'border-purple-500', text: 'text-purple-700', pinHex: '#9333ea' },
  CHILDREN: { label: 'Anak (Children)', bg: 'bg-emerald-100', border: 'border-emerald-500', text: 'text-emerald-700', pinHex: '#059669' },
  ELDERLY: { label: 'Lansia (Elderly)', bg: 'bg-amber-100', border: 'border-amber-500', text: 'text-amber-700', pinHex: '#d97706' },
};

interface RayonStat {
  name: string;
  total: number;
  mapped: number;
  unmapped: number;
  color: string;
}

export default function CongregationMap() {
  const [loading, setLoading] = useState<boolean>(true);
  const [mapData, setMapData] = useState<any>(null);

  // Filters
  const [search, setSearch] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<string>('');
  const [statusFilter] = useState<string>('');
  const [rayonFilter, setRayonFilter] = useState<string>('');
  const [hasCoordsFilter, setHasCoordsFilter] = useState<string>('');

  // Map visualization controls
  const [colorMode, setColorMode] = useState<'rayon' | 'category'>('rayon');
  const [showBoundaries, setShowBoundaries] = useState<boolean>(true);
  const [enableClustering, setEnableClustering] = useState<boolean>(true);
  const [showRayonSidebar, setShowRayonSidebar] = useState<boolean>(true);

  // Active View Tab
  const [activeTab, setActiveTab] = useState<'map' | 'unmapped'>('map');

  // Modal State for Location Picker
  const [pickerModalOpen, setPickerModalOpen] = useState<boolean>(false);
  const [selectedMemberForPicker, setSelectedMemberForPicker] = useState<any>(null);

  // Modal State for Church HQ Location Picker
  const [churchPickerOpen, setChurchPickerOpen] = useState<boolean>(false);
  // Modal State for Master Rayon Manager
  const [rayonManagerOpen, setRayonManagerOpen] = useState<boolean>(false);
  const [masterRayonColors, setMasterRayonColors] = useState<Record<string, string>>({});

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersGroupRef = useRef<L.LayerGroup | null>(null);
  const boundariesGroupRef = useRef<L.LayerGroup | null>(null);
  const hqGroupRef = useRef<L.LayerGroup | null>(null);
  const renderMarkersRef = useRef<() => void>(() => {});
  const renderBoundariesRef = useRef<() => void>(() => {});

  // Fetch map data (rayon filtering is handled client-side so the Rayon sidebar always stays complete & instant)
  const fetchMapData = useCallback(async () => {
    setLoading(true);
    try {
      const params: any = {};
      if (search) params.search = search;
      if (categoryFilter) params.category = categoryFilter;
      if (statusFilter) params.status = statusFilter;
      if (hasCoordsFilter) params.hasCoordinates = hasCoordsFilter;

      const [res, rayonsRes] = await Promise.allSettled([
        api.get('/members/map', { params }),
        api.get('/members/rayons'),
      ]);
      if (res.status === 'fulfilled') {
        setMapData(res.value.data);
      }
      if (rayonsRes.status === 'fulfilled' && Array.isArray(rayonsRes.value.data)) {
        const customColors: Record<string, string> = {};
        rayonsRes.value.data.forEach((r: any) => {
          if (r.name && r.color) customColors[r.name.trim()] = r.color;
        });
        setMasterRayonColors(customColors);
      }
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter, statusFilter, hasCoordsFilter]);

  useEffect(() => {
    fetchMapData();
  }, [categoryFilter, statusFilter, hasCoordsFilter]);

  // Handle debounced search
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchMapData();
    }, 400);
    return () => clearTimeout(timer);
  }, [search]);

  // All members from current server query
  const allMembers: any[] = useMemo(() => mapData?.members || [], [mapData]);

  // Deterministic color map for every Rayon (honors custom colors configured in Master Rayon)
  const rayonColorMap = useMemo(() => {
    const names = allMembers.map((m) => normalizeRayon(m.rayon));
    return {
      ...buildRayonColorMap(names),
      ...masterRayonColors,
    };
  }, [allMembers, masterRayonColors]);

  // Per-Rayon summary for Sidebar & Dropdown
  const rayonStats: RayonStat[] = useMemo(() => {
    const statsMap: Record<string, { total: number; mapped: number }> = {};

    allMembers.forEach((m) => {
      const r = normalizeRayon(m.rayon);
      if (!statsMap[r]) statsMap[r] = { total: 0, mapped: 0 };
      statsMap[r].total += 1;
      if (m.latitude !== null && m.longitude !== null) {
        statsMap[r].mapped += 1;
      }
    });

    return Object.entries(statsMap)
      .map(([name, counts]) => ({
        name,
        total: counts.total,
        mapped: counts.mapped,
        unmapped: counts.total - counts.mapped,
        color: rayonColorMap[name] || UNASSIGNED_COLOR,
      }))
      .sort((a, b) => {
        if (a.name === UNASSIGNED_RAYON) return 1;
        if (b.name === UNASSIGNED_RAYON) return -1;
        if (b.total !== a.total) return b.total - a.total;
        return a.name.localeCompare(b.name);
      });
  }, [allMembers, rayonColorMap]);

  // Members filtered by active Rayon selection
  const filteredMembers = useMemo(() => {
    if (!rayonFilter) return allMembers;
    return allMembers.filter((m) => normalizeRayon(m.rayon) === rayonFilter);
  }, [allMembers, rayonFilter]);

  const mappedMembers = useMemo(
    () => filteredMembers.filter((m) => m.latitude !== null && m.longitude !== null),
    [filteredMembers]
  );

  const unmappedList = useMemo(
    () => filteredMembers.filter((m) => m.latitude === null || m.longitude === null),
    [filteredMembers]
  );

  // Metrics reflect current filtered view
  const metrics = useMemo(() => {
    const totalMembers = filteredMembers.length;
    const mappedMembersCount = mappedMembers.length;
    const unmappedMembersCount = totalMembers - mappedMembersCount;
    const assignedRayonCount = rayonStats.filter((r) => r.name !== UNASSIGNED_RAYON).length;

    return {
      totalMembers,
      mappedMembersCount,
      unmappedMembersCount,
      mappedPercentage: totalMembers > 0 ? Math.round((mappedMembersCount / totalMembers) * 100) : 0,
      assignedRayonCount,
    };
  }, [filteredMembers, mappedMembers, rayonStats]);

  // Helper to resolve pin color for a member
  const getMemberPinColor = useCallback(
    (member: any): string => {
      if (colorMode === 'rayon') {
        const r = normalizeRayon(member.rayon);
        return rayonColorMap[r] || UNASSIGNED_COLOR;
      }
      return (CATEGORY_COLORS[member.category] || CATEGORY_COLORS.ADULT).pinHex;
    },
    [colorMode, rayonColorMap]
  );

  // Helper to build a single member marker with popup
  const createMemberMarker = useCallback(
    (member: any) => {
      const pinHex = getMemberPinColor(member);
      const initial = member.firstName?.charAt(0) || 'J';
      const rayonLabel = normalizeRayon(member.rayon);
      const rayonHex = rayonColorMap[rayonLabel] || UNASSIGNED_COLOR;

      const customIcon = L.divIcon({
        className: 'custom-member-pin',
        html: `
          <div style="
            background-color: ${pinHex};
            color: white;
            width: 32px;
            height: 32px;
            border-radius: 50%;
            border: 2.5px solid white;
            display: flex;
            align-items: center;
            justify-content: center;
            font-weight: 700;
            font-size: 13px;
            box-shadow: 0 2px 6px rgba(0,0,0,0.28);
            cursor: pointer;
          ">
            ${initial}
          </div>
        `,
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      });

      const popupContent = document.createElement('div');
      popupContent.style.fontFamily = 'sans-serif';
      popupContent.style.minWidth = '230px';
      popupContent.innerHTML = `
        <div style="display: flex; gap: 10px; align-items: center; margin-bottom: 8px;">
          <div style="width: 38px; height: 38px; border-radius: 50%; background: #e2e8f0; display: flex; align-items: center; justify-content: center; font-weight: bold; overflow: hidden; flex-shrink: 0;">
            ${
              member.photoUrl
                ? `<img src="${resolveFileUrl(member.photoUrl)}" style="width:100%; height:100%; object-fit:cover;" />`
                : `<span style="color:#3b82f6; font-size:14px;">${initial}</span>`
            }
          </div>
          <div>
            <h4 style="margin:0; font-size:14px; font-weight:bold; color:#0f172a;">${member.firstName} ${member.lastName || ''}</h4>
            <div style="display:flex; flex-wrap:wrap; gap:4px; margin-top:3px;">
              <span style="font-size:10px; font-weight:700; background:#e0f2fe; color:#0369a1; padding:2px 6px; border-radius:10px;">
                ${member.category} • ${member.status}
              </span>
              <span style="font-size:10px; font-weight:700; background:${rayonHex}18; color:${rayonHex}; border:1px solid ${rayonHex}40; padding:1px 6px; border-radius:10px;">
                ${rayonLabel}
              </span>
            </div>
          </div>
        </div>
        <div style="font-size:12px; color:#475569; margin-bottom: 6px; line-height: 1.45;">
          <div><strong>Alamat:</strong> ${member.address || 'Belum diisi'}</div>
          <div><strong>Rayon:</strong> ${member.rayon || 'Belum diisi'}</div>
          <div><strong>Telepon:</strong> ${member.phone || '-'}</div>
          ${member.family ? `<div><strong>Keluarga:</strong> ${member.family.name}</div>` : ''}
        </div>
        <div style="display: flex; gap: 6px; margin-top: 8px;">
          <button id="btn-edit-loc-${member.id}" style="flex:1; background:#2563eb; color:white; border:none; padding:6px; border-radius:6px; font-size:11px; font-weight:bold; cursor:pointer;">
            Ubah Lokasi
          </button>
          <a href="/members/${member.id}" style="text-decoration:none; background:#f1f5f9; color:#334155; border:1px solid #cbd5e1; padding:6px 10px; border-radius:6px; font-size:11px; font-weight:bold; text-align:center;">
            Profil
          </a>
        </div>
      `;

      const marker = L.marker([member.latitude, member.longitude], { icon: customIcon }).bindPopup(popupContent);

      marker.on('popupopen', () => {
        setTimeout(() => {
          const btn = document.getElementById(`btn-edit-loc-${member.id}`);
          if (btn) {
            btn.onclick = () => {
              setSelectedMemberForPicker(member);
              setPickerModalOpen(true);
            };
          }
        }, 50);
      });

      return marker;
    },
    [getMemberPinColor, rayonColorMap]
  );

  // Render markers (with optional zoom-aware clustering)
  const renderMarkers = useCallback(() => {
    const map = mapInstanceRef.current;
    const markersGroup = markersGroupRef.current;
    if (!map || !markersGroup) return;

    markersGroup.clearLayers();

    if (mappedMembers.length === 0) return;

    if (!enableClustering) {
      mappedMembers.forEach((member) => {
        createMemberMarker(member).addTo(markersGroup);
      });
      return;
    }

    const clusters = clusterMembers(map, mappedMembers, 46);

    clusters.forEach((cluster) => {
      if (cluster.members.length === 1) {
        createMemberMarker(cluster.members[0]).addTo(markersGroup);
        return;
      }

      const count = cluster.members.length;
      const size = count >= 50 ? 48 : count >= 15 ? 42 : 36;

      // Determine dominant color for cluster badge
      let clusterColor = '#2563eb';
      if (colorMode === 'rayon') {
        const counts: Record<string, number> = {};
        cluster.members.forEach((m) => {
          const r = normalizeRayon(m.rayon);
          counts[r] = (counts[r] || 0) + 1;
        });
        const dominantRayon = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];
        clusterColor = rayonColorMap[dominantRayon] || '#2563eb';
      }

      const clusterIcon = L.divIcon({
        className: 'custom-cluster-pin',
        html: `
          <div style="
            background-color: ${clusterColor};
            color: white;
            width: ${size}px;
            height: ${size}px;
            border-radius: 50%;
            border: 3px solid white;
            box-shadow: 0 0 0 5px ${clusterColor}38, 0 4px 10px rgba(0,0,0,0.28);
            display: flex;
            align-items: center;
            justify-content: center;
            font-weight: 800;
            font-size: ${count >= 50 ? 14 : 13}px;
            cursor: pointer;
          ">
            ${count}
          </div>
        `,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      });

      // Tooltip breakdown by rayon
      const rayonBreakdown: Record<string, number> = {};
      cluster.members.forEach((m) => {
        const r = normalizeRayon(m.rayon);
        rayonBreakdown[r] = (rayonBreakdown[r] || 0) + 1;
      });
      const topRayons = Object.entries(rayonBreakdown)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([r, c]) => `${r}: ${c}`)
        .join(' • ');

      const clusterMarker = L.marker([cluster.center.lat, cluster.center.lng], {
        icon: clusterIcon,
      }).bindTooltip(
        `<div style="font-family:sans-serif;font-size:11px;"><strong>${count} Jemaat</strong><br/><span style="color:#475569;">${topRayons}</span><br/><em style="color:#2563eb;">Klik untuk perbesar</em></div>`,
        { direction: 'top', offset: [0, -size / 2] }
      );

      clusterMarker.on('click', () => {
        const bounds = L.latLngBounds(
          cluster.members.map((m) => [m.latitude, m.longitude] as L.LatLngExpression)
        );
        if (bounds.getNorthEast().equals(bounds.getSouthWest())) {
          map.setView([cluster.center.lat, cluster.center.lng], Math.min(map.getZoom() + 3, 18));
        } else {
          map.fitBounds(bounds, { padding: [55, 55], maxZoom: 17 });
        }
      });

      clusterMarker.addTo(markersGroup);
    });
  }, [mappedMembers, enableClustering, colorMode, rayonColorMap, createMemberMarker]);

  // Render Rayon boundary polygons / radius circles
  const renderBoundaries = useCallback(() => {
    const boundariesGroup = boundariesGroupRef.current;
    if (!boundariesGroup) return;

    boundariesGroup.clearLayers();
    if (!showBoundaries) return;

    // Group mapped members by Rayon
    const grouped: Record<string, any[]> = {};
    mappedMembers.forEach((m) => {
      const r = normalizeRayon(m.rayon);
      // Skip "Belum Ditentukan" polygons unless user explicitly selected it
      if (r === UNASSIGNED_RAYON && rayonFilter !== UNASSIGNED_RAYON) return;
      if (!grouped[r]) grouped[r] = [];
      grouped[r].push(m);
    });

    Object.entries(grouped).forEach(([rayonName, members]) => {
      const color = rayonColorMap[rayonName] || UNASSIGNED_COLOR;
      const points = members.map((m) => ({ lat: m.latitude as number, lng: m.longitude as number }));
      const hull = computeConvexHull(points);

      const tooltipHtml = `<div style="font-family:sans-serif;font-size:12px;"><strong>${rayonName}</strong><br/><span style="color:#475569;">${members.length} jemaat terpetakan</span></div>`;

      let layer: L.Path;

      if (hull.length >= 3) {
        const expanded = expandPolygon(hull, 0.0012);
        layer = L.polygon(
          expanded.map((p) => [p.lat, p.lng] as L.LatLngExpression),
          {
            color,
            fillColor: color,
            fillOpacity: rayonFilter === rayonName ? 0.18 : 0.1,
            weight: rayonFilter === rayonName ? 2.5 : 1.8,
            dashArray: rayonFilter === rayonName ? undefined : '6 4',
          }
        );
      } else {
        // 1 or 2 points (or collinear): draw radius circle around midpoint
        const avgLat = points.reduce((s, p) => s + p.lat, 0) / points.length;
        const avgLng = points.reduce((s, p) => s + p.lng, 0) / points.length;
        let maxDist = 0;
        const centerLatLng = L.latLng(avgLat, avgLng);
        points.forEach((p) => {
          const d = centerLatLng.distanceTo(L.latLng(p.lat, p.lng));
          if (d > maxDist) maxDist = d;
        });

        layer = L.circle([avgLat, avgLng], {
          radius: Math.max(maxDist + 250, 350),
          color,
          fillColor: color,
          fillOpacity: rayonFilter === rayonName ? 0.16 : 0.09,
          weight: rayonFilter === rayonName ? 2.5 : 1.8,
          dashArray: rayonFilter === rayonName ? undefined : '6 4',
        });
      }

      layer.bindTooltip(tooltipHtml, { sticky: true });
      layer.on('click', () => {
        setRayonFilter((prev) => (prev === rayonName ? '' : rayonName));
      });
      layer.addTo(boundariesGroup);
    });
  }, [mappedMembers, showBoundaries, rayonColorMap, rayonFilter]);

  // Keep refs updated with latest render callbacks
  useEffect(() => {
    renderMarkersRef.current = renderMarkers;
  }, [renderMarkers]);

  useEffect(() => {
    renderBoundariesRef.current = renderBoundaries;
  }, [renderBoundaries]);

  // Destroy Leaflet map instance when leaving map tab or unmounting
  useEffect(() => {
    if (activeTab !== 'map' && mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
      markersGroupRef.current = null;
      boundariesGroupRef.current = null;
      hqGroupRef.current = null;
    }
  }, [activeTab]);

  useEffect(() => {
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        markersGroupRef.current = null;
        boundariesGroupRef.current = null;
        hqGroupRef.current = null;
      }
    };
  }, []);

  // Re-invalidate map size when sidebar opens/closes
  useEffect(() => {
    if (activeTab === 'map' && mapInstanceRef.current) {
      const t = setTimeout(() => {
        mapInstanceRef.current?.invalidateSize();
      }, 220);
      return () => clearTimeout(t);
    }
  }, [showRayonSidebar, activeTab]);

  // Initialize Leaflet Map, HQ Marker, and Fit Bounds when data or rayon filter changes
  useEffect(() => {
    if (activeTab !== 'map' || !mapContainerRef.current || !mapData) return;

    const timer = setTimeout(() => {
      if (!mapContainerRef.current) return;

      let centerLat = mapData.tenantHQ?.latitude || -6.2088;
      let centerLng = mapData.tenantHQ?.longitude || 106.8456;

      if (mappedMembers.length > 0) {
        centerLat = mappedMembers[0].latitude;
        centerLng = mappedMembers[0].longitude;
      }

      if (
        mapInstanceRef.current &&
        mapInstanceRef.current.getContainer() !== mapContainerRef.current
      ) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        markersGroupRef.current = null;
        boundariesGroupRef.current = null;
        hqGroupRef.current = null;
      }

      if (!mapInstanceRef.current) {
        const map = L.map(mapContainerRef.current).setView([centerLat, centerLng], 12);

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        }).addTo(map);

        boundariesGroupRef.current = L.layerGroup().addTo(map);
        hqGroupRef.current = L.layerGroup().addTo(map);
        markersGroupRef.current = L.layerGroup().addTo(map);

        map.on('zoomend', () => {
          renderMarkersRef.current();
        });

        mapInstanceRef.current = map;
      } else {
        mapInstanceRef.current.invalidateSize();
      }

      const map = mapInstanceRef.current;
      const hqGroup = hqGroupRef.current;

      // Render Church HQ marker
      if (hqGroup) {
        hqGroup.clearLayers();
        if (mapData.tenantHQ?.latitude && mapData.tenantHQ?.longitude) {
          const hqIcon = L.divIcon({
            className: 'custom-church-pin',
            html: `<div style="background-color: #0f172a; color: white; width: 38px; height: 38px; border-radius: 50%; border: 3px solid white; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 8px rgba(0,0,0,0.35); font-size: 16px;">⛪</div>`,
            iconSize: [38, 38],
            iconAnchor: [19, 19],
          });

          L.marker([mapData.tenantHQ.latitude, mapData.tenantHQ.longitude], {
            icon: hqIcon,
            zIndexOffset: 500,
          })
            .bindPopup(
              `
              <div style="font-family: sans-serif; padding: 4px;">
                <strong style="font-size: 14px; color: #0f172a;">${mapData.tenantHQ.name || 'Gereja Pusat'}</strong>
                <p style="font-size: 12px; color: #64748b; margin: 4px 0 0 0;">${mapData.tenantHQ.address || 'Gedung Ibadah'}</p>
              </div>
            `
            )
            .addTo(hqGroup);
        }
      }

      // Compute bounds to focus on filtered members (include HQ when viewing all rayons)
      const bounds: L.LatLngExpression[] = mappedMembers.map((m) => [m.latitude, m.longitude]);
      if (!rayonFilter && mapData.tenantHQ?.latitude && mapData.tenantHQ?.longitude) {
        bounds.push([mapData.tenantHQ.latitude, mapData.tenantHQ.longitude]);
      }

      if (bounds.length > 0 && map) {
        if (bounds.length === 1) {
          map.setView(bounds[0], 15);
        } else {
          map.fitBounds(L.latLngBounds(bounds), { padding: [45, 45], maxZoom: 16 });
        }
      }

      renderBoundariesRef.current();
      renderMarkersRef.current();
    }, 150);

    return () => clearTimeout(timer);
  }, [activeTab, mapData, rayonFilter, mappedMembers]);

  // Re-render boundaries & markers immediately when visualization toggles change (without resetting zoom/pan)
  useEffect(() => {
    if (activeTab === 'map' && mapInstanceRef.current) {
      renderBoundaries();
      renderMarkers();
    }
  }, [activeTab, colorMode, showBoundaries, enableClustering, renderBoundaries, renderMarkers]);

  // Handle location update save from modal
  const handleSaveLocation = async (locData: any) => {
    if (!selectedMemberForPicker) return;
    try {
      await api.patch(`/members/${selectedMemberForPicker.id}/location`, locData);
      await fetchMapData();
    } catch (err: any) {
      alert('Gagal update lokasi: ' + (err.response?.data?.error || err.message));
    }
  };

  const handleSaveChurchLocation = async (locData: any) => {
    try {
      await api.patch('/tenant/profile', {
        latitude: locData.latitude,
        longitude: locData.longitude,
        address: locData.address || undefined,
      });
      alert('Lokasi Peta Gereja Pusat (HQ) berhasil diperbarui!');
      await fetchMapData();
    } catch (err: any) {
      alert('Gagal update lokasi gereja: ' + (err.response?.data?.error || err.message));
    }
  };

  const handleSelectRayon = (name: string) => {
    setRayonFilter((prev) => (prev === name ? '' : name));
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 flex items-center">
            <MapPin className="w-7 h-7 mr-2 text-blue-600" />
            Peta Sebaran Jemaat
          </h2>
          <p className="text-gray-500 text-sm mt-1">
            Visualisasi distribusi lokasi tempat tinggal jemaat dan pemetaan wilayah rayon.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 w-full sm:w-auto">
          <Button variant="outline" onClick={() => setRayonManagerOpen(true)}>
            <Layers className="w-4 h-4 mr-2 text-purple-600" />
            Master Rayon
          </Button>
          <Button variant="outline" onClick={() => setChurchPickerOpen(true)}>
            <Building2 className="w-4 h-4 mr-2 text-blue-600" />
            Set Lokasi Gereja (HQ)
          </Button>
          <Button variant="outline" onClick={fetchMapData} disabled={loading}>
            <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
            Refresh Data
          </Button>
        </div>
      </div>

      {/* Metrics Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm flex items-center gap-4">
          <div className="p-3.5 bg-blue-50 text-blue-600 rounded-xl">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              {rayonFilter ? `Jemaat (${rayonFilter})` : 'Total Jemaat'}
            </p>
            <h3 className="text-2xl font-bold text-gray-900">{metrics.totalMembers}</h3>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm flex items-center gap-4">
          <div className="p-3.5 bg-emerald-50 text-emerald-600 rounded-xl">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Terpetakan (Koordinat)</p>
            <div className="flex items-baseline gap-2">
              <h3 className="text-2xl font-bold text-gray-900">{metrics.mappedMembersCount}</h3>
              <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
                {metrics.mappedPercentage}%
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm flex items-center gap-4">
          <div className="p-3.5 bg-amber-50 text-amber-600 rounded-xl">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Belum Terpetakan</p>
            <h3 className="text-2xl font-bold text-gray-900">{metrics.unmappedMembersCount}</h3>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm flex items-center gap-4">
          <div className="p-3.5 bg-purple-50 text-purple-600 rounded-xl">
            <Layers className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Wilayah / Rayon</p>
            <h3 className="text-2xl font-bold text-gray-900">{metrics.assignedRayonCount}</h3>
          </div>
        </div>
      </div>

      {/* Main Container */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden flex flex-col">
        {/* Filters Toolbar */}
        <div className="p-4 border-b border-gray-200 bg-gray-50/70 flex flex-wrap gap-3 items-center justify-between">
          <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
            {/* Search */}
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari jemaat, rayon, alamat..."
                className="w-full pl-9 pr-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            {/* Category Filter */}
            <select
              className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="">Semua Kategori</option>
              <option value="ADULT">Dewasa (Adult)</option>
              <option value="YOUTH">Remaja (Youth)</option>
              <option value="CHILDREN">Anak (Children)</option>
              <option value="ELDERLY">Lansia (Elderly)</option>
            </select>

            {/* Rayon Filter */}
            <select
              className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
              value={rayonFilter}
              onChange={(e) => setRayonFilter(e.target.value)}
            >
              <option value="">Semua Rayon / Sektor</option>
              {rayonStats.map((r) => (
                <option key={r.name} value={r.name}>
                  {r.name} ({r.total})
                </option>
              ))}
            </select>

            {/* Has Coords Filter */}
            <select
              className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
              value={hasCoordsFilter}
              onChange={(e) => setHasCoordsFilter(e.target.value)}
            >
              <option value="">Semua Status Peta</option>
              <option value="true">Sudah Ada Koordinat</option>
              <option value="false">Belum Ada Koordinat</option>
            </select>
          </div>

          {/* View Tab Switcher */}
          <div className="flex bg-gray-200/80 p-1 rounded-xl">
            <button
              onClick={() => setActiveTab('map')}
              className={`flex items-center px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                activeTab === 'map' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Map className="w-3.5 h-3.5 mr-1.5" />
              Peta Interaktif
            </button>
            <button
              onClick={() => setActiveTab('unmapped')}
              className={`flex items-center px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                activeTab === 'unmapped' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <List className="w-3.5 h-3.5 mr-1.5" />
              Belum Terpetakan ({unmappedList.length})
            </button>
          </div>
        </div>

        {/* Map Visualization Controls Bar (visible on map tab) */}
        {activeTab === 'map' && (
          <div className="px-4 py-2.5 border-b border-gray-200 bg-white flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {/* Toggle Rayon Sidebar */}
              <button
                onClick={() => setShowRayonSidebar((prev) => !prev)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-gray-200 text-gray-700 hover:bg-gray-50 transition-colors"
                title={showRayonSidebar ? 'Sembunyikan Panel Rayon' : 'Tampilkan Panel Rayon'}
              >
                {showRayonSidebar ? (
                  <PanelLeftClose className="w-3.5 h-3.5 text-blue-600" />
                ) : (
                  <PanelLeftOpen className="w-3.5 h-3.5 text-gray-500" />
                )}
                Panel Rayon
              </button>

              {/* Color Mode Toggle */}
              <div className="flex items-center gap-1.5 bg-gray-100 p-0.5 rounded-lg border border-gray-200">
                <span className="text-[11px] font-semibold text-gray-500 pl-2 pr-1 flex items-center gap-1">
                  <Palette className="w-3.5 h-3.5" />
                  Warna Pin:
                </span>
                <button
                  onClick={() => setColorMode('rayon')}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors ${
                    colorMode === 'rayon'
                      ? 'bg-white text-blue-600 shadow-xs'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  Per Rayon
                </button>
                <button
                  onClick={() => setColorMode('category')}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors ${
                    colorMode === 'category'
                      ? 'bg-white text-blue-600 shadow-xs'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  Kategori Usia
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Toggle Boundaries */}
              <button
                onClick={() => setShowBoundaries((prev) => !prev)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                  showBoundaries
                    ? 'bg-blue-50 border-blue-200 text-blue-700'
                    : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                }`}
              >
                <Pentagon className="w-3.5 h-3.5" />
                Batas Wilayah: {showBoundaries ? 'Aktif' : 'Nonaktif'}
              </button>

              {/* Toggle Clustering */}
              <button
                onClick={() => setEnableClustering((prev) => !prev)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                  enableClustering
                    ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                    : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                }`}
              >
                <CircleDot className="w-3.5 h-3.5" />
                Cluster Pin: {enableClustering ? 'Aktif' : 'Nonaktif'}
              </button>
            </div>
          </div>
        )}

        {/* Tab Content */}
        {activeTab === 'map' ? (
          <div className="flex flex-col lg:flex-row">
            {/* Rayon Summary Sidebar */}
            {showRayonSidebar && (
              <aside className="w-full lg:w-72 shrink-0 border-b lg:border-b-0 lg:border-r border-gray-200 bg-gray-50/50 flex flex-col max-h-[260px] lg:max-h-[620px]">
                <div className="p-3.5 border-b border-gray-200 bg-white flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                      Ringkasan per Rayon
                    </h3>
                    <p className="text-[11px] text-gray-500 mt-0.5">
                      Klik rayon untuk fokus & zoom peta
                    </p>
                  </div>
                  {rayonFilter && (
                    <button
                      onClick={() => setRayonFilter('')}
                      className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-0.5"
                    >
                      <X className="w-3 h-3" /> Reset
                    </button>
                  )}
                </div>

                <div className="p-2.5 overflow-y-auto space-y-1.5 flex-1">
                  {/* All Rayons Item */}
                  <button
                    onClick={() => setRayonFilter('')}
                    className={`w-full text-left p-2.5 rounded-xl border transition-all ${
                      rayonFilter === ''
                        ? 'bg-blue-50/90 border-blue-300 shadow-xs'
                        : 'bg-white border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-gray-900">Semua Rayon</span>
                      <span className="text-xs font-extrabold text-blue-700 bg-blue-100 px-2 py-0.5 rounded-full">
                        {allMembers.length}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-500 mt-1">
                      {allMembers.filter((m) => m.latitude !== null && m.longitude !== null).length} terpetakan dari{' '}
                      {allMembers.length} jemaat
                    </p>
                  </button>

                  {/* Individual Rayon Items */}
                  {rayonStats.map((r) => {
                    const isSelected = rayonFilter === r.name;
                    const pct = r.total > 0 ? Math.round((r.mapped / r.total) * 100) : 0;

                    return (
                      <button
                        key={r.name}
                        onClick={() => handleSelectRayon(r.name)}
                        className={`w-full text-left p-2.5 rounded-xl border transition-all ${
                          isSelected
                            ? 'bg-white border-blue-500 ring-2 ring-blue-100 shadow-xs'
                            : 'bg-white border-gray-200 hover:border-gray-300 hover:bg-gray-50/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-3 h-3 rounded-full shrink-0 border border-white shadow-xs"
                              style={{ backgroundColor: r.color }}
                            />
                            <span className="text-xs font-bold text-gray-900 truncate">{r.name}</span>
                          </div>
                          <span className="text-xs font-bold text-gray-700 bg-gray-100 px-2 py-0.5 rounded-full shrink-0">
                            {r.total}
                          </span>
                        </div>

                        <div className="mt-2 flex items-center justify-between text-[11px] text-gray-500">
                          <span>
                            {r.mapped}/{r.total} terpetakan
                          </span>
                          <span className="font-semibold text-gray-700">{pct}%</span>
                        </div>

                        <div className="mt-1 h-1.5 w-full bg-gray-100 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{ width: `${pct}%`, backgroundColor: r.color }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </aside>
            )}

            {/* Map Canvas */}
            <div className="relative flex-1 h-[620px] bg-gray-100">
              {loading && (
                <div className="absolute inset-0 z-20 bg-white/70 backdrop-blur-xs flex items-center justify-center font-semibold text-gray-600">
                  Memuat data sebaran peta...
                </div>
              )}

              {rayonFilter && (
                <div className="absolute top-3 left-14 z-10 bg-white/95 backdrop-blur-sm px-3 py-1.5 rounded-full border border-blue-200 shadow-md flex items-center gap-2 text-xs font-bold text-blue-700">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: rayonColorMap[rayonFilter] || UNASSIGNED_COLOR }}
                  />
                  Fokus: {rayonFilter} ({mappedMembers.length} pin)
                  <button
                    onClick={() => setRayonFilter('')}
                    className="text-gray-400 hover:text-gray-700 ml-1"
                    title="Tampilkan semua rayon"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div ref={mapContainerRef} className="w-full h-full z-0" />

              {/* Dynamic Legend Overlay */}
              <div className="absolute bottom-4 right-4 z-10 bg-white/95 backdrop-blur-sm p-3 rounded-xl border border-gray-200 shadow-lg text-xs space-y-1.5 max-w-[220px] max-h-[240px] overflow-y-auto">
                <p className="font-bold text-gray-800 border-b pb-1">
                  {colorMode === 'rayon' ? 'Legenda Wilayah / Rayon' : 'Legenda Kategori Jemaat'}
                </p>

                {colorMode === 'rayon' ? (
                  rayonStats.length === 0 ? (
                    <p className="text-gray-400 italic">Belum ada data rayon</p>
                  ) : (
                    rayonStats.map((r) => (
                      <div key={r.name} className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-3 h-3 rounded-full inline-block border border-white shrink-0"
                            style={{ backgroundColor: r.color }}
                          />
                          <span className="text-gray-700 truncate">{r.name}</span>
                        </div>
                        <span className="text-[10px] font-bold text-gray-500">{r.mapped}</span>
                      </div>
                    ))
                  )
                ) : (
                  Object.entries(CATEGORY_COLORS).map(([key, cfg]) => (
                    <div key={key} className="flex items-center gap-2">
                      <span
                        className="w-3 h-3 rounded-full inline-block border border-white shrink-0"
                        style={{ backgroundColor: cfg.pinHex }}
                      />
                      <span className="text-gray-700">{cfg.label}</span>
                    </div>
                  ))
                )}

                <div className="flex items-center gap-2 pt-1 border-t">
                  <span className="w-3.5 h-3.5 rounded-full bg-slate-900 text-[9px] text-white flex items-center justify-center font-bold shrink-0">
                    ⛪
                  </span>
                  <span className="text-gray-800 font-bold">Gereja Pusat (HQ)</span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-6">
            <h3 className="text-lg font-bold text-gray-900 mb-2">Daftar Jemaat Belum Terpetakan</h3>
            <p className="text-sm text-gray-500 mb-6">
              Jemaat berikut belum memiliki data koordinat lokasi (Latitude & Longitude). Klik "Tetapkan di Peta" untuk menentukan posisi tempat tinggal mereka.
            </p>

            {unmappedList.length === 0 ? (
              <div className="p-12 text-center border-2 border-dashed border-gray-200 rounded-2xl text-gray-500">
                <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
                Semua jemaat hasil filter telah memiliki koordinat lokasi di peta!
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {unmappedList.map((member: any) => (
                  <div
                    key={member.id}
                    className="p-4 border border-gray-200 rounded-xl bg-gray-50/50 hover:bg-white hover:shadow-md transition-all flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-700">
                          {member.category}
                        </span>
                        <span className="text-xs text-gray-400 font-medium">
                          {member.rayon ? `Rayon: ${member.rayon}` : 'Rayon Belum Set'}
                        </span>
                      </div>
                      <h4 className="font-bold text-gray-900 text-base">
                        {member.firstName} {member.lastName}
                      </h4>
                      <p className="text-xs text-gray-500 mt-1 line-clamp-2">
                        📍 {member.address || 'Alamat belum diisi'}
                      </p>
                      <p className="text-xs text-gray-500 mt-0.5">📞 {member.phone || 'No telp -'}</p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between">
                      <Link
                        to={`/members/${member.id}`}
                        className="text-xs text-gray-600 hover:text-blue-600 flex items-center font-medium"
                      >
                        Detail Profil <ExternalLink className="w-3 h-3 ml-1" />
                      </Link>
                      <Button
                        size="sm"
                        onClick={() => {
                          setSelectedMemberForPicker(member);
                          setPickerModalOpen(true);
                        }}
                      >
                        <Edit3 className="w-3.5 h-3.5 mr-1.5" />
                        Tetapkan di Peta
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Member Location Picker Modal */}
      <LocationPickerModal
        isOpen={pickerModalOpen}
        onClose={() => setPickerModalOpen(false)}
        onSave={handleSaveLocation}
        initialData={
          selectedMemberForPicker
            ? {
                latitude: selectedMemberForPicker.latitude,
                longitude: selectedMemberForPicker.longitude,
                address: selectedMemberForPicker.address,
                rayon: selectedMemberForPicker.rayon,
                district: selectedMemberForPicker.district,
                city: selectedMemberForPicker.city,
                postalCode: selectedMemberForPicker.postalCode,
                name: `${selectedMemberForPicker.firstName} ${selectedMemberForPicker.lastName || ''}`,
              }
            : undefined
        }
      />

      {/* Church HQ Location Picker Modal */}
      <LocationPickerModal
        isOpen={churchPickerOpen}
        onClose={() => setChurchPickerOpen(false)}
        onSave={handleSaveChurchLocation}
        initialData={{
          latitude: mapData?.tenantHQ?.latitude,
          longitude: mapData?.tenantHQ?.longitude,
          address: mapData?.tenantHQ?.address,
          name: mapData?.tenantHQ?.name || 'Gereja Pusat (HQ)',
        }}
      />
      {/* Master Rayon Manager Modal */}
      <RayonManagerModal
        isOpen={rayonManagerOpen}
        onClose={() => setRayonManagerOpen(false)}
        onChanged={fetchMapData}
      />
    </div>
  );
}

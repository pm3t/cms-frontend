import React, { useEffect, useState } from 'react';
import api from '../../lib/axios';

export interface RayonItem {
  id: string;
  name: string;
  code?: string | null;
  coordinatorName?: string | null;
  coordinatorPhone?: string | null;
  description?: string | null;
  color?: string | null;
  isActive: boolean;
  memberCount?: number;
  familyCount?: number;
}

interface RayonSelectProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
  placeholder?: string;
}

export function notifyRayonsUpdated() {
  window.dispatchEvent(new CustomEvent('eklesia:rayons-updated'));
}

export default function RayonSelect({
  value,
  onChange,
  disabled = false,
  className = '',
  placeholder = '-- Pilih Rayon / Sektor --',
}: RayonSelectProps) {
  const [rayons, setRayons] = useState<RayonItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  const loadRayons = async () => {
    try {
      const res = await api.get('/members/rayons');
      if (Array.isArray(res.data)) {
        setRayons(res.data);
      }
    } catch {
      // Fallback silently to free-text if endpoint unavailable
    } finally {
      setLoaded(true);
    }
  };

  useEffect(() => {
    loadRayons();
    const handler = () => loadRayons();
    window.addEventListener('eklesia:rayons-updated', handler);
    return () => window.removeEventListener('eklesia:rayons-updated', handler);
  }, []);

  // If no Master Rayons have been configured yet, allow typing freely so nothing is blocked
  if (loaded && rayons.length === 0) {
    return (
      <input
        type="text"
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Contoh: Rayon 1 / Sektor Barat"
        className={`w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none disabled:bg-gray-50 disabled:text-gray-500 ${className}`}
      />
    );
  }

  const hasCustomLegacyValue =
    Boolean(value?.trim()) && !rayons.some((r) => r.name === value);

  return (
    <select
      disabled={disabled}
      value={value || ''}
      onChange={(e) => onChange(e.target.value)}
      className={`w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none disabled:bg-gray-50 disabled:text-gray-500 ${className}`}
    >
      <option value="">{placeholder}</option>
      {rayons.map((r) => (
        <option key={r.id} value={r.name}>
          {r.code ? `[${r.code}] ` : ''}
          {r.name}
          {r.coordinatorName ? ` — Koord: ${r.coordinatorName}` : ''}
        </option>
      ))}
      {hasCustomLegacyValue && (
        <option value={value}>{value} (Belum di Master Rayon)</option>
      )}
    </select>
  );
}

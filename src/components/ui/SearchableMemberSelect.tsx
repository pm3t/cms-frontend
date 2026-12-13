import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Search } from 'lucide-react';

interface SearchableMemberSelectProps {
  members: any[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
}

export default function SearchableMemberSelect({ 
  members, 
  value, 
  onChange, 
  placeholder = "-- Pilih Jemaat --", 
  required = false 
}: SearchableMemberSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const dropdownMaxHeight = 260;
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUpward = spaceBelow < dropdownMaxHeight && spaceAbove > spaceBelow;

    const maxHeight = Math.max(140, Math.min(dropdownMaxHeight, openUpward ? spaceAbove : spaceBelow));

    setMenuStyle({
      position: 'fixed',
      left: rect.left,
      width: Math.max(rect.width, 220),
      ...(openUpward
        ? { bottom: window.innerHeight - rect.top + 4 }
        : { top: rect.bottom + 4 }),
      maxHeight,
      zIndex: 9999,
    });
  }, []);

  // Reposition on open, scroll, or window resize
  useEffect(() => {
    if (!isOpen) return;
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen, updatePosition]);

  // Close dropdown on click outside trigger and portaled menu
  useEffect(() => {
    if (!isOpen) return;
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      if (
        triggerRef.current && !triggerRef.current.contains(target) &&
        menuRef.current && !menuRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const selectedMember = useMemo(() => {
    return members.find(m => m.id === value);
  }, [members, value]);

  const filteredMembers = useMemo(() => {
    if (!searchQuery) return members;
    const query = searchQuery.toLowerCase();
    return members.filter(m => {
      const fullName = `${m.firstName} ${m.lastName || ''}`.toLowerCase();
      const category = (m.category || '').toLowerCase();
      return fullName.includes(query) || category.includes(query);
    });
  }, [members, searchQuery]);

  const dropdownMenu = isOpen ? (
    <div
      ref={menuRef}
      style={menuStyle}
      className="bg-white border border-gray-200 rounded-xl shadow-2xl overflow-hidden flex flex-col"
    >
      <div className="p-2 border-b border-gray-100 flex items-center gap-2 bg-gray-50/80 shrink-0">
        <Search className="w-4 h-4 text-gray-400 shrink-0" />
        <input
          type="text"
          placeholder="Cari nama atau kategori..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full bg-transparent text-sm focus:outline-none border-none p-1"
          autoFocus
        />
      </div>
      <div className="overflow-y-auto flex-1 divide-y divide-gray-50">
        {filteredMembers.length === 0 ? (
          <div className="px-4 py-3 text-sm text-gray-500 text-center">Tidak ada jemaat ditemukan</div>
        ) : (
          filteredMembers.map((m) => {
            const isSelected = m.id === value;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onChange(m.id);
                  setIsOpen(false);
                }}
                className={`w-full text-left px-4 py-2.5 text-sm hover:bg-purple-50 hover:text-purple-600 transition-colors flex justify-between items-center cursor-pointer ${
                  isSelected ? 'bg-purple-50/70 text-purple-600 font-semibold' : 'text-gray-700'
                }`}
              >
                <span className="truncate">
                  {m.firstName} {m.lastName || ''}{' '}
                  <span className="text-xs text-gray-400 font-normal">({m.category || 'Jemaat'})</span>
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  ) : null;

  return (
    <div className="relative w-full text-left">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          setIsOpen((prev) => !prev);
          setSearchQuery('');
        }}
        className="w-full bg-white border border-gray-200 hover:border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-purple-500 outline-none flex justify-between items-center text-left transition-all cursor-pointer"
      >
        <span className={`truncate pr-2 ${selectedMember ? "text-gray-900" : "text-gray-400"}`}>
          {selectedMember 
            ? `${selectedMember.firstName} ${selectedMember.lastName || ''} (${selectedMember.category || 'Jemaat'})` 
            : placeholder}
        </span>
        <ChevronDown className="w-4 h-4 text-gray-400 shrink-0" />
      </button>

      {/* Hidden input to support form validation */}
      <input 
        type="text" 
        value={value} 
        onChange={() => {}} 
        required={required} 
        className="absolute inset-0 w-0 h-0 opacity-0 pointer-events-none"
      />

      {dropdownMenu && createPortal(dropdownMenu, document.body)}
    </div>
  );
}

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Search, X } from 'lucide-react';

interface SearchableMemberSelectProps {
  members: any[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  allowClear?: boolean;
}

export default function SearchableMemberSelect({
  members,
  value,
  onChange,
  placeholder = '-- Pilih Jemaat --',
  required = false,
  allowClear = !required,
}: SearchableMemberSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const dropdownMaxHeight = 280;
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUpward = spaceBelow < dropdownMaxHeight && spaceAbove > spaceBelow;

    const maxHeight = Math.max(160, Math.min(dropdownMaxHeight, openUpward ? spaceAbove : spaceBelow));

    setMenuStyle({
      position: 'fixed',
      left: rect.left,
      width: Math.max(rect.width, 240),
      ...(openUpward
        ? { bottom: window.innerHeight - rect.top + 4 }
        : { top: rect.bottom + 4 }),
      maxHeight,
      zIndex: 9999,
    });
  }, []);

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
    return members.find((m) => m.id === value);
  }, [members, value]);

  const filteredMembers = useMemo(() => {
    if (!searchQuery.trim()) return members;
    const query = searchQuery.trim().toLowerCase();
    return members.filter((m) => {
      const fullName = `${m.firstName || ''} ${m.lastName || ''}`.toLowerCase();
      const category = (m.category || '').toLowerCase();
      const email = (m.email || '').toLowerCase();
      const phone = (m.phone || '').toLowerCase();
      return (
        fullName.includes(query) ||
        category.includes(query) ||
        email.includes(query) ||
        phone.includes(query)
      );
    });
  }, [members, searchQuery]);

  const visibleMembers = filteredMembers.slice(0, 150);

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
          placeholder="Cari nama, email, atau no. HP..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full bg-transparent text-sm focus:outline-none border-none p-1"
          autoFocus
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="text-gray-400 hover:text-gray-600 p-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="overflow-y-auto flex-1 divide-y divide-gray-50">
        {allowClear && value && (
          <button
            type="button"
            onClick={() => {
              onChange('');
              setIsOpen(false);
            }}
            className="w-full text-left px-4 py-2 text-xs font-semibold text-gray-500 hover:bg-gray-50 cursor-pointer"
          >
            {placeholder}
          </button>
        )}

        {visibleMembers.length === 0 ? (
          <div className="px-4 py-3 text-sm text-gray-500 text-center">
            Tidak ada jemaat ditemukan
          </div>
        ) : (
          <>
            {visibleMembers.map((m) => {
              const isSelected = m.id === value;
              const fullName = `${m.firstName || ''} ${m.lastName || ''}`.trim();
              const meta = m.email || m.phone || m.category || '';
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    onChange(m.id);
                    setIsOpen(false);
                  }}
                  className={`w-full text-left px-4 py-2.5 text-sm hover:bg-blue-50 hover:text-blue-700 transition-colors flex justify-between items-center gap-2 cursor-pointer ${
                    isSelected ? 'bg-blue-50/80 text-blue-700 font-semibold' : 'text-gray-700'
                  }`}
                >
                  <span className="truncate">{fullName}</span>
                  {meta && (
                    <span className="text-[11px] text-gray-400 font-normal truncate max-w-[140px] shrink-0">
                      {meta}
                    </span>
                  )}
                </button>
              );
            })}
            {filteredMembers.length > 150 && (
              <div className="px-4 py-2 text-[11px] text-gray-400 text-center bg-gray-50">
                Menampilkan 150 dari {filteredMembers.length} jemaat — ketik nama untuk mempersempit hasil.
              </div>
            )}
          </>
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
        className="w-full bg-white border border-gray-300 hover:border-gray-400 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none flex justify-between items-center text-left transition-all cursor-pointer"
      >
        <span className={`truncate pr-2 ${selectedMember ? 'text-gray-900' : 'text-gray-400'}`}>
          {selectedMember
            ? `${selectedMember.firstName || ''} ${selectedMember.lastName || ''}`.trim()
            : placeholder}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          {allowClear && value && (
            <span
              role="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange('');
              }}
              className="text-gray-400 hover:text-gray-600 p-0.5 rounded"
              title="Hapus pilihan"
            >
              <X className="w-3.5 h-3.5" />
            </span>
          )}
          <ChevronDown className="w-4 h-4 text-gray-400" />
        </div>
      </button>

      {/* Hidden input to support native HTML form required validation */}
      <input
        type="text"
        value={value}
        onChange={() => {}}
        required={required}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
      />

      {dropdownMenu && createPortal(dropdownMenu, document.body)}
    </div>
  );
}

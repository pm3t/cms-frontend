import React, { useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  type: ToastType;
  message: string;
  duration: number;
}

type Listener = (toast: ToastItem) => void;
const listeners = new Set<Listener>();

function emit(type: ToastType, message: string, duration = 4200) {
  const item: ToastItem = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    type,
    message: String(message ?? ''),
    duration,
  };
  listeners.forEach((fn) => fn(item));
}

export const toast = {
  success: (message: string, duration = 4000) => emit('success', message, duration),
  error: (message: string, duration = 5500) => emit('error', message, duration),
  warning: (message: string, duration = 4800) => emit('warning', message, duration),
  info: (message: string, duration = 4000) => emit('info', message, duration),
};

function inferToastType(message: string): ToastType {
  const lower = message.toLowerCase();
  if (
    /gagal|error|failed|tidak dapat|tidak ditemukan|invalid|wajib|ditolak|denied|forbidden/.test(
      lower
    )
  ) {
    return 'error';
  }
  if (/berhasil|sukses|success|saved|updated|created|disimpan|dihapus|diperbarui|terkirim/.test(lower)) {
    return 'success';
  }
  if (/peringatan|warning|perhatian|harap|pastikan/.test(lower)) {
    return 'warning';
  }
  return 'info';
}

const STYLE_MAP: Record<
  ToastType,
  { container: string; icon: React.ReactNode; bar: string }
> = {
  success: {
    container: 'bg-white border-emerald-200 text-gray-900',
    icon: <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />,
    bar: 'bg-emerald-500',
  },
  error: {
    container: 'bg-white border-red-200 text-gray-900',
    icon: <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />,
    bar: 'bg-red-500',
  },
  warning: {
    container: 'bg-white border-amber-200 text-gray-900',
    icon: <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />,
    bar: 'bg-amber-500',
  },
  info: {
    container: 'bg-white border-blue-200 text-gray-900',
    icon: <Info className="w-5 h-5 text-blue-600 shrink-0" />,
    bar: 'bg-blue-500',
  },
};

export function ToastProvider({ children }: { children?: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    const handleToast = (item: ToastItem) => {
      setToasts((prev) => [...prev.slice(-4), item]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== item.id));
      }, item.duration);
    };

    listeners.add(handleToast);

    // Upgrade legacy window.alert calls across the app into non-blocking Toast notifications
    const originalAlert = window.alert;
    window.alert = (msg?: any) => {
      const text = msg === undefined || msg === null ? '' : String(msg);
      if (!text.trim()) return;
      emit(inferToastType(text), text);
    };

    return () => {
      listeners.delete(handleToast);
      window.alert = originalAlert;
    };
  }, []);

  const dismiss = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  return (
    <>
      {children}
      <div
        aria-live="polite"
        className="fixed top-4 right-4 z-[9999] flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2rem)] pointer-events-none print:hidden"
      >
        {toasts.map((t) => {
          const style = STYLE_MAP[t.type];
          return (
            <div
              key={t.id}
              className={`pointer-events-auto relative overflow-hidden rounded-xl border shadow-lg px-4 py-3 flex items-start gap-3 transition-all animate-in fade-in slide-in-from-top-2 ${style.container}`}
            >
              <div className={`absolute left-0 top-0 bottom-0 w-1 ${style.bar}`} />
              <div className="mt-0.5">{style.icon}</div>
              <p className="text-sm font-medium leading-snug flex-1 whitespace-pre-line break-words">
                {t.message}
              </p>
              <button
                onClick={() => dismiss(t.id)}
                className="text-gray-400 hover:text-gray-600 transition-colors p-0.5 rounded-md"
                aria-label="Tutup notifikasi"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}

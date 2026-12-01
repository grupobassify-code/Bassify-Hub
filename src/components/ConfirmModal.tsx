import React, { useState } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const ConfirmModal: React.FC = () => {
  const { confirmDialog, closeConfirm } = useApp();
  const [isProcessing, setIsProcessing] = useState(false);

  if (!confirmDialog) return null;

  const handleConfirm = async () => {
    if (isProcessing) return;
    setIsProcessing(true);
    try {
      await confirmDialog.onConfirm();
    } finally {
      setIsProcessing(false);
      closeConfirm();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      onClick={() => !isProcessing && closeConfirm()}
    >
      <div
        className="relative w-full max-w-md bg-[#091326] border border-[#1d3461] rounded-2xl shadow-2xl p-5 sm:p-6 text-slate-200"
        onClick={e => e.stopPropagation()}
      >
        <button
          type="button"
          disabled={isProcessing}
          onClick={closeConfirm}
          className="absolute top-3.5 right-3.5 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/70 transition-colors cursor-pointer disabled:opacity-40"
          aria-label="Cerrar"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-start gap-3.5">
          <div
            className={`p-2.5 rounded-xl shrink-0 border ${
              confirmDialog.destructive !== false
                ? 'bg-rose-950/60 text-rose-400 border-rose-500/30'
                : 'bg-blue-950/60 text-blue-400 border-blue-500/30'
            }`}
          >
            <AlertTriangle className="w-5 h-5" />
          </div>

          <div className="min-w-0 flex-1 pr-4">
            <h3 className="text-sm sm:text-base font-bold text-white leading-snug">
              {confirmDialog.title}
            </h3>
            <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
              {confirmDialog.message}
            </p>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-[#16274a] flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={isProcessing}
            onClick={closeConfirm}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:text-white bg-slate-800/70 hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
          >
            {confirmDialog.cancelLabel || 'Cancelar'}
          </button>

          <button
            type="button"
            disabled={isProcessing}
            onClick={handleConfirm}
            className={`px-4 py-2 rounded-xl text-xs font-bold text-white transition-all shadow-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
              confirmDialog.destructive !== false
                ? 'bg-rose-600 hover:bg-rose-500 shadow-rose-950/40'
                : 'bg-blue-600 hover:bg-blue-500 shadow-blue-950/40'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{isProcessing ? 'Eliminando...' : confirmDialog.confirmLabel || 'Eliminar'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

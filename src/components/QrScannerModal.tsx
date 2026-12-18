import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, QrCode, X } from 'lucide-react';
import type { Ticket } from '../types/parking';

interface QrScannerModalProps {
  activeTickets: Ticket[];
  onScanSuccess: (decodedText: string) => void;
  onClose: () => void;
}

export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  activeTickets,
  onScanSuccess,
  onClose,
}) => {
  const [cameraError, setCameraError] = useState<string>('');
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const regionId = 'parkity-qr-reader';

  useEffect(() => {
    let mounted = true;
    const html5QrCode = new Html5Qrcode(regionId);
    scannerRef.current = html5QrCode;

    html5QrCode
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          if (!mounted) return;
          html5QrCode
            .stop()
            .catch(() => {})
            .finally(() => onScanSuccess(decodedText));
        },
        () => {
          // ignore frame decode errors
        }
      )
      .catch(() => {
        if (mounted) {
          setCameraError(
            'No se pudo acceder a la cámara en este dispositivo. Puedes simular un escaneo QR abajo o buscar por placa.'
          );
        }
      });

    return () => {
      mounted = false;
      if (scannerRef.current?.isScanning) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, [onScanSuccess]);

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-3xl p-4 shadow-2xl">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-emerald-400" />
            <h3 className="font-black text-white text-base">Escanear QR del Tiquete</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-slate-800 flex items-center justify-center text-slate-300"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="relative rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 min-h-[240px] flex items-center justify-center">
          <div id={regionId} className="w-full" />
          {cameraError && (
            <div className="p-4 text-center">
              <Camera className="w-10 h-10 text-slate-600 mx-auto mb-2" />
              <p className="text-xs text-amber-300">{cameraError}</p>
            </div>
          )}
        </div>

        {/* Simulador rápido para pruebas sin cámara */}
        {activeTickets.length > 0 && (
          <div className="mt-4 pt-3 border-t border-slate-800">
            <p className="text-[11px] font-bold text-slate-400 mb-2">
              Simular lectura QR (motos activas en sede):
            </p>
            <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
              {activeTickets.slice(0, 6).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() =>
                    onScanSuccess(JSON.stringify({ id: t.id, placa: t.placa, c: t.consecutivo }))
                  }
                  className={`px-2.5 py-1.5 rounded-xl border text-xs font-mono font-bold flex items-center gap-1.5 ${
                    t.cantidad_cascos > 0
                      ? 'bg-amber-500/10 border-amber-500/40 text-amber-200 hover:bg-amber-500/20'
                      : 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200 hover:bg-emerald-500/20'
                  }`}
                >
                  <span>{t.placa}</span>
                  <span className="text-[10px] opacity-80 font-sans">
                    {t.cantidad_cascos > 0
                      ? `· ${t.cantidad_cascos} casco${t.cantidad_cascos > 1 ? 's' : ''}`
                      : '· Sin cascos'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Bluetooth, Printer, Smartphone, X, CheckCircle2, AlertTriangle } from 'lucide-react';
import type {
  Piso,
  PrinterWidth,
  Sede,
  Ticket,
  Usuario,
  VehicleTariffConfig,
} from '../types/parking';
import { formatDateTime } from '../utils/formatters';
import { formatTariffSummary } from '../utils/pricing';
import { printViaRawBT, printViaWebBluetooth } from '../utils/posPrinter';

interface ThermalTicketModalProps {
  ticket: Ticket;
  sede: Sede;
  piso: Piso;
  operador: Usuario;
  tariff?: VehicleTariffConfig;
  onClose: () => void;
}

export const ThermalTicketModal: React.FC<ThermalTicketModalProps> = ({
  ticket,
  sede,
  piso,
  operador,
  tariff,
  onClose,
}) => {
  const [width, setWidth] = useState<PrinterWidth>('58mm');
  const [qrUrl, setQrUrl] = useState<string>('');
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [printingBt, setPrintingBt] = useState(false);

  useEffect(() => {
    const payload = JSON.stringify({ id: ticket.id, placa: ticket.placa, c: ticket.consecutivo });
    QRCode.toDataURL(payload, { width: 180, margin: 1 })
      .then(setQrUrl)
      .catch(() => setQrUrl(''));
  }, [ticket]);

  const handleBluetooth = async () => {
    setPrintingBt(true);
    setStatusMsg(null);
    const res = await printViaWebBluetooth({ ticket, sede, piso, operador, width, tariff });
    setPrintingBt(false);
    setStatusMsg({ type: res.ok ? 'ok' : 'err', text: res.message });
  };

  const handleRawBT = () => {
    setStatusMsg({
      type: 'ok',
      text: 'Enviando comandos ESC/POS a RawBT (Android)...',
    });
    printViaRawBT({ ticket, sede, piso, operador, width, tariff });
  };

  const handleBrowserPrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-3 overflow-y-auto">
      <div className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-3xl p-4 shadow-2xl my-auto">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-base font-black text-white">Tiquete Térmico POS</h3>
            <p className="text-xs text-slate-400">Listo para impresora Bluetooth {width}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center text-slate-300"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Width Selector */}
        <div className="grid grid-cols-2 gap-2 mb-3">
          {(['58mm', '80mm'] as PrinterWidth[]).map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => setWidth(w)}
              className={`py-2 rounded-xl text-xs font-bold border transition ${
                width === w
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                  : 'bg-slate-950 border-slate-800 text-slate-400'
              }`}
            >
              Formato {w}
            </button>
          ))}
        </div>

        {/* Thermal Preview */}
        <div className="flex justify-center mb-4">
          <div
            id="thermal-ticket-print"
            className={`bg-white text-slate-950 rounded-xl p-4 font-mono text-xs shadow-inner border border-slate-300 ${
              width === '58mm' ? 'w-[240px]' : 'w-[300px]'
            }`}
          >
            <div className="text-center border-b border-dashed border-slate-400 pb-2">
              <div className="font-black text-base tracking-tight">PARKITY</div>
              <div className="font-bold">{sede.nombre}</div>
              <div className="text-[10px]">{sede.direccion}</div>
              <div className="text-[10px]">Tel: {sede.telefono}</div>
            </div>

            <div className="text-center py-2 border-b border-dashed border-slate-400">
              <div className="text-[10px] uppercase">
                {tariff ? `${tariff.nombre} · ` : ''}
                {tariff?.requiere_placa === false ? 'Código / Placa' : 'Placa'}
              </div>
              <div className="text-3xl font-black tracking-widest">{ticket.placa}</div>
              <div className="text-[11px] font-bold mt-0.5">
                {ticket.es_mensualidad
                  ? '*** MENSUALIDAD ACTIVA ***'
                  : tariff
                  ? formatTariffSummary(tariff)
                  : 'TARIFA PLANA DÍA: $3.800'}
              </div>
            </div>

            <div className="py-2 space-y-1 text-[11px] border-b border-dashed border-slate-400">
              <div className="flex justify-between">
                <span>Consecutivo:</span>
                <span className="font-bold">{ticket.consecutivo}</span>
              </div>
              <div className="flex justify-between">
                <span>Entrada:</span>
                <span className="font-bold">{formatDateTime(ticket.fecha_entrada)}</span>
              </div>
              <div className="flex justify-between">
                <span>Ubicación:</span>
                <span className="font-bold">{piso.nombre}</span>
              </div>
              {(tariff?.acepta_cascos || ticket.cantidad_cascos > 0) && (
                <div className="flex justify-between">
                  <span>Cascos:</span>
                  <span className="font-bold">
                    {ticket.cantidad_cascos} {ticket.foto_cascos_url ? '(Foto OK)' : ''}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Operador:</span>
                <span className="font-bold">{operador.nombre}</span>
              </div>
            </div>

            <div className="pt-2.5 text-center">
              <div className="text-[10px] font-bold mb-1">ESCANEA PARA SALIDA RÁPIDA</div>
              {qrUrl && (
                <img
                  src={qrUrl}
                  alt={`QR ${ticket.id}`}
                  className="w-32 h-32 mx-auto"
                />
              )}
              <div className="text-[10px] mt-1 font-bold">ID: {ticket.id}</div>
              <div className="text-[9px] text-slate-600 mt-1">
                Conserve este tiquete para retirar su vehículo.
              </div>
            </div>
          </div>
        </div>

        {statusMsg && (
          <div
            className={`mb-3 rounded-xl px-3 py-2 text-xs font-semibold flex items-center gap-2 ${
              statusMsg.type === 'ok'
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
            }`}
          >
            {statusMsg.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{statusMsg.text}</span>
          </div>
        )}

        {/* Print Actions */}
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={printingBt}
              onClick={handleBluetooth}
              className="py-3.5 px-3 rounded-2xl bg-sky-500 hover:bg-sky-400 active:scale-95 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 disabled:opacity-60"
            >
              <Bluetooth className="w-4 h-4" />
              {printingBt ? 'Conectando...' : 'Web Bluetooth'}
            </button>
            <button
              type="button"
              onClick={handleRawBT}
              className="py-3.5 px-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5"
            >
              <Smartphone className="w-4 h-4" />
              Imprimir RawBT
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleBrowserPrint}
              className="py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center justify-center gap-1.5"
            >
              <Printer className="w-4 h-4" />
              Imprimir Navegador
            </button>
            <button
              type="button"
              onClick={onClose}
              className="py-3 rounded-2xl bg-slate-950 border border-slate-700 text-slate-300 font-bold text-xs"
            >
              Listo / Nuevo Ingreso
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

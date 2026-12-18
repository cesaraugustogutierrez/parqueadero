import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Banknote,
  Bike,
  Camera,
  Car,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  EyeOff,
  HardHat,
  LogOut,
  Printer,
  QrCode,
  Receipt,
  RefreshCw,
  Smartphone,
  Sparkles,
  Wallet,
  X,
  Zap,
  ZoomIn,
} from 'lucide-react';
import {
  type Gasto,
  type Mensualidad,
  type PaymentMethod,
  type Piso,
  type Sede,
  type Ticket,
  type Turno,
  type Usuario,
  type VehicleTariffConfig,
  type VehicleTypeId,
} from '../types/parking';
import {
  checkMensualidadStatus,
  compressImageFile,
  formatCOP,
  formatTimeOnly,
} from '../utils/formatters';
import {
  calculateVehicleExitCharge,
  formatTariffSummary,
  getTariffForVehicle,
  normalizeVehicleIdentifier,
} from '../utils/pricing';
import { ThermalTicketModal } from './ThermalTicketModal';
import { QrScannerModal } from './QrScannerModal';

type OperatorTab = 'OPERACION' | 'GASTOS' | 'CIERRE';

interface OperatorDashboardProps {
  operador: Usuario;
  sede: Sede;
  pisos: Piso[];
  turno: Turno;
  tarifasVehiculos: VehicleTariffConfig[];
  tickets: Ticket[];
  mensualidades: Mensualidad[];
  gastos: Gasto[];
  onRegisterEntry: (params: {
    placa: string;
    tipoVehiculo?: VehicleTypeId;
    sedeId: string;
    pisoId: string;
    cantidadCascos: 0 | 1 | 2;
    fotoCascosUrl: string | null;
    turnoId: string;
    usuarioId: string;
  }) => { ok: boolean; error?: string; ticket?: Ticket };
  onRegisterExit: (params: {
    ticketId: string;
    metodoPago: PaymentMethod | 'MENSUALIDAD';
    cascosEntregados: boolean;
    turnoId: string;
    usuarioId: string;
  }) => { ok: boolean; error?: string; ticket?: Ticket };
  onUpdateExitPaymentMethod: (
    ticketId: string,
    newMethod: PaymentMethod
  ) => { ok: boolean; ticket?: Ticket };
  onRenewMensualidad: (params: {
    placa: string;
    tipoVehiculo?: VehicleTypeId;
    nombreCliente: string;
    telefonoCliente: string;
    sedeId: string;
    metodoPago: PaymentMethod;
    turnoId: string | null;
    usuarioId: string;
  }) => Mensualidad;
  onRegisterExpense: (params: {
    turnoId: string;
    sedeId: string;
    usuarioId: string;
    concepto: string;
    valor: number;
    observacion: string;
    fotoReciboUrl: string;
  }) => { ok: boolean; error?: string; gasto?: Gasto };
  onCloseShift: (turnoId: string, observaciones: string) => void;
  onLogout: () => void;
}

export const OperatorDashboard: React.FC<OperatorDashboardProps> = ({
  operador,
  sede,
  pisos,
  turno,
  tarifasVehiculos,
  tickets,
  mensualidades,
  gastos,
  onRegisterEntry,
  onRegisterExit,
  onUpdateExitPaymentMethod,
  onRenewMensualidad,
  onRegisterExpense,
  onCloseShift,
  onLogout,
}) => {
  const [tab, setTab] = useState<OperatorTab>('OPERACION');
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // --- OPERACIÓN UNIFICADA (ENTRADA / SALIDA AUTOMÁTICA) ---
  const activeVehicles = useMemo(
    () => tarifasVehiculos.filter((v) => v.activo),
    [tarifasVehiculos]
  );
  const [selectedVehicleId, setSelectedVehicleId] = useState<VehicleTypeId>(
    () => tarifasVehiculos.find((v) => v.activo)?.id || 'MOTO'
  );
  const effectiveVehicle = useMemo(
    () =>
      activeVehicles.find((v) => v.id === selectedVehicleId) ||
      activeVehicles[0] ||
      getTariffForVehicle(tarifasVehiculos),
    [activeVehicles, selectedVehicleId, tarifasVehiculos]
  );

  const [placa, setPlaca] = useState('');
  const [selectedPisoId, setSelectedPisoId] = useState<string>(pisos[0]?.id || '');
  const [cascos, setCascos] = useState<0 | 1 | 2>(0);
  const [fotoCascos, setFotoCascos] = useState<string | null>(null);
  const [printedTicket, setPrintedTicket] = useState<Ticket | null>(null);
  const helmetInputRef = useRef<HTMLInputElement | null>(null);

  // --- DETECCIÓN DE SALIDA / QR ---
  const [showQrScanner, setShowQrScanner] = useState(false);
  const [selectedExitTicketId, setSelectedExitTicketId] = useState<string | null>(null);
  const [exitViaQr, setExitViaQr] = useState(false);
  const [cascosEntregadosCheck, setCascosEntregadosCheck] = useState(false);
  const [showHelmetPhoto, setShowHelmetPhoto] = useState(false);
  const [zoomHelmetUrl, setZoomHelmetUrl] = useState<string | null>(null);
  const [quickConfirmedExit, setQuickConfirmedExit] = useState<{
    ticket: Ticket;
    duracion: string;
  } | null>(null);

  // --- GASTOS STATE ---
  const [gastoConcepto, setGastoConcepto] = useState('');
  const [gastoValor, setGastoValor] = useState('');
  const [gastoObs, setGastoObs] = useState('');
  const [gastoFoto, setGastoFoto] = useState<string>('');
  const receiptInputRef = useRef<HTMLInputElement | null>(null);

  // --- CIERRE STATE ---
  const [obsCierre, setObsCierre] = useState('');
  const [confirmClose, setConfirmClose] = useState(false);

  const showToast = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3500);
  };

  // Motos activas en esta sede
  const activeSedeTickets = useMemo(
    () => tickets.filter((t) => t.estado === 'ACTIVO' && t.sede_id === sede.id),
    [tickets, sede.id]
  );

  // Ocupación por piso
  const pisoOccupancy = useMemo(() => {
    const map: Record<string, number> = {};
    pisos.forEach((p) => {
      map[p.id] = activeSedeTickets.filter((t) => t.piso_id === p.id).length;
    });
    return map;
  }, [pisos, activeSedeTickets]);

  // Validación automática de mensualidad al escribir placa
  const mensualidadCheck = useMemo(
    () => checkMensualidadStatus(placa, mensualidades),
    [placa, mensualidades]
  );

  // Gastos del turno actual
  const shiftExpenses = useMemo(
    () => gastos.filter((g) => g.turno_id === turno.id),
    [gastos, turno.id]
  );

  const cleanPlaca = normalizeVehicleIdentifier(placa, effectiveVehicle.requiere_placa);
  const minIdLen = effectiveVehicle.requiere_placa ? 5 : 3;

  // Detección automática: si el vehículo ya está adentro (o vino por QR/lista), pasa directo a Salida
  const matchedActiveTicket = useMemo(() => {
    if (selectedExitTicketId) {
      return activeSedeTickets.find((t) => t.id === selectedExitTicketId) || null;
    }
    if (cleanPlaca.length >= minIdLen) {
      return (
        activeSedeTickets.find(
          (t) =>
            normalizeVehicleIdentifier(
              t.placa,
              getTariffForVehicle(tarifasVehiculos, t.tipo_vehiculo).requiere_placa
            ) === cleanPlaca || t.placa.toUpperCase() === cleanPlaca
        ) || null
      );
    }
    return null;
  }, [activeSedeTickets, selectedExitTicketId, cleanPlaca, minIdLen, tarifasVehiculos]);

  const activeInOtherSede = useMemo(() => {
    if (matchedActiveTicket || cleanPlaca.length < minIdLen) return null;
    return (
      tickets.find(
        (t) =>
          t.estado === 'ACTIVO' &&
          t.sede_id !== sede.id &&
          t.placa.toUpperCase() === cleanPlaca
      ) || null
    );
  }, [matchedActiveTicket, tickets, sede.id, cleanPlaca, minIdLen]);

  const matchedVehicleTariff = useMemo(
    () =>
      matchedActiveTicket
        ? getTariffForVehicle(tarifasVehiculos, matchedActiveTicket.tipo_vehiculo)
        : effectiveVehicle,
    [matchedActiveTicket, tarifasVehiculos, effectiveVehicle]
  );

  const exitCharge = useMemo(() => {
    if (!matchedActiveTicket) return null;
    const mCheck = checkMensualidadStatus(matchedActiveTicket.placa, mensualidades);
    const isMensual =
      matchedActiveTicket.es_mensualidad ||
      mCheck.status === 'ACTIVA' ||
      mCheck.status === 'POR_VENCER';
    return {
      ...calculateVehicleExitCharge({
        fechaEntradaIso: matchedActiveTicket.fecha_entrada,
        esMensualidadActiva: isMensual,
        tariff: matchedVehicleTariff,
      }),
      isMensual,
    };
  }, [matchedActiveTicket, mensualidades, matchedVehicleTariff]);

  // Lista inferior de vehículos adentro filtrada automáticamente
  const filteredActiveTickets = useMemo(() => {
    if (!cleanPlaca) return activeSedeTickets;
    return activeSedeTickets.filter(
      (t) =>
        t.placa.toUpperCase().includes(cleanPlaca) ||
        t.id.toUpperCase().includes(cleanPlaca) ||
        t.consecutivo.toUpperCase().includes(cleanPlaca)
    );
  }, [activeSedeTickets, cleanPlaca]);

  // Handlers
  const handleHelmetPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 720, 0.72);
      setFotoCascos(compressed);
    } catch {
      showToast('err', 'No se pudo procesar la foto de cascos.');
    }
    e.target.value = '';
  };

  const handleReceiptPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 800, 0.75);
      setGastoFoto(compressed);
    } catch {
      showToast('err', 'No se pudo procesar la foto del recibo.');
    }
    e.target.value = '';
  };

  const handleQuickRenew = (metodoPago: PaymentMethod) => {
    const clean = normalizeVehicleIdentifier(placa, effectiveVehicle.requiere_placa);
    if (!clean) return;
    onRenewMensualidad({
      placa: clean,
      tipoVehiculo: effectiveVehicle.id,
      nombreCliente: mensualidadCheck.mensualidad?.nombre_cliente || 'Cliente Mensual',
      telefonoCliente: mensualidadCheck.mensualidad?.telefono_cliente || '',
      sedeId: sede.id,
      metodoPago,
      turnoId: turno.id,
      usuarioId: operador.id,
    });
    showToast(
      'ok',
      `Mensualidad (${effectiveVehicle.nombre}) renovada para ${clean} (${formatCOP(
        effectiveVehicle.valor_mensualidad
      )} en ${metodoPago}).`
    );
  };

  const handlePlacaChange = (raw: string) => {
    const next = normalizeVehicleIdentifier(raw, effectiveVehicle.requiere_placa);
    setPlaca(next);
    setSelectedExitTicketId(null);
    setExitViaQr(false);
    setQuickConfirmedExit(null);
    setShowHelmetPhoto(false);
    if (next.length >= minIdLen) {
      const found = activeSedeTickets.find((t) => t.placa.toUpperCase() === next);
      setCascosEntregadosCheck(found ? found.cantidad_cascos === 0 : false);
    } else {
      setCascosEntregadosCheck(false);
    }
  };

  const handleGenerateShortCode = () => {
    const suffix = String(Math.floor(100 + Math.random() * 900));
    const code = `${effectiveVehicle.codigo_corto.slice(0, 4)}-${suffix}`;
    handlePlacaChange(code);
  };

  const handleClearPlaca = () => {
    setPlaca('');
    setSelectedExitTicketId(null);
    setExitViaQr(false);
    setShowHelmetPhoto(false);
    setCascosEntregadosCheck(false);
  };

  const handleCreateEntry = () => {
    const res = onRegisterEntry({
      placa,
      tipoVehiculo: effectiveVehicle.id,
      sedeId: sede.id,
      pisoId: selectedPisoId || pisos[0]?.id,
      cantidadCascos: effectiveVehicle.acepta_cascos ? cascos : 0,
      fotoCascosUrl: effectiveVehicle.acepta_cascos ? fotoCascos : null,
      turnoId: turno.id,
      usuarioId: operador.id,
    });

    if (!res.ok || !res.ticket) {
      showToast('err', res.error || 'Error al registrar ingreso.');
      return;
    }

    setPrintedTicket(res.ticket);
    setPlaca('');
    setCascos(0);
    setFotoCascos(null);
    setQuickConfirmedExit(null);
    showToast('ok', `Entrada ${res.ticket.placa} registrada (${res.ticket.consecutivo}).`);
  };

  const handleQrDecoded = (decoded: string) => {
    setShowQrScanner(false);
    let targetId = decoded.trim();
    let targetPlaca = '';
    try {
      const parsed = JSON.parse(decoded) as { id?: string; placa?: string };
      if (parsed.id) targetId = parsed.id;
      if (parsed.placa) targetPlaca = parsed.placa.toUpperCase();
    } catch {
      // plain string QR
    }

    const match = activeSedeTickets.find(
      (t) =>
        t.id === targetId ||
        t.consecutivo === targetId ||
        (targetPlaca && t.placa.toUpperCase() === targetPlaca) ||
        t.placa.toUpperCase() === targetId.toUpperCase()
    );

    if (!match) {
      showToast('err', `No se encontró vehículo activo para el QR escaneado (${targetId}).`);
      return;
    }

    // Si NO tiene cascos: confirmar salida automáticamente al escanear el QR
    if (match.cantidad_cascos === 0) {
      const tariff = getTariffForVehicle(tarifasVehiculos, match.tipo_vehiculo);
      const mCheck = checkMensualidadStatus(match.placa, mensualidades);
      const isMensual =
        match.es_mensualidad ||
        mCheck.status === 'ACTIVA' ||
        mCheck.status === 'POR_VENCER';
      const charge = calculateVehicleExitCharge({
        fechaEntradaIso: match.fecha_entrada,
        esMensualidadActiva: isMensual,
        tariff,
      });

      const res = onRegisterExit({
        ticketId: match.id,
        metodoPago: isMensual ? 'MENSUALIDAD' : 'EFECTIVO',
        cascosEntregados: true,
        turnoId: turno.id,
        usuarioId: operador.id,
      });

      if (!res.ok || !res.ticket) {
        showToast('err', res.error || 'No se pudo confirmar la salida por QR.');
        return;
      }

      setQuickConfirmedExit({ ticket: res.ticket, duracion: charge.textoDuracion });
      handleClearPlaca();
      showToast('ok', `Salida confirmada · ${res.ticket.placa} (sin cascos).`);
      return;
    }

    // Si SÍ tiene cascos: abrir flujo de salida con alerta y botón para ver foto
    setQuickConfirmedExit(null);
    setPlaca(match.placa);
    setSelectedExitTicketId(match.id);
    setExitViaQr(true);
    setCascosEntregadosCheck(false);
    setShowHelmetPhoto(false);
    showToast(
      'ok',
      `Salida detectada: ${match.placa} tiene ${match.cantidad_cascos} casco${
        match.cantidad_cascos > 1 ? 's' : ''
      }.`
    );
  };

  const handleSelectExitTicket = (t: Ticket) => {
    setQuickConfirmedExit(null);
    setPlaca(t.placa);
    setSelectedExitTicketId(t.id);
    setExitViaQr(false);
    setCascosEntregadosCheck(t.cantidad_cascos === 0);
    setShowHelmetPhoto(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleConfirmExit = (metodoPago: PaymentMethod | 'MENSUALIDAD') => {
    if (!matchedActiveTicket || !exitCharge) return;
    const duracion = exitCharge.textoDuracion;
    const res = onRegisterExit({
      ticketId: matchedActiveTicket.id,
      metodoPago,
      cascosEntregados: cascosEntregadosCheck,
      turnoId: turno.id,
      usuarioId: operador.id,
    });

    if (!res.ok || !res.ticket) {
      showToast('err', res.error || 'No se pudo procesar la salida.');
      return;
    }

    setQuickConfirmedExit({ ticket: res.ticket, duracion });
    showToast(
      'ok',
      `Salida confirmada · ${res.ticket.placa} · ${
        res.ticket.valor_cobrado === 0
          ? 'MENSUALIDAD ($0)'
          : `${formatCOP(res.ticket.valor_cobrado)} (${res.ticket.metodo_pago})`
      }`
    );
    handleClearPlaca();
  };

  const handleSwitchQuickPayment = (newMethod: PaymentMethod) => {
    if (!quickConfirmedExit) return;
    const res = onUpdateExitPaymentMethod(quickConfirmedExit.ticket.id, newMethod);
    if (res.ok && res.ticket) {
      setQuickConfirmedExit({ ...quickConfirmedExit, ticket: res.ticket });
      showToast('ok', `Pago actualizado a ${newMethod} para ${res.ticket.placa}.`);
    }
  };

  const handleSubmitExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const numericVal = Number(gastoValor.replace(/[^0-9]/g, ''));
    const res = onRegisterExpense({
      turnoId: turno.id,
      sedeId: sede.id,
      usuarioId: operador.id,
      concepto: gastoConcepto,
      valor: numericVal,
      observacion: gastoObs,
      fotoReciboUrl: gastoFoto,
    });

    if (!res.ok) {
      showToast('err', res.error || 'Error al registrar gasto.');
      return;
    }

    setGastoConcepto('');
    setGastoValor('');
    setGastoObs('');
    setGastoFoto('');
    showToast('ok', 'Gasto registrado y descontado del efectivo de caja.');
  };

  const handleFinishShift = () => {
    onCloseShift(turno.id, obsCierre);
    onLogout();
  };

  const printedPiso = printedTicket
    ? pisos.find((p) => p.id === printedTicket.piso_id) || pisos[0]
    : pisos[0];
  const printedTariff = printedTicket
    ? getTariffForVehicle(tarifasVehiculos, printedTicket.tipo_vehiculo)
    : effectiveVehicle;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-24">
      {/* Compact Sticky Top Bar */}
      <header className="sticky top-0 z-30 bg-slate-900/95 backdrop-blur border-b border-slate-800 px-4 py-3">
        <div className="max-w-lg mx-auto flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-sm font-black text-white">{sede.nombre}</span>
            </div>
            <div className="text-[11px] text-slate-400">
              {operador.nombre} · Turno <span className="text-emerald-400 font-bold">{turno.tipo_turno}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="text-right bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1">
              <div className="text-[10px] text-slate-400">En parqueadero</div>
              <div className="text-sm font-black text-emerald-400">
                {activeSedeTickets.length}{' '}
                {activeVehicles.length === 1
                  ? activeVehicles[0].nombre.toLowerCase() + 's'
                  : 'vehículos'}
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              title="Salir sin cerrar turno"
              className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-300"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Toast feedback */}
      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-40 w-[92%] max-w-md">
          <div
            className={`rounded-2xl px-4 py-3 text-sm font-bold shadow-2xl border flex items-center gap-2 ${
              toast.type === 'ok'
                ? 'bg-emerald-950/95 border-emerald-400 text-emerald-200'
                : 'bg-rose-950/95 border-rose-400 text-rose-200'
            }`}
          >
            {toast.type === 'ok' ? (
              <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400" />
            ) : (
              <AlertTriangle className="w-5 h-5 shrink-0 text-rose-400" />
            )}
            <span>{toast.text}</span>
          </div>
        </div>
      )}

      {/* Main Content Container */}
      <main className="max-w-lg mx-auto px-4 pt-4">
        {/* ==================== TAB 1: OPERACIÓN AUTOMÁTICA (ENTRADA / SALIDA) ==================== */}
        {tab === 'OPERACION' && (
          <div className="space-y-4">
            {/* Botón Principal de Escaneo QR */}
            <button
              type="button"
              onClick={() => setShowQrScanner(true)}
              className="w-full py-4 rounded-2xl bg-sky-500 hover:bg-sky-400 active:scale-[0.98] text-slate-950 font-black text-base flex items-center justify-center gap-2.5 shadow-lg shadow-sky-500/20 transition"
            >
              <QrCode className="w-6 h-6" />
              ESCANEAR QR DEL TIQUETE
            </button>

            {/* Tarjeta de Salida Confirmada Automáticamente (QR sin cascos o salida recién cerrada) */}
            {quickConfirmedExit && (
              <div className="bg-emerald-950/60 border-2 border-emerald-400 rounded-3xl p-4 space-y-3 shadow-xl">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="w-8 h-8 text-emerald-400 shrink-0" />
                    <div>
                      <div className="text-xs font-black uppercase tracking-wider text-emerald-300">
                        Salida Confirmada
                      </div>
                      <div className="text-2xl font-black tracking-widest text-white font-mono">
                        {quickConfirmedExit.ticket.placa}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setQuickConfirmedExit(null)}
                    className="px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs"
                  >
                    Listo
                  </button>
                </div>

                <div className="bg-slate-950/80 border border-emerald-500/30 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="text-slate-400">
                      {quickConfirmedExit.ticket.cantidad_cascos === 0
                        ? 'Sin cascos · '
                        : `${quickConfirmedExit.ticket.cantidad_cascos} casco(s) entregados · `}
                      Tiempo: <strong className="text-white">{quickConfirmedExit.duracion}</strong>
                    </span>
                    <div className="text-base font-black text-emerald-400 mt-0.5">
                      {quickConfirmedExit.ticket.valor_cobrado === 0
                        ? 'MENSUALIDAD ($0)'
                        : `${formatCOP(quickConfirmedExit.ticket.valor_cobrado)} · ${
                            quickConfirmedExit.ticket.metodo_pago
                          }`}
                    </div>
                  </div>

                  {quickConfirmedExit.ticket.valor_cobrado > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        handleSwitchQuickPayment(
                          quickConfirmedExit.ticket.metodo_pago === 'EFECTIVO'
                            ? 'TRANSFERENCIA'
                            : 'EFECTIVO'
                        )
                      }
                      className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-bold text-xs"
                    >
                      Cambiar a{' '}
                      {quickConfirmedExit.ticket.metodo_pago === 'EFECTIVO'
                        ? 'Transferencia'
                        : 'Efectivo'}
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Selector de Tipo de Vehículo (si hay varios activos, o indicador del único activo) */}
            {!matchedActiveTicket && (
              <div className="bg-slate-900 border border-slate-800 rounded-3xl p-3.5">
                {activeVehicles.length > 1 ? (
                  <>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                      Tipo de Vehículo
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {activeVehicles.map((v) => {
                        const selected = effectiveVehicle.id === v.id;
                        return (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => {
                              setSelectedVehicleId(v.id);
                              if (!v.acepta_cascos) {
                                setCascos(0);
                                setFotoCascos(null);
                              }
                            }}
                            className={`p-2.5 rounded-2xl border-2 text-left transition active:scale-95 ${
                              selected
                                ? 'border-emerald-400 bg-emerald-500/15'
                                : 'border-slate-800 bg-slate-950'
                            }`}
                          >
                            <div className="flex items-center gap-1.5">
                              {v.id === 'CARRO' ? (
                                <Car className="w-4 h-4 text-sky-400 shrink-0" />
                              ) : v.id === 'MOTO_ELECTRICA' || v.id === 'SCOOTER' ? (
                                <Zap className="w-4 h-4 text-amber-400 shrink-0" />
                              ) : (
                                <Bike className="w-4 h-4 text-emerald-400 shrink-0" />
                              )}
                              <span className="text-xs font-black text-white truncate">
                                {v.nombre}
                              </span>
                            </div>
                            <div className="text-[10px] text-emerald-300 font-semibold mt-0.5 truncate">
                              {formatTariffSummary(v)}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-black text-white flex items-center gap-1.5">
                      <Bike className="w-4 h-4 text-emerald-400" />
                      {effectiveVehicle.nombre}
                    </span>
                    <span className="font-bold text-emerald-300">
                      {formatTariffSummary(effectiveVehicle)}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Input Único Inteligente de Placa / Código */}
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-4">
              <div className="flex items-center justify-between mb-2 gap-2">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  {matchedActiveTicket
                    ? `Placa / Código (${matchedVehicleTariff.nombre})`
                    : effectiveVehicle.requiere_placa
                    ? `Placa de ${effectiveVehicle.nombre}`
                    : `Código / ID (${effectiveVehicle.nombre})`}
                </label>
                {matchedActiveTicket ? (
                  <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40">
                    YA ESTÁ ADENTRO → SALIDA
                  </span>
                ) : cleanPlaca.length >= minIdLen ? (
                  <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                    PRIMERA VEZ → ENTRADA
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-500">
                    Detecta Entrada o Salida automático
                  </span>
                )}
              </div>

              <div className="relative">
                <input
                  type="text"
                  value={placa}
                  onChange={(e) => handlePlacaChange(e.target.value)}
                  placeholder={
                    effectiveVehicle.requiere_placa
                      ? effectiveVehicle.id === 'CARRO'
                        ? 'ABC123'
                        : 'ABC12D'
                      : `${effectiveVehicle.codigo_corto}-01`
                  }
                  autoCapitalize="characters"
                  autoComplete="off"
                  className="w-full text-center text-4xl font-black tracking-[0.18em] uppercase py-4 px-10 rounded-2xl bg-amber-300 text-slate-950 placeholder:text-slate-950/30 border-4 border-slate-950 shadow-inner focus:outline-none focus:ring-4 focus:ring-emerald-400/50"
                />
                {placa && (
                  <button
                    type="button"
                    onClick={handleClearPlaca}
                    title="Limpiar"
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-slate-950/20 hover:bg-slate-950/35 text-slate-950 flex items-center justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {!matchedActiveTicket && !effectiveVehicle.requiere_placa && (
                <div className="mt-2.5 flex justify-end">
                  <button
                    type="button"
                    onClick={handleGenerateShortCode}
                    className="px-3 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-sky-300 text-xs font-bold flex items-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Generar código rápido ({effectiveVehicle.codigo_corto})
                  </button>
                </div>
              )}

              {activeInOtherSede && (
                <div className="mt-3 rounded-2xl bg-amber-500/15 border border-amber-400/50 p-3 text-xs text-amber-200">
                  La placa <strong>{activeInOtherSede.placa}</strong> tiene un ticket activo en{' '}
                  <strong>otra sede</strong> ({activeInOtherSede.consecutivo}).
                </div>
              )}

              {/* Validación automática de Mensualidad (solo en modo entrada) */}
              {!matchedActiveTicket &&
                mensualidadCheck.status === 'ACTIVA' &&
                mensualidadCheck.mensualidad && (
                  <div className="mt-3 rounded-2xl bg-emerald-500/15 border border-emerald-400/50 p-3 flex items-center gap-2.5">
                    <BadgeCheck className="w-6 h-6 text-emerald-400 shrink-0" />
                    <div>
                      <div className="text-sm font-black text-emerald-300">
                        Mensualidad activa - Vence en {mensualidadCheck.diasRestantes} días
                      </div>
                      <div className="text-xs text-emerald-200/80">
                        {mensualidadCheck.mensualidad.nombre_cliente} · Salida $0
                      </div>
                    </div>
                  </div>
                )}

              {!matchedActiveTicket &&
                (mensualidadCheck.status === 'POR_VENCER' ||
                  mensualidadCheck.status === 'VENCIDA') &&
                mensualidadCheck.mensualidad && (
                  <div
                    className={`mt-3 rounded-2xl p-3.5 border ${
                      mensualidadCheck.status === 'VENCIDA'
                        ? 'bg-rose-500/15 border-rose-400/60'
                        : 'bg-amber-500/15 border-amber-400/60'
                    }`}
                  >
                    <div className="flex items-start gap-2 mb-2.5">
                      <AlertTriangle
                        className={`w-5 h-5 shrink-0 mt-0.5 ${
                          mensualidadCheck.status === 'VENCIDA'
                            ? 'text-rose-400'
                            : 'text-amber-400'
                        }`}
                      />
                      <div>
                        <div className="text-sm font-black text-white">
                          {mensualidadCheck.status === 'VENCIDA'
                            ? `Mensualidad VENCIDA hace ${Math.abs(
                                mensualidadCheck.diasRestantes
                              )} días`
                            : `Mensualidad próxima a vencer (${mensualidadCheck.diasRestantes} día${
                                mensualidadCheck.diasRestantes === 1 ? '' : 's'
                              })`}
                        </div>
                        <div className="text-xs text-slate-300">
                          {mensualidadCheck.mensualidad.nombre_cliente} · Renovar{' '}
                          {effectiveVehicle.vigencia_mensualidad_dias} días por{' '}
                          <span className="font-bold">
                            {formatCOP(effectiveVehicle.valor_mensualidad)}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleQuickRenew('EFECTIVO')}
                        className="py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Renovar Efectivo
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickRenew('TRANSFERENCIA')}
                        className="py-2.5 px-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Renovar Transf.
                      </button>
                    </div>
                  </div>
                )}

              {!matchedActiveTicket && (
                <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-400">
                  <span>Probar mensualidad:</span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => handlePlacaChange('ABC12D')}
                      className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-mono font-bold"
                    >
                      ABC12D
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePlacaChange('XYZ98F')}
                      className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 font-mono font-bold"
                    >
                      XYZ98F
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePlacaChange('MNO45G')}
                      className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 font-mono font-bold"
                    >
                      MNO45G
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* ==================== FLUJO AUTOMÁTICO A: SALIDA DETECTADA ==================== */}
            {matchedActiveTicket && exitCharge ? (
              <div className="bg-slate-900 border-2 border-amber-400/70 rounded-3xl p-4 space-y-4 shadow-2xl">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="inline-block text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 mb-1">
                      {exitViaQr
                        ? `QR ESCANEADO · ${matchedVehicleTariff.nombre.toUpperCase()}`
                        : `EN PARQUEADERO · ${matchedVehicleTariff.nombre.toUpperCase()}`}
                    </span>
                    <h2 className="text-lg sm:text-xl font-black text-white">
                      ¿Quieres darle salida a{' '}
                      <span className="text-amber-300 font-mono">{matchedActiveTicket.placa}</span>?
                    </h2>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {matchedActiveTicket.consecutivo} ·{' '}
                      {pisos.find((p) => p.id === matchedActiveTicket.piso_id)?.nombre}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleClearPlaca}
                    className="text-xs font-bold text-slate-300 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 shrink-0"
                  >
                    Cancelar
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="bg-slate-950 rounded-2xl p-2.5 border border-slate-800">
                    <div className="text-[10px] text-slate-400">Entrada</div>
                    <div className="text-xs font-bold text-white mt-0.5">
                      {formatTimeOnly(matchedActiveTicket.fecha_entrada)}
                    </div>
                  </div>
                  <div className="bg-slate-950 rounded-2xl p-2.5 border border-slate-800">
                    <div className="text-[10px] text-slate-400">Tiempo</div>
                    <div className="text-xs font-bold text-white mt-0.5">
                      {exitCharge.textoDuracion}
                    </div>
                  </div>
                  <div className="bg-slate-950 rounded-2xl p-2.5 border border-slate-800">
                    <div className="text-[10px] text-slate-400">Días</div>
                    <div className="text-xs font-bold text-emerald-400 mt-0.5">
                      {exitCharge.dias} día{exitCharge.dias > 1 ? 's' : ''}
                    </div>
                  </div>
                </div>

                {/* Recordatorio de Cascos + Ver Foto bajo demanda */}
                {matchedActiveTicket.cantidad_cascos > 0 ? (
                  <div className="rounded-2xl bg-amber-500/15 border-2 border-amber-400/70 p-3.5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 text-amber-200 font-black text-sm">
                        <HardHat className="w-5 h-5 text-amber-400 shrink-0" />
                        <span>
                          Recuerda: tiene {matchedActiveTicket.cantidad_cascos} casco
                          {matchedActiveTicket.cantidad_cascos > 1 ? 's' : ''}
                        </span>
                      </div>
                      {matchedActiveTicket.foto_cascos_url && (
                        <button
                          type="button"
                          onClick={() => setShowHelmetPhoto((v) => !v)}
                          className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs flex items-center gap-1.5 shrink-0"
                        >
                          {showHelmetPhoto ? (
                            <>
                              <EyeOff className="w-3.5 h-3.5" />
                              Ocultar foto
                            </>
                          ) : (
                            <>
                              <Eye className="w-3.5 h-3.5" />
                              ¿Ver foto?
                            </>
                          )}
                        </button>
                      )}
                    </div>

                    {showHelmetPhoto && matchedActiveTicket.foto_cascos_url && (
                      <div className="relative">
                        <img
                          src={matchedActiveTicket.foto_cascos_url}
                          alt="Evidencia cascos"
                          onClick={() => setZoomHelmetUrl(matchedActiveTicket.foto_cascos_url)}
                          className="w-full h-48 object-cover rounded-xl border border-amber-400/50 cursor-pointer"
                        />
                        <button
                          type="button"
                          onClick={() => setZoomHelmetUrl(matchedActiveTicket.foto_cascos_url)}
                          className="absolute bottom-2 right-2 px-2.5 py-1 rounded-lg bg-slate-950/85 text-white text-[11px] font-bold flex items-center gap-1"
                        >
                          <ZoomIn className="w-3.5 h-3.5 text-amber-400" />
                          Ampliar
                        </button>
                      </div>
                    )}

                    {!matchedActiveTicket.foto_cascos_url && (
                      <div className="text-xs text-amber-200/80 bg-slate-950/60 rounded-xl p-2.5">
                        Registrado sin fotografía adjunta.
                      </div>
                    )}

                    <label className="flex items-center gap-3 p-3 rounded-xl bg-slate-950 border border-slate-700 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={cascosEntregadosCheck}
                        onChange={(e) => setCascosEntregadosCheck(e.target.checked)}
                        className="w-6 h-6 accent-emerald-500 rounded"
                      />
                      <span className="text-sm font-black text-white">
                        Cascos entregados al cliente (obligatorio)
                      </span>
                    </label>
                  </div>
                ) : (
                  <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/40 p-3 flex items-center gap-2 text-xs font-bold text-emerald-300">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    Sin cascos registrados · Salida directa
                  </div>
                )}

                {/* Total a Cobrar */}
                <div className="rounded-2xl bg-slate-950 border border-slate-800 p-4 text-center">
                  <div className="text-xs font-bold uppercase text-slate-400">
                    {exitCharge.isMensual
                      ? 'Mensualidad Activa'
                      : `Total a Cobrar · ${matchedVehicleTariff.nombre}`}
                  </div>
                  <div className="text-4xl font-black text-emerald-400 mt-1">
                    {formatCOP(exitCharge.valor)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    {exitCharge.detalleCalculo}
                  </div>
                </div>

                {/* Botones Grandes de Salida */}
                {exitCharge.isMensual ? (
                  <button
                    type="button"
                    disabled={matchedActiveTicket.cantidad_cascos > 0 && !cascosEntregadosCheck}
                    onClick={() => handleConfirmExit('MENSUALIDAD')}
                    className="w-full py-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-700 disabled:text-slate-400 text-slate-950 font-black text-base transition"
                  >
                    CONFIRMAR SALIDA ($0 MENSUALIDAD)
                  </button>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      disabled={matchedActiveTicket.cantidad_cascos > 0 && !cascosEntregadosCheck}
                      onClick={() => handleConfirmExit('EFECTIVO')}
                      className="py-5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 active:scale-95 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-black text-base flex flex-col items-center gap-1 transition"
                    >
                      <Banknote className="w-7 h-7" />
                      EFECTIVO · SALIDA
                    </button>
                    <button
                      type="button"
                      disabled={matchedActiveTicket.cantidad_cascos > 0 && !cascosEntregadosCheck}
                      onClick={() => handleConfirmExit('TRANSFERENCIA')}
                      className="py-5 rounded-2xl bg-sky-500 hover:bg-sky-400 active:scale-95 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-black text-base flex flex-col items-center gap-1 transition"
                    >
                      <Smartphone className="w-7 h-7" />
                      TRANSFERENCIA
                    </button>
                  </div>
                )}
              </div>
            ) : (
              /* ==================== FLUJO AUTOMÁTICO B: NUEVO INGRESO ==================== */
              <>
                {/* Selector Rápido de Piso / Sótano */}
                <div className="bg-slate-900 border border-slate-800 rounded-3xl p-4">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2.5">
                    Ubicación (Piso / Sótano)
                  </label>
                  <div className={`grid gap-3 ${pisos.length <= 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
                    {pisos.map((piso) => {
                      const used = pisoOccupancy[piso.id] || 0;
                      const pct = Math.round((used / piso.capacidad) * 100);
                      const active = selectedPisoId === piso.id;
                      const isSotano = piso.tipo === 'SOTANO';
                      return (
                        <button
                          key={piso.id}
                          type="button"
                          onClick={() => setSelectedPisoId(piso.id)}
                          className={`p-3.5 rounded-2xl border-2 text-left transition active:scale-95 ${
                            active
                              ? 'border-emerald-400 bg-emerald-500/15'
                              : 'border-slate-800 bg-slate-950'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <div className="flex items-center gap-2">
                              <span
                                className={`px-2 py-0.5 rounded-lg font-mono text-xs font-black ${
                                  isSotano
                                    ? 'bg-amber-500/20 text-amber-300'
                                    : 'bg-emerald-500/20 text-emerald-300'
                                }`}
                              >
                                {piso.codigo || `P${piso.numero}`}
                              </span>
                              <span className="text-base sm:text-lg font-black text-white">
                                {piso.nombre}
                              </span>
                            </div>
                            <span
                              className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                                pct >= 90
                                  ? 'bg-rose-500/20 text-rose-300'
                                  : 'bg-slate-800 text-slate-300'
                              }`}
                            >
                              {used}/{piso.capacidad}
                            </span>
                          </div>
                          <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                pct >= 90
                                  ? 'bg-rose-500'
                                  : pct >= 70
                                  ? 'bg-amber-400'
                                  : 'bg-emerald-400'
                              }`}
                              style={{ width: `${Math.min(100, pct)}%` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Módulo de Cascos + Cámara (solo si el vehículo acepta cascos) */}
                {effectiveVehicle.acepta_cascos && (
                  <div className="bg-slate-900 border border-slate-800 rounded-3xl p-4">
                    <div className="flex items-center justify-between mb-2.5">
                      <label className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                        <HardHat className="w-4 h-4 text-amber-400" />
                        Cascos Recibidos
                      </label>
                      {cascos > 0 && (
                        <span className="text-[11px] font-bold text-amber-300">
                          Foto de evidencia habilitada
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2.5">
                      {([0, 1, 2] as const).map((qty) => (
                        <button
                          key={qty}
                          type="button"
                          onClick={() => {
                            setCascos(qty);
                            if (qty === 0) setFotoCascos(null);
                          }}
                          className={`py-4 rounded-2xl border-2 font-black text-xl transition active:scale-95 ${
                            cascos === qty
                              ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                              : 'border-slate-800 bg-slate-950 text-slate-400'
                          }`}
                        >
                          {qty} {qty === 1 ? 'Casco' : 'Cascos'}
                        </button>
                      ))}
                    </div>

                    {cascos > 0 && (
                      <div className="mt-3">
                        <input
                          ref={helmetInputRef}
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={handleHelmetPhotoChange}
                          className="hidden"
                        />
                        {fotoCascos ? (
                          <div className="relative rounded-2xl overflow-hidden border border-emerald-500/50">
                            <img
                              src={fotoCascos}
                              alt="Evidencia de cascos"
                              className="w-full h-40 object-cover"
                            />
                            <button
                              type="button"
                              onClick={() => helmetInputRef.current?.click()}
                              className="absolute bottom-2 right-2 px-3 py-1.5 rounded-xl bg-slate-950/90 text-white text-xs font-bold flex items-center gap-1.5 border border-slate-700"
                            >
                              <Camera className="w-4 h-4 text-amber-400" />
                              Retomar Foto
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => helmetInputRef.current?.click()}
                            className="w-full py-4 rounded-2xl border-2 border-dashed border-amber-400/60 bg-amber-500/10 hover:bg-amber-500/15 text-amber-300 font-black text-sm flex items-center justify-center gap-2 active:scale-98"
                          >
                            <Camera className="w-5 h-5" />
                            TOMAR FOTO DE {cascos} CASCO{cascos > 1 ? 'S' : ''}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Botón Principal: Registrar Entrada e Imprimir */}
                <button
                  type="button"
                  onClick={handleCreateEntry}
                  className="w-full py-5 rounded-3xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] text-slate-950 font-black text-lg shadow-xl shadow-emerald-500/25 flex items-center justify-center gap-2.5 transition"
                >
                  <Printer className="w-6 h-6" />
                  REGISTRAR ENTRADA E IMPRIMIR (58mm)
                </button>

                {/* Lista de Vehículos Activos en la Sede */}
                <div className="space-y-2 pt-2">
                  <div className="flex items-center justify-between px-1">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Vehículos adentro ahora ({filteredActiveTickets.length})
                    </h3>
                    <span className="text-[11px] text-slate-500">Toca uno para dar salida</span>
                  </div>

                  {filteredActiveTickets.length === 0 ? (
                    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 text-center text-xs text-slate-400">
                      {cleanPlaca
                        ? `${cleanPlaca} no está adentro: presiona "REGISTRAR ENTRADA" arriba.`
                        : 'No hay vehículos activos en esta sede.'}
                    </div>
                  ) : (
                    filteredActiveTickets.map((t) => {
                      const p = pisos.find((x) => x.id === t.piso_id);
                      const vTariff = getTariffForVehicle(tarifasVehiculos, t.tipo_vehiculo);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => handleSelectExitTicket(t)}
                          className="w-full p-3.5 rounded-2xl border bg-slate-900 border-slate-800 hover:border-amber-400/60 text-left flex items-center justify-between transition active:scale-[0.99]"
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xl font-black tracking-wider text-white font-mono">
                                {t.placa}
                              </span>
                              <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300">
                                {vTariff.codigo_corto}
                              </span>
                              {t.es_mensualidad && (
                                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">
                                  MENSUAL
                                </span>
                              )}
                              {t.cantidad_cascos > 0 && (
                                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300">
                                  {t.cantidad_cascos} CASCO{t.cantidad_cascos > 1 ? 'S' : ''}
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-400 mt-0.5">
                              {p?.nombre} · Entrada {formatTimeOnly(t.fecha_entrada)} · {t.consecutivo}
                            </div>
                          </div>
                          <span className="text-xs font-black text-amber-300 px-2.5 py-1 rounded-xl bg-amber-500/10 border border-amber-500/30">
                            Salida →
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* ==================== TAB 3: GASTOS (CAJA MENOR) ==================== */}
        {tab === 'GASTOS' && (
          <div className="space-y-4">
            <form
              onSubmit={handleSubmitExpense}
              className="bg-slate-900 border border-slate-800 rounded-3xl p-4 space-y-4"
            >
              <div>
                <h2 className="text-base font-black text-white flex items-center gap-2">
                  <Receipt className="w-5 h-5 text-amber-400" />
                  Registrar Gasto de Caja Menor
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Se descuenta automáticamente del <strong>Efectivo Neto</strong> del turno.
                </p>
              </div>

              {/* Chips rápidos */}
              <div className="flex flex-wrap gap-1.5">
                {['Rollos papel térmico', 'Insumos de aseo', 'Mantenimiento', 'Agua / Café'].map(
                  (preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setGastoConcepto(preset)}
                      className="text-xs px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold"
                    >
                      {preset}
                    </button>
                  )
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-400 mb-1.5">Concepto *</label>
                <input
                  type="text"
                  value={gastoConcepto}
                  onChange={(e) => setGastoConcepto(e.target.value)}
                  placeholder="Ej. Rollos de papel térmico 58mm"
                  className="w-full px-4 py-3.5 rounded-2xl bg-slate-950 border border-slate-700 text-white font-semibold focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-400 mb-1.5">
                  Valor (COP) *
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  value={gastoValor}
                  onChange={(e) => setGastoValor(e.target.value)}
                  placeholder="12000"
                  className="w-full px-4 py-3.5 rounded-2xl bg-slate-950 border border-slate-700 text-white text-xl font-black focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-400 mb-1.5">Observación</label>
                <input
                  type="text"
                  value={gastoObs}
                  onChange={(e) => setGastoObs(e.target.value)}
                  placeholder="Proveedor, número de factura o detalle..."
                  className="w-full px-4 py-3 rounded-2xl bg-slate-950 border border-slate-700 text-white text-sm focus:outline-none focus:border-amber-400"
                />
              </div>

              {/* Foto OBLIGATORIA del recibo */}
              <div>
                <label className="block text-xs font-bold text-amber-300 mb-1.5">
                  Foto del Recibo / Factura (Obligatoria) *
                </label>
                <input
                  ref={receiptInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleReceiptPhotoChange}
                  className="hidden"
                />
                {gastoFoto ? (
                  <div className="relative rounded-2xl overflow-hidden border border-emerald-500/50">
                    <img
                      src={gastoFoto}
                      alt="Foto recibo"
                      className="w-full h-44 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => receiptInputRef.current?.click()}
                      className="absolute bottom-2 right-2 px-3 py-1.5 rounded-xl bg-slate-950/90 text-white text-xs font-bold flex items-center gap-1.5"
                    >
                      <Camera className="w-4 h-4 text-amber-400" />
                      Cambiar Foto
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => receiptInputRef.current?.click()}
                    className="w-full py-5 rounded-2xl border-2 border-dashed border-amber-400/60 bg-amber-500/10 text-amber-300 font-black text-sm flex items-center justify-center gap-2"
                  >
                    <Camera className="w-5 h-5" />
                    TOMAR FOTO DEL RECIBO
                  </button>
                )}
              </div>

              <button
                type="submit"
                className="w-full py-4 rounded-2xl bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-slate-950 font-black text-base transition"
              >
                GUARDAR GASTO DE CAJA
              </button>
            </form>

            {/* Lista de gastos del turno */}
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 px-1">
                Gastos de este Turno ({shiftExpenses.length})
              </h3>
              {shiftExpenses.length === 0 ? (
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 text-center text-xs text-slate-400">
                  Sin gastos registrados en este turno.
                </div>
              ) : (
                shiftExpenses.map((g) => (
                  <div
                    key={g.id}
                    className="bg-slate-900 border border-slate-800 rounded-2xl p-3 flex items-center gap-3"
                  >
                    <img
                      src={g.foto_recibo_url}
                      alt={g.concepto}
                      className="w-12 h-12 rounded-xl object-cover border border-slate-700 shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="font-bold text-sm text-white truncate">{g.concepto}</div>
                      <div className="text-xs text-slate-400 truncate">
                        {g.observacion || 'Sin observación'} · {formatTimeOnly(g.fecha)}
                      </div>
                    </div>
                    <div className="font-black text-rose-400 text-sm shrink-0">
                      -{formatCOP(g.valor)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 4: CIERRE DE TURNO ==================== */}
        {tab === 'CIERRE' && (
          <div className="space-y-4">
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-4">
              <div>
                <h2 className="text-lg font-black text-white flex items-center gap-2">
                  <ClipboardCheck className="w-5 h-5 text-emerald-400" />
                  Resumen de Cierre de Turno
                </h2>
                <p className="text-xs text-slate-400">
                  {sede.nombre} · {operador.nombre} · Turno {turno.tipo_turno}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3.5">
                  <div className="text-xs text-slate-400">Motos Ingresadas</div>
                  <div className="text-2xl font-black text-white mt-0.5">
                    {turno.total_ingresos_motos}
                  </div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3.5">
                  <div className="text-xs text-slate-400">Motos Salidas</div>
                  <div className="text-2xl font-black text-white mt-0.5">
                    {turno.total_salidas_motos}
                  </div>
                </div>
              </div>

              <div className="space-y-2.5 bg-slate-950 border border-slate-800 rounded-2xl p-4 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-400">Total Efectivo (Bruto)</span>
                  <span className="font-bold text-white">{formatCOP(turno.total_efectivo)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Total Transferencias</span>
                  <span className="font-bold text-sky-400">
                    {formatCOP(turno.total_transferencia)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Total Gastos (Caja Menor)</span>
                  <span className="font-bold text-rose-400">-{formatCOP(turno.total_gastos)}</span>
                </div>
                <div className="pt-3 border-t border-slate-800 flex justify-between items-center">
                  <span className="font-black text-emerald-300 text-base">
                    EFECTIVO NETO A ENTREGAR
                  </span>
                  <span className="text-2xl font-black text-emerald-400">
                    {formatCOP(turno.total_efectivo - turno.total_gastos)}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-400 mb-1.5">
                  Observaciones del cierre (opcional)
                </label>
                <textarea
                  rows={2}
                  value={obsCierre}
                  onChange={(e) => setObsCierre(e.target.value)}
                  placeholder="Novedades de caja, motos amanecidas o incidencias..."
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-slate-950 border border-slate-700 text-white text-sm focus:outline-none focus:border-emerald-400"
                />
              </div>

              {!confirmClose ? (
                <button
                  type="button"
                  onClick={() => setConfirmClose(true)}
                  className="w-full py-4 rounded-2xl bg-rose-500 hover:bg-rose-400 text-white font-black text-base transition"
                >
                  CERRAR TURNO Y FINALIZAR CAJA
                </button>
              ) : (
                <div className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/50 space-y-2.5">
                  <p className="text-xs font-bold text-rose-200 text-center">
                    ¿Confirmas el cierre del turno? El arqueo quedará bloqueado para auditoría del dueño.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmClose(false)}
                      className="py-3 rounded-xl bg-slate-800 text-slate-200 font-bold text-xs"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleFinishShift}
                      className="py-3 rounded-xl bg-rose-500 text-white font-black text-xs"
                    >
                      Sí, Cerrar Turno
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Bottom Navigation Bar (One-Hand Android Optimized) */}
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-slate-900/95 backdrop-blur border-t border-slate-800 px-2 py-2">
        <div className="max-w-lg mx-auto grid grid-cols-3 gap-1.5">
          {[
            { id: 'OPERACION' as OperatorTab, label: 'Vehículos', icon: Bike },
            { id: 'GASTOS' as OperatorTab, label: 'Gastos', icon: Wallet },
            { id: 'CIERRE' as OperatorTab, label: 'Cierre', icon: ClipboardCheck },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`py-2.5 rounded-2xl flex flex-col items-center justify-center gap-1 transition active:scale-95 ${
                  active
                    ? 'bg-emerald-500 text-slate-950 font-black shadow'
                    : 'text-slate-400 hover:text-white font-semibold'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px]">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Thermal Ticket POS Modal */}
      {printedTicket && (
        <ThermalTicketModal
          ticket={printedTicket}
          sede={sede}
          piso={printedPiso}
          operador={operador}
          tariff={printedTariff}
          onClose={() => setPrintedTicket(null)}
        />
      )}

      {/* QR Scanner Modal */}
      {showQrScanner && (
        <QrScannerModal
          activeTickets={activeSedeTickets}
          onScanSuccess={handleQrDecoded}
          onClose={() => setShowQrScanner(false)}
        />
      )}

      {/* Lightbox Zoom Foto de Cascos */}
      {zoomHelmetUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setZoomHelmetUrl(null)}
        >
          <div
            className="max-w-md w-full bg-slate-900 border border-slate-700 rounded-3xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-3.5 border-b border-slate-800">
              <span className="font-black text-sm text-white">Evidencia Fotográfica de Cascos</span>
              <button
                type="button"
                onClick={() => setZoomHelmetUrl(null)}
                className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={zoomHelmetUrl}
              alt="Foto cascos ampliada"
              className="w-full max-h-[70vh] object-contain bg-slate-950"
            />
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  Camera,
  CheckCircle2,
  Clock,
  CloudUpload,
  CreditCard,
  Edit3,
  HardHat,
  LogOut,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  TARIFA_DIA_COP,
  TARIFA_MENSUALIDAD_COP,
  type GasConfig,
  type ParkingDatabase,
  type PaymentMethod,
  type ShiftType,
  type Usuario,
} from '../types/parking';
import {
  checkMensualidadStatus,
  DIAS_SEMANA,
  formatCOP,
  formatDateOnly,
  formatDateTime,
  normalizePlaca,
} from '../utils/formatters';

type AdminTab = 'DASHBOARD' | 'AUDITORIA' | 'EMPLEADOS' | 'MENSUALIDADES' | 'FOTOS' | 'CONFIG';

interface AdminDashboardProps {
  admin: Usuario;
  db: ParkingDatabase;
  syncStatus: 'IDLE' | 'SYNCING' | 'OK' | 'ERROR';
  onUpsertEmployee: (emp: {
    id?: string;
    nombre: string;
    pin: string;
    activo: boolean;
  }) => { ok: boolean; error?: string };
  onRenewMensualidad: (params: {
    placa: string;
    nombreCliente: string;
    telefonoCliente: string;
    sedeId: string;
    metodoPago: PaymentMethod;
    turnoId: string | null;
    usuarioId: string;
  }) => void;
  onDeleteMensualidad: (id: string) => void;
  onUpdateGasConfig: (config: Partial<GasConfig>) => void;
  onBulkSyncToGas: () => Promise<{ ok: boolean; message: string }>;
  onResetSeed: () => void;
  onLogout: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  admin,
  db,
  syncStatus,
  onUpsertEmployee,
  onRenewMensualidad,
  onDeleteMensualidad,
  onUpdateGasConfig,
  onBulkSyncToGas,
  onResetSeed,
  onLogout,
}) => {
  const [sedeFilter, setSedeFilter] = useState<'ALL' | string>('ALL');
  const [tab, setTab] = useState<AdminTab>('DASHBOARD');
  const [toast, setToast] = useState<string | null>(null);

  // Auditoría filters
  const [auditDay, setAuditDay] = useState<number | 'ALL'>(5); // Por defecto Viernes para ver el comparativo inmediato
  const [auditShift, setAuditShift] = useState<ShiftType | 'ALL'>('MAÑANA');

  // CRUD Empleados state
  const [empId, setEmpId] = useState<string | undefined>(undefined);
  const [empNombre, setEmpNombre] = useState('');
  const [empPin, setEmpPin] = useState('');
  const [empActivo, setEmpActivo] = useState(true);
  const [empError, setEmpError] = useState('');

  // Mensualidades form state
  const [menPlaca, setMenPlaca] = useState('');
  const [menCliente, setMenCliente] = useState('');
  const [menTel, setMenTel] = useState('');
  const [menSede, setMenSede] = useState('AMBAS');
  const [menPago, setMenPago] = useState<PaymentMethod>('EFECTIVO');

  // Fotos modal & filter
  const [photoType, setPhotoType] = useState<'ALL' | 'CASCOS' | 'GASTOS'>('ALL');
  const [zoomPhoto, setZoomPhoto] = useState<{ url: string; title: string; subtitle: string } | null>(
    null
  );

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  // Filtrado por sede global
  const filteredSedes = useMemo(
    () => (sedeFilter === 'ALL' ? db.sedes : db.sedes.filter((s) => s.id === sedeFilter)),
    [db.sedes, sedeFilter]
  );

  const filteredTickets = useMemo(
    () => (sedeFilter === 'ALL' ? db.tickets : db.tickets.filter((t) => t.sede_id === sedeFilter)),
    [db.tickets, sedeFilter]
  );

  const filteredTurnos = useMemo(
    () => (sedeFilter === 'ALL' ? db.turnos : db.turnos.filter((t) => t.sede_id === sedeFilter)),
    [db.turnos, sedeFilter]
  );

  const filteredGastos = useMemo(
    () => (sedeFilter === 'ALL' ? db.gastos : db.gastos.filter((g) => g.sede_id === sedeFilter)),
    [db.gastos, sedeFilter]
  );

  // KPIs en tiempo real (Hoy)
  const kpis = useMemo(() => {
    const todayStr = new Date().toDateString();
    const todayTickets = filteredTickets.filter(
      (t) => t.estado === 'FINALIZADO' && t.fecha_salida && new Date(t.fecha_salida).toDateString() === todayStr
    );
    const todayPagosMen = db.pagos_mensualidad.filter(
      (p) =>
        (sedeFilter === 'ALL' || p.sede_id === sedeFilter) &&
        new Date(p.fecha).toDateString() === todayStr
    );
    const todayGastos = filteredGastos.filter(
      (g) => new Date(g.fecha).toDateString() === todayStr
    );

    const efectivoTickets = todayTickets
      .filter((t) => t.metodo_pago === 'EFECTIVO')
      .reduce((acc, t) => acc + t.valor_cobrado, 0);
    const transfTickets = todayTickets
      .filter((t) => t.metodo_pago === 'TRANSFERENCIA')
      .reduce((acc, t) => acc + t.valor_cobrado, 0);

    const efectivoMen = todayPagosMen
      .filter((p) => p.metodo_pago === 'EFECTIVO')
      .reduce((acc, p) => acc + p.valor, 0);
    const transfMen = todayPagosMen
      .filter((p) => p.metodo_pago === 'TRANSFERENCIA')
      .reduce((acc, p) => acc + p.valor, 0);

    const totalEfectivo = efectivoTickets + efectivoMen;
    const totalTransferencia = transfTickets + transfMen;
    const totalGastos = todayGastos.reduce((acc, g) => acc + g.valor, 0);
    const totalBruto = totalEfectivo + totalTransferencia;
    const neto = totalBruto - totalGastos;

    // Tiempo promedio de permanencia (tickets finalizados)
    const finished = filteredTickets.filter((t) => t.estado === 'FINALIZADO' && t.fecha_salida);
    const avgMinutes =
      finished.length > 0
        ? Math.round(
            finished.reduce((acc, t) => {
              const ms =
                new Date(t.fecha_salida!).getTime() - new Date(t.fecha_entrada).getTime();
              return acc + Math.max(0, ms / 60000);
            }, 0) / finished.length
          )
        : 0;
    const avgHours = Math.floor(avgMinutes / 60);
    const avgRemMin = avgMinutes % 60;

    return {
      totalEfectivo,
      totalTransferencia,
      totalGastos,
      totalBruto,
      neto,
      motosActivas: filteredTickets.filter((t) => t.estado === 'ACTIVO').length,
      avgText: avgHours > 0 ? `${avgHours}h ${avgRemMin}m` : `${avgRemMin} min`,
    };
  }, [filteredTickets, filteredGastos, db.pagos_mensualidad, sedeFilter]);

  // Datos de Auditoría Anti-Fraude
  const auditRows = useMemo(() => {
    return filteredTurnos
      .filter((t) => (auditDay === 'ALL' ? true : t.dia_semana === auditDay))
      .filter((t) => (auditShift === 'ALL' ? true : t.tipo_turno === auditShift))
      .map((t) => {
        const op = db.usuarios.find((u) => u.id === t.usuario_id);
        const sede = db.sedes.find((s) => s.id === t.sede_id);
        const recaudoTotal = t.total_efectivo + t.total_transferencia;
        const ticketPromedio =
          t.total_salidas_motos > 0 ? Math.round(recaudoTotal / t.total_salidas_motos) : 0;
        const gastoRatio =
          t.total_efectivo > 0 ? Math.round((t.total_gastos / t.total_efectivo) * 100) : 0;

        // Regla anti-fraude: si el recaudo promedio por moto cae < 75% de la tarifa ($2.850) o gastos > 18% del efectivo
        const alertaBajoRecaudo = t.total_salidas_motos >= 10 && ticketPromedio < TARIFA_DIA_COP * 0.75;
        const alertaGastoAlto = t.total_gastos >= 20000 || gastoRatio > 18;
        const nivelRiesgo =
          alertaBajoRecaudo && alertaGastoAlto
            ? 'ALTO'
            : alertaBajoRecaudo || alertaGastoAlto
            ? 'MEDIO'
            : 'NORMAL';

        return {
          turno: t,
          operadorNombre: op?.nombre || 'Desconocido',
          operadorCorto: op?.nombre.split(' ')[0] || 'Op',
          sedeNombre: sede?.nombre || t.sede_id,
          diaNombre: DIAS_SEMANA[t.dia_semana] || '—',
          recaudoTotal,
          ticketPromedio,
          gastoRatio,
          alertaBajoRecaudo,
          alertaGastoAlto,
          nivelRiesgo,
        };
      });
  }, [filteredTurnos, auditDay, auditShift, db.usuarios, db.sedes]);

  const chartData = useMemo(
    () =>
      auditRows.map((r) => ({
        name: `${r.operadorCorto} (${r.diaNombre.slice(0, 3)})`,
        RecaudoMiles: Math.round(r.recaudoTotal / 1000),
        GastosMiles: Math.round(r.turno.total_gastos / 1000),
        Motos: r.turno.total_salidas_motos,
      })),
    [auditRows]
  );

  // Galería de fotos (Cascos + Recibos)
  const photoGallery = useMemo(() => {
    const items: Array<{
      id: string;
      tipo: 'CASCOS' | 'GASTOS';
      url: string;
      titulo: string;
      subtitulo: string;
      fecha: string;
      sedeNombre: string;
    }> = [];

    if (photoType === 'ALL' || photoType === 'CASCOS') {
      filteredTickets
        .filter((t) => Boolean(t.foto_cascos_url))
        .forEach((t) => {
          const op = db.usuarios.find((u) => u.id === t.usuario_entrada_id);
          const s = db.sedes.find((x) => x.id === t.sede_id);
          items.push({
            id: `photo-t-${t.id}`,
            tipo: 'CASCOS',
            url: t.foto_cascos_url!,
            titulo: `${t.placa} · ${t.cantidad_cascos} Casco${t.cantidad_cascos > 1 ? 's' : ''}`,
            subtitulo: `${op?.nombre || 'Operador'} · ${t.consecutivo}`,
            fecha: t.fecha_entrada,
            sedeNombre: s?.nombre || t.sede_id,
          });
        });
    }

    if (photoType === 'ALL' || photoType === 'GASTOS') {
      filteredGastos
        .filter((g) => Boolean(g.foto_recibo_url))
        .forEach((g) => {
          const op = db.usuarios.find((u) => u.id === g.usuario_id);
          const s = db.sedes.find((x) => x.id === g.sede_id);
          items.push({
            id: `photo-g-${g.id}`,
            tipo: 'GASTOS',
            url: g.foto_recibo_url,
            titulo: `${g.concepto} (${formatCOP(g.valor)})`,
            subtitulo: `${op?.nombre || 'Operador'} · ${g.observacion || 'Sin observación'}`,
            fecha: g.fecha,
            sedeNombre: s?.nombre || g.sede_id,
          });
        });
    }

    return items.sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());
  }, [filteredTickets, filteredGastos, db.usuarios, db.sedes, photoType]);

  // Handlers CRUD Empleados
  const handleSaveEmployee = (e: React.FormEvent) => {
    e.preventDefault();
    setEmpError('');
    const res = onUpsertEmployee({
      id: empId,
      nombre: empNombre,
      pin: empPin,
      activo: empActivo,
    });
    if (!res.ok) {
      setEmpError(res.error || 'Error guardando empleado.');
      return;
    }
    notify(empId ? 'Empleado actualizado correctamente.' : 'Nuevo operador creado.');
    setEmpId(undefined);
    setEmpNombre('');
    setEmpPin('');
    setEmpActivo(true);
  };

  const handleEditEmployee = (u: Usuario) => {
    setEmpId(u.id);
    setEmpNombre(u.nombre);
    setEmpPin(u.pin || '');
    setEmpActivo(u.activo);
    setEmpError('');
  };

  const handleSaveMensualidad = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizePlaca(menPlaca);
    if (clean.length < 5) {
      notify('Ingresa una placa válida.');
      return;
    }
    onRenewMensualidad({
      placa: clean,
      nombreCliente: menCliente || 'Cliente Mensual',
      telefonoCliente: menTel,
      sedeId: menSede,
      metodoPago: menPago,
      turnoId: null,
      usuarioId: admin.id,
    });
    setMenPlaca('');
    setMenCliente('');
    setMenTel('');
    notify(`Mensualidad registrada/renovada para ${clean} ($50.000).`);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-12">
      {/* Top Admin Header + Global Sede Filter */}
      <header className="sticky top-0 z-30 bg-slate-900/95 backdrop-blur border-b border-slate-800">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-lg bg-sky-500/20 text-sky-300 text-[11px] font-black">
                ADMIN
              </span>
              <h1 className="text-base sm:text-lg font-black text-white">
                MotoPark Pro · Panel del Dueño
              </h1>
            </div>
            <p className="text-xs text-slate-400">{admin.nombre}</p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Filtro Global Superior */}
            <div className="inline-flex bg-slate-950 p-1 rounded-xl border border-slate-800">
              <button
                type="button"
                onClick={() => setSedeFilter('ALL')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  sedeFilter === 'ALL'
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Consolidado
              </button>
              {db.sedes.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSedeFilter(s.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    sedeFilter === s.id
                      ? 'bg-sky-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {s.nombre.split(' - ')[0]}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onLogout}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1.5"
            >
              <LogOut className="w-4 h-4" />
              Salir
            </button>
          </div>
        </div>

        {/* Navigation Sub-tabs */}
        <div className="max-w-6xl mx-auto px-4 pb-2 flex gap-1.5 overflow-x-auto">
          {[
            { id: 'DASHBOARD' as AdminTab, label: 'KPIs & Ocupación', icon: TrendingUp },
            { id: 'AUDITORIA' as AdminTab, label: 'Auditoría Anti-Fraude', icon: ShieldAlert },
            { id: 'EMPLEADOS' as AdminTab, label: 'Empleados (PIN)', icon: Users },
            { id: 'MENSUALIDADES' as AdminTab, label: 'Mensualidades', icon: CreditCard },
            { id: 'FOTOS' as AdminTab, label: 'Evidencias Foto', icon: Camera },
            { id: 'CONFIG' as AdminTab, label: 'Google Sheets', icon: CloudUpload },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap flex items-center gap-1.5 transition ${
                  active
                    ? 'bg-slate-100 text-slate-950'
                    : 'bg-slate-950/60 text-slate-400 hover:text-white border border-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      {toast && (
        <div className="fixed bottom-4 right-4 z-50 bg-emerald-950 border border-emerald-400 text-emerald-200 px-4 py-3 rounded-2xl text-sm font-bold shadow-2xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          {toast}
        </div>
      )}

      <main className="max-w-6xl mx-auto px-4 pt-5 space-y-6">
        {/* ==================== TAB: DASHBOARD KPIs & OCUPACIÓN ==================== */}
        {tab === 'DASHBOARD' && (
          <>
            {/* KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 col-span-2 lg:col-span-1">
                <div className="text-xs font-bold text-emerald-400">NETO DEL DÍA</div>
                <div className="text-2xl font-black text-white mt-1">{formatCOP(kpis.neto)}</div>
                <div className="text-[11px] text-slate-400 mt-1">
                  Bruto: {formatCOP(kpis.totalBruto)}
                </div>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                <div className="text-xs font-bold text-slate-400">EFECTIVO</div>
                <div className="text-xl font-black text-emerald-300 mt-1">
                  {formatCOP(kpis.totalEfectivo)}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">Caja física</div>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                <div className="text-xs font-bold text-slate-400">TRANSFERENCIAS</div>
                <div className="text-xl font-black text-sky-300 mt-1">
                  {formatCOP(kpis.totalTransferencia)}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">Nequi / Bancolombia</div>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                <div className="text-xs font-bold text-slate-400">GASTOS CAJA</div>
                <div className="text-xl font-black text-rose-400 mt-1">
                  -{formatCOP(kpis.totalGastos)}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">Descontado efectivo</div>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                <div className="text-xs font-bold text-slate-400 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-amber-400" />
                  PERMANENCIA PROM.
                </div>
                <div className="text-xl font-black text-amber-300 mt-1">{kpis.avgText}</div>
                <div className="text-[11px] text-slate-500 mt-1">
                  {kpis.motosActivas} motos activas ahora
                </div>
              </div>
            </div>

            {/* Ocupación en Tiempo Real por Sede y Piso */}
            <section className="bg-slate-900 border border-slate-800 rounded-3xl p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-black text-white flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-emerald-400" />
                  Ocupación en Tiempo Real por Sede y Piso
                </h2>
                <span className="text-xs text-emerald-400 font-bold">● En vivo</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredSedes.map((sede) => {
                  const sedePisos = db.pisos.filter((p) => p.sede_id === sede.id);
                  const totalCap = sedePisos.reduce((a, p) => a + p.capacidad, 0);
                  const totalUsed = db.tickets.filter(
                    (t) => t.estado === 'ACTIVO' && t.sede_id === sede.id
                  ).length;

                  return (
                    <div
                      key={sede.id}
                      className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <h3 className="font-black text-white">{sede.nombre}</h3>
                          <p className="text-xs text-slate-400">{sede.direccion}</p>
                        </div>
                        <div className="text-right">
                          <span className="text-lg font-black text-emerald-400">
                            {totalUsed}/{totalCap}
                          </span>
                          <div className="text-[10px] text-slate-400">Total sede</div>
                        </div>
                      </div>

                      <div className="space-y-2.5">
                        {sedePisos.map((piso) => {
                          const used = db.tickets.filter(
                            (t) => t.estado === 'ACTIVO' && t.piso_id === piso.id
                          ).length;
                          const pct = Math.round((used / piso.capacidad) * 100);
                          return (
                            <div key={piso.id}>
                              <div className="flex justify-between text-xs mb-1">
                                <span className="font-bold text-slate-200">{piso.nombre}</span>
                                <span className="font-mono font-bold text-slate-300">
                                  {used}/{piso.capacidad} ({pct}%)
                                </span>
                              </div>
                              <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden">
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
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Alerta rápida anti-fraude */}
            <div className="bg-rose-500/10 border border-rose-500/40 rounded-3xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <ShieldAlert className="w-8 h-8 text-rose-400 shrink-0" />
                <div>
                  <h3 className="font-black text-rose-200 text-sm">
                    Detección Anti-Fraude Activa
                  </h3>
                  <p className="text-xs text-rose-200/80">
                    Revisa el comparativo por día de semana y turno para detectar caídas anormales en recaudo por moto o exceso de gastos.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTab('AUDITORIA')}
                className="px-4 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-black text-xs"
              >
                Abrir Auditoría Comparativa
              </button>
            </div>
          </>
        )}

        {/* ==================== TAB: AUDITORÍA ANTI-FRAUDE ==================== */}
        {tab === 'AUDITORIA' && (
          <div className="space-y-5">
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <h2 className="text-base font-black text-white flex items-center gap-2">
                    <BarChart3 className="w-5 h-5 text-sky-400" />
                    Comparativo Anti-Fraude: Recaudo vs. Volumen de Motos
                  </h2>
                  <p className="text-xs text-slate-400">
                    Compara empleados en el mismo día de la semana y turno (ej. Viernes Mañana).
                  </p>
                </div>

                {/* Filtros Día y Turno */}
                <div className="flex flex-wrap gap-2">
                  <select
                    value={auditDay}
                    onChange={(e) =>
                      setAuditDay(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
                    }
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-bold text-white"
                  >
                    <option value="ALL">Todos los días</option>
                    {DIAS_SEMANA.map((d, idx) => (
                      <option key={d} value={idx}>
                        {d}
                      </option>
                    ))}
                  </select>

                  <select
                    value={auditShift}
                    onChange={(e) => setAuditShift(e.target.value as ShiftType | 'ALL')}
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-bold text-white"
                  >
                    <option value="ALL">Todos los turnos</option>
                    <option value="MAÑANA">Turno Mañana</option>
                    <option value="TARDE">Turno Tarde</option>
                    <option value="TRASNOCHO">Turno Trasnocho</option>
                  </select>
                </div>
              </div>

              {/* Gráfico Recharts */}
              <div className="h-72 w-full bg-slate-950 rounded-2xl p-3 border border-slate-800">
                {chartData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-sm text-slate-500">
                    No hay turnos registrados para este filtro. Prueba seleccionando "Todos los días".
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} />
                      <YAxis stroke="#94a3b8" fontSize={12} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          borderColor: '#334155',
                          borderRadius: '12px',
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Bar dataKey="RecaudoMiles" name="Recaudo ($ miles)" fill="#10b981" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="Motos" name="Motos Salidas" fill="#38bdf8" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="GastosMiles" name="Gastos ($ miles)" fill="#f43f5e" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Tabla Comparativa con Banderas de Riesgo */}
            <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden">
              <div className="p-4 border-b border-slate-800">
                <h3 className="font-black text-sm text-white">
                  Detalle por Turno y Detección de Anomalías
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 uppercase text-[11px]">
                    <tr>
                      <th className="px-4 py-3">Empleado / Sede</th>
                      <th className="px-4 py-3">Día & Turno</th>
                      <th className="px-4 py-3 text-right">Motos (Ent/Sal)</th>
                      <th className="px-4 py-3 text-right">Recaudo Total</th>
                      <th className="px-4 py-3 text-right">Prom / Moto</th>
                      <th className="px-4 py-3 text-right">Gastos</th>
                      <th className="px-4 py-3 text-right">Efectivo Neto</th>
                      <th className="px-4 py-3 text-center">Auditoría</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {auditRows.map((row) => (
                      <tr
                        key={row.turno.id}
                        className={
                          row.nivelRiesgo === 'ALTO'
                            ? 'bg-rose-500/10'
                            : row.nivelRiesgo === 'MEDIO'
                            ? 'bg-amber-500/5'
                            : ''
                        }
                      >
                        <td className="px-4 py-3">
                          <div className="font-bold text-white">{row.operadorNombre}</div>
                          <div className="text-[11px] text-slate-400">{row.sedeNombre}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-200">{row.diaNombre}</div>
                          <div className="text-[11px] text-slate-400">
                            {row.turno.tipo_turno} · {formatDateOnly(row.turno.fecha_inicio)}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-white">
                          {row.turno.total_ingresos_motos} / {row.turno.total_salidas_motos}
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-emerald-300">
                          {formatCOP(row.recaudoTotal)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold">
                          <span
                            className={
                              row.alertaBajoRecaudo ? 'text-rose-400' : 'text-slate-200'
                            }
                          >
                            {formatCOP(row.ticketPromedio)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-bold">
                          <span
                            className={row.alertaGastoAlto ? 'text-rose-400' : 'text-slate-300'}
                          >
                            {formatCOP(row.turno.total_gastos)} ({row.gastoRatio}%)
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-black text-white">
                          {formatCOP(row.turno.efectivo_neto_entregar)}
                        </td>
                        <td className="px-4 py-3 text-center">
                          {row.nivelRiesgo === 'ALTO' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/20 text-rose-300 font-black text-[10px]">
                              <AlertTriangle className="w-3 h-3" />
                              REVISAR CAJA
                            </span>
                          ) : row.nivelRiesgo === 'MEDIO' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-300 font-black text-[10px]">
                              ATENCIÓN
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 font-bold text-[10px]">
                              NORMAL
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB: CRUD EMPLEADOS (PIN) ==================== */}
        {tab === 'EMPLEADOS' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <form
              onSubmit={handleSaveEmployee}
              className="bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-4 h-fit"
            >
              <h2 className="font-black text-base text-white flex items-center gap-2">
                <Plus className="w-5 h-5 text-emerald-400" />
                {empId ? 'Editar Operador' : 'Nuevo Operador'}
              </h2>

              <div>
                <label className="block text-xs font-bold text-slate-400 mb-1">
                  Nombre Completo
                </label>
                <input
                  type="text"
                  value={empNombre}
                  onChange={(e) => setEmpNombre(e.target.value)}
                  placeholder="Ej. Juan Pérez"
                  className="w-full px-3.5 py-3 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-400 mb-1">
                  PIN Personal (4 dígitos)
                </label>
                <input
                  type="text"
                  maxLength={4}
                  inputMode="numeric"
                  value={empPin}
                  onChange={(e) => setEmpPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="5555"
                  className="w-full px-3.5 py-3 rounded-xl bg-slate-950 border border-slate-700 text-emerald-400 font-mono text-xl font-black tracking-widest"
                />
              </div>

              <label className="flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={empActivo}
                  onChange={(e) => setEmpActivo(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500"
                />
                Usuario activo (puede abrir turno)
              </label>

              {empError && (
                <div className="text-xs font-semibold text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-xl p-2.5">
                  {empError}
                </div>
              )}

              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs"
                >
                  {empId ? 'Actualizar' : 'Crear Operador'}
                </button>
                {empId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEmpId(undefined);
                      setEmpNombre('');
                      setEmpPin('');
                      setEmpActivo(true);
                    }}
                    className="px-3 py-3 rounded-xl bg-slate-800 text-slate-300 font-bold text-xs"
                  >
                    Cancelar
                  </button>
                )}
              </div>
            </form>

            <div className="md:col-span-2 bg-slate-900 border border-slate-800 rounded-3xl p-5">
              <h2 className="font-black text-base text-white mb-4">
                Operadores Registrados ({db.usuarios.filter((u) => u.rol === 'OPERADOR').length})
              </h2>
              <div className="space-y-2.5">
                {db.usuarios
                  .filter((u) => u.rol === 'OPERADOR')
                  .map((op) => (
                    <div
                      key={op.id}
                      className="bg-slate-950 border border-slate-800 rounded-2xl p-3.5 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-white">{op.nombre}</span>
                          <span
                            className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                              op.activo
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {op.activo ? 'ACTIVO' : 'INACTIVO'}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5">
                          PIN:{' '}
                          <span className="font-mono font-bold text-emerald-400">{op.pin}</span> ·
                          Creado {formatDateOnly(op.creado_en)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleEditEmployee(op)}
                        className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white flex items-center gap-1.5"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Editar
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB: MENSUALIDADES ==================== */}
        {tab === 'MENSUALIDADES' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <form
              onSubmit={handleSaveMensualidad}
              className="bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-3.5 h-fit"
            >
              <h2 className="font-black text-base text-white">
                Registrar / Renovar Mensualidad ({formatCOP(TARIFA_MENSUALIDAD_COP)})
              </h2>
              <div>
                <label className="block text-xs font-bold text-slate-400 mb-1">Placa *</label>
                <input
                  type="text"
                  value={menPlaca}
                  onChange={(e) => setMenPlaca(normalizePlaca(e.target.value))}
                  placeholder="ABC12D"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-amber-300 font-mono text-lg font-black uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-400 mb-1">
                  Nombre del Cliente
                </label>
                <input
                  type="text"
                  value={menCliente}
                  onChange={(e) => setMenCliente(e.target.value)}
                  placeholder="Nombre completo"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-400 mb-1">Teléfono</label>
                <input
                  type="tel"
                  value={menTel}
                  onChange={(e) => setMenTel(e.target.value)}
                  placeholder="300 000 0000"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-400 mb-1">Sede</label>
                  <select
                    value={menSede}
                    onChange={(e) => setMenSede(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-bold"
                  >
                    <option value="AMBAS">Ambas sedes</option>
                    {db.sedes.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nombre}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 mb-1">Pago</label>
                  <select
                    value={menPago}
                    onChange={(e) => setMenPago(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-bold"
                  >
                    <option value="EFECTIVO">Efectivo</option>
                    <option value="TRANSFERENCIA">Transferencia</option>
                  </select>
                </div>
              </div>
              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs"
              >
                ACTIVAR / RENOVAR 30 DÍAS
              </button>
            </form>

            <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-3xl p-5">
              <h2 className="font-black text-base text-white mb-4">
                Listado de Mensualidades ({db.mensualidades.length})
              </h2>
              <div className="space-y-2.5">
                {db.mensualidades.map((m) => {
                  const st = checkMensualidadStatus(m.placa, db.mensualidades);
                  return (
                    <div
                      key={m.id}
                      className="bg-slate-950 border border-slate-800 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-black text-lg text-white">{m.placa}</span>
                          <span
                            className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                              st.status === 'ACTIVA'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : st.status === 'POR_VENCER'
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-rose-500/20 text-rose-300'
                            }`}
                          >
                            {st.status === 'ACTIVA'
                              ? `ACTIVA (${st.diasRestantes}d)`
                              : st.status === 'POR_VENCER'
                              ? `VENCE EN ${st.diasRestantes}d`
                              : `VENCIDA (${Math.abs(st.diasRestantes)}d)`}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400">
                          {m.nombre_cliente} · {m.telefono_cliente || 'Sin tel'} · Vence{' '}
                          {formatDateOnly(m.fecha_vencimiento)}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onRenewMensualidad({
                              placa: m.placa,
                              nombreCliente: m.nombre_cliente,
                              telefonoCliente: m.telefono_cliente,
                              sedeId: m.sede_id,
                              metodoPago: 'EFECTIVO',
                              turnoId: null,
                              usuarioId: admin.id,
                            });
                            notify(`Renovada mensualidad ${m.placa} (+30 días).`);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-1"
                        >
                          <RefreshCw className="w-3 h-3" />
                          +30d
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteMensualidad(m.id);
                            notify(`Mensualidad ${m.placa} eliminada.`);
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 text-xs font-bold"
                        >
                          Eliminar
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB: HISTORIAL DE FOTOS ==================== */}
        {tab === 'FOTOS' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-black text-base text-white">
                Historial de Evidencias Fotográficas ({photoGallery.length})
              </h2>
              <div className="inline-flex bg-slate-900 p-1 rounded-xl border border-slate-800">
                {[
                  { id: 'ALL' as const, label: 'Todas' },
                  { id: 'CASCOS' as const, label: 'Cascos' },
                  { id: 'GASTOS' as const, label: 'Recibos Gastos' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setPhotoType(f.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                      photoType === f.id
                        ? 'bg-emerald-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {photoGallery.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    setZoomPhoto({
                      url: item.url,
                      title: item.titulo,
                      subtitle: `${item.sedeNombre} · ${item.subtitulo} · ${formatDateTime(item.fecha)}`,
                    })
                  }
                  className="bg-slate-900 border border-slate-800 hover:border-emerald-400/60 rounded-2xl overflow-hidden text-left transition"
                >
                  <div className="relative h-44 bg-slate-950">
                    <img src={item.url} alt={item.titulo} className="w-full h-full object-cover" />
                    <span
                      className={`absolute top-2 left-2 px-2.5 py-1 rounded-lg text-[10px] font-black flex items-center gap-1 ${
                        item.tipo === 'CASCOS'
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-rose-500 text-white'
                      }`}
                    >
                      {item.tipo === 'CASCOS' ? (
                        <HardHat className="w-3 h-3" />
                      ) : (
                        <Receipt className="w-3 h-3" />
                      )}
                      {item.tipo}
                    </span>
                  </div>
                  <div className="p-3">
                    <div className="font-bold text-sm text-white truncate">{item.titulo}</div>
                    <div className="text-xs text-slate-400 truncate mt-0.5">{item.subtitulo}</div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      {item.sedeNombre} · {formatDateTime(item.fecha)}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ==================== TAB: GOOGLE APPS SCRIPT / CONFIG ==================== */}
        {tab === 'CONFIG' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-black text-base text-white flex items-center gap-2">
                  <CloudUpload className="w-5 h-5 text-emerald-400" />
                  Sincronización Google Sheets (Apps Script)
                </h2>
                <span className="text-xs font-mono text-slate-400">Estado: {syncStatus}</span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-400 mb-1">
                  ID de Google Spreadsheet vinculado
                </label>
                <input
                  type="text"
                  value={db.gasConfig.spreadsheetId}
                  onChange={(e) => onUpdateGasConfig({ spreadsheetId: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-emerald-300 font-mono text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-400 mb-1">
                  URL de Implementación Web App (Apps Script)
                </label>
                <input
                  type="url"
                  value={db.gasConfig.webAppUrl}
                  onChange={(e) => onUpdateGasConfig({ webAppUrl: e.target.value })}
                  placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs"
                />
              </div>

              <label className="flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={db.gasConfig.autoSync}
                  onChange={(e) => onUpdateGasConfig({ autoSync: e.target.checked })}
                  className="w-4 h-4 accent-emerald-500"
                />
                Sincronizar automáticamente cada entrada, salida y gasto en segundo plano
              </label>

              <button
                type="button"
                onClick={async () => {
                  const res = await onBulkSyncToGas();
                  notify(res.message);
                }}
                className="w-full py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs"
              >
                ENVIAR BASE DE DATOS COMPLETA A GOOGLE SHEETS
              </button>

              {db.gasConfig.lastSyncAt && (
                <p className="text-xs text-slate-400">
                  Última sincronización: {formatDateTime(db.gasConfig.lastSyncAt)}
                </p>
              )}
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-4">
              <h2 className="font-black text-base text-white">Datos de Prueba (Seed)</h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                La aplicación funciona 100% offline-first desde el navegador del teléfono. Si deseas reiniciar los datos de prueba (2 sedes, empleados con PIN 1111–4444, motos activas, mensualidades y turnos de auditoría), haz clic abajo:
              </p>
              <button
                type="button"
                onClick={() => {
                  onResetSeed();
                  notify('Datos de prueba (seed) restaurados.');
                }}
                className="px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-bold text-xs flex items-center gap-2"
              >
                <RotateCcw className="w-4 h-4 text-amber-400" />
                Restaurar Datos de Prueba (Seed)
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Lightbox Zoom Foto */}
      {zoomPhoto && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setZoomPhoto(null)}
        >
          <div
            className="max-w-lg w-full bg-slate-900 border border-slate-700 rounded-3xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-3.5 border-b border-slate-800">
              <div>
                <div className="font-black text-sm text-white">{zoomPhoto.title}</div>
                <div className="text-xs text-slate-400">{zoomPhoto.subtitle}</div>
              </div>
              <button
                type="button"
                onClick={() => setZoomPhoto(null)}
                className="w-9 h-9 rounded-full bg-slate-800 flex items-center justify-center text-slate-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <img src={zoomPhoto.url} alt={zoomPhoto.title} className="w-full max-h-[70vh] object-contain bg-slate-950" />
          </div>
        </div>
      )}
    </div>
  );
};

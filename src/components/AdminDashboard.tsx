import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  CalendarDays,
  Camera,
  CheckCircle2,
  Clock,
  CloudUpload,
  CreditCard,
  Droplets,
  Edit3,
  HardHat,
  HeartHandshake,
  LogOut,
  MapPin,
  Phone,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Tag,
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
  type BillingMode,
  type ColaboradorRestricciones,
  type ConfiguracionHorarioSede,
  type GasConfig,
  type ModalidadSede,
  type ParkingDatabase,
  type PaymentMethod,
  type Piso,
  type ProgramacionMensual,
  type Sede,
  type ShiftType,
  type TipoNivel,
  type TipoSangre,
  type Usuario,
  type VehicleTariffConfig,
  type VehicleTypeId,
} from '../types/parking';
import {
  sortNiveles,
  type UpsertEmployeeInput,
  type UpsertSedeInput,
} from '../store/useParkingStore';
import { getTariffForVehicle, normalizeVehicleIdentifier } from '../utils/pricing';
import {
  DEFAULT_ROLES_CATALOG,
  getDefaultRestrictions,
  normalizeRestrictions,
  TIPOS_SANGRE,
} from '../utils/scheduler';
import { ScheduleManager } from './ScheduleManager';
import { SedesManager } from './SedesManager';
import { TariffsManager } from './TariffsManager';
import {
  checkMensualidadStatus,
  DIAS_SEMANA,
  formatCOP,
  formatDateOnly,
  formatDateTime,
} from '../utils/formatters';

type AdminTab =
  | 'DASHBOARD'
  | 'AUDITORIA'
  | 'SEDES'
  | 'TARIFAS'
  | 'EMPLEADOS'
  | 'HORARIOS'
  | 'MENSUALIDADES'
  | 'FOTOS'
  | 'CONFIG';

interface AdminDashboardProps {
  admin: Usuario;
  parqueaderoNombre?: string;
  isMasterSupportMode?: boolean;
  onBackToMaster?: () => void;
  db: ParkingDatabase;
  syncStatus: 'IDLE' | 'SYNCING' | 'OK' | 'ERROR';
  onUpsertEmployee: (emp: UpsertEmployeeInput) => { ok: boolean; error?: string };
  onUpdateEmployeeRestrictions: (
    usuarioId: string,
    restricciones: ColaboradorRestricciones
  ) => void;
  onUpdateScheduleConfig: (config: ConfiguracionHorarioSede) => void;
  onSaveMonthlySchedule: (prog: ProgramacionMensual) => void;
  onSaveAllMonthlySchedules: (progs: ProgramacionMensual[]) => void;
  onUpsertSede: (input: UpsertSedeInput) => { ok: boolean; error?: string; sede?: Sede };
  onAddLevel: (
    sedeId: string,
    tipo: TipoNivel,
    capacidad?: number
  ) => { ok: boolean; error?: string; nivel?: Piso };
  onUpdateLevel: (
    nivelId: string,
    updates: { nombre?: string; capacidad?: number }
  ) => { ok: boolean; error?: string };
  onDeleteLevel: (nivelId: string) => { ok: boolean; error?: string };
  onUpsertVehicleTariff: (tariff: VehicleTariffConfig) => { ok: boolean; error?: string };
  onCreateCustomVehicleTariff: (input: {
    nombre: string;
    acepta_cascos: boolean;
    requiere_placa: boolean;
    modo_cobro: BillingMode;
    valor_base: number;
    valor_mensualidad: number;
  }) => { ok: boolean; error?: string; tariff?: VehicleTariffConfig };
  onRenewMensualidad: (params: {
    placa: string;
    tipoVehiculo?: VehicleTypeId;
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
  onSyncFromGas: () => Promise<{ ok: boolean; message: string }>;
  onLogout: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  admin,
  parqueaderoNombre,
  isMasterSupportMode = false,
  onBackToMaster,
  db,
  syncStatus,
  onUpsertEmployee,
  onUpdateEmployeeRestrictions,
  onUpdateScheduleConfig,
  onSaveMonthlySchedule,
  onSaveAllMonthlySchedules,
  onUpsertSede,
  onAddLevel,
  onUpdateLevel,
  onDeleteLevel,
  onUpsertVehicleTariff,
  onCreateCustomVehicleTariff,
  onRenewMensualidad,
  onDeleteMensualidad,
  onUpdateGasConfig,
  onBulkSyncToGas,
  onSyncFromGas,
  onLogout,
}) => {
  const [sedeFilter, setSedeFilter] = useState<'ALL' | string>('ALL');
  const [tab, setTab] = useState<AdminTab>('DASHBOARD');
  const [toast, setToast] = useState<string | null>(null);

  // Auditoría filters
  const [auditDay, setAuditDay] = useState<number | 'ALL'>(5); // Por defecto Viernes para ver el comparativo inmediato
  const [auditShift, setAuditShift] = useState<ShiftType | 'ALL'>('MAÑANA');

  // CRUD Colaboradores state
  const [empId, setEmpId] = useState<string | undefined>(undefined);
  const [empNombre, setEmpNombre] = useState('');
  const [empUsuario, setEmpUsuario] = useState('');
  const [empPassword, setEmpPassword] = useState('');
  const [empActivo, setEmpActivo] = useState(true);
  const [empCedula, setEmpCedula] = useState('');
  const [empTelefono, setEmpTelefono] = useState('');
  const [empDireccion, setEmpDireccion] = useState('');
  const [empTipoSangre, setEmpTipoSangre] = useState<TipoSangre | ''>('');
  const [empEmergNombre, setEmpEmergNombre] = useState('');
  const [empEmergParentesco, setEmpEmergParentesco] = useState('');
  const [empEmergTel, setEmpEmergTel] = useState('');
  const [empEps, setEmpEps] = useState('');
  const [empFechaIngreso, setEmpFechaIngreso] = useState('');
  const [empCargo, setEmpCargo] = useState('');
  const [empObservaciones, setEmpObservaciones] = useState('');
  const [empRolesHab, setEmpRolesHab] = useState<string[]>([]);
  const [empModalidadSede, setEmpModalidadSede] = useState<ModalidadSede>('SEDE_FIJA');
  const [empSedePrincipal, setEmpSedePrincipal] = useState<string>(db.sedes[0]?.id || 'sede-1');
  const [empSedesRotativas, setEmpSedesRotativas] = useState<string[]>([]);
  const [empRestriccionesBase, setEmpRestriccionesBase] = useState<ColaboradorRestricciones>(
    getDefaultRestrictions(db.sedes[0]?.id || 'sede-1')
  );
  const [empSearch, setEmpSearch] = useState('');
  const [empError, setEmpError] = useState('');

  // Mensualidades form state
  const [menPlaca, setMenPlaca] = useState('');
  const [menTipoVehiculo, setMenTipoVehiculo] = useState<VehicleTypeId>(
    db.tarifas_vehiculos.find((v) => v.activo && v.mensualidad_activa)?.id ||
      db.tarifas_vehiculos[0]?.id ||
      'MOTO'
  );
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

        // Regla anti-fraude: si el recaudo promedio cae < 75% de la tarifa base o gastos > 18% del efectivo
        const refTariff = getTariffForVehicle(db.tarifas_vehiculos, 'MOTO').valor_dia || 3800;
        const alertaBajoRecaudo = t.total_salidas_motos >= 10 && ticketPromedio < refTariff * 0.75;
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
  }, [filteredTurnos, auditDay, auditShift, db.usuarios, db.sedes, db.tarifas_vehiculos]);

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

  // Handlers CRUD Colaboradores
  const resetEmployeeForm = () => {
    const defaultSedeId = db.sedes[0]?.id || '';
    setEmpId(undefined);
    setEmpNombre('');
    setEmpUsuario('');
    setEmpPassword('');
    setEmpActivo(true);
    setEmpCedula('');
    setEmpTelefono('');
    setEmpDireccion('');
    setEmpTipoSangre('');
    setEmpEmergNombre('');
    setEmpEmergParentesco('');
    setEmpEmergTel('');
    setEmpEps('');
    setEmpFechaIngreso('');
    setEmpCargo('');
    setEmpObservaciones('');
    setEmpRolesHab([]);
    setEmpModalidadSede('SEDE_FIJA');
    setEmpSedePrincipal(defaultSedeId);
    setEmpSedesRotativas([]);
    setEmpRestriccionesBase(getDefaultRestrictions(defaultSedeId));
    setEmpError('');
  };

  const handleSaveEmployee = (e: React.FormEvent) => {
    e.preventDefault();
    setEmpError('');
    const sedeDefaultFinal = empSedePrincipal || db.sedes[0]?.id || '';
    const sedePrincipalFinal =
      empModalidadSede === 'SEDE_FIJA' ? sedeDefaultFinal : sedeDefaultFinal;
    const sedesPermitidasFinal =
      empModalidadSede === 'SEDE_FIJA'
        ? sedePrincipalFinal
          ? [sedePrincipalFinal]
          : []
        : empSedesRotativas;

    const res = onUpsertEmployee({
      id: empId,
      nombre: empNombre,
      usuario: empUsuario,
      password: empPassword || undefined,
      sede_default_id: sedeDefaultFinal,
      activo: empActivo,
      cedula: empCedula,
      telefono: empTelefono,
      direccion: empDireccion,
      tipo_sangre: empTipoSangre,
      contacto_emergencia_nombre: empEmergNombre,
      contacto_emergencia_parentesco: empEmergParentesco,
      contacto_emergencia_telefono: empEmergTel,
      eps: empEps,
      fecha_ingreso: empFechaIngreso,
      cargo: empCargo,
      observaciones: empObservaciones,
      restricciones_horario: {
        ...empRestriccionesBase,
        modalidad_sede: empModalidadSede,
        sede_principal_id: sedePrincipalFinal,
        sedes_permitidas: sedesPermitidasFinal,
        roles_habilitados: empRolesHab,
      },
    });
    if (!res.ok) {
      setEmpError(res.error || 'Error guardando colaborador.');
      return;
    }
    notify(empId ? 'Colaborador actualizado correctamente.' : 'Nuevo colaborador creado.');
    resetEmployeeForm();
  };

  const handleEditEmployee = (u: Usuario) => {
    const defaultSedeId = db.sedes[0]?.id || '';
    const rest = normalizeRestrictions(u.restricciones_horario, defaultSedeId);
    setEmpId(u.id);
    setEmpNombre(u.nombre);
    setEmpUsuario(u.usuario || u.usuario_admin || '');
    setEmpPassword('');
    setEmpActivo(u.activo);
    setEmpCedula(u.cedula || '');
    setEmpTelefono(u.telefono || '');
    setEmpDireccion(u.direccion || '');
    setEmpTipoSangre(u.tipo_sangre || '');
    setEmpEmergNombre(u.contacto_emergencia_nombre || '');
    setEmpEmergParentesco(u.contacto_emergencia_parentesco || '');
    setEmpEmergTel(u.contacto_emergencia_telefono || '');
    setEmpEps(u.eps || '');
    setEmpFechaIngreso(u.fecha_ingreso || '');
    setEmpCargo(u.cargo || '');
    setEmpObservaciones(u.observaciones || '');
    setEmpRolesHab(rest.roles_habilitados || []);
    setEmpModalidadSede(rest.modalidad_sede);
    setEmpSedePrincipal(rest.sede_principal_id || rest.sedes_permitidas[0] || defaultSedeId);
    setEmpSedesRotativas(rest.modalidad_sede === 'ROTATIVO' ? rest.sedes_permitidas : []);
    setEmpRestriccionesBase(rest);
    setEmpError('');
  };

  const filteredOperadores = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    return db.usuarios
      .filter((u) => u.rol === 'OPERADOR')
      .filter((u) => {
        if (!q) return true;
        return (
          u.nombre.toLowerCase().includes(q) ||
          (u.cedula || '').toLowerCase().includes(q) ||
          (u.cargo || '').toLowerCase().includes(q)
        );
      });
  }, [db.usuarios, empSearch]);

  const selectedMenTariff = getTariffForVehicle(db.tarifas_vehiculos, menTipoVehiculo);

  const handleSaveMensualidad = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeVehicleIdentifier(menPlaca, selectedMenTariff.requiere_placa);
    const minLen = selectedMenTariff.requiere_placa ? 5 : 3;
    if (clean.length < minLen) {
      notify(
        selectedMenTariff.requiere_placa
          ? 'Ingresa una placa válida.'
          : 'Ingresa un código o identificador válido (mín. 3 caracteres).'
      );
      return;
    }
    onRenewMensualidad({
      placa: clean,
      tipoVehiculo: selectedMenTariff.id,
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
    notify(
      `Mensualidad (${selectedMenTariff.nombre}) registrada/renovada para ${clean} (${formatCOP(
        selectedMenTariff.valor_mensualidad
      )}).`
    );
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-12">
      {isMasterSupportMode && onBackToMaster && (
        <div className="bg-indigo-600 text-white px-4 py-2 text-xs font-bold">
          <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <span>
              MODO SOPORTE MAESTRO · Administrando: <strong>{parqueaderoNombre || 'Parqueadero'}</strong>
            </span>
            <button
              type="button"
              onClick={onBackToMaster}
              className="rounded-lg bg-white px-3 py-1 text-xs font-extrabold text-indigo-700 hover:bg-indigo-50"
            >
              ← Volver al Panel Maestro
            </button>
          </div>
        </div>
      )}
      {/* Top Admin Header + Global Sede Filter */}
      <header className="sticky top-0 z-30 bg-slate-900/95 backdrop-blur border-b border-slate-800">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-lg bg-sky-500/20 text-sky-300 text-[11px] font-black">
                ADMIN
              </span>
              <h1 className="text-base sm:text-lg font-black text-white">
                PARKITY · {parqueaderoNombre || 'Panel del Dueño'}
              </h1>
            </div>
            <p className="text-xs text-slate-400">{admin.nombre}</p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Filtro Global Superior */}
            {db.sedes.length > 1 ? (
              <div className="inline-flex bg-slate-950 p-1 rounded-xl border border-slate-800 overflow-x-auto max-w-full">
                <button
                  type="button"
                  onClick={() => setSedeFilter('ALL')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition ${
                    sedeFilter === 'ALL'
                      ? 'bg-sky-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Consolidado ({db.sedes.length})
                </button>
                {db.sedes.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSedeFilter(s.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition ${
                      sedeFilter === s.id
                        ? 'bg-sky-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {s.nombre.split(' - ')[0]}
                  </button>
                ))}
              </div>
            ) : (
              <span className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-bold text-emerald-300">
                {db.sedes[0]?.nombre || 'Sede 1'}
              </span>
            )}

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
            { id: 'SEDES' as AdminTab, label: 'Sedes y Pisos', icon: Building2 },
            { id: 'TARIFAS' as AdminTab, label: 'Tarifas y Vehículos', icon: Tag },
            { id: 'EMPLEADOS' as AdminTab, label: 'Colaboradores', icon: Users },
            { id: 'HORARIOS' as AdminTab, label: 'Horarios y Turnos', icon: CalendarDays },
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
                  const sedePisos = sortNiveles(db.pisos.filter((p) => p.sede_id === sede.id));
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
                          const isSotano = piso.tipo === 'SOTANO';
                          return (
                            <div key={piso.id}>
                              <div className="flex justify-between text-xs mb-1">
                                <span className="font-bold text-slate-200 flex items-center gap-1.5">
                                  <span
                                    className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-black ${
                                      isSotano
                                        ? 'bg-amber-500/20 text-amber-300'
                                        : 'bg-emerald-500/20 text-emerald-300'
                                    }`}
                                  >
                                    {piso.codigo || `P${piso.numero}`}
                                  </span>
                                  {piso.nombre}
                                </span>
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

        {/* ==================== TAB: CRUD COLABORADORES (FICHA COMPLETA) ==================== */}
        {tab === 'EMPLEADOS' && (
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
            <form
              onSubmit={handleSaveEmployee}
              className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-4 h-fit"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-black text-base text-white flex items-center gap-2">
                  <Plus className="w-5 h-5 text-emerald-400" />
                  {empId ? 'Editar Colaborador' : 'Nuevo Colaborador'}
                </h2>
                {empId && (
                  <button
                    type="button"
                    onClick={resetEmployeeForm}
                    className="text-xs font-bold text-slate-400 hover:text-white"
                  >
                    + Nuevo
                  </button>
                )}
              </div>

              {/* Datos principales */}
              <div className="space-y-3">
                <div className="text-[11px] font-black uppercase tracking-wider text-sky-400">
                  Datos de Identificación y Acceso
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-400 mb-1">
                    Nombre Completo *
                  </label>
                  <input
                    type="text"
                    value={empNombre}
                    onChange={(e) => setEmpNombre(e.target.value)}
                    placeholder="Ej. Juan Pérez"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm font-semibold"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-400 mb-1">
                      Cédula / Documento
                    </label>
                    <input
                      type="text"
                      value={empCedula}
                      onChange={(e) => setEmpCedula(e.target.value)}
                      placeholder="1014235890"
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-400 mb-1">
                      Teléfono Personal
                    </label>
                    <input
                      type="tel"
                      value={empTelefono}
                      onChange={(e) => setEmpTelefono(e.target.value)}
                      placeholder="310 000 0000"
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-semibold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-400 mb-1">
                      Usuario de Acceso *
                    </label>
                    <input
                      type="text"
                      value={empUsuario}
                      onChange={(e) =>
                        setEmpUsuario(e.target.value.toLowerCase().replace(/\s+/g, ''))
                      }
                      placeholder="ej. andres.gomez"
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-emerald-400 font-mono text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-400 mb-1">
                      {empId ? 'Nueva Contraseña (opcional)' : 'Contraseña Inicial *'}
                    </label>
                    <input
                      type="password"
                      value={empPassword}
                      onChange={(e) => setEmpPassword(e.target.value)}
                      placeholder={empId ? 'Dejar vacío para mantener' : 'Mín. 6 caracteres'}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-semibold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-400 mb-1">
                    Cargo Principal
                  </label>
                  <input
                    type="text"
                    value={empCargo}
                    onChange={(e) => setEmpCargo(e.target.value)}
                    placeholder="Cajero / Aparcador"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-semibold"
                  />
                </div>
              </div>

              {/* Datos médicos y emergencia */}
              <div className="space-y-3 pt-3 border-t border-slate-800">
                <div className="text-[11px] font-black uppercase tracking-wider text-rose-400">
                  Salud y Contacto de Emergencia
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-400 mb-1">
                      Tipo de Sangre (RH)
                    </label>
                    <select
                      value={empTipoSangre}
                      onChange={(e) => setEmpTipoSangre(e.target.value as TipoSangre | '')}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-bold"
                    >
                      <option value="">Seleccionar...</option>
                      {TIPOS_SANGRE.map((rh) => (
                        <option key={rh} value={rh}>
                          {rh}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-400 mb-1">EPS</label>
                    <input
                      type="text"
                      value={empEps}
                      onChange={(e) => setEmpEps(e.target.value)}
                      placeholder="Sura / Sanitas / Nueva EPS"
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-400 mb-1">
                    En caso de emergencia llamar a
                  </label>
                  <input
                    type="text"
                    value={empEmergNombre}
                    onChange={(e) => setEmpEmergNombre(e.target.value)}
                    placeholder="Nombre del contacto de emergencia"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-400 mb-1">
                      Parentesco
                    </label>
                    <input
                      type="text"
                      value={empEmergParentesco}
                      onChange={(e) => setEmpEmergParentesco(e.target.value)}
                      placeholder="Madre / Esposa / Hermano"
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-400 mb-1">
                      Tel. Emergencia
                    </label>
                    <input
                      type="tel"
                      value={empEmergTel}
                      onChange={(e) => setEmpEmergTel(e.target.value)}
                      placeholder="300 000 0000"
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Residencia, ingreso y roles */}
              <div className="space-y-3 pt-3 border-t border-slate-800">
                <div className="text-[11px] font-black uppercase tracking-wider text-emerald-400">
                  Residencia, Roles y Observaciones
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label className="block text-xs font-bold text-slate-400 mb-1">
                      Dirección de Residencia
                    </label>
                    <input
                      type="text"
                      value={empDireccion}
                      onChange={(e) => setEmpDireccion(e.target.value)}
                      placeholder="Cra / Calle / Barrio"
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-400 mb-1">
                      Ingreso
                    </label>
                    <input
                      type="date"
                      value={empFechaIngreso}
                      onChange={(e) => setEmpFechaIngreso(e.target.value)}
                      className="w-full px-2 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-[11px]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-400 mb-1.5">
                    Asignación de Sede (Fijo vs Rotativo)
                  </label>
                  <div className="grid grid-cols-2 gap-2 mb-2">
                    <button
                      type="button"
                      onClick={() => setEmpModalidadSede('SEDE_FIJA')}
                      className={`py-2 px-2.5 rounded-xl text-xs font-black border transition ${
                        empModalidadSede === 'SEDE_FIJA'
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                          : 'bg-slate-950 border-slate-800 text-slate-400'
                      }`}
                    >
                      Sede Fija
                    </button>
                    <button
                      type="button"
                      onClick={() => setEmpModalidadSede('ROTATIVO')}
                      className={`py-2 px-2.5 rounded-xl text-xs font-black border transition ${
                        empModalidadSede === 'ROTATIVO'
                          ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                          : 'bg-slate-950 border-slate-800 text-slate-400'
                      }`}
                    >
                      Rotativo (Varias sedes)
                    </button>
                  </div>

                  {empModalidadSede === 'SEDE_FIJA' ? (
                    <select
                      value={empSedePrincipal}
                      onChange={(e) => setEmpSedePrincipal(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-bold"
                    >
                      {db.sedes.map((s) => (
                        <option key={s.id} value={s.id}>
                          Fijo en: {s.nombre}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 space-y-1.5">
                      <div className="text-[11px] text-slate-400">
                        Sedes donde rota (sin marcar = todas las sedes):
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {db.sedes.map((s) => {
                          const checked = empSedesRotativas.includes(s.id);
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() =>
                                setEmpSedesRotativas((prev) =>
                                  prev.includes(s.id)
                                    ? prev.filter((x) => x !== s.id)
                                    : [...prev, s.id]
                                )
                              }
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                                checked
                                  ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                                  : 'bg-slate-900 border-slate-700 text-slate-400'
                              }`}
                            >
                              {s.nombre.split(' - ')[0]}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-400 mb-1.5">
                    Roles operativos habilitados (para cuadrar horarios)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {DEFAULT_ROLES_CATALOG.map((role) => {
                      const active = empRolesHab.includes(role);
                      return (
                        <button
                          key={role}
                          type="button"
                          onClick={() =>
                            setEmpRolesHab((prev) =>
                              prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]
                            )
                          }
                          className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition ${
                            active
                              ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                              : 'bg-slate-950 border-slate-800 text-slate-400'
                          }`}
                        >
                          {role}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-400 mb-1">
                    Observaciones
                  </label>
                  <textarea
                    rows={2}
                    value={empObservaciones}
                    onChange={(e) => setEmpObservaciones(e.target.value)}
                    placeholder="Notas médicas, alergias, disponibilidad..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs"
                  />
                </div>

                <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={empActivo}
                    onChange={(e) => setEmpActivo(e.target.checked)}
                    className="w-4 h-4 accent-emerald-500"
                  />
                  Colaborador activo (puede abrir turno y ser programado)
                </label>
              </div>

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
                  {empId ? 'Guardar Cambios' : 'Crear Colaborador'}
                </button>
                {empId && (
                  <button
                    type="button"
                    onClick={resetEmployeeForm}
                    className="px-3 py-3 rounded-xl bg-slate-800 text-slate-300 font-bold text-xs"
                  >
                    Cancelar
                  </button>
                )}
              </div>
            </form>

            <div className="lg:col-span-3 bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-black text-base text-white">
                  Colaboradores Registrados ({db.usuarios.filter((u) => u.rol === 'OPERADOR').length})
                </h2>
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={empSearch}
                    onChange={(e) => setEmpSearch(e.target.value)}
                    placeholder="Buscar por nombre o cédula..."
                    className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs"
                  />
                </div>
              </div>

              <div className="space-y-3">
                {filteredOperadores.map((op) => {
                  const rest = normalizeRestrictions(op.restricciones_horario, db.sedes[0]?.id);
                  const sedeBadge =
                    rest.modalidad_sede === 'SEDE_FIJA'
                      ? `Fijo · ${
                          db.sedes
                            .find((s) => s.id === (rest.sede_principal_id || rest.sedes_permitidas[0]))
                            ?.nombre.split(' - ')[0] || 'Sede 1'
                        }`
                      : rest.sedes_permitidas.length === 0
                      ? 'Rotativo (Todas)'
                      : `Rotativo (${rest.sedes_permitidas
                          .map((id) => db.sedes.find((s) => s.id === id)?.nombre.split(' - ')[0] || id)
                          .join(', ')})`;
                  return (
                    <div
                      key={op.id}
                      className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-black text-sm text-white">{op.nombre}</span>
                            <span
                              className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                                op.activo
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-slate-800 text-slate-400'
                              }`}
                            >
                              {op.activo ? 'ACTIVO' : 'INACTIVO'}
                            </span>
                            <span
                              className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                                rest.modalidad_sede === 'ROTATIVO'
                                  ? 'bg-amber-500/20 text-amber-300'
                                  : 'bg-indigo-500/20 text-indigo-300'
                              }`}
                            >
                              {sedeBadge}
                            </span>
                            {op.tipo_sangre && (
                              <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 flex items-center gap-1">
                                <Droplets className="w-3 h-3" />
                                RH {op.tipo_sangre}
                              </span>
                            )}
                            {op.cargo && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300">
                                {op.cargo}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-400 mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                            <span>
                              Usuario:{' '}
                              <span className="font-mono font-bold text-emerald-400">
                                @{op.usuario || op.usuario_admin || 'sin-usuario'}
                              </span>
                            </span>
                            {op.cedula && <span>CC: {op.cedula}</span>}
                            {op.eps && <span>EPS: {op.eps}</span>}
                            <span>Ingreso: {op.fecha_ingreso || formatDateOnly(op.creado_en)}</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleEditEmployee(op)}
                          className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white flex items-center gap-1.5"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Editar
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        <div className="bg-slate-900/70 rounded-xl p-2.5 space-y-1">
                          <div className="text-slate-300 flex items-center gap-1.5">
                            <Phone className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            <span>{op.telefono || 'Sin teléfono'}</span>
                          </div>
                          <div className="text-slate-400 flex items-start gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
                            <span>{op.direccion || 'Sin dirección registrada'}</span>
                          </div>
                        </div>

                        <div className="bg-rose-950/20 border border-rose-500/20 rounded-xl p-2.5 space-y-1">
                          <div className="text-[10px] font-black uppercase text-rose-300 flex items-center gap-1">
                            <HeartHandshake className="w-3 h-3" />
                            En caso de emergencia llamar a:
                          </div>
                          <div className="text-xs font-bold text-white">
                            {op.contacto_emergencia_nombre || 'No registrado'}{' '}
                            {op.contacto_emergencia_parentesco
                              ? `(${op.contacto_emergencia_parentesco})`
                              : ''}
                          </div>
                          <div className="text-xs text-rose-200 font-mono">
                            {op.contacto_emergencia_telefono || 'Sin teléfono de emergencia'}
                          </div>
                        </div>
                      </div>

                      {rest && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-400">
                          <span>
                            Turnos: {rest.turnos_permitidos.join(', ') || 'Todos'} ·{' '}
                            {rest.dias_no_disponibles.length > 0
                              ? `No trabaja: ${rest.dias_no_disponibles
                                  .map((d) => DIAS_SEMANA[d]?.slice(0, 3))
                                  .join(', ')}`
                              : 'Disponible toda la semana'}{' '}
                            · Roles: {rest.roles_habilitados.join(', ') || 'Cualquiera'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setTab('HORARIOS')}
                            className="text-sky-400 hover:text-sky-300 font-bold"
                          >
                            Ajustar en Horarios →
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB: SEDES, PISOS Y SÓTANOS ==================== */}
        {tab === 'SEDES' && (
          <SedesManager
            sedes={db.sedes}
            pisos={db.pisos}
            tickets={db.tickets}
            onUpsertSede={onUpsertSede}
            onAddLevel={onAddLevel}
            onUpdateLevel={onUpdateLevel}
            onDeleteLevel={onDeleteLevel}
            onNotify={notify}
          />
        )}

        {/* ==================== TAB: HORARIOS Y PROGRAMACIÓN MENSUAL ==================== */}
        {tab === 'HORARIOS' && (
          <ScheduleManager
            sedes={db.sedes}
            sedeFilter={sedeFilter}
            usuarios={db.usuarios}
            horariosConfig={db.horarios_config}
            programaciones={db.programaciones_mensuales}
            onSaveConfig={onUpdateScheduleConfig}
            onUpdateRestrictions={onUpdateEmployeeRestrictions}
            onSaveSchedule={onSaveMonthlySchedule}
            onSaveAllSchedules={onSaveAllMonthlySchedules}
            onNotify={notify}
          />
        )}

        {/* ==================== TAB: TARIFAS Y TIPOS DE VEHÍCULO ==================== */}
        {tab === 'TARIFAS' && (
          <TariffsManager
            tarifas={db.tarifas_vehiculos}
            onUpsertTariff={onUpsertVehicleTariff}
            onCreateCustomTariff={onCreateCustomVehicleTariff}
            onNotify={notify}
          />
        )}

        {/* ==================== TAB: MENSUALIDADES ==================== */}
        {tab === 'MENSUALIDADES' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <form
              onSubmit={handleSaveMensualidad}
              className="bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-3.5 h-fit"
            >
              <h2 className="font-black text-base text-white">
                Registrar / Renovar Mensualidad ({formatCOP(selectedMenTariff.valor_mensualidad)})
              </h2>
              <div>
                <label className="block text-xs font-bold text-slate-400 mb-1">
                  Tipo de Vehículo
                </label>
                <select
                  value={selectedMenTariff.id}
                  onChange={(e) => setMenTipoVehiculo(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-bold"
                >
                  {db.tarifas_vehiculos
                    .filter((v) => v.mensualidad_activa)
                    .map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.nombre} · {formatCOP(v.valor_mensualidad)} ({v.vigencia_mensualidad_dias}d)
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-400 mb-1">
                  {selectedMenTariff.requiere_placa ? 'Placa *' : 'Placa / Código *'}
                </label>
                <input
                  type="text"
                  value={menPlaca}
                  onChange={(e) =>
                    setMenPlaca(
                      normalizeVehicleIdentifier(e.target.value, selectedMenTariff.requiere_placa)
                    )
                  }
                  placeholder={selectedMenTariff.requiere_placa ? 'ABC12D' : 'BICI01'}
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
                ACTIVAR / RENOVAR {selectedMenTariff.vigencia_mensualidad_dias} DÍAS (
                {formatCOP(selectedMenTariff.valor_mensualidad)})
              </button>
            </form>

            <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-3xl p-5">
              <h2 className="font-black text-base text-white mb-4">
                Listado de Mensualidades ({db.mensualidades.length})
              </h2>
              <div className="space-y-2.5">
                {db.mensualidades.map((m) => {
                  const st = checkMensualidadStatus(m.placa, db.mensualidades);
                  const menTariff = getTariffForVehicle(db.tarifas_vehiculos, m.tipo_vehiculo);
                  return (
                    <div
                      key={m.id}
                      className="bg-slate-950 border border-slate-800 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-black text-lg text-white">{m.placa}</span>
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300">
                            {menTariff.nombre}
                          </span>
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
                              tipoVehiculo: m.tipo_vehiculo,
                              nombreCliente: m.nombre_cliente,
                              telefonoCliente: m.telefono_cliente,
                              sedeId: m.sede_id,
                              metodoPago: 'EFECTIVO',
                              turnoId: null,
                              usuarioId: admin.id,
                            });
                            notify(
                              `Renovada mensualidad ${m.placa} (+${menTariff.vigencia_mensualidad_dias} días).`
                            );
                          }}
                          className="px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-1"
                        >
                          <RefreshCw className="w-3 h-3" />+{menTariff.vigencia_mensualidad_dias}d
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
              <h2 className="font-black text-base text-white">Actualizar desde la Nube</h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                Descarga la última información guardada en Google Sheets para este parqueadero.
              </p>
              <button
                type="button"
                onClick={async () => {
                  const res = await onSyncFromGas();
                  notify(res.message);
                }}
                className="px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-bold text-xs flex items-center gap-2"
              >
                <RotateCcw className="w-4 h-4 text-emerald-400" />
                Descargar Datos Actualizados de la Nube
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

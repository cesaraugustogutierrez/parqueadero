import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  CloudUpload,
  CreditCard,
  DatabaseBackup,
  Download,
  Edit3,
  ExternalLink,
  HardDriveDownload,
  KeyRound,
  LogOut,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import {
  type BackupConfig,
  type BackupLogEntry,
  type ParkingDatabase,
  type Parqueadero,
  type ParqueaderoEstado,
  type PaymentMethod,
  type Usuario,
} from '../types/parking';
import type {
  CreateParqueaderoInput,
  RegisterParqueaderoPaymentInput,
  UpdateParqueaderoInput,
} from '../store/useParkingStore';
import { formatCOP, formatDateOnly, formatDateTime } from '../utils/formatters';
import {
  calculateSaasSummary,
  computeNextDueDate,
  getParqueaderoPaymentStatus,
  resolveParqueaderoId,
  toYmd,
} from '../utils/tenant';

type MasterTab = 'PARQUEADEROS' | 'PAGOS' | 'BACKUPS';
type QuickFilter = 'TODOS' | 'ACTIVOS' | 'POR_VENCER' | 'VENCIDOS' | 'SUSPENDIDOS';

interface MasterDashboardProps {
  master: Usuario;
  db: ParkingDatabase;
  syncStatus: 'IDLE' | 'SYNCING' | 'OK' | 'ERROR';
  onCreateParqueadero: (
    input: CreateParqueaderoInput
  ) => { ok: boolean; error?: string; parqueadero?: Parqueadero };
  onUpdateParqueadero: (input: UpdateParqueaderoInput) => { ok: boolean; error?: string };
  onToggleParqueaderoEstado: (parqueaderoId: string, estado: ParqueaderoEstado) => void;
  onRegisterParqueaderoPayment: (
    input: RegisterParqueaderoPaymentInput
  ) => { ok: boolean; error?: string };
  onEnterParqueadero: (parqueaderoId: string) => void;
  onUpdateMasterCredentials: (
    usuarioAdmin: string,
    passwordAdmin: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onUpdateBackupConfig: (partial: Partial<BackupConfig>) => void;
  onFetchGasBackupStatus: () => Promise<{
    ok: boolean;
    message?: string;
    triggerInstalled?: boolean;
    folderUrl?: string | null;
  }>;
  onSetupGasDailyBackup: (
    horaMadrugada: number,
    retencionDias: number
  ) => Promise<{
    ok: boolean;
    message: string;
    needsAuthorization?: boolean;
    authUrl?: string;
  }>;
  onDisableGasDailyBackup: () => Promise<{ ok: boolean; message: string }>;
  onRunGasBackupNow: () => Promise<{
    ok: boolean;
    message: string;
    entry?: BackupLogEntry;
  }>;
  onExportLocalBackupJson: () => BackupLogEntry;
  onImportLocalBackupJson: (jsonText: string) => { ok: boolean; error?: string };
  onBulkSyncToGas: () => Promise<{ ok: boolean; message: string }>;
  onLogout: () => void;
}

const PLAN_PRESETS = [
  { name: 'Básico (1 Sede)', valor: 70000 },
  { name: 'Pro Multisede', valor: 120000 },
  { name: 'Empresarial 24h', valor: 180000 },
];

const HOURS_MADRUGADA = [
  { value: 0, label: '12:00 AM (Medianoche)' },
  { value: 1, label: '01:00 AM (Madrugada)' },
  { value: 2, label: '02:00 AM (Madrugada - Recomendado)' },
  { value: 3, label: '03:00 AM (Madrugada)' },
  { value: 4, label: '04:00 AM (Madrugada)' },
  { value: 5, label: '05:00 AM (Madrugada)' },
];

export const MasterDashboard: React.FC<MasterDashboardProps> = ({
  master,
  db,
  syncStatus,
  onCreateParqueadero,
  onUpdateParqueadero,
  onToggleParqueaderoEstado,
  onRegisterParqueaderoPayment,
  onEnterParqueadero,
  onUpdateMasterCredentials,
  onFetchGasBackupStatus,
  onSetupGasDailyBackup,
  onDisableGasDailyBackup,
  onRunGasBackupNow,
  onExportLocalBackupJson,
  onImportLocalBackupJson,
  onBulkSyncToGas,
  onLogout,
}) => {
  const [tab, setTab] = useState<MasterTab>('PARQUEADEROS');
  const [nowRef] = useState(() => new Date());
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<QuickFilter>('TODOS');

  // Modales Parqueadero y Pago
  const [pkModalOpen, setPkModalOpen] = useState(false);
  const [editingPkId, setEditingPkId] = useState<string | null>(null);
  const [pkFormError, setPkFormError] = useState<string | null>(null);

  const [pkNombre, setPkNombre] = useState('');
  const [pkCodigo, setPkCodigo] = useState('');
  const [pkCiudad, setPkCiudad] = useState('');
  const [pkNit, setPkNit] = useState('');
  const [pkContacto, setPkContacto] = useState('');
  const [pkTelefono, setPkTelefono] = useState('');
  const [pkEmail, setPkEmail] = useState('');
  const [pkEstado, setPkEstado] = useState<ParqueaderoEstado>('ACTIVO');
  const [pkPlan, setPkPlan] = useState('Pro Multisede');
  const [pkValorMensual, setPkValorMensual] = useState('120000');
  const [pkDiaPago, setPkDiaPago] = useState('5');
  const [pkProximoPago, setPkProximoPago] = useState(() =>
    computeNextDueDate(undefined, 5, new Date())
  );
  const [pkNotas, setPkNotas] = useState('');
  const [pkAdminNombre, setPkAdminNombre] = useState('');
  const [pkAdminUser, setPkAdminUser] = useState('');
  const [pkAdminPass, setPkAdminPass] = useState('');
  const [pkSedeInicial, setPkSedeInicial] = useState('Sede 1 - Principal');
  const [pkCapacidadInicial, setPkCapacidadInicial] = useState('50');

  // Modal Registrar Pago
  const [payModalPk, setPayModalPk] = useState<Parqueadero | null>(null);
  const [payValor, setPayValor] = useState('');
  const [payMetodo, setPayMetodo] = useState<PaymentMethod>('TRANSFERENCIA');
  const [payPeriodo, setPayPeriodo] = useState('');
  const [payRef, setPayRef] = useState('');
  const [payObs, setPayObs] = useState('');
  const [payError, setPayError] = useState<string | null>(null);

  // Filtro Pagos
  const [paymentPkFilter, setPaymentPkFilter] = useState<string>('TODOS');
  const [paymentSearch, setPaymentSearch] = useState('');

  // Backups state
  const [backupHour, setBackupHour] = useState<number>(() => db.backup_config.hora_madrugada);
  const [retentionDays, setRetentionDays] = useState<number>(() => db.backup_config.retencion_dias);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupFeedback, setBackupFeedback] = useState<{
    type: 'ok' | 'error' | 'warn';
    message: string;
    authUrl?: string;
  } | null>(null);
  const restoreFileRef = useRef<HTMLInputElement | null>(null);

  // Credenciales maestro (nunca se prellena contraseña desde el frontend)
  const [masterUserInput, setMasterUserInput] = useState(
    master.usuario || master.usuario_admin || 'admin'
  );
  const [masterPassInput, setMasterPassInput] = useState('');
  const [masterCredMsg, setMasterCredMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const summary = useMemo(
    () => calculateSaasSummary(db.parqueaderos, db.pagos_parqueaderos, nowRef),
    [db.parqueaderos, db.pagos_parqueaderos, nowRef]
  );

  const tenantMetricsByPk = useMemo(() => {
    const map = new Map<
      string,
      { sedes: number; operadores: number; activosDentro: number; adminUser: Usuario | null }
    >();
    db.parqueaderos.forEach((pk) => {
      const sedes = db.sedes.filter((s) => resolveParqueaderoId(s.parqueadero_id) === pk.id).length;
      const operadores = db.usuarios.filter(
        (u) => u.rol === 'OPERADOR' && resolveParqueaderoId(u.parqueadero_id) === pk.id
      ).length;
      const activosDentro = db.tickets.filter(
        (t) => t.estado === 'ACTIVO' && resolveParqueaderoId(t.parqueadero_id) === pk.id
      ).length;
      const adminUser =
        db.usuarios.find(
          (u) => u.rol === 'ADMIN' && resolveParqueaderoId(u.parqueadero_id) === pk.id
        ) || null;
      map.set(pk.id, { sedes, operadores, activosDentro, adminUser });
    });
    return map;
  }, [db.parqueaderos, db.sedes, db.usuarios, db.tickets]);

  const filteredParqueaderos = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.parqueaderos.filter((pk) => {
      const payInfo = getParqueaderoPaymentStatus(pk, nowRef);
      if (filter === 'ACTIVOS' && pk.estado === 'SUSPENDIDO') return false;
      if (filter === 'SUSPENDIDOS' && pk.estado !== 'SUSPENDIDO') return false;
      if (filter === 'POR_VENCER' && (pk.estado === 'SUSPENDIDO' || payInfo.status !== 'POR_VENCER'))
        return false;
      if (filter === 'VENCIDOS' && (pk.estado === 'SUSPENDIDO' || payInfo.status !== 'VENCIDO'))
        return false;

      if (!q) return true;
      return (
        pk.nombre.toLowerCase().includes(q) ||
        pk.codigo.toLowerCase().includes(q) ||
        pk.ciudad.toLowerCase().includes(q) ||
        pk.nombre_contacto.toLowerCase().includes(q) ||
        pk.telefono_contacto.toLowerCase().includes(q)
      );
    });
  }, [db.parqueaderos, filter, search, nowRef]);

  const filteredPagos = useMemo(() => {
    const q = paymentSearch.trim().toLowerCase();
    const pkMap = new Map(db.parqueaderos.map((p) => [p.id, p]));
    return db.pagos_parqueaderos
      .filter((pago) => {
        if (paymentPkFilter !== 'TODOS' && pago.parqueadero_id !== paymentPkFilter) return false;
        if (!q) return true;
        const pk = pkMap.get(pago.parqueadero_id);
        return (
          (pk?.nombre || '').toLowerCase().includes(q) ||
          pago.periodo.toLowerCase().includes(q) ||
          pago.referencia.toLowerCase().includes(q) ||
          pago.observacion.toLowerCase().includes(q)
        );
      })
      .map((pago) => ({
        pago,
        parqueaderoNombre: pkMap.get(pago.parqueadero_id)?.nombre || pago.parqueadero_id,
      }));
  }, [db.pagos_parqueaderos, db.parqueaderos, paymentPkFilter, paymentSearch]);

  const openCreateModal = () => {
    const defaultDay = Math.min(28, Math.max(1, nowRef.getDate()));
    setEditingPkId(null);
    setPkFormError(null);
    setPkNombre('');
    setPkCodigo('');
    setPkCiudad('');
    setPkNit('');
    setPkContacto('');
    setPkTelefono('');
    setPkEmail('');
    setPkEstado('ACTIVO');
    setPkPlan('Pro Multisede');
    setPkValorMensual('120000');
    setPkDiaPago(String(defaultDay));
    setPkProximoPago(computeNextDueDate(undefined, defaultDay, nowRef));
    setPkNotas('');
    setPkAdminNombre('');
    setPkAdminUser('');
    setPkAdminPass('');
    setPkSedeInicial('Sede 1 - Principal');
    setPkCapacidadInicial('50');
    setPkModalOpen(true);
  };

  const openEditModal = (pk: Parqueadero) => {
    const metrics = tenantMetricsByPk.get(pk.id);
    setEditingPkId(pk.id);
    setPkFormError(null);
    setPkNombre(pk.nombre);
    setPkCodigo(pk.codigo);
    setPkCiudad(pk.ciudad);
    setPkNit(pk.nit_rut);
    setPkContacto(pk.nombre_contacto);
    setPkTelefono(pk.telefono_contacto);
    setPkEmail(pk.email_contacto);
    setPkEstado(pk.estado);
    setPkPlan(pk.plan_nombre);
    setPkValorMensual(String(pk.valor_mensual));
    setPkDiaPago(String(pk.dia_pago));
    setPkProximoPago(pk.fecha_proximo_pago);
    setPkNotas(pk.notas);
    setPkAdminNombre(metrics?.adminUser?.nombre || '');
    setPkAdminUser(metrics?.adminUser?.usuario || metrics?.adminUser?.usuario_admin || '');
    setPkAdminPass('');
    setPkModalOpen(true);
  };

  const handleSaveParqueadero = (e: React.FormEvent) => {
    e.preventDefault();
    setPkFormError(null);
    const valor = Number(pkValorMensual) || 0;
    const dia = Number(pkDiaPago) || 5;

    if (editingPkId) {
      const res = onUpdateParqueadero({
        id: editingPkId,
        nombre: pkNombre,
        codigo: pkCodigo,
        ciudad: pkCiudad,
        nit_rut: pkNit,
        nombre_contacto: pkContacto,
        telefono_contacto: pkTelefono,
        email_contacto: pkEmail,
        estado: pkEstado,
        plan_nombre: pkPlan,
        valor_mensual: valor,
        dia_pago: dia,
        fecha_proximo_pago: pkProximoPago,
        notas: pkNotas,
        admin_nombre: pkAdminNombre,
        admin_usuario: pkAdminUser,
        admin_password: pkAdminPass,
      });
      if (!res.ok) {
        setPkFormError(res.error || 'No se pudo actualizar el parqueadero.');
        return;
      }
      setPkModalOpen(false);
      return;
    }

    const res = onCreateParqueadero({
      nombre: pkNombre,
      codigo: pkCodigo,
      ciudad: pkCiudad,
      nit_rut: pkNit,
      nombre_contacto: pkContacto,
      telefono_contacto: pkTelefono,
      email_contacto: pkEmail,
      estado: pkEstado,
      plan_nombre: pkPlan,
      valor_mensual: valor,
      dia_pago: dia,
      fecha_proximo_pago: pkProximoPago,
      notas: pkNotas,
      admin_nombre: pkAdminNombre,
      admin_usuario: pkAdminUser,
      admin_password: pkAdminPass,
      sede_inicial_nombre: pkSedeInicial,
      capacidad_inicial: Number(pkCapacidadInicial) || 50,
    });
    if (!res.ok) {
      setPkFormError(res.error || 'No se pudo crear el parqueadero.');
      return;
    }
    setPkModalOpen(false);
  };

  const openPaymentModal = (pk: Parqueadero) => {
    const today = new Date();
    setPayModalPk(pk);
    setPayValor(String(pk.valor_mensual || 0));
    setPayMetodo('TRANSFERENCIA');
    setPayPeriodo(`${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`);
    setPayRef('');
    setPayObs('');
    setPayError(null);
  };

  const handleConfirmPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModalPk) return;
    const res = onRegisterParqueaderoPayment({
      parqueaderoId: payModalPk.id,
      valor: Number(payValor) || 0,
      metodoPago: payMetodo,
      periodo: payPeriodo,
      referencia: payRef,
      observacion: payObs,
    });
    if (!res.ok) {
      setPayError(res.error || 'No se pudo registrar el pago.');
      return;
    }
    setPayModalPk(null);
  };

  const handleSetupDailyTrigger = async () => {
    setBackupBusy(true);
    setBackupFeedback(null);
    const res = await onSetupGasDailyBackup(backupHour, retentionDays);
    setBackupBusy(false);
    if (res.ok) {
      setBackupFeedback({ type: 'ok', message: res.message });
    } else if (res.needsAuthorization) {
      setBackupFeedback({
        type: 'warn',
        message: res.message,
        authUrl: res.authUrl,
      });
    } else {
      setBackupFeedback({ type: 'error', message: res.message });
    }
  };

  const handleRunCloudBackup = async () => {
    setBackupBusy(true);
    setBackupFeedback(null);
    const res = await onRunGasBackupNow();
    setBackupBusy(false);
    setBackupFeedback({
      type: res.ok ? 'ok' : 'error',
      message: res.message,
    });
  };

  const handleFetchBackupStatus = async () => {
    setBackupBusy(true);
    setBackupFeedback(null);
    const res = await onFetchGasBackupStatus();
    setBackupBusy(false);
    setBackupFeedback({
      type: res.ok ? 'ok' : 'error',
      message: res.ok
        ? res.triggerInstalled
          ? 'Estado sincronizado: Backup automático diario ACTIVO en Google Drive.'
          : 'Estado sincronizado: El trigger diario aún no está activo en Google Apps Script.'
        : res.message || 'No se pudo consultar el estado.',
    });
  };

  const handleRestoreFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const res = onImportLocalBackupJson(text);
      setBackupFeedback({
        type: res.ok ? 'ok' : 'error',
        message: res.ok
          ? 'Copia de seguridad local restaurada correctamente.'
          : res.error || 'Error al restaurar archivo.',
      });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-900/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-emerald-500 font-black text-white shadow-lg shadow-indigo-500/20">
              P
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-extrabold tracking-tight text-white">
                  PARKITY Maestro
                </h1>
                <span className="rounded-full border border-indigo-400/30 bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-bold text-indigo-300">
                  SUPER ADMIN SaaS
                </span>
              </div>
              <p className="text-xs text-slate-400">
                {master.nombre} · Control Multi-Parqueadero, Cobros y Backups Automáticos
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => void onBulkSyncToGas()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
            >
              <CloudUpload className="h-4 w-4 text-emerald-400" />
              {syncStatus === 'SYNCING' ? 'Sincronizando...' : 'Sincronizar Nube'}
            </button>
            <button
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20"
            >
              <LogOut className="h-4 w-4" />
              Salir
            </button>
          </div>
        </div>

        {/* Navigation tabs */}
        <div className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-4 pb-3">
          <button
            onClick={() => setTab('PARQUEADEROS')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              tab === 'PARQUEADEROS'
                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/25'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Building2 className="h-4 w-4" />
            Parqueaderos y Cobros ({summary.total})
          </button>
          <button
            onClick={() => setTab('PAGOS')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              tab === 'PAGOS'
                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/25'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Wallet className="h-4 w-4" />
            Historial de Pagos ({db.pagos_parqueaderos.length})
          </button>
          <button
            onClick={() => setTab('BACKUPS')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              tab === 'BACKUPS'
                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/25'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <DatabaseBackup className="h-4 w-4" />
            Backups Madrugada &amp; Seguridad
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6">
        {/* TAB 1: PARQUEADEROS */}
        {tab === 'PARQUEADEROS' && (
          <>
            {/* KPIs SaaS */}
            <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-400">Total Parqueaderos</span>
                  <Building2 className="h-5 w-5 text-indigo-400" />
                </div>
                <p className="mt-2 text-3xl font-black text-white">{summary.total}</p>
                <p className="mt-1 text-xs text-slate-400">
                  {summary.activos} activos · {summary.prueba} prueba · {summary.suspendidos}{' '}
                  suspendidos
                </p>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-400">
                    Mensualidad Proyectada (MRR)
                  </span>
                  <Sparkles className="h-5 w-5 text-emerald-400" />
                </div>
                <p className="mt-2 text-3xl font-black text-emerald-400">
                  {formatCOP(summary.mrrProyectado)}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Suma de planes activos mensuales
                </p>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-400">Cobrado Este Mes</span>
                  <CreditCard className="h-5 w-5 text-sky-400" />
                </div>
                <p className="mt-2 text-3xl font-black text-sky-400">
                  {formatCOP(summary.cobradoMesActual)}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Histórico total: {formatCOP(summary.cobradoTotal)}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-400">Cartera &amp; Vencimientos</span>
                  <CalendarClock className="h-5 w-5 text-amber-400" />
                </div>
                <p className="mt-2 text-3xl font-black text-white">
                  {summary.porVencer + summary.vencidos}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  <span className="text-amber-400">{summary.porVencer} por vencer</span> ·{' '}
                  <span className="text-rose-400">{summary.vencidos} vencidos</span> ·{' '}
                  <span className="text-emerald-400">{summary.alDia} al día</span>
                </p>
              </div>
            </section>

            {/* Barra de acciones */}
            <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900 p-4">
              <div className="flex flex-1 flex-wrap items-center gap-2">
                <div className="relative min-w-[240px] flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar parqueadero por nombre, ciudad, código o contacto..."
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2.5 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['TODOS', 'Todos'],
                      ['ACTIVOS', 'Activos'],
                      ['POR_VENCER', 'Por vencer'],
                      ['VENCIDOS', 'Vencidos'],
                      ['SUSPENDIDOS', 'Suspendidos'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      onClick={() => setFilter(key)}
                      className={`rounded-xl px-3 py-2 text-xs font-bold transition ${
                        filter === key
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                onClick={openCreateModal}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-emerald-600/20 transition hover:bg-emerald-500"
              >
                <Plus className="h-4 w-4" />
                Crear Parqueadero
              </button>
            </section>

            {/* Lista de Parqueaderos */}
            {filteredParqueaderos.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/60 p-10 text-center">
                <Building2 className="mx-auto h-10 w-10 text-slate-600" />
                <p className="mt-2 text-sm font-semibold text-slate-300">
                  No hay parqueaderos que coincidan con el filtro actual.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {filteredParqueaderos.map((pk) => {
                  const metrics = tenantMetricsByPk.get(pk.id);
                  const payInfo = getParqueaderoPaymentStatus(pk, nowRef);

                  const paymentBadge =
                    pk.estado === 'SUSPENDIDO'
                      ? {
                          text: 'SUSPENDIDO',
                          cls: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
                        }
                      : payInfo.status === 'VENCIDO'
                      ? {
                          text: `VENCIDO HACE ${Math.abs(payInfo.diasRestantes)} DÍA(S)`,
                          cls: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
                        }
                      : payInfo.status === 'POR_VENCER'
                      ? {
                          text:
                            payInfo.diasRestantes === 0
                              ? 'PAGO HOY'
                              : `VENCE EN ${payInfo.diasRestantes} DÍA(S)`,
                          cls: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
                        }
                      : {
                          text: `AL DÍA (${payInfo.diasRestantes} d)`,
                          cls: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
                        };

                  return (
                    <div
                      key={pk.id}
                      className={`flex flex-col justify-between rounded-2xl border p-5 transition ${
                        pk.estado === 'SUSPENDIDO'
                          ? 'border-rose-500/30 bg-slate-900/70 opacity-85'
                          : 'border-slate-800 bg-slate-900'
                      }`}
                    >
                      <div>
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-lg font-extrabold text-white">{pk.nombre}</h3>
                              <span className="rounded-lg bg-slate-800 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-300">
                                {pk.codigo}
                              </span>
                              {pk.estado === 'PRUEBA' && (
                                <span className="rounded-lg bg-sky-500/15 px-2 py-0.5 text-[11px] font-bold text-sky-300">
                                  PRUEBA
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-slate-400">
                              {pk.ciudad}
                              {pk.nit_rut ? ` · NIT ${pk.nit_rut}` : ''} · Contacto:{' '}
                              {pk.nombre_contacto} ({pk.telefono_contacto || 'Sin tel.'})
                            </p>
                          </div>

                          <span
                            className={`rounded-full border px-3 py-1 text-[11px] font-extrabold ${paymentBadge.cls}`}
                          >
                            {paymentBadge.text}
                          </span>
                        </div>

                        {/* Facturación y métricas */}
                        <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3 sm:grid-cols-4">
                          <div>
                            <span className="block text-[11px] text-slate-400">Plan / Valor Mes</span>
                            <span className="text-sm font-extrabold text-emerald-400">
                              {formatCOP(pk.valor_mensual)}
                            </span>
                            <span className="block text-[10px] text-slate-500">
                              {pk.plan_nombre}
                            </span>
                          </div>
                          <div>
                            <span className="block text-[11px] text-slate-400">Cuándo Paga</span>
                            <span className="text-sm font-bold text-white">Día {pk.dia_pago}</span>
                            <span className="block text-[10px] text-slate-400">
                              Próx: {pk.fecha_proximo_pago}
                            </span>
                          </div>
                          <div>
                            <span className="block text-[11px] text-slate-400">Último Pago</span>
                            <span className="text-sm font-bold text-slate-200">
                              {pk.ultimo_pago_fecha || 'Pendiente'}
                            </span>
                            <span className="block text-[10px] text-slate-500">
                              Admin:{' '}
                              {metrics?.adminUser?.usuario ||
                                metrics?.adminUser?.usuario_admin ||
                                'Sin admin'}
                            </span>
                          </div>
                          <div>
                            <span className="block text-[11px] text-slate-400">Operación</span>
                            <span className="text-sm font-bold text-indigo-300">
                              {metrics?.sedes || 0} sede(s) · {metrics?.operadores || 0} op.
                            </span>
                            <span className="block text-[10px] text-slate-400">
                              {metrics?.activosDentro || 0} vehículos adentro
                            </span>
                          </div>
                        </div>

                        {pk.notas && (
                          <p className="mt-2.5 text-xs italic text-slate-400">Nota: {pk.notas}</p>
                        )}
                      </div>

                      {/* Botones */}
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3">
                        <div className="flex flex-wrap gap-2">
                          <button
                            onClick={() => openPaymentModal(pk)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-emerald-500"
                          >
                            <CreditCard className="h-3.5 w-3.5" />
                            Registrar Pago
                          </button>
                          <button
                            onClick={() => onEnterParqueadero(pk.id)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-indigo-500"
                          >
                            <ArrowUpRight className="h-3.5 w-3.5" />
                            Entrar a Administrar
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => openEditModal(pk)}
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Editar
                          </button>
                          {pk.estado === 'SUSPENDIDO' ? (
                            <button
                              onClick={() => onToggleParqueaderoEstado(pk.id, 'ACTIVO')}
                              className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
                            >
                              <PlayCircle className="h-3.5 w-3.5" />
                              Activar
                            </button>
                          ) : (
                            <button
                              onClick={() => onToggleParqueaderoEstado(pk.id, 'SUSPENDIDO')}
                              className="inline-flex items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                            >
                              <PauseCircle className="h-3.5 w-3.5" />
                              Suspender
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* TAB 2: HISTORIAL DE PAGOS */}
        {tab === 'PAGOS' && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900 p-4">
              <div>
                <h2 className="text-base font-extrabold text-white">
                  Historial de Pagos de Parqueaderos
                </h2>
                <p className="text-xs text-slate-400">
                  Total recaudado histórico: <strong className="text-emerald-400">{formatCOP(summary.cobradoTotal)}</strong> · Este mes:{' '}
                  <strong className="text-sky-400">{formatCOP(summary.cobradoMesActual)}</strong>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={paymentPkFilter}
                  onChange={(e) => setPaymentPkFilter(e.target.value)}
                  className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-white"
                >
                  <option value="TODOS">Todos los parqueaderos</option>
                  {db.parqueaderos.map((pk) => (
                    <option key={pk.id} value={pk.id}>
                      {pk.nombre}
                    </option>
                  ))}
                </select>
                <input
                  value={paymentSearch}
                  onChange={(e) => setPaymentSearch(e.target.value)}
                  placeholder="Buscar periodo o referencia..."
                  className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500"
                />
              </div>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 bg-slate-950/60 text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-bold">Fecha</th>
                    <th className="px-4 py-3 font-bold">Parqueadero</th>
                    <th className="px-4 py-3 font-bold">Periodo</th>
                    <th className="px-4 py-3 font-bold">Método</th>
                    <th className="px-4 py-3 font-bold">Referencia / Nota</th>
                    <th className="px-4 py-3 text-right font-bold">Valor Pagado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {filteredPagos.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                        Aún no hay pagos registrados con ese filtro.
                      </td>
                    </tr>
                  ) : (
                    filteredPagos.map(({ pago, parqueaderoNombre }) => (
                      <tr key={pago.id} className="hover:bg-slate-800/40">
                        <td className="px-4 py-3 text-slate-300">
                          {formatDateTime(pago.fecha_pago)}
                        </td>
                        <td className="px-4 py-3 font-bold text-white">{parqueaderoNombre}</td>
                        <td className="px-4 py-3 font-mono text-indigo-300">{pago.periodo}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              pago.metodo_pago === 'TRANSFERENCIA'
                                ? 'bg-sky-500/15 text-sky-300'
                                : 'bg-emerald-500/15 text-emerald-300'
                            }`}
                          >
                            {pago.metodo_pago}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-300">
                          {pago.referencia && <span className="font-mono">{pago.referencia}</span>}
                          {pago.referencia && pago.observacion && ' · '}
                          <span className="text-slate-400">{pago.observacion || '—'}</span>
                        </td>
                        <td className="px-4 py-3 text-right font-extrabold text-emerald-400">
                          {formatCOP(pago.valor)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* TAB 3: BACKUPS DIARIOS DE MADRUGADA Y SEGURIDAD */}
        {tab === 'BACKUPS' && (
          <section className="space-y-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Panel Backup Nube Madrugada */}
              <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-5 lg:col-span-2">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                      <DatabaseBackup className="h-6 w-6" />
                    </div>
                    <div>
                      <h2 className="text-base font-extrabold text-white">
                        Copia de Seguridad Automática Diaria (Madrugada)
                      </h2>
                      <p className="text-xs text-slate-400">
                        Guarda copia completa de Google Sheets + respaldo JSON en tu carpeta{' '}
                        <span className="font-mono text-emerald-300">PARKITY_Backups</span> de Google Drive.
                      </p>
                    </div>
                  </div>

                  <span
                    className={`rounded-full border px-3 py-1 text-xs font-extrabold ${
                      db.backup_config.trigger_instalado
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                        : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                    }`}
                  >
                    {db.backup_config.trigger_instalado
                      ? `AUTOMÁTICO ACTIVO (0${db.backup_config.hora_madrugada}:00 AM)`
                      : 'PENDIENTE DE ACTIVAR EN APPS SCRIPT'}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-800 bg-slate-950/70 p-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-300">
                      Hora en la madrugada (Colombia)
                    </label>
                    <select
                      value={backupHour}
                      onChange={(e) => setBackupHour(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-white"
                    >
                      {HOURS_MADRUGADA.map((h) => (
                        <option key={h.value} value={h.value}>
                          {h.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-300">
                      Retención automática
                    </label>
                    <select
                      value={retentionDays}
                      onChange={(e) => setRetentionDays(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-white"
                    >
                      <option value={15}>Últimos 15 días</option>
                      <option value={30}>Últimos 30 días</option>
                      <option value={60}>Últimos 60 días</option>
                      <option value={90}>Últimos 90 días</option>
                    </select>
                  </div>

                  <div>
                    <span className="mb-1 block text-xs font-bold text-slate-300">
                      Último respaldo registrado
                    </span>
                    <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-300">
                      <Clock className="h-3.5 w-3.5 text-indigo-400" />
                      {db.backup_config.ultimo_backup_en
                        ? formatDateTime(db.backup_config.ultimo_backup_en)
                        : 'Sin ejecuciones aún'}
                    </div>
                  </div>
                </div>

                {backupFeedback && (
                  <div
                    className={`rounded-xl border p-3 text-xs ${
                      backupFeedback.type === 'ok'
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                        : backupFeedback.type === 'warn'
                        ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                        : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      {backupFeedback.type === 'ok' ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                      ) : (
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                      )}
                      <div className="space-y-2">
                        <p className="font-semibold">{backupFeedback.message}</p>
                        {backupFeedback.authUrl && (
                          <a
                            href={backupFeedback.authUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-amber-400"
                          >
                            Abrir Apps Script y Autorizar Trigger (1 clic)
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    disabled={backupBusy}
                    onClick={() => void handleSetupDailyTrigger()}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-emerald-500 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {backupBusy ? 'Procesando...' : 'Activar / Guardar Backup Diario'}
                  </button>
                  <button
                    disabled={backupBusy}
                    onClick={() => void handleRunCloudBackup()}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-indigo-500 disabled:opacity-50"
                  >
                    <CloudUpload className="h-4 w-4" />
                    Ejecutar Backup Ahora en Drive
                  </button>
                  <button
                    disabled={backupBusy}
                    onClick={() => void handleFetchBackupStatus()}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-50"
                  >
                    <RefreshCw className="h-4 w-4" />
                    Verificar Estado
                  </button>
                  {db.backup_config.trigger_instalado && (
                    <button
                      disabled={backupBusy}
                      onClick={() => void onDisableGasDailyBackup()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                    >
                      Pausar Trigger
                    </button>
                  )}
                  {db.backup_config.carpeta_drive_url && (
                    <a
                      href={db.backup_config.carpeta_drive_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
                    >
                      Abrir Carpeta Drive
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </div>

              {/* Panel Backup Local y Credenciales Maestro */}
              <div className="space-y-4">
                <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
                  <div className="flex items-center gap-2">
                    <HardDriveDownload className="h-5 w-5 text-sky-400" />
                    <h3 className="text-sm font-extrabold text-white">Respaldo Local (JSON)</h3>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    Descarga una copia completa instantánea en tu PC o restaura desde un archivo previo.
                  </p>
                  <div className="mt-4 flex flex-col gap-2">
                    <button
                      onClick={() => {
                        const entry = onExportLocalBackupJson();
                        setBackupFeedback({
                          type: 'ok',
                          message: `Respaldo descargado: ${entry.archivo_sheet_nombre}`,
                        });
                      }}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-sky-500"
                    >
                      <Download className="h-4 w-4" />
                      Descargar Respaldo JSON
                    </button>
                    <input
                      ref={restoreFileRef}
                      type="file"
                      accept=".json,application/json"
                      className="hidden"
                      onChange={handleRestoreFileChange}
                    />
                    <button
                      onClick={() => restoreFileRef.current?.click()}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                    >
                      <Upload className="h-4 w-4" />
                      Restaurar desde JSON
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
                  <div className="flex items-center gap-2">
                    <KeyRound className="h-5 w-5 text-amber-400" />
                    <h3 className="text-sm font-extrabold text-white">
                      Clave Administrador Maestro
                    </h3>
                  </div>
                  <div className="mt-3 space-y-2.5">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-400">
                        Usuario Maestro
                      </label>
                      <input
                        value={masterUserInput}
                        onChange={(e) => setMasterUserInput(e.target.value)}
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-400">
                        Contraseña Maestra
                      </label>
                      <input
                        type="password"
                        value={masterPassInput}
                        onChange={(e) => setMasterPassInput(e.target.value)}
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                      />
                    </div>
                    {masterCredMsg && (
                      <p
                        className={`text-xs font-semibold ${
                          masterCredMsg.ok ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {masterCredMsg.text}
                      </p>
                    )}
                    <button
                      onClick={async () => {
                        const res = await onUpdateMasterCredentials(
                          masterUserInput,
                          masterPassInput
                        );
                        if (res.ok) setMasterPassInput('');
                        setMasterCredMsg({
                          ok: res.ok,
                          text: res.ok
                            ? 'Credenciales maestras actualizadas y cifradas en servidor.'
                            : res.error || 'Error al actualizar.',
                        });
                      }}
                      className="w-full rounded-xl bg-amber-500 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-400"
                    >
                      Actualizar Credenciales Maestro
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Tabla historial de backups */}
            <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900">
              <div className="border-b border-slate-800 px-4 py-3">
                <h3 className="text-sm font-extrabold text-white">
                  Bitácora de Copias de Seguridad ({db.backups_log.length})
                </h3>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 bg-slate-950/60 text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-bold">Fecha y Hora</th>
                    <th className="px-4 py-3 font-bold">Origen</th>
                    <th className="px-4 py-3 font-bold">Archivo</th>
                    <th className="px-4 py-3 font-bold">Registros</th>
                    <th className="px-4 py-3 font-bold">Estado</th>
                    <th className="px-4 py-3 text-right font-bold">Enlaces Drive</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {db.backups_log.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                        Aún no hay copias registradas. Haz clic en &quot;Ejecutar Backup Ahora en Drive&quot; o activa el respaldo diario de madrugada.
                      </td>
                    </tr>
                  ) : (
                    db.backups_log.map((b) => (
                      <tr key={b.id} className="hover:bg-slate-800/40">
                        <td className="px-4 py-3 text-slate-300">{formatDateTime(b.fecha)}</td>
                        <td className="px-4 py-3">
                          <span className="rounded-lg bg-slate-800 px-2 py-0.5 font-mono text-[11px] font-bold text-indigo-300">
                            {b.origen}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-semibold text-white">
                          {b.archivo_sheet_nombre}
                        </td>
                        <td className="px-4 py-3 text-slate-300">{b.total_registros}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                              b.estado === 'OK'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-rose-500/15 text-rose-300'
                            }`}
                          >
                            {b.estado}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex gap-2">
                            {b.archivo_sheet_url && (
                              <a
                                href={b.archivo_sheet_url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2 py-1 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/25"
                              >
                                Sheet <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                            {b.archivo_json_url && (
                              <a
                                href={b.archivo_json_url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg bg-sky-500/15 px-2 py-1 text-[11px] font-bold text-sky-300 hover:bg-sky-500/25"
                              >
                                JSON <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                            {!b.archivo_sheet_url && !b.archivo_json_url && (
                              <span className="text-slate-500">Archivo local</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>

      {/* MODAL CREAR / EDITAR PARQUEADERO */}
      {pkModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-emerald-400" />
                <h2 className="text-lg font-extrabold text-white">
                  {editingPkId ? 'Editar Parqueadero' : 'Crear Nuevo Parqueadero'}
                </h2>
              </div>
              <button
                onClick={() => setPkModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveParqueadero} className="mt-4 space-y-5">
              {pkFormError && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 p-3 text-xs font-semibold text-rose-200">
                  {pkFormError}
                </div>
              )}

              {/* Bloque 1: Datos del Negocio */}
              <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-indigo-300">
                  1. Datos del Parqueadero
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-300">
                      Nombre del Parqueadero *
                    </label>
                    <input
                      required
                      value={pkNombre}
                      onChange={(e) => setPkNombre(e.target.value)}
                      placeholder="Ej: Parqueadero El Norte"
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-300">
                      Código corto
                    </label>
                    <input
                      value={pkCodigo}
                      onChange={(e) => setPkCodigo(e.target.value.toUpperCase())}
                      placeholder="Ej: NORTE"
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-300">
                      Ciudad *
                    </label>
                    <input
                      required
                      value={pkCiudad}
                      onChange={(e) => setPkCiudad(e.target.value)}
                      placeholder="Ej: Medellín"
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-300">NIT / RUT</label>
                    <input
                      value={pkNit}
                      onChange={(e) => setPkNit(e.target.value)}
                      placeholder="Opcional"
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-300">
                      Nombre Contacto / Dueño *
                    </label>
                    <input
                      required
                      value={pkContacto}
                      onChange={(e) => setPkContacto(e.target.value)}
                      placeholder="Ej: Juan Pérez"
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-300">
                      Teléfono / WhatsApp
                    </label>
                    <input
                      value={pkTelefono}
                      onChange={(e) => setPkTelefono(e.target.value)}
                      placeholder="300 000 0000"
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                    />
                  </div>
                </div>
                {!editingPkId && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-300">
                        Sede Inicial (inicia con 1 sede y Piso P1)
                      </label>
                      <input
                        value={pkSedeInicial}
                        onChange={(e) => setPkSedeInicial(e.target.value)}
                        className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-300">
                        Capacidad Inicial Piso 1
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={pkCapacidadInicial}
                        onChange={(e) => setPkCapacidadInicial(e.target.value)}
                        className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Bloque 2: Credenciales Admin del Parqueadero */}
              <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                  2. Administrador del Parqueadero (solo ve su parqueadero)
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-300">
                      Nombre Admin *
                    </label>
                    <input
                      required={!editingPkId}
                      value={pkAdminNombre}
                      onChange={(e) => setPkAdminNombre(e.target.value)}
                      placeholder="Ej: Juan Pérez"
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-300">
                      Usuario Login *
                    </label>
                    <input
                      required={!editingPkId}
                      value={pkAdminUser}
                      onChange={(e) => setPkAdminUser(e.target.value)}
                      placeholder="Ej: admin_norte"
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-300">
                      Contraseña *
                    </label>
                    <input
                      required={!editingPkId}
                      value={pkAdminPass}
                      onChange={(e) => setPkAdminPass(e.target.value)}
                      placeholder="Mín. 4 caracteres"
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                    />
                  </div>
                </div>
              </div>

              {/* Bloque 3: Plan y Control de Pago */}
              <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                    3. Suscripción: Cuánto Paga y Cuándo Paga
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {PLAN_PRESETS.map((preset) => (
                      <button
                        type="button"
                        key={preset.name}
                        onClick={() => {
                          setPkPlan(preset.name);
                          setPkValorMensual(String(preset.valor));
                        }}
                        className="rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-300 hover:bg-slate-700"
                      >
                        {preset.name} ({formatCOP(preset.valor)})
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-300">Estado</label>
                    <select
                      value={pkEstado}
                      onChange={(e) => setPkEstado(e.target.value as ParqueaderoEstado)}
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                    >
                      <option value="ACTIVO">ACTIVO</option>
                      <option value="PRUEBA">PRUEBA</option>
                      <option value="SUSPENDIDO">SUSPENDIDO</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-300">
                      Valor Mensual (COP) *
                    </label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={pkValorMensual}
                      onChange={(e) => setPkValorMensual(e.target.value)}
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-bold text-emerald-400"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-300">
                      Día de Pago (1-31)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={31}
                      required
                      value={pkDiaPago}
                      onChange={(e) => setPkDiaPago(e.target.value)}
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-300">
                      Próxima Fecha de Pago
                    </label>
                    <input
                      type="date"
                      required
                      value={pkProximoPago}
                      onChange={(e) => setPkProximoPago(e.target.value)}
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-300">
                    Notas / Observaciones del contrato
                  </label>
                  <input
                    value={pkNotas}
                    onChange={(e) => setPkNotas(e.target.value)}
                    placeholder="Acuerdos especiales, horario soporte, etc."
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPkModalOpen(false)}
                  className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-bold text-slate-300 hover:bg-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-500"
                >
                  {editingPkId ? 'Guardar Cambios' : 'Crear Parqueadero'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL REGISTRAR PAGO DE PARQUEADERO */}
      {payModalPk && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h2 className="text-base font-extrabold text-white">Registrar Pago de Cliente</h2>
                <p className="text-xs text-slate-400">
                  {payModalPk.nombre} · Día de pago: {payModalPk.dia_pago} · Vence:{' '}
                  {formatDateOnly(payModalPk.fecha_proximo_pago)}
                </p>
              </div>
              <button
                onClick={() => setPayModalPk(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmPayment} className="mt-4 space-y-4">
              {payError && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 p-2.5 text-xs text-rose-200">
                  {payError}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-300">
                  Valor Pagado (COP)
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={payValor}
                  onChange={(e) => setPayValor(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-lg font-black text-emerald-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-300">
                    Método de Pago
                  </label>
                  <select
                    value={payMetodo}
                    onChange={(e) => setPayMetodo(e.target.value as PaymentMethod)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-white"
                  >
                    <option value="TRANSFERENCIA">Transferencia / Nequi</option>
                    <option value="EFECTIVO">Efectivo</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-300">Periodo</label>
                  <input
                    value={payPeriodo}
                    onChange={(e) => setPayPeriodo(e.target.value)}
                    placeholder="2026-12"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-300">
                  Referencia / Comprobante
                </label>
                <input
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="Ej: NEQUI-99210 o Recibo #12"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-300">Observación</label>
                <input
                  value={payObs}
                  onChange={(e) => setPayObs(e.target.value)}
                  placeholder="Opcional"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                Al confirmar el pago el {toYmd(nowRef)}, la próxima fecha de pago avanzará
                automáticamente 1 mes (día {payModalPk.dia_pago}) y si estaba suspendido quedará{' '}
                <strong>ACTIVO</strong>.
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPayModalPk(null)}
                  className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-bold text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500"
                >
                  Confirmar Pago
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

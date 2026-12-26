import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  MapPin,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sunrise,
  Sunset,
  User,
} from 'lucide-react';
import {
  type Sede,
  type ShiftType,
  type Usuario,
} from '../types/parking';

export interface LoginResult {
  ok: boolean;
  error?: string;
  user?: Usuario;
  sedes?: Sede[];
  parqueaderoNombre?: string;
}

interface LoginScreenProps {
  onLogin: (username: string, password: string) => Promise<LoginResult>;
  onCheckAuthStatus: () => Promise<{ ok: boolean; hasMaster?: boolean; error?: string }>;
  onSetupMaster: (
    username: string,
    password: string,
    nombre: string
  ) => Promise<LoginResult>;
  onOperatorStartShift: (usuario: Usuario, sedeId: string, turno: ShiftType) => void;
  onCancelOperatorShift: () => void;
  onBackToLanding: () => void;
  pendingOperator?: {
    user: Usuario;
    sedes: Sede[];
    parqueaderoNombre?: string;
  } | null;
}

const SHIFT_OPTIONS: {
  value: ShiftType;
  label: string;
  horario: string;
  icon: React.ReactNode;
}[] = [
  {
    value: 'MAÑANA',
    label: 'Mañana',
    horario: '6:00 AM - 2:00 PM',
    icon: <Sunrise className="w-5 h-5" />,
  },
  {
    value: 'TARDE',
    label: 'Tarde',
    horario: '2:00 PM - 10:00 PM',
    icon: <Sunset className="w-5 h-5" />,
  },
  {
    value: 'TRASNOCHO',
    label: 'Trasnocho',
    horario: '10:00 PM - 6:00 AM',
    icon: <Moon className="w-5 h-5" />,
  },
];

function getDefaultSedeForOperator(user: Usuario, sedes: Sede[]): string {
  const activeSedes = sedes.filter((s) => s.activa);
  const pool = activeSedes.length > 0 ? activeSedes : sedes;
  const preferred =
    user.sede_default_id ||
    user.restricciones_horario?.sede_principal_id ||
    user.restricciones_horario?.sedes_permitidas?.[0];
  if (preferred && pool.some((s) => s.id === preferred)) {
    return preferred;
  }
  return pool[0]?.id || '';
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onLogin,
  onCheckAuthStatus,
  onSetupMaster,
  onOperatorStartShift,
  onCancelOperatorShift,
  onBackToLanding,
  pendingOperator,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Detección única de configuración inicial (solo cuando no existe SUPER_ADMIN)
  const [checkingMaster, setCheckingMaster] = useState(true);
  const [needsMasterSetup, setNeedsMasterSetup] = useState(false);
  const [setupUser, setSetupUser] = useState('admin');
  const [setupNombre, setSetupNombre] = useState('César Gutiérrez (Administrador Maestro)');
  const [setupPass, setSetupPass] = useState('');
  const [setupPassConfirm, setSetupPassConfirm] = useState('');

  // Estado de apertura de turno para operador
  const [selectedSedeId, setSelectedSedeId] = useState<string>('');
  const [changingSede, setChangingSede] = useState(false);
  const [selectedShift, setSelectedShift] = useState<ShiftType>(() => {
    const h = new Date().getHours();
    if (h >= 6 && h < 14) return 'MAÑANA';
    if (h >= 14 && h < 22) return 'TARDE';
    return 'TRASNOCHO';
  });

  useEffect(() => {
    let active = true;
    setCheckingMaster(true);
    void onCheckAuthStatus().then((res) => {
      if (!active) return;
      if (res.ok && res.hasMaster === false) {
        setNeedsMasterSetup(true);
      } else {
        setNeedsMasterSetup(false);
      }
      setCheckingMaster(false);
    });
    return () => {
      active = false;
    };
  }, [onCheckAuthStatus]);

  useEffect(() => {
    if (pendingOperator) {
      setSelectedSedeId(getDefaultSedeForOperator(pendingOperator.user, pendingOperator.sedes));
      setChangingSede(false);
      setError('');
    }
  }, [pendingOperator]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanUser = username.trim();
    if (!cleanUser || !password) {
      setError('Ingresa tu usuario y contraseña.');
      return;
    }
    setBusy(true);
    const res = await onLogin(cleanUser, password);
    setBusy(false);
    if (!res.ok) {
      setError(res.error || 'Usuario o contraseña incorrectos.');
      return;
    }
    setPassword('');
  };

  const handleSetupMasterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (setupUser.trim().length < 3) {
      setError('El usuario debe tener mínimo 3 caracteres.');
      return;
    }
    if (setupPass.length < 8) {
      setError('La contraseña debe tener mínimo 8 caracteres.');
      return;
    }
    if (setupPass !== setupPassConfirm) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    setBusy(true);
    const res = await onSetupMaster(setupUser.trim(), setupPass, setupNombre.trim());
    setBusy(false);
    if (!res.ok) {
      setError(res.error || 'No se pudo configurar el administrador maestro.');
      return;
    }
    setNeedsMasterSetup(false);
    setSetupPass('');
    setSetupPassConfirm('');
  };

  // Paso 2 para OPERADOR: Sede asignada por defecto + botón "Cambiar sede" + selector de Turno
  if (pendingOperator) {
    const activeSedes = pendingOperator.sedes.filter((s) => s.activa);
    const sedesDisponibles = activeSedes.length > 0 ? activeSedes : pendingOperator.sedes;
    const currentSedeObj =
      sedesDisponibles.find((s) => s.id === selectedSedeId) || sedesDisponibles[0];

    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-center px-4 py-6">
        <div className="w-full max-w-md mx-auto">
          <div className="text-center mb-6">
            <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-2xl font-black text-slate-950 shadow-lg shadow-emerald-500/25 mb-3">
              P
            </div>
            <h1 className="text-2xl font-black text-white tracking-tight">Abrir Turno</h1>
            <p className="text-xs text-slate-400 mt-1">
              {pendingOperator.parqueaderoNombre || 'PARKITY'} · Bienvenido,{' '}
              <span className="text-emerald-400 font-bold">{pendingOperator.user.nombre}</span>
            </p>
          </div>

          <div className="rounded-3xl border border-slate-800 bg-slate-900 p-6 shadow-2xl space-y-5">
            {/* Sede asignada por defecto + botón Cambiar sede */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Sede asignada
                </label>
                {sedesDisponibles.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setChangingSede((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-[11px] font-bold text-sky-300 transition hover:bg-sky-500/20"
                  >
                    <RefreshCw className="w-3 h-3" />
                    {changingSede ? 'Cerrar lista' : 'Cambiar sede'}
                  </button>
                )}
              </div>

              {currentSedeObj ? (
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-black text-white truncate">
                      {currentSedeObj.nombre}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {currentSedeObj.direccion || 'Sede activa'}
                    </div>
                  </div>
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                </div>
              ) : (
                <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-300">
                  No hay sedes activas configuradas en este parqueadero. Contacta a tu
                  administrador.
                </div>
              )}

              {changingSede && sedesDisponibles.length > 1 && (
                <div className="mt-2.5 space-y-1.5 rounded-2xl border border-slate-800 bg-slate-950 p-2.5">
                  <p className="text-[11px] font-semibold text-slate-400 px-1">
                    Selecciona otra sede si te trasladaron hoy:
                  </p>
                  {sedesDisponibles.map((s) => {
                    const isSelected = s.id === (currentSedeObj?.id || '');
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setSelectedSedeId(s.id);
                          setChangingSede(false);
                        }}
                        className={`w-full text-left px-3 py-2.5 rounded-xl border text-xs font-bold transition flex items-center justify-between ${
                          isSelected
                            ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                            : 'border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        <span className="flex items-center gap-2 truncate">
                          <Building2 className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{s.nombre}</span>
                        </span>
                        {isSelected && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Selector de Turno */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                Elige tu turno
              </label>
              <div className="grid grid-cols-1 gap-2">
                {SHIFT_OPTIONS.map((opt) => {
                  const active = selectedShift === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setSelectedShift(opt.value)}
                      className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-left transition ${
                        active
                          ? 'border-emerald-500 bg-emerald-500/15 text-white shadow-lg shadow-emerald-500/10'
                          : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className={active ? 'text-emerald-400' : 'text-slate-500'}>
                          {opt.icon}
                        </span>
                        <div>
                          <div className="text-sm font-extrabold">{opt.label}</div>
                          <div className="text-[11px] text-slate-400">{opt.horario}</div>
                        </div>
                      </div>
                      <div
                        className={`h-4 w-4 rounded-full border-2 flex items-center justify-center ${
                          active ? 'border-emerald-400 bg-emerald-400' : 'border-slate-600'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                disabled={!currentSedeObj}
                onClick={() => {
                  if (!currentSedeObj) return;
                  onOperatorStartShift(pendingOperator.user, currentSedeObj.id, selectedShift);
                }}
                className="w-full rounded-2xl bg-emerald-500 py-3.5 text-sm font-black text-slate-950 shadow-lg shadow-emerald-500/25 transition hover:bg-emerald-400 disabled:opacity-50"
              >
                Iniciar Turno en {currentSedeObj?.nombre || 'Sede'}
              </button>
              <button
                type="button"
                onClick={onCancelOperatorShift}
                className="w-full rounded-xl border border-slate-800 bg-slate-950 py-2.5 text-xs font-bold text-slate-400 hover:text-white"
              >
                Cerrar sesión y cambiar de usuario
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-center px-4 py-8">
      <div className="w-full max-w-md mx-auto">
        <button
          type="button"
          onClick={onBackToLanding}
          className="mb-5 inline-flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-emerald-400 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver a PARKITY
        </button>

        {/* Branding */}
        <div className="text-center mb-6">
          <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-2xl font-black text-slate-950 shadow-lg shadow-emerald-500/25 mb-3">
            P
          </div>
          <h1 className="text-2xl font-black tracking-tight text-white">PARKITY</h1>
          <p className="text-xs text-slate-400 mt-1">
            Acceso seguro para Administradores y Colaboradores
          </p>
        </div>

        <div className="rounded-3xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
          {checkingMaster ? (
            <div className="py-10 flex flex-col items-center justify-center gap-3 text-slate-400">
              <Loader2 className="w-7 h-7 animate-spin text-emerald-400" />
              <p className="text-xs font-semibold">Conectando con servidor seguro...</p>
            </div>
          ) : needsMasterSetup ? (
            <form onSubmit={(e) => void handleSetupMasterSubmit(e)} className="space-y-4">
              <div className="rounded-2xl border border-indigo-500/30 bg-indigo-500/10 p-3.5 text-xs text-indigo-200">
                <div className="flex items-center gap-2 font-black text-indigo-300 mb-1">
                  <ShieldCheck className="w-4 h-4" />
                  Configuración Inicial (Una sola vez)
                </div>
                <p className="text-[11px] leading-relaxed text-indigo-200/90">
                  Tu base de datos está lista para producción. Define ahora la contraseña segura del
                  Administrador Maestro. Se cifrará directamente en tu Google Apps Script privado.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  Nombre completo
                </label>
                <input
                  type="text"
                  required
                  value={setupNombre}
                  onChange={(e) => setSetupNombre(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  Usuario Maestro
                </label>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={setupUser}
                  onChange={(e) => setSetupUser(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  Contraseña segura (mín. 8 caracteres)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={setupPass}
                  onChange={(e) => setSetupPass(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  Confirmar contraseña
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={setupPassConfirm}
                  onChange={(e) => setSetupPassConfirm(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>

              {error && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-300">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 text-sm font-black text-slate-950 shadow-lg shadow-emerald-500/25 transition hover:bg-emerald-400 disabled:opacity-60"
              >
                {busy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Cifrando y guardando...
                  </>
                ) : (
                  <>
                    <KeyRound className="w-4 h-4" />
                    Activar Administrador Maestro
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={(e) => void handleLoginSubmit(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">Usuario</label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input
                    type="text"
                    required
                    autoFocus
                    autoComplete="username"
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      setError('');
                    }}
                    placeholder="Ingresa tu usuario"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 pl-10 pr-3.5 py-3 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">Contraseña</label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setError('');
                    }}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 pl-10 pr-11 py-3 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                    aria-label="Mostrar u ocultar contraseña"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-300">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 text-sm font-black text-slate-950 shadow-lg shadow-emerald-500/25 transition hover:bg-emerald-400 disabled:opacity-60"
              >
                {busy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Verificando credenciales...
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4" />
                    Iniciar Sesión
                  </>
                )}
              </button>

              <div className="pt-2 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                <span>Autenticación cifrada en servidor privado</span>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

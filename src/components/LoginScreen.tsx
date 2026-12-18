import React, { useMemo, useState } from 'react';
import { Building2, Delete, KeyRound, ShieldCheck, Sunrise, Sunset, Moon, Bike, Lock, Sparkles } from 'lucide-react';
import {
  DEFAULT_PARQUEADERO_ID,
  type Parqueadero,
  type Sede,
  type ShiftType,
  type Usuario,
} from '../types/parking';
import { isUserAllowedInSede, normalizeRestrictions } from '../utils/scheduler';
import { resolveParqueaderoId } from '../utils/tenant';

interface LoginScreenProps {
  parqueaderos: Parqueadero[];
  usuarios: Usuario[];
  sedes: Sede[];
  onOperatorLogin: (usuario: Usuario, sedeId: string, turno: ShiftType) => void;
  onAdminLogin: (usuario: Usuario) => void;
  onMasterLogin: (usuario: Usuario) => void;
}

const SHIFT_OPTIONS: { value: ShiftType; label: string; horario: string; icon: React.ReactNode }[] = [
  { value: 'MAÑANA', label: 'Mañana', horario: '6:00 AM - 2:00 PM', icon: <Sunrise className="w-5 h-5" /> },
  { value: 'TARDE', label: 'Tarde', horario: '2:00 PM - 10:00 PM', icon: <Sunset className="w-5 h-5" /> },
  { value: 'TRASNOCHO', label: 'Trasnocho', horario: '10:00 PM - 6:00 AM', icon: <Moon className="w-5 h-5" /> },
];

export const LoginScreen: React.FC<LoginScreenProps> = ({
  parqueaderos,
  usuarios,
  sedes,
  onOperatorLogin,
  onAdminLogin,
  onMasterLogin,
}) => {
  const [mode, setMode] = useState<'OPERADOR' | 'ADMIN'>('OPERADOR');
  const activeParqueaderos = useMemo(
    () => parqueaderos.filter((p) => p.estado !== 'SUSPENDIDO'),
    [parqueaderos]
  );
  const [selectedParqueaderoId, setSelectedParqueaderoId] = useState<string>(
    () => activeParqueaderos[0]?.id || parqueaderos[0]?.id || DEFAULT_PARQUEADERO_ID
  );
  const effectiveParqueaderoId = activeParqueaderos.some((p) => p.id === selectedParqueaderoId)
    ? selectedParqueaderoId
    : activeParqueaderos[0]?.id || DEFAULT_PARQUEADERO_ID;

  const tenantOperadores = useMemo(
    () =>
      usuarios.filter(
        (u) =>
          u.rol === 'OPERADOR' &&
          u.activo &&
          resolveParqueaderoId(u.parqueadero_id) === effectiveParqueaderoId
      ),
    [usuarios, effectiveParqueaderoId]
  );

  const tenantSedes = useMemo(
    () =>
      sedes.filter(
        (s) => s.activa && resolveParqueaderoId(s.parqueadero_id) === effectiveParqueaderoId
      ),
    [sedes, effectiveParqueaderoId]
  );

  const [pin, setPin] = useState('');
  const [matchedOperator, setMatchedOperator] = useState<Usuario | null>(null);
  const [selectedSedeId, setSelectedSedeId] = useState<string>(
    () => tenantSedes[0]?.id || sedes[0]?.id || 'sede-1'
  );
  const effectiveSedeId = tenantSedes.some((s) => s.id === selectedSedeId)
    ? selectedSedeId
    : tenantSedes[0]?.id || '';

  const [selectedShift, setSelectedShift] = useState<ShiftType>(() => {
    const h = new Date().getHours();
    if (h >= 6 && h < 14) return 'MAÑANA';
    if (h >= 14 && h < 22) return 'TARDE';
    return 'TRASNOCHO';
  });
  const [error, setError] = useState('');

  // Admin / Maestro state
  const [adminUser, setAdminUser] = useState('admin');
  const [adminPass, setAdminPass] = useState('');

  const handleDigit = (digit: string) => {
    setError('');
    if (activeParqueaderos.length === 0) {
      setError('No hay parqueaderos activos disponibles en este momento.');
      return;
    }
    if (pin.length >= 4) return;
    const nextPin = pin + digit;
    setPin(nextPin);

    if (nextPin.length === 4) {
      const found = tenantOperadores.find((u) => u.pin === nextPin);
      if (found) {
        setMatchedOperator(found);
      } else {
        setError('PIN incorrecto o colaborador inactivo en este parqueadero.');
        setTimeout(() => setPin(''), 450);
      }
    }
  };

  const handleBackspace = () => {
    setError('');
    setPin((p) => p.slice(0, -1));
  };

  const handleStartShift = () => {
    if (!matchedOperator || !effectiveSedeId) return;
    onOperatorLogin(matchedOperator, effectiveSedeId, selectedShift);
  };

  const handleAdminSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanUser = adminUser.trim().toLowerCase();

    const master = usuarios.find(
      (u) =>
        u.rol === 'SUPER_ADMIN' &&
        u.activo &&
        u.usuario_admin?.trim().toLowerCase() === cleanUser &&
        u.password_admin === adminPass
    );
    if (master) {
      onMasterLogin(master);
      return;
    }

    const admin = usuarios.find(
      (u) =>
        u.rol === 'ADMIN' &&
        u.activo &&
        u.usuario_admin?.trim().toLowerCase() === cleanUser &&
        u.password_admin === adminPass
    );
    if (!admin) {
      setError('Credenciales de administrador inválidas.');
      return;
    }

    const pk = parqueaderos.find((p) => p.id === resolveParqueaderoId(admin.parqueadero_id));
    if (pk && pk.estado === 'SUSPENDIDO') {
      setError('Este parqueadero está suspendido. Comunícate con el administrador maestro.');
      return;
    }

    onAdminLogin(admin);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-center px-4 py-6">
      <div className="w-full max-w-md mx-auto">
        {/* Branding */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 mb-3 shadow-lg shadow-emerald-950/50">
            <Bike className="w-9 h-9 text-emerald-400" />
          </div>
          <h1 className="text-2xl font-black tracking-tight text-white">
            PARK<span className="text-emerald-400">ITY</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Plataforma Multi-Parqueadero · Control Total · Backups Cloud
          </p>
        </div>

        {/* Role switcher */}
        <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-900 rounded-2xl border border-slate-800 mb-5">
          <button
            type="button"
            onClick={() => {
              setMode('OPERADOR');
              setError('');
            }}
            className={`py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition ${
              mode === 'OPERADOR'
                ? 'bg-emerald-500 text-slate-950 shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <KeyRound className="w-4 h-4" />
            Operador (PIN)
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('ADMIN');
              setMatchedOperator(null);
              setPin('');
              setError('');
            }}
            className={`py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition ${
              mode === 'ADMIN'
                ? 'bg-sky-500 text-slate-950 shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            Administrador
          </button>
        </div>

        <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-5 shadow-2xl">
          {mode === 'OPERADOR' && !matchedOperator && (
            <div>
              {activeParqueaderos.length > 1 ? (
                <div className="mb-4">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    Parqueadero
                  </label>
                  <select
                    value={effectiveParqueaderoId}
                    onChange={(e) => {
                      setSelectedParqueaderoId(e.target.value);
                      setPin('');
                      setError('');
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm font-bold text-white focus:outline-none focus:border-emerald-400"
                  >
                    {activeParqueaderos.map((pk) => (
                      <option key={pk.id} value={pk.id}>
                        {pk.nombre} ({pk.ciudad})
                      </option>
                    ))}
                  </select>
                </div>
              ) : activeParqueaderos.length === 1 ? (
                <div className="mb-3 text-center">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-bold text-emerald-300">
                    <Building2 className="w-3.5 h-3.5" />
                    {activeParqueaderos[0].nombre}
                  </span>
                </div>
              ) : (
                <div className="mb-4 text-center text-xs font-semibold text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-xl py-2 px-3">
                  Todos los parqueaderos se encuentran suspendidos.
                </div>
              )}

              <p className="text-center text-sm font-semibold text-slate-300 mb-4">
                Ingresa tu PIN personal de 4 dígitos
              </p>

              {/* PIN dots */}
              <div className="flex justify-center gap-4 mb-5">
                {[0, 1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className={`w-12 h-14 rounded-2xl border-2 flex items-center justify-center text-2xl font-black transition-all ${
                      pin.length > idx
                        ? 'border-emerald-400 bg-emerald-500/15 text-emerald-300 scale-105'
                        : 'border-slate-700 bg-slate-950 text-slate-600'
                    }`}
                  >
                    {pin.length > idx ? '•' : ''}
                  </div>
                ))}
              </div>

              {error && (
                <div className="mb-4 text-center text-xs font-semibold text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-xl py-2 px-3">
                  {error}
                </div>
              )}

              {/* Tactile Numeric Keypad */}
              <div className="grid grid-cols-3 gap-2.5">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                  <button
                    key={digit}
                    type="button"
                    onClick={() => handleDigit(digit)}
                    className="h-16 rounded-2xl bg-slate-800/90 hover:bg-slate-700 active:scale-95 text-2xl font-black text-white border border-slate-700/80 transition"
                  >
                    {digit}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setPin('');
                    setError('');
                  }}
                  className="h-16 rounded-2xl bg-slate-950 hover:bg-slate-800 active:scale-95 text-xs font-bold text-slate-400 border border-slate-800"
                >
                  LIMPIAR
                </button>
                <button
                  type="button"
                  onClick={() => handleDigit('0')}
                  className="h-16 rounded-2xl bg-slate-800/90 hover:bg-slate-700 active:scale-95 text-2xl font-black text-white border border-slate-700/80 transition"
                >
                  0
                </button>
                <button
                  type="button"
                  onClick={handleBackspace}
                  className="h-16 rounded-2xl bg-slate-950 hover:bg-slate-800 active:scale-95 flex items-center justify-center text-slate-300 border border-slate-800"
                  aria-label="Borrar dígito"
                >
                  <Delete className="w-6 h-6" />
                </button>
              </div>

              {/* Demo PINs helper */}
              <div className="mt-5 pt-4 border-t border-slate-800">
                <p className="text-[11px] text-slate-400 text-center mb-2">
                  PINes de prueba rápidos (seed):
                </p>
                <div className="flex flex-wrap justify-center gap-1.5">
                  {tenantOperadores.map((op) => (
                    <button
                      key={op.id}
                      type="button"
                      onClick={() => {
                        setPin(op.pin || '');
                        setMatchedOperator(op);
                      }}
                      className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700"
                    >
                      {op.nombre.split(' ')[0]}: <span className="font-mono font-bold text-emerald-400">{op.pin}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {mode === 'OPERADOR' && matchedOperator && (
            <div className="space-y-5">
              <div className="flex items-center justify-between bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-3.5">
                <div>
                  <p className="text-xs text-emerald-300 font-semibold">Operador verificado</p>
                  <p className="text-lg font-black text-white">{matchedOperator.nombre}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMatchedOperator(null);
                    setPin('');
                  }}
                  className="text-xs font-bold text-slate-300 underline"
                >
                  Cambiar
                </button>
              </div>

              {/* Selector Sede */}
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5 mb-2">
                  <Building2 className="w-4 h-4 text-emerald-400" />
                  1. Selecciona tu Sede
                </label>
                <div className="grid grid-cols-1 gap-2">
                  {tenantSedes.map((sede) => {
                    const allowed = isUserAllowedInSede(matchedOperator, sede.id);
                    const rest = normalizeRestrictions(matchedOperator.restricciones_horario);
                    return (
                      <button
                        key={sede.id}
                        type="button"
                        onClick={() => setSelectedSedeId(sede.id)}
                        className={`p-3.5 rounded-2xl border-2 text-left transition active:scale-[0.99] ${
                          effectiveSedeId === sede.id
                            ? 'border-emerald-400 bg-emerald-500/15 text-white'
                            : 'border-slate-800 bg-slate-950 text-slate-300'
                        }`}
                      >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-base">{sede.nombre}</span>
                            <span
                              className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                                rest.modalidad_sede === 'ROTATIVO'
                                  ? 'bg-amber-500/20 text-amber-300'
                                  : allowed
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-slate-800 text-slate-400'
                              }`}
                            >
                              {rest.modalidad_sede === 'ROTATIVO'
                                ? 'Rotativo'
                                : allowed
                                ? 'Sede fija'
                                : 'Otra sede'}
                            </span>
                          </div>
                          <div className="text-xs text-slate-400">{sede.direccion}</div>
                        </button>
                      );
                    })}
                </div>
              </div>

              {/* Selector Turno */}
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2 block">
                  2. Selecciona el Turno para Abrir Caja
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {SHIFT_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setSelectedShift(opt.value)}
                      className={`p-3 rounded-2xl border-2 flex flex-col items-center text-center gap-1 transition active:scale-95 ${
                        selectedShift === opt.value
                          ? 'border-emerald-400 bg-emerald-500/15 text-white'
                          : 'border-slate-800 bg-slate-950 text-slate-400'
                      }`}
                    >
                      <div className={selectedShift === opt.value ? 'text-emerald-400' : 'text-slate-500'}>
                        {opt.icon}
                      </div>
                      <span className="text-xs font-black">{opt.label}</span>
                      <span className="text-[10px] text-slate-400 leading-tight">{opt.horario}</span>
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={handleStartShift}
                className="w-full py-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] text-slate-950 font-black text-base shadow-lg shadow-emerald-500/20 transition"
              >
                ABRIR CAJA Y COMENZAR
              </button>
            </div>
          )}

          {mode === 'ADMIN' && (
            <form onSubmit={handleAdminSubmit} className="space-y-4">
              <div className="flex items-center gap-2 text-sky-400 mb-1">
                <Lock className="w-5 h-5" />
                <span className="text-sm font-bold">Panel Admin Parqueadero o Administrador Maestro</span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-400 mb-1.5">Usuario</label>
                <input
                  type="text"
                  value={adminUser}
                  onChange={(e) => setAdminUser(e.target.value)}
                  className="w-full px-4 py-3.5 rounded-2xl bg-slate-950 border border-slate-700 text-white font-semibold focus:outline-none focus:border-sky-400"
                  placeholder="admin"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-400 mb-1.5">Contraseña</label>
                <input
                  type="password"
                  value={adminPass}
                  onChange={(e) => setAdminPass(e.target.value)}
                  className="w-full px-4 py-3.5 rounded-2xl bg-slate-950 border border-slate-700 text-white font-semibold focus:outline-none focus:border-sky-400"
                  placeholder="••••••••"
                />
              </div>

              {error && (
                <div className="text-xs font-semibold text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-xl py-2 px-3">
                  {error}
                </div>
              )}

              <button
                type="submit"
                className="w-full py-4 rounded-2xl bg-sky-500 hover:bg-sky-400 active:scale-[0.98] text-slate-950 font-black text-base transition"
              >
                INGRESAR AL DASHBOARD
              </button>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setAdminUser('admin');
                    setAdminPass('admin123');
                  }}
                  className="text-xs text-slate-400 hover:text-sky-300 underline"
                >
                  Admin demo (admin / admin123)
                </button>
                <span className="text-slate-700">·</span>
                <button
                  type="button"
                  onClick={() => {
                    setAdminUser('maestro');
                    setAdminPass('maestro123');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-400 hover:text-indigo-300 underline"
                >
                  <Sparkles className="w-3 h-3" />
                  Maestro SaaS (maestro / maestro123)
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

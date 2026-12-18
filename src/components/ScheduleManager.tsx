import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  Plus,
  Printer,
  Save,
  Settings2,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import type {
  ColaboradorRestricciones,
  ConfiguracionHorarioSede,
  ModoHorario,
  ProgramacionMensual,
  Sede,
  ShiftSlotCode,
  Usuario,
} from '../types/parking';
import { DIAS_SEMANA } from '../utils/formatters';
import {
  buildRolesForCount,
  createDefaultScheduleConfig,
  exportScheduleToCsv,
  generateAllSedesMonthlySchedules,
  generateMonthlySchedule,
  MESES_NOMBRE,
  normalizeRestrictions,
  recalculateScheduleStats,
} from '../utils/scheduler';

interface ScheduleManagerProps {
  sedes: Sede[];
  sedeFilter: 'ALL' | string;
  usuarios: Usuario[];
  horariosConfig: ConfiguracionHorarioSede[];
  programaciones: ProgramacionMensual[];
  onSaveConfig: (config: ConfiguracionHorarioSede) => void;
  onUpdateRestrictions: (usuarioId: string, restricciones: ColaboradorRestricciones) => void;
  onSaveSchedule: (prog: ProgramacionMensual) => void;
  onSaveAllSchedules: (progs: ProgramacionMensual[]) => void;
  onNotify: (msg: string) => void;
}

type ScheduleSubView = 'CONFIG' | 'CONDICIONES' | 'CALENDARIO';

const DIAS_CORTOS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => Number(n) || 0);
  return h * 60 + m;
}

function minutesToTime(totalMin: number): string {
  const norm = ((totalMin % 1440) + 1440) % 1440;
  const h = Math.floor(norm / 60);
  const m = norm % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function summarizeRestrictions(r: ColaboradorRestricciones, sedes: Sede[]): string {
  const norm = normalizeRestrictions(r, sedes[0]?.id);
  const turnosTxt =
    norm.turnos_permitidos.length === 0 || norm.turnos_permitidos.length === 3
      ? 'Todos los turnos'
      : `Turnos: ${norm.turnos_permitidos.join(', ')}`;
  const noDiasTxt =
    norm.dias_no_disponibles.length === 0
      ? 'Sin días bloqueados'
      : `No: ${norm.dias_no_disponibles.map((d) => DIAS_CORTOS[d]).join(', ')}`;
  const rolesTxt =
    norm.roles_habilitados.length === 0 ? 'Cualquier rol' : norm.roles_habilitados.join('/');
  const sedeLabel = (id: string) =>
    sedes.find((s) => s.id === id)?.nombre.split(' - ')[0] || id;
  const sedesTxt =
    norm.modalidad_sede === 'SEDE_FIJA'
      ? `Fijo: ${sedeLabel(norm.sede_principal_id || norm.sedes_permitidas[0] || sedes[0]?.id || 'sede-1')}`
      : norm.sedes_permitidas.length === 0
      ? 'Rotativo (Todas)'
      : `Rotativo (${norm.sedes_permitidas.map(sedeLabel).join(', ')})`;
  return `${sedesTxt} · ${turnosTxt} · ${noDiasTxt} · ${rolesTxt} · Máx ${norm.max_turnos_semana}/sem`;
}

export const ScheduleManager: React.FC<ScheduleManagerProps> = ({
  sedes,
  sedeFilter,
  usuarios,
  horariosConfig,
  programaciones,
  onSaveConfig,
  onUpdateRestrictions,
  onSaveSchedule,
  onSaveAllSchedules,
  onNotify,
}) => {
  const [selectedSedeId, setSelectedSedeId] = useState<string>(
    sedeFilter !== 'ALL' ? sedeFilter : sedes[0]?.id || 'sede-1'
  );
  const [currentYear] = useState<number>(() => new Date().getFullYear());
  const [selectedYear, setSelectedYear] = useState<number>(() => new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(() => new Date().getMonth() + 1);
  const [subView, setSubView] = useState<ScheduleSubView>('CONFIG');
  const [newRoleInput, setNewRoleInput] = useState('');

  const effectiveSedeId = sedeFilter !== 'ALL' ? sedeFilter : selectedSedeId;

  const savedConfig = useMemo(
    () =>
      horariosConfig.find((h) => h.sede_id === effectiveSedeId) ||
      createDefaultScheduleConfig(effectiveSedeId, 'HORARIO_FIJO'),
    [horariosConfig, effectiveSedeId]
  );

  const [draftConfigsBySede, setDraftConfigsBySede] = useState<
    Record<string, ConfiguracionHorarioSede>
  >({});

  const draftConfig = draftConfigsBySede[effectiveSedeId] || savedConfig;

  const setDraftConfig = (
    updater:
      | ConfiguracionHorarioSede
      | ((prev: ConfiguracionHorarioSede) => ConfiguracionHorarioSede)
  ) => {
    setDraftConfigsBySede((prev) => {
      const current = prev[effectiveSedeId] || savedConfig;
      const next = typeof updater === 'function' ? updater(current) : updater;
      return { ...prev, [effectiveSedeId]: next };
    });
  };

  const currentSede = useMemo(
    () => sedes.find((s) => s.id === effectiveSedeId) || sedes[0],
    [sedes, effectiveSedeId]
  );

  const operadores = useMemo(
    () => usuarios.filter((u) => u.rol === 'OPERADOR'),
    [usuarios]
  );

  const activeSchedule = useMemo(
    () =>
      programaciones.find(
        (p) =>
          p.sede_id === effectiveSedeId && p.anio === selectedYear && p.mes === selectedMonth
      ) || null,
    [programaciones, effectiveSedeId, selectedYear, selectedMonth]
  );

  const handleModeChange = (modo: ModoHorario) => {
    const preset = createDefaultScheduleConfig(effectiveSedeId, modo);
    setDraftConfig({
      ...preset,
      catalogo_roles: draftConfig.catalogo_roles,
      dias_operacion: draftConfig.dias_operacion,
      evitar_doble_turno_mismo_dia: draftConfig.evitar_doble_turno_mismo_dia,
      evitar_noche_a_manana: draftConfig.evitar_noche_a_manana,
      equilibrar_fines_de_semana: draftConfig.equilibrar_fines_de_semana,
    });
  };

  const handleSplitFixedSchedule = (numTurnos: 1 | 2) => {
    const startMin = timeToMinutes(draftConfig.hora_apertura || '06:00');
    let endMin = timeToMinutes(draftConfig.hora_cierre || '20:00');
    if (endMin <= startMin) endMin += 1440;
    const midMin = Math.round((startMin + endMin) / 2);

    setDraftConfig((prev) => ({
      ...prev,
      modo: 'HORARIO_FIJO',
      turnos: prev.turnos.map((t) => {
        if (t.codigo === 'A') {
          return {
            ...t,
            activo: true,
            hora_inicio: minutesToTime(startMin),
            hora_fin: numTurnos === 1 ? minutesToTime(endMin) : minutesToTime(midMin),
            nombre: numTurnos === 1 ? 'Turno A · Jornada Única' : 'Turno A · Apertura',
          };
        }
        if (t.codigo === 'B') {
          return {
            ...t,
            activo: numTurnos === 2,
            hora_inicio: minutesToTime(midMin),
            hora_fin: minutesToTime(endMin),
            nombre: 'Turno B · Cierre',
          };
        }
        return { ...t, activo: false };
      }),
    }));
  };

  const handleToggleDayOperation = (dayIndex: number) => {
    setDraftConfig((prev) => {
      const exists = prev.dias_operacion.includes(dayIndex);
      const next = exists
        ? prev.dias_operacion.filter((d) => d !== dayIndex)
        : [...prev.dias_operacion, dayIndex].sort((a, b) => a - b);
      return { ...prev, dias_operacion: next };
    });
  };

  const handleTurnoChange = (
    codigo: ShiftSlotCode,
    updater: (prev: ConfiguracionHorarioSede['turnos'][number]) => ConfiguracionHorarioSede['turnos'][number]
  ) => {
    setDraftConfig((prev) => ({
      ...prev,
      turnos: prev.turnos.map((t) => (t.codigo === codigo ? updater(t) : t)),
    }));
  };

  const handleAddCatalogRole = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newRoleInput.trim();
    if (!clean) return;
    if (draftConfig.catalogo_roles.some((r) => r.toLowerCase() === clean.toLowerCase())) {
      setNewRoleInput('');
      return;
    }
    setDraftConfig((prev) => ({
      ...prev,
      catalogo_roles: [...prev.catalogo_roles, clean],
    }));
    setNewRoleInput('');
  };

  const handleSaveConfig = () => {
    onSaveConfig(draftConfig);
    onNotify(`Horario de ${currentSede?.nombre || effectiveSedeId} guardado.`);
  };

  const otherSedesWithSchedule = useMemo(
    () =>
      programaciones
        .filter(
          (p) =>
            p.sede_id !== effectiveSedeId &&
            p.anio === selectedYear &&
            p.mes === selectedMonth
        )
        .map((p) => sedes.find((s) => s.id === p.sede_id)?.nombre || p.sede_id),
    [programaciones, sedes, effectiveSedeId, selectedYear, selectedMonth]
  );

  const handleGenerateMonthlySchedule = () => {
    const activeTurnos = draftConfig.turnos.filter((t) => t.activo);
    if (activeTurnos.length === 0) {
      onNotify('Activa al menos un turno (A, B o C) para generar la programación.');
      return;
    }
    if (draftConfig.dias_operacion.length === 0) {
      onNotify('Selecciona al menos un día de operación.');
      return;
    }
    onSaveConfig(draftConfig);
    const generated = generateMonthlySchedule({
      config: draftConfig,
      usuarios,
      anio: selectedYear,
      mes: selectedMonth,
      otherSchedules: programaciones,
      sedes,
    });
    onSaveSchedule(generated);
    setSubView('CALENDARIO');
    onNotify(
      `Programación de ${currentSede?.nombre || effectiveSedeId} (${MESES_NOMBRE[selectedMonth - 1]} ${selectedYear}) generada: ${generated.puestos_cubiertos}/${generated.total_puestos} puestos.`
    );
  };

  const handleGenerateAllSedes = () => {
    onSaveConfig(draftConfig);
    const mergedConfigs = horariosConfig.some((h) => h.sede_id === draftConfig.sede_id)
      ? horariosConfig.map((h) => (h.sede_id === draftConfig.sede_id ? draftConfig : h))
      : [...horariosConfig, draftConfig];
    const generatedAll = generateAllSedesMonthlySchedules({
      sedes,
      configs: mergedConfigs,
      usuarios,
      anio: selectedYear,
      mes: selectedMonth,
    });
    onSaveAllSchedules(generatedAll);
    setSubView('CALENDARIO');
    const totalCub = generatedAll.reduce((a, p) => a + p.puestos_cubiertos, 0);
    const totalReq = generatedAll.reduce((a, p) => a + p.total_puestos, 0);
    onNotify(
      `Programación multisede creada para ${generatedAll.length} sedes (${totalCub}/${totalReq} puestos cubiertos sin cruces).`
    );
  };

  const handleManualReassign = (
    diaMes: number,
    turnoCodigo: ShiftSlotCode,
    puestoIndex: number,
    newUserId: string
  ) => {
    if (!activeSchedule) return;
    const chosenUser = newUserId ? usuarios.find((u) => u.id === newUserId) || null : null;

    const updated: ProgramacionMensual = {
      ...activeSchedule,
      dias: activeSchedule.dias.map((d) => {
        if (d.dia_mes !== diaMes) return d;
        return {
          ...d,
          turnos: d.turnos.map((t) => {
            if (t.turno_codigo !== turnoCodigo) return t;
            return {
              ...t,
              puestos: t.puestos.map((p) =>
                p.puesto_index === puestoIndex
                  ? {
                      ...p,
                      usuario_id: chosenUser ? chosenUser.id : null,
                      usuario_nombre: chosenUser ? chosenUser.nombre : null,
                    }
                  : p
              ),
            };
          }),
        };
      }),
    };

    const recalculated = recalculateScheduleStats(
      updated,
      usuarios,
      draftConfig,
      programaciones,
      sedes
    );
    onSaveSchedule(recalculated);
  };

  const handleExportCsv = () => {
    if (!activeSchedule) return;
    const csv = exportScheduleToCsv(activeSchedule, currentSede?.nombre || effectiveSedeId);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `PARKITY_Programacion_${effectiveSedeId}_${selectedYear}_${String(selectedMonth).padStart(2, '0')}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    onNotify('Programación exportada a CSV (compatible con Excel).');
  };

  const updateOpRestriction = (
    op: Usuario,
    updater: (prev: ColaboradorRestricciones) => ColaboradorRestricciones
  ) => {
    const base = normalizeRestrictions(op.restricciones_horario, sedes[0]?.id);
    onUpdateRestrictions(op.id, updater(base));
  };

  const coveragePct = activeSchedule && activeSchedule.total_puestos > 0
    ? Math.round((activeSchedule.puestos_cubiertos / activeSchedule.total_puestos) * 100)
    : 0;

  return (
    <div className="space-y-5">
      {/* Barra superior del módulo */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
              <CalendarDays className="w-5 h-5 text-emerald-400" />
              Horarios, Roles y Programación Mensual
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Define el horario del parqueadero (fijo o 24h), personal por turno, roles y restricciones por colaborador.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleGenerateMonthlySchedule}
              className="px-4 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-emerald-950/50 transition"
            >
              <Sparkles className="w-4 h-4" />
              Crear Programación Mensual
            </button>
            {sedes.filter((s) => s.activa).length > 1 && (
              <button
                type="button"
                onClick={handleGenerateAllSedes}
                className="px-4 py-3 rounded-2xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs sm:text-sm flex items-center gap-2 transition"
              >
                <Sparkles className="w-4 h-4" />
                Programar Todas las Sedes
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-400 mb-1">Sede</label>
            <select
              value={effectiveSedeId}
              disabled={sedeFilter !== 'ALL'}
              onChange={(e) => setSelectedSedeId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-bold disabled:opacity-70"
            >
              {sedes.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nombre}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-400 mb-1">Mes</label>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-bold"
            >
              {MESES_NOMBRE.map((nombre, idx) => (
                <option key={nombre} value={idx + 1}>
                  {nombre}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-400 mb-1">Año</label>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-bold"
            >
              {[currentYear - 1, currentYear, currentYear + 1].map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Sub-navegación */}
        <div className="flex flex-wrap gap-2 pt-1">
          {[
            { id: 'CONFIG' as ScheduleSubView, label: '1. Configuración del Horario', icon: Settings2 },
            { id: 'CONDICIONES' as ScheduleSubView, label: '2. Condiciones por Colaborador', icon: ShieldCheck },
            {
              id: 'CALENDARIO' as ScheduleSubView,
              label: `3. Programación Mensual${activeSchedule ? ' ✓' : ''}`,
              icon: CalendarDays,
            },
          ].map((item) => {
            const Icon = item.icon;
            const active = subView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubView(item.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                  active
                    ? 'bg-sky-500 text-slate-950'
                    : 'bg-slate-950 text-slate-300 border border-slate-800 hover:border-slate-600'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ==================== SUB-VISTA 1: CONFIGURACIÓN DEL HORARIO ==================== */}
      {subView === 'CONFIG' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Tipo de horario y reglas generales */}
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-4">
              <h3 className="font-black text-sm text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-sky-400" />
                Horario de Operación ({currentSede?.nombre})
              </h3>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleModeChange('HORARIO_FIJO')}
                  className={`p-3 rounded-2xl border text-left transition ${
                    draftConfig.modo === 'HORARIO_FIJO'
                      ? 'bg-emerald-500/15 border-emerald-400 text-emerald-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  <div className="text-xs font-black">Horario Fijo</div>
                  <div className="text-[11px] opacity-80 mt-0.5">Ej. 06:00 a 20:00</div>
                </button>
                <button
                  type="button"
                  onClick={() => handleModeChange('24_HORAS')}
                  className={`p-3 rounded-2xl border text-left transition ${
                    draftConfig.modo === '24_HORAS'
                      ? 'bg-sky-500/15 border-sky-400 text-sky-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  <div className="text-xs font-black">24 Horas</div>
                  <div className="text-[11px] opacity-80 mt-0.5">3 turnos continuos</div>
                </button>
              </div>

              {draftConfig.modo === 'HORARIO_FIJO' && (
                <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3.5 space-y-3">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 mb-1">
                        Hora Apertura
                      </label>
                      <input
                        type="time"
                        value={draftConfig.hora_apertura}
                        onChange={(e) =>
                          setDraftConfig((prev) => ({ ...prev, hora_apertura: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 mb-1">
                        Hora Cierre
                      </label>
                      <input
                        type="time"
                        value={draftConfig.hora_cierre}
                        onChange={(e) =>
                          setDraftConfig((prev) => ({ ...prev, hora_cierre: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs font-bold"
                      />
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleSplitFixedSchedule(1)}
                      className="flex-1 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-slate-200"
                    >
                      1 turno completo
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSplitFixedSchedule(2)}
                      className="flex-1 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-slate-200"
                    >
                      Dividir en 2 turnos
                    </button>
                  </div>
                </div>
              )}

              {/* Días de operación */}
              <div>
                <label className="block text-xs font-bold text-slate-400 mb-2">
                  Días de operación del parqueadero
                </label>
                <div className="grid grid-cols-7 gap-1">
                  {DIAS_CORTOS.map((d, idx) => {
                    const active = draftConfig.dias_operacion.includes(idx);
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => handleToggleDayOperation(idx)}
                        className={`py-2 rounded-xl text-[11px] font-black transition ${
                          active
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-slate-950 border border-slate-800 text-slate-500'
                        }`}
                      >
                        {d}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Catálogo de roles */}
              <div>
                <label className="block text-xs font-bold text-slate-400 mb-1.5">
                  Roles disponibles en turnos múltiples
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {draftConfig.catalogo_roles.map((r) => (
                    <span
                      key={r}
                      className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-[11px] font-bold text-sky-300"
                    >
                      {r}
                    </span>
                  ))}
                </div>
                <form onSubmit={handleAddCatalogRole} className="flex gap-1.5">
                  <input
                    type="text"
                    value={newRoleInput}
                    onChange={(e) => setNewRoleInput(e.target.value)}
                    placeholder="Agregar rol (ej. Vigilante)"
                    className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs"
                  />
                  <button
                    type="submit"
                    className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Rol
                  </button>
                </form>
              </div>

              {/* Reglas automáticas */}
              <div className="space-y-2 pt-2 border-t border-slate-800">
                <div className="text-xs font-bold text-slate-400">Reglas del generador automático</div>
                <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftConfig.evitar_doble_turno_mismo_dia}
                    onChange={(e) =>
                      setDraftConfig((prev) => ({
                        ...prev,
                        evitar_doble_turno_mismo_dia: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 accent-emerald-500"
                  />
                  Evitar doble turno el mismo día
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftConfig.evitar_noche_a_manana}
                    onChange={(e) =>
                      setDraftConfig((prev) => ({
                        ...prev,
                        evitar_noche_a_manana: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 accent-emerald-500"
                  />
                  Evitar Turno C (noche) seguido de Turno A (mañana)
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftConfig.equilibrar_fines_de_semana}
                    onChange={(e) =>
                      setDraftConfig((prev) => ({
                        ...prev,
                        equilibrar_fines_de_semana: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 accent-emerald-500"
                  />
                  Equilibrar domingos y sábados entre colaboradores
                </label>
              </div>

              <button
                type="button"
                onClick={handleSaveConfig}
                className="w-full py-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs flex items-center justify-center gap-2"
              >
                <Save className="w-4 h-4" />
                Guardar Configuración de Horario
              </button>
            </div>

            {/* Tarjetas de Turnos A / B / C */}
            <div className="lg:col-span-2 space-y-4">
              {draftConfig.turnos.map((turno) => {
                const roles = buildRolesForCount(
                  turno.cantidad_personal,
                  turno.roles_requeridos,
                  draftConfig.catalogo_roles
                );

                return (
                  <div
                    key={turno.codigo}
                    className={`rounded-3xl border p-5 transition ${
                      turno.activo
                        ? 'bg-slate-900 border-slate-700'
                        : 'bg-slate-900/40 border-slate-800/70 opacity-70'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={turno.activo}
                          onChange={(e) =>
                            handleTurnoChange(turno.codigo, (prev) => ({
                              ...prev,
                              activo: e.target.checked,
                            }))
                          }
                          className="w-5 h-5 accent-emerald-500"
                        />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-300 font-mono text-xs font-black">
                              TURNO {turno.codigo}
                            </span>
                            <input
                              type="text"
                              value={turno.nombre}
                              onChange={(e) =>
                                handleTurnoChange(turno.codigo, (prev) => ({
                                  ...prev,
                                  nombre: e.target.value,
                                }))
                              }
                              className="bg-transparent border-b border-slate-700 focus:border-emerald-400 outline-none text-sm font-black text-white px-1 py-0.5"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <input
                          type="time"
                          value={turno.hora_inicio}
                          onChange={(e) =>
                            handleTurnoChange(turno.codigo, (prev) => ({
                              ...prev,
                              hora_inicio: e.target.value,
                            }))
                          }
                          className="px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs font-bold text-white"
                        />
                        <span className="text-xs text-slate-500">a</span>
                        <input
                          type="time"
                          value={turno.hora_fin}
                          onChange={(e) =>
                            handleTurnoChange(turno.codigo, (prev) => ({
                              ...prev,
                              hora_fin: e.target.value,
                            }))
                          }
                          className="px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs font-bold text-white"
                        />
                      </div>
                    </div>

                    {turno.activo && (
                      <div className="space-y-3 pt-3 border-t border-slate-800">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5 text-emerald-400" />
                            Colaboradores en este turno:
                          </span>
                          <div className="inline-flex bg-slate-950 p-1 rounded-xl border border-slate-800">
                            {[1, 2, 3, 4, 5].map((n) => (
                              <button
                                key={n}
                                type="button"
                                onClick={() =>
                                  handleTurnoChange(turno.codigo, (prev) => ({
                                    ...prev,
                                    cantidad_personal: n,
                                    roles_requeridos: buildRolesForCount(
                                      n,
                                      prev.roles_requeridos,
                                      draftConfig.catalogo_roles
                                    ),
                                  }))
                                }
                                className={`px-3 py-1 rounded-lg text-xs font-black transition ${
                                  turno.cantidad_personal === n
                                    ? 'bg-emerald-500 text-slate-950'
                                    : 'text-slate-400 hover:text-white'
                                }`}
                              >
                                {n}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                          {roles.map((rol, idx) => (
                            <div
                              key={`${turno.codigo}-puesto-${idx}`}
                              className="bg-slate-950 border border-slate-800 rounded-2xl p-3"
                            >
                              <div className="text-[11px] font-bold text-slate-400 mb-1">
                                Puesto {idx + 1}
                              </div>
                              {turno.cantidad_personal === 1 ? (
                                <div className="text-xs font-black text-emerald-300 py-1">
                                  Operador Único
                                </div>
                              ) : (
                                <select
                                  value={rol}
                                  onChange={(e) => {
                                    const nextRoles = [...roles];
                                    nextRoles[idx] = e.target.value;
                                    handleTurnoChange(turno.codigo, (prev) => ({
                                      ...prev,
                                      roles_requeridos: nextRoles,
                                    }));
                                  }}
                                  className="w-full px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs font-bold"
                                >
                                  {draftConfig.catalogo_roles.map((catRole) => (
                                    <option key={catRole} value={catRole}>
                                      {catRole}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ==================== SUB-VISTA 2: CONDICIONES POR COLABORADOR ==================== */}
      {subView === 'CONDICIONES' && (
        <div className="space-y-3">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-black text-sm text-white">
                Restricciones y Disponibilidad por Colaborador ({operadores.filter((o) => o.activo).length} activos)
              </h3>
              <p className="text-xs text-slate-400">
                Configura qué turnos puede hacer cada persona, qué días NO trabaja y qué roles desempeña antes de crear la programación mensual.
              </p>
            </div>
            <button
              type="button"
              onClick={handleGenerateMonthlySchedule}
              className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-1.5"
            >
              <Sparkles className="w-4 h-4" />
              Generar Mes con Estas Reglas
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {operadores.map((op) => {
              const r = normalizeRestrictions(op.restricciones_horario, sedes[0]?.id);
              return (
                <div
                  key={op.id}
                  className={`bg-slate-900 border rounded-3xl p-4 space-y-3.5 ${
                    op.activo ? 'border-slate-800' : 'border-slate-800/60 opacity-60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-black text-sm text-white">{op.nombre}</span>
                        {op.cargo && (
                          <span className="px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 text-[10px] font-bold">
                            {op.cargo}
                          </span>
                        )}
                        {!op.activo && (
                          <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 text-[10px] font-bold">
                            INACTIVO
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1">
                        {summarizeRestrictions(r, sedes)}
                      </p>
                    </div>
                  </div>

                  {/* Turnos permitidos */}
                  <div>
                    <div className="text-[11px] font-bold text-slate-400 mb-1.5">
                      Turnos permitidos (A, B, C)
                    </div>
                    <div className="flex gap-2">
                      {(['A', 'B', 'C'] as ShiftSlotCode[]).map((code) => {
                        const allowed =
                          r.turnos_permitidos.length === 0 || r.turnos_permitidos.includes(code);
                        return (
                          <button
                            key={code}
                            type="button"
                            onClick={() =>
                              updateOpRestriction(op, (prev) => {
                                const base: ShiftSlotCode[] =
                                  prev.turnos_permitidos.length === 0
                                    ? ['A', 'B', 'C']
                                    : prev.turnos_permitidos;
                                const next = base.includes(code)
                                  ? base.filter((c) => c !== code)
                                  : [...base, code].sort();
                                return {
                                  ...prev,
                                  turnos_permitidos: next.length === 0 ? [code] : next,
                                };
                              })
                            }
                            className={`flex-1 py-2 rounded-xl text-xs font-black border transition ${
                              allowed
                                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                                : 'bg-slate-950 border-slate-800 text-slate-500'
                            }`}
                          >
                            Turno {code}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Días que NO trabaja */}
                  <div>
                    <div className="text-[11px] font-bold text-slate-400 mb-1.5">
                      Días que NO trabaja (clic para bloquear)
                    </div>
                    <div className="grid grid-cols-7 gap-1">
                      {DIAS_CORTOS.map((d, idx) => {
                        const blocked = r.dias_no_disponibles.includes(idx);
                        return (
                          <button
                            key={d}
                            type="button"
                            onClick={() =>
                              updateOpRestriction(op, (prev) => ({
                                ...prev,
                                dias_no_disponibles: prev.dias_no_disponibles.includes(idx)
                                  ? prev.dias_no_disponibles.filter((x) => x !== idx)
                                  : [...prev.dias_no_disponibles, idx].sort((a, b) => a - b),
                              }))
                            }
                            className={`py-1.5 rounded-xl text-[11px] font-black border transition ${
                              blocked
                                ? 'bg-rose-500/20 border-rose-500 text-rose-300'
                                : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                            }`}
                          >
                            {blocked ? `✕ ${d}` : d}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Roles habilitados */}
                  <div>
                    <div className="text-[11px] font-bold text-slate-400 mb-1.5">
                      Roles habilitados (vacío = cualquiera)
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {draftConfig.catalogo_roles.map((role) => {
                        const selected = r.roles_habilitados.includes(role);
                        return (
                          <button
                            key={role}
                            type="button"
                            onClick={() =>
                              updateOpRestriction(op, (prev) => ({
                                ...prev,
                                roles_habilitados: prev.roles_habilitados.includes(role)
                                  ? prev.roles_habilitados.filter((x) => x !== role)
                                  : [...prev.roles_habilitados, role],
                              }))
                            }
                            className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition ${
                              selected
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

                  {/* Máximo semanal y modalidad de sede */}
                  <div className="space-y-2.5 pt-1 border-t border-slate-800/80">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-400 mb-1">
                          Máx. turnos / semana
                        </label>
                        <select
                          value={r.max_turnos_semana}
                          onChange={(e) =>
                            updateOpRestriction(op, (prev) => ({
                              ...prev,
                              max_turnos_semana: Number(e.target.value),
                            }))
                          }
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-bold"
                        >
                          {[4, 5, 6, 7].map((n) => (
                            <option key={n} value={n}>
                              Hasta {n} turnos/sem
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-400 mb-1">
                          Modalidad de Sede
                        </label>
                        <div className="grid grid-cols-2 gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              updateOpRestriction(op, (prev) => {
                                const fija =
                                  prev.sede_principal_id || sedes[0]?.id || 'sede-1';
                                return {
                                  ...prev,
                                  modalidad_sede: 'SEDE_FIJA',
                                  sede_principal_id: fija,
                                  sedes_permitidas: [fija],
                                };
                              })
                            }
                            className={`py-2 rounded-xl text-[11px] font-black border ${
                              r.modalidad_sede === 'SEDE_FIJA'
                                ? 'bg-indigo-500/20 border-indigo-400 text-indigo-300'
                                : 'bg-slate-950 border-slate-800 text-slate-400'
                            }`}
                          >
                            Sede Fija
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateOpRestriction(op, (prev) => ({
                                ...prev,
                                modalidad_sede: 'ROTATIVO',
                                sede_principal_id: '',
                                sedes_permitidas: [],
                              }))
                            }
                            className={`py-2 rounded-xl text-[11px] font-black border ${
                              r.modalidad_sede === 'ROTATIVO'
                                ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                                : 'bg-slate-950 border-slate-800 text-slate-400'
                            }`}
                          >
                            Rotativo
                          </button>
                        </div>
                      </div>
                    </div>

                    {r.modalidad_sede === 'SEDE_FIJA' ? (
                      <select
                        value={r.sede_principal_id || r.sedes_permitidas[0] || sedes[0]?.id || 'sede-1'}
                        onChange={(e) =>
                          updateOpRestriction(op, (prev) => ({
                            ...prev,
                            modalidad_sede: 'SEDE_FIJA',
                            sede_principal_id: e.target.value,
                            sedes_permitidas: [e.target.value],
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-bold"
                      >
                        {sedes.map((s) => (
                          <option key={s.id} value={s.id}>
                            Solo {s.nombre}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-slate-400 mr-1">
                          Sedes donde rota (vacío = todas):
                        </span>
                        {sedes.map((s) => {
                          const checked = r.sedes_permitidas.includes(s.id);
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() =>
                                updateOpRestriction(op, (prev) => ({
                                  ...prev,
                                  modalidad_sede: 'ROTATIVO',
                                  sedes_permitidas: prev.sedes_permitidas.includes(s.id)
                                    ? prev.sedes_permitidas.filter((x) => x !== s.id)
                                    : [...prev.sedes_permitidas, s.id],
                                }))
                              }
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                                checked
                                  ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                                  : 'bg-slate-950 border-slate-800 text-slate-400'
                              }`}
                            >
                              {s.nombre.split(' - ')[0]}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== SUB-VISTA 3: CALENDARIO MENSUAL ==================== */}
      {subView === 'CALENDARIO' && (
        <div className="space-y-4">
          {!activeSchedule ? (
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center space-y-3">
              <CalendarDays className="w-10 h-10 text-emerald-400 mx-auto" />
              <h3 className="text-base font-black text-white">
                No hay programación generada para {MESES_NOMBRE[selectedMonth - 1]} {selectedYear}
              </h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Revisa la configuración del horario y las restricciones de cada colaborador, luego presiona el botón para crear la malla automática del mes.
              </p>
              <button
                type="button"
                onClick={handleGenerateMonthlySchedule}
                className="px-5 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs inline-flex items-center gap-2"
              >
                <Sparkles className="w-4 h-4" />
                Crear Programación Mensual Ahora
              </button>
            </div>
          ) : (
            <>
              {/* KPIs de Cobertura y Acciones */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                  <div className="text-xs text-slate-400">Cobertura del Mes</div>
                  <div className="text-2xl font-black text-emerald-400 mt-1">
                    {coveragePct}%
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {activeSchedule.puestos_cubiertos} / {activeSchedule.total_puestos} puestos cubiertos
                  </div>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                  <div className="text-xs text-slate-400">Modo del Parqueadero</div>
                  <div className="text-lg font-black text-white mt-1">
                    {activeSchedule.modo === '24_HORAS' ? '24 Horas' : 'Horario Fijo'}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {currentSede?.nombre} · {MESES_NOMBRE[activeSchedule.mes - 1]} {activeSchedule.anio}
                  </div>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                  <div className="text-xs text-slate-400">Puestos sin cubrir / Alertas</div>
                  <div
                    className={`text-2xl font-black mt-1 ${
                      activeSchedule.alertas.length > 0 ? 'text-amber-400' : 'text-emerald-400'
                    }`}
                  >
                    {activeSchedule.alertas.length}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {activeSchedule.alertas.length === 0
                      ? 'Malla completa sin huecos'
                      : 'Revisa las alertas abajo'}
                  </div>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="w-full py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-xs font-black flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Exportar CSV (Excel)
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Imprimir Malla
                  </button>
                </div>
              </div>

              {/* Aviso de coordinación entre sedes */}
              {otherSedesWithSchedule.length > 0 && (
                <div className="bg-sky-950/30 border border-sky-500/40 rounded-2xl px-4 py-3 text-xs text-sky-200 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-sky-400 shrink-0" />
                  <span>
                    <strong>Coordinación multisede activa:</strong> los colaboradores rotativos respetan automáticamente sus turnos ya programados en{' '}
                    <strong>{otherSedesWithSchedule.join(', ')}</strong>.
                  </span>
                </div>
              )}

              {/* Alertas */}
              {activeSchedule.alertas.length > 0 && (
                <div className="bg-amber-950/30 border border-amber-500/40 rounded-2xl p-4">
                  <div className="flex items-center gap-2 text-amber-300 font-black text-xs mb-2">
                    <AlertTriangle className="w-4 h-4" />
                    Turnos sin cubrir por restricciones ({activeSchedule.alertas.length})
                  </div>
                  <div className="max-h-32 overflow-y-auto space-y-1 text-xs text-amber-100/90">
                    {activeSchedule.alertas.slice(0, 12).map((a, i) => (
                      <div key={i}>• {a}</div>
                    ))}
                    {activeSchedule.alertas.length > 12 && (
                      <div className="text-amber-300 font-bold">
                        ... y {activeSchedule.alertas.length - 12} más.
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Resumen Mensual por Colaborador */}
              <div className="bg-slate-900 border border-slate-800 rounded-3xl p-4 sm:p-5 overflow-x-auto">
                <h3 className="font-black text-sm text-white mb-3 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  Resumen de Turnos por Colaborador ({MESES_NOMBRE[activeSchedule.mes - 1]} {activeSchedule.anio})
                </h3>
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2 pr-3">Colaborador</th>
                      <th className="py-2 px-2 text-center">Total Turnos</th>
                      {sedes.length > 1 && (
                        <th className="py-2 px-2 text-center">Otras Sedes</th>
                      )}
                      <th className="py-2 px-2 text-center">Turno A</th>
                      <th className="py-2 px-2 text-center">Turno B</th>
                      <th className="py-2 px-2 text-center">Turno C</th>
                      <th className="py-2 px-2 text-center">Sáb/Dom</th>
                      <th className="py-2 pl-2 text-center">Días Libres</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {activeSchedule.resumen.map((r) => (
                      <tr key={r.usuario_id}>
                        <td className="py-2 pr-3 font-bold text-white">{r.nombre}</td>
                        <td className="py-2 px-2 text-center font-black text-emerald-400">
                          {r.total_turnos}
                        </td>
                        {sedes.length > 1 && (
                          <td className="py-2 px-2 text-center text-amber-300 font-bold">
                            {r.turnos_otras_sedes || 0}
                          </td>
                        )}
                        <td className="py-2 px-2 text-center text-slate-300">{r.por_turno.A}</td>
                        <td className="py-2 px-2 text-center text-slate-300">{r.por_turno.B}</td>
                        <td className="py-2 px-2 text-center text-slate-300">{r.por_turno.C}</td>
                        <td className="py-2 px-2 text-center text-sky-300 font-bold">
                          {r.fines_de_semana}
                        </td>
                        <td className="py-2 pl-2 text-center text-slate-400">{r.dias_libres}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Calendario día por día */}
              <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden">
                <div className="p-4 border-b border-slate-800 flex items-center justify-between gap-2">
                  <h3 className="font-black text-sm text-white">
                    Malla Diaria Editable (puedes ajustar manualmente cualquier puesto)
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    Los cambios se guardan automáticamente
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="bg-slate-950 border-b border-slate-800 text-slate-400">
                        <th className="p-3 whitespace-nowrap">Día / Fecha</th>
                        {(activeSchedule.dias.find((d) => d.abierto)?.turnos || []).map((t) => (
                          <th key={t.turno_codigo} className="p-3 min-w-[210px]">
                            <div className="font-black text-white">{t.turno_nombre}</div>
                            <div className="text-[10px] text-slate-500">
                              {t.hora_inicio} – {t.hora_fin}
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {activeSchedule.dias.map((dia) => {
                        const isWeekend = dia.dia_semana === 0 || dia.dia_semana === 6;
                        return (
                          <tr
                            key={dia.fecha}
                            className={isWeekend ? 'bg-slate-950/60' : 'bg-slate-900/30'}
                          >
                            <td className="p-3 align-top whitespace-nowrap">
                              <div
                                className={`font-black ${
                                  isWeekend ? 'text-sky-300' : 'text-white'
                                }`}
                              >
                                {String(dia.dia_mes).padStart(2, '0')} · {DIAS_SEMANA[dia.dia_semana]}
                              </div>
                              <div className="text-[10px] text-slate-500">{dia.fecha}</div>
                            </td>

                            {!dia.abierto ? (
                              <td
                                colSpan={
                                  Math.max(
                                    1,
                                    activeSchedule.dias.find((d) => d.abierto)?.turnos.length || 1
                                  )
                                }
                                className="p-3 text-slate-500 italic"
                              >
                                Parqueadero cerrado este día según configuración
                              </td>
                            ) : (
                              dia.turnos.map((turno) => (
                                <td key={turno.turno_codigo} className="p-2.5 align-top space-y-1.5">
                                  {turno.puestos.map((puesto) => (
                                    <div
                                      key={puesto.puesto_index}
                                      className={`rounded-xl p-2 border ${
                                        !puesto.usuario_id
                                          ? 'bg-rose-950/30 border-rose-500/40'
                                          : puesto.conflicto
                                          ? 'bg-amber-950/30 border-amber-500/40'
                                          : 'bg-slate-950 border-slate-800'
                                      }`}
                                    >
                                      <div className="flex items-center justify-between gap-1 mb-1">
                                        <span className="text-[10px] font-black uppercase text-sky-300">
                                          {puesto.rol_requerido}
                                        </span>
                                        {puesto.conflicto && (
                                          <span
                                            title={puesto.conflicto}
                                            className="text-[9px] font-bold text-amber-300 truncate max-w-[120px]"
                                          >
                                            ⚠ {puesto.conflicto}
                                          </span>
                                        )}
                                      </div>
                                      <select
                                        value={puesto.usuario_id || ''}
                                        onChange={(e) =>
                                          handleManualReassign(
                                            dia.dia_mes,
                                            turno.turno_codigo,
                                            puesto.puesto_index,
                                            e.target.value
                                          )
                                        }
                                        className="w-full px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs font-semibold"
                                      >
                                        <option value="">-- Sin asignar --</option>
                                        {operadores
                                          .filter((o) => o.activo)
                                          .map((op) => (
                                            <option key={op.id} value={op.id}>
                                              {op.nombre}
                                            </option>
                                          ))}
                                      </select>
                                    </div>
                                  ))}
                                </td>
                              ))
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};

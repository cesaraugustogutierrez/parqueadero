import React, { useState } from 'react';
import {
  Bike,
  Calculator,
  Car,
  CheckCircle2,
  Clock,
  HardHat,
  Plus,
  Save,
  Tag,
  Zap,
} from 'lucide-react';
import type { BillingMode, VehicleTariffConfig } from '../types/parking';
import { formatCOP } from '../utils/formatters';
import {
  BILLING_MODE_LABELS,
  calculateVehicleExitCharge,
  formatTariffSummary,
} from '../utils/pricing';

interface TariffsManagerProps {
  tarifas: VehicleTariffConfig[];
  onUpsertTariff: (tariff: VehicleTariffConfig) => { ok: boolean; error?: string };
  onCreateCustomTariff: (input: {
    nombre: string;
    acepta_cascos: boolean;
    requiere_placa: boolean;
    modo_cobro: BillingMode;
    valor_base: number;
    valor_mensualidad: number;
  }) => { ok: boolean; error?: string; tariff?: VehicleTariffConfig };
  onNotify: (msg: string) => void;
}

const SIM_DURATIONS: Array<{ label: string; minutes: number }> = [
  { label: '10 min', minutes: 10 },
  { label: '45 min', minutes: 45 },
  { label: '2h 15m', minutes: 135 },
  { label: '6h', minutes: 360 },
  { label: '1 día', minutes: 1440 },
];

function VehicleIcon({ id }: { id: string }) {
  if (id === 'CARRO') return <Car className="w-5 h-5 text-sky-400" />;
  if (id === 'MOTO_ELECTRICA' || id === 'SCOOTER')
    return <Zap className="w-5 h-5 text-amber-400" />;
  return <Bike className="w-5 h-5 text-emerald-400" />;
}

export const TariffsManager: React.FC<TariffsManagerProps> = ({
  tarifas,
  onUpsertTariff,
  onCreateCustomTariff,
  onNotify,
}) => {
  const [drafts, setDrafts] = useState<Record<string, VehicleTariffConfig>>({});
  const [simMinutesByVehicle, setSimMinutesByVehicle] = useState<Record<string, number>>({});
  const [showNewForm, setShowNewForm] = useState(false);

  const [newName, setNewName] = useState('');
  const [newMode, setNewMode] = useState<BillingMode>('HORA');
  const [newBaseVal, setNewBaseVal] = useState(2000);
  const [newMensualVal, setNewMensualVal] = useState(40000);
  const [newCascos, setNewCascos] = useState(true);
  const [newReqPlaca, setNewReqPlaca] = useState(false);

  const activeCount = tarifas.filter((t) => t.activo).length;

  const getDraft = (t: VehicleTariffConfig): VehicleTariffConfig => drafts[t.id] || t;

  const updateDraft = (
    base: VehicleTariffConfig,
    updater: (cur: VehicleTariffConfig) => VehicleTariffConfig
  ) => {
    setDrafts((prev) => ({
      ...prev,
      [base.id]: updater(prev[base.id] || base),
    }));
  };

  const handleToggleActive = (base: VehicleTariffConfig) => {
    const current = getDraft(base);
    const updated: VehicleTariffConfig = { ...current, activo: !current.activo };
    const res = onUpsertTariff(updated);
    if (!res.ok) {
      onNotify(res.error || 'No se pudo cambiar el estado.');
      return;
    }
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[base.id];
      return next;
    });
    onNotify(
      updated.activo
        ? `${updated.nombre} activado para operar.`
        : `${updated.nombre} desactivado.`
    );
  };

  const handleSaveTariff = (base: VehicleTariffConfig) => {
    const current = getDraft(base);
    const res = onUpsertTariff(current);
    if (!res.ok) {
      onNotify(res.error || 'No se pudo guardar la tarifa.');
      return;
    }
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[base.id];
      return next;
    });
    onNotify(`Tarifa de ${current.nombre} guardada.`);
  };

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onCreateCustomTariff({
      nombre: newName,
      acepta_cascos: newCascos,
      requiere_placa: newReqPlaca,
      modo_cobro: newMode,
      valor_base: newBaseVal,
      valor_mensualidad: newMensualVal,
    });
    if (!res.ok) {
      onNotify(res.error || 'No se pudo crear el tipo de vehículo.');
      return;
    }
    onNotify(`Tipo "${res.tariff?.nombre}" creado y activado.`);
    setNewName('');
    setShowNewForm(false);
  };

  return (
    <div className="space-y-5">
      {/* Cabecera */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
            <Tag className="w-5 h-5 text-emerald-400" />
            Tarifas Personalizables y Tipos de Vehículo
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Activa los vehículos que atiendes (uno solo como Bicicleta o varios a la vez) y define cobro por{' '}
            <strong className="text-slate-200">Minuto, Fracción, Hora, Día y Mensualidad</strong>.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-bold text-emerald-300">
            {activeCount} tipo{activeCount !== 1 ? 's' : ''} activo{activeCount !== 1 ? 's' : ''}
          </span>
          <button
            type="button"
            onClick={() => setShowNewForm((v) => !v)}
            className="px-4 py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Nuevo Tipo de Vehículo
          </button>
        </div>
      </div>

      {/* Formulario Nuevo Tipo Personalizado */}
      {showNewForm && (
        <form
          onSubmit={handleCreateCustom}
          className="bg-slate-900 border border-emerald-500/40 rounded-3xl p-5 space-y-4"
        >
          <h3 className="font-black text-sm text-white">Crear Tipo de Vehículo Personalizado</h3>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-400 mb-1">Nombre *</label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ej. Camioneta / Cuatrimoto"
                className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-400 mb-1">Modo de Cobro</label>
              <select
                value={newMode}
                onChange={(e) => setNewMode(e.target.value as BillingMode)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-bold"
              >
                {(['MINUTO', 'FRACCION', 'HORA', 'DIA'] as BillingMode[]).map((m) => (
                  <option key={m} value={m}>
                    {BILLING_MODE_LABELS[m]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-400 mb-1">
                Valor ({BILLING_MODE_LABELS[newMode]})
              </label>
              <input
                type="number"
                min={0}
                value={newBaseVal}
                onChange={(e) => setNewBaseVal(Number(e.target.value))}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-emerald-300 font-mono text-xs font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-400 mb-1">
                Mensualidad (COP)
              </label>
              <input
                type="number"
                min={0}
                value={newMensualVal}
                onChange={(e) => setNewMensualVal(Number(e.target.value))}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sky-300 font-mono text-xs font-bold"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newCascos}
                  onChange={(e) => setNewCascos(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500"
                />
                Permite registrar cascos
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newReqPlaca}
                  onChange={(e) => setNewReqPlaca(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500"
                />
                Requiere placa (si no, usa código corto)
              </label>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowNewForm(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black"
              >
                Crear y Activar
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Tarjetas por Tipo de Vehículo */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {tarifas.map((base) => {
          const t = getDraft(base);
          const hasChanges = JSON.stringify(t) !== JSON.stringify(base);
          const simMinutes = simMinutesByVehicle[t.id] ?? 45;
          const nowMs = 1700000000000;
          const simResult = calculateVehicleExitCharge({
            fechaEntradaIso: new Date(nowMs - simMinutes * 60000).toISOString(),
            esMensualidadActiva: false,
            tariff: t,
            now: new Date(nowMs),
          });

          return (
            <div
              key={t.id}
              className={`rounded-3xl border p-5 space-y-4 transition ${
                t.activo
                  ? 'bg-slate-900 border-emerald-500/40'
                  : 'bg-slate-900/50 border-slate-800 opacity-80'
              }`}
            >
              {/* Encabezado Vehículo */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-center shrink-0">
                    <VehicleIcon id={t.id} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-black text-base text-white">{t.nombre}</h3>
                      <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded bg-slate-950 border border-slate-700 text-slate-300">
                        {t.codigo_corto}
                      </span>
                    </div>
                    <div className="text-xs text-emerald-300 font-semibold mt-0.5">
                      {formatTariffSummary(t)}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleToggleActive(base)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black border transition ${
                    t.activo
                      ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                      : 'bg-slate-950 text-slate-400 border-slate-700 hover:text-white'
                  }`}
                >
                  {t.activo ? 'ACTIVO ✓' : 'ACTIVAR'}
                </button>
              </div>

              {/* Selector de Modo de Cobro */}
              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1.5">
                  Modo de Cobro Principal
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['MINUTO', 'FRACCION', 'HORA', 'DIA'] as BillingMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() =>
                        updateDraft(base, (cur) => ({ ...cur, modo_cobro: mode }))
                      }
                      className={`py-2 rounded-xl text-xs font-black border transition ${
                        t.modo_cobro === mode
                          ? 'bg-sky-500 text-slate-950 border-sky-400'
                          : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                      }`}
                    >
                      {mode === 'MINUTO'
                        ? 'Minuto'
                        : mode === 'FRACCION'
                        ? 'Fracción'
                        : mode === 'HORA'
                        ? 'Hora'
                        : 'Día'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Valores según modo elegido */}
              <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3.5 space-y-3">
                {t.modo_cobro === 'MINUTO' && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 mb-1">
                      Valor por Minuto (COP)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={t.valor_minuto}
                      onChange={(e) =>
                        updateDraft(base, (cur) => ({
                          ...cur,
                          valor_minuto: Math.max(0, Number(e.target.value)),
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-emerald-300 font-mono text-sm font-black"
                    />
                  </div>
                )}

                {t.modo_cobro === 'FRACCION' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 mb-1">
                        Duración Fracción (min)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={t.minutos_fraccion}
                        onChange={(e) =>
                          updateDraft(base, (cur) => ({
                            ...cur,
                            minutos_fraccion: Math.max(1, Number(e.target.value)),
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono text-sm font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 mb-1">
                        Valor Fracción (COP)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={t.valor_fraccion}
                        onChange={(e) =>
                          updateDraft(base, (cur) => ({
                            ...cur,
                            valor_fraccion: Math.max(0, Number(e.target.value)),
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-emerald-300 font-mono text-sm font-black"
                      />
                    </div>
                  </div>
                )}

                {t.modo_cobro === 'HORA' && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 mb-1">
                      Valor por Hora (COP)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={t.valor_hora}
                      onChange={(e) =>
                        updateDraft(base, (cur) => ({
                          ...cur,
                          valor_hora: Math.max(0, Number(e.target.value)),
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-emerald-300 font-mono text-sm font-black"
                    />
                  </div>
                )}

                {t.modo_cobro === 'DIA' && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 mb-1">
                      Valor Tarifa Plana por Día (COP)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={t.valor_dia}
                      onChange={(e) =>
                        updateDraft(base, (cur) => ({
                          ...cur,
                          valor_dia: Math.max(0, Number(e.target.value)),
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-emerald-300 font-mono text-sm font-black"
                    />
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 mb-1">
                      Tarifa Mínima
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={t.tarifa_minima}
                      onChange={(e) =>
                        updateDraft(base, (cur) => ({
                          ...cur,
                          tarifa_minima: Math.max(0, Number(e.target.value)),
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 mb-1">
                      Gracia (min)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={t.minutos_gracia}
                      onChange={(e) =>
                        updateDraft(base, (cur) => ({
                          ...cur,
                          minutos_gracia: Math.max(0, Number(e.target.value)),
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 mb-1">
                      Tope Máx. Día
                    </label>
                    <input
                      type="number"
                      min={0}
                      disabled={t.modo_cobro === 'DIA'}
                      value={t.tope_maximo_dia}
                      onChange={(e) =>
                        updateDraft(base, (cur) => ({
                          ...cur,
                          tope_maximo_dia: Math.max(0, Number(e.target.value)),
                        }))
                      }
                      placeholder="0 = sin tope"
                      className="w-full px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-amber-300 font-mono text-xs font-bold disabled:opacity-40"
                    />
                  </div>
                </div>
              </div>

              {/* Bloque Mensualidad */}
              <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
                <label className="flex items-center justify-between text-xs font-bold text-white cursor-pointer">
                  <span>Habilitar Mensualidad para {t.nombre}</span>
                  <input
                    type="checkbox"
                    checked={t.mensualidad_activa}
                    onChange={(e) =>
                      updateDraft(base, (cur) => ({
                        ...cur,
                        mensualidad_activa: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 accent-emerald-500"
                  />
                </label>

                {t.mensualidad_activa && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 mb-1">
                        Valor Mensualidad (COP)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={t.valor_mensualidad}
                        onChange={(e) =>
                          updateDraft(base, (cur) => ({
                            ...cur,
                            valor_mensualidad: Math.max(0, Number(e.target.value)),
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sky-300 font-mono text-xs font-black"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 mb-1">
                        Vigencia (Días)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={t.vigencia_mensualidad_dias}
                        onChange={(e) =>
                          updateDraft(base, (cur) => ({
                            ...cur,
                            vigencia_mensualidad_dias: Math.max(1, Number(e.target.value)),
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono text-xs font-bold"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Opciones Operativas */}
              <div className="flex flex-wrap gap-4 text-xs text-slate-300">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={t.acepta_cascos}
                    onChange={(e) =>
                      updateDraft(base, (cur) => ({
                        ...cur,
                        acepta_cascos: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 accent-amber-400"
                  />
                  <HardHat className="w-3.5 h-3.5 text-amber-400" />
                  Acepta cascos
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={t.requiere_placa}
                    onChange={(e) =>
                      updateDraft(base, (cur) => ({
                        ...cur,
                        requiere_placa: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 accent-emerald-500"
                  />
                  <Clock className="w-3.5 h-3.5 text-sky-400" />
                  Requiere placa (si no, código corto)
                </label>
              </div>

              {/* Simulador de Cobro en Vivo */}
              <div className="bg-slate-950/90 border border-slate-800 rounded-2xl p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-400 flex items-center gap-1">
                    <Calculator className="w-3.5 h-3.5 text-emerald-400" />
                    Simular cobro:
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {SIM_DURATIONS.map((d) => (
                      <button
                        key={d.label}
                        type="button"
                        onClick={() =>
                          setSimMinutesByVehicle((prev) => ({ ...prev, [t.id]: d.minutes }))
                        }
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${
                          simMinutes === d.minutes
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-slate-900 text-slate-400 hover:text-white'
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs pt-1">
                  <span className="text-slate-400 truncate">{simResult.detalleCalculo}</span>
                  <span className="font-black text-emerald-400 text-sm shrink-0 ml-2">
                    {formatCOP(simResult.valor)}
                  </span>
                </div>
              </div>

              {/* Guardar */}
              <button
                type="button"
                onClick={() => handleSaveTariff(base)}
                className={`w-full py-3 rounded-xl font-black text-xs flex items-center justify-center gap-2 transition ${
                  hasChanges
                    ? 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                }`}
              >
                {hasChanges ? <Save className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
                {hasChanges ? `Guardar Cambios (${t.nombre})` : 'Configuración Guardada'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

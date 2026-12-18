import React, { useState } from 'react';
import {
  Building2,
  Edit3,
  Layers,
  MapPin,
  Phone,
  Plus,
  Trash2,
} from 'lucide-react';
import type { Piso, Sede, Ticket, TipoNivel } from '../types/parking';
import { sortNiveles, type UpsertSedeInput } from '../store/useParkingStore';

interface SedesManagerProps {
  sedes: Sede[];
  pisos: Piso[];
  tickets: Ticket[];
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
  onNotify: (msg: string) => void;
}

export const SedesManager: React.FC<SedesManagerProps> = ({
  sedes,
  pisos,
  tickets,
  onUpsertSede,
  onAddLevel,
  onUpdateLevel,
  onDeleteLevel,
  onNotify,
}) => {
  const [sedeId, setSedeId] = useState<string | undefined>(undefined);
  const [nombre, setNombre] = useState('');
  const [direccion, setDireccion] = useState('');
  const [telefono, setTelefono] = useState('');
  const [capacidadInicial, setCapacidadInicial] = useState(50);
  const [activa, setActiva] = useState(true);
  const [error, setError] = useState('');

  const [levelDrafts, setLevelDrafts] = useState<
    Record<string, { nombre: string; capacidad: number }>
  >({});

  const resetForm = () => {
    setSedeId(undefined);
    setNombre('');
    setDireccion('');
    setTelefono('');
    setCapacidadInicial(50);
    setActiva(true);
    setError('');
  };

  const handleEditSede = (s: Sede) => {
    setSedeId(s.id);
    setNombre(s.nombre);
    setDireccion(s.direccion);
    setTelefono(s.telefono);
    setActiva(s.activa);
    setError('');
  };

  const handleSubmitSede = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const res = onUpsertSede({
      id: sedeId,
      nombre,
      direccion,
      telefono,
      activa,
      capacidadInicial,
    });
    if (!res.ok) {
      setError(res.error || 'No se pudo guardar la sede.');
      return;
    }
    onNotify(
      sedeId
        ? `Sede "${nombre}" actualizada.`
        : `Sede "${nombre}" creada con Piso 1 inicial.`
    );
    resetForm();
  };

  const handleAddLevel = (targetSedeId: string, tipo: TipoNivel) => {
    const res = onAddLevel(targetSedeId, tipo, tipo === 'SOTANO' ? 35 : 45);
    if (!res.ok) {
      onNotify(res.error || 'No se pudo agregar el nivel.');
      return;
    }
    onNotify(`Agregado ${res.nivel?.nombre || 'nivel'} (${res.nivel?.codigo}).`);
  };

  const handleSaveLevel = (nivel: Piso) => {
    const draft = levelDrafts[nivel.id];
    if (!draft) return;
    const res = onUpdateLevel(nivel.id, {
      nombre: draft.nombre,
      capacidad: draft.capacidad,
    });
    if (!res.ok) {
      onNotify(res.error || 'Error al actualizar el nivel.');
      return;
    }
    setLevelDrafts((prev) => {
      const next = { ...prev };
      delete next[nivel.id];
      return next;
    });
    onNotify(`Nivel ${nivel.codigo} actualizado.`);
  };

  const handleDeleteLevel = (nivel: Piso) => {
    const res = onDeleteLevel(nivel.id);
    if (!res.ok) {
      onNotify(res.error || 'No se pudo eliminar el nivel.');
      return;
    }
    onNotify(`Nivel "${nivel.nombre}" eliminado.`);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      {/* Formulario Crear / Editar Sede */}
      <form
        onSubmit={handleSubmitSede}
        className="bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-4 h-fit"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-black text-base text-white flex items-center gap-2">
            <Building2 className="w-5 h-5 text-emerald-400" />
            {sedeId ? 'Editar Sede' : 'Nueva Sede'}
          </h2>
          {sedeId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-bold text-slate-400 hover:text-white"
            >
              + Nueva
            </button>
          )}
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-400 mb-1">
            Nombre de la Sede *
          </label>
          <input
            type="text"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder={`Ej. Sede ${sedes.length + 1} - Norte`}
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm font-semibold"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-400 mb-1">Dirección</label>
          <input
            type="text"
            value={direccion}
            onChange={(e) => setDireccion(e.target.value)}
            placeholder="Av. 6N # 28-12"
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs font-bold text-slate-400 mb-1">Teléfono</label>
            <input
              type="tel"
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              placeholder="311 000 0000"
              className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs"
            />
          </div>

          {!sedeId && (
            <div>
              <label className="block text-xs font-bold text-slate-400 mb-1">
                Cupos Piso 1
              </label>
              <input
                type="number"
                min={1}
                value={capacidadInicial}
                onChange={(e) => setCapacidadInicial(Number(e.target.value))}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-emerald-300 font-mono font-bold text-xs"
              />
            </div>
          )}
        </div>

        <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-200 cursor-pointer">
          <input
            type="checkbox"
            checked={activa}
            onChange={(e) => setActiva(e.target.checked)}
            className="w-4 h-4 accent-emerald-500"
          />
          Sede activa (disponible para operadores y horarios)
        </label>

        {error && (
          <div className="text-xs font-semibold text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-xl p-2.5">
            {error}
          </div>
        )}

        <div className="flex gap-2">
          <button
            type="submit"
            className="flex-1 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs"
          >
            {sedeId ? 'Guardar Sede' : 'Crear Sede (con Piso 1)'}
          </button>
          {sedeId && (
            <button
              type="button"
              onClick={resetForm}
              className="px-3 py-3 rounded-xl bg-slate-800 text-slate-300 font-bold text-xs"
            >
              Cancelar
            </button>
          )}
        </div>
      </form>

      {/* Listado de Sedes y Configuración de Pisos / Sótanos */}
      <div className="lg:col-span-2 space-y-4">
        {sedes.map((sede) => {
          const niveles = sortNiveles(pisos.filter((p) => p.sede_id === sede.id));
          const totalCap = niveles.reduce((sum, n) => sum + n.capacidad, 0);
          const totalUsed = tickets.filter(
            (t) => t.estado === 'ACTIVO' && t.sede_id === sede.id
          ).length;

          return (
            <div
              key={sede.id}
              className="bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-black text-base text-white">{sede.nombre}</h3>
                    <span
                      className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                        sede.activa
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {sede.activa ? 'ACTIVA' : 'INACTIVA'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-400 mt-1 flex flex-wrap gap-x-4 gap-y-1">
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-sky-400" />
                      {sede.direccion || 'Sin dirección'}
                    </span>
                    <span className="flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5 text-emerald-400" />
                      {sede.telefono || 'Sin teléfono'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="text-right mr-2">
                    <div className="text-sm font-black text-emerald-400">
                      {totalUsed}/{totalCap} cupos
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {niveles.length} nivel{niveles.length !== 1 ? 'es' : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleEditSede(sede)}
                    className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white flex items-center gap-1.5"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Editar
                  </button>
                </div>
              </div>

              {/* Botones para agregar Pisos y Sótanos */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-800">
                <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-sky-400" />
                  Niveles del parqueadero (Pisos y Sótanos)
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleAddLevel(sede.id, 'PISO')}
                    className="px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-xs font-black flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Agregar Piso
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddLevel(sede.id, 'SOTANO')}
                    className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-xs font-black flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Agregar Sótano (S)
                  </button>
                </div>
              </div>

              {/* Lista de niveles */}
              <div className="space-y-2">
                {niveles.map((nivel) => {
                  const isSotano = nivel.tipo === 'SOTANO';
                  const draft = levelDrafts[nivel.id];
                  const nombreVal = draft ? draft.nombre : nivel.nombre;
                  const capVal = draft ? draft.capacidad : nivel.capacidad;
                  const used = tickets.filter(
                    (t) => t.estado === 'ACTIVO' && t.piso_id === nivel.id
                  ).length;
                  const hasPendingChanges = Boolean(
                    draft && (draft.nombre !== nivel.nombre || draft.capacidad !== nivel.capacidad)
                  );

                  return (
                    <div
                      key={nivel.id}
                      className="bg-slate-950 border border-slate-800 rounded-2xl p-3 flex flex-wrap items-center gap-2.5"
                    >
                      <span
                        className={`px-2.5 py-1 rounded-xl font-mono text-xs font-black ${
                          isSotano
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                            : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        }`}
                      >
                        {nivel.codigo}
                      </span>

                      <input
                        type="text"
                        value={nombreVal}
                        onChange={(e) =>
                          setLevelDrafts((prev) => ({
                            ...prev,
                            [nivel.id]: {
                              nombre: e.target.value,
                              capacidad: capVal,
                            },
                          }))
                        }
                        className="flex-1 min-w-[140px] px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs font-bold"
                      />

                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-slate-400">Cupos:</span>
                        <input
                          type="number"
                          min={1}
                          value={capVal}
                          onChange={(e) =>
                            setLevelDrafts((prev) => ({
                              ...prev,
                              [nivel.id]: {
                                nombre: nombreVal,
                                capacidad: Number(e.target.value),
                              },
                            }))
                          }
                          className="w-20 px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-emerald-300 font-mono text-xs font-bold text-center"
                        />
                      </div>

                      <span className="text-[11px] font-mono text-slate-400 px-2">
                        En uso: <strong className="text-white">{used}</strong>
                      </span>

                      {hasPendingChanges && (
                        <button
                          type="button"
                          onClick={() => handleSaveLevel(nivel)}
                          className="px-3 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-black"
                        >
                          Guardar
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleDeleteLevel(nivel)}
                        title="Eliminar nivel"
                        className="p-2 rounded-xl bg-slate-900 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

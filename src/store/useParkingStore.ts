import { useCallback, useEffect, useState } from 'react';
import { createSeedDatabase } from '../data/seed';
import {
  TARIFA_MENSUALIDAD_COP,
  VIGENCIA_MENSUALIDAD_DIAS,
  type GasConfig,
  type Gasto,
  type Mensualidad,
  type PagoMensualidad,
  type ParkingDatabase,
  type PaymentMethod,
  type ShiftType,
  type Ticket,
  type Turno,
  type Usuario,
} from '../types/parking';
import { calculateExitCharge, checkMensualidadStatus, generateId, normalizePlaca } from '../utils/formatters';

const STORAGE_KEY = 'motopark_pro_db_v1';

function loadDatabase(): ParkingDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ParkingDatabase;
      if (parsed && Array.isArray(parsed.sedes) && Array.isArray(parsed.usuarios)) {
        return parsed;
      }
    }
  } catch {
    // fallback to seed
  }
  const seed = createSeedDatabase();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
  return seed;
}

export function useParkingStore() {
  const [db, setDb] = useState<ParkingDatabase>(() => loadDatabase());
  const [syncStatus, setSyncStatus] = useState<'IDLE' | 'SYNCING' | 'OK' | 'ERROR'>('IDLE');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch {
      // ignore quota error
    }
  }, [db]);

  const pushToGas = useCallback(
    async (table: string, record: unknown, config: GasConfig) => {
      if (!config.autoSync || !config.webAppUrl) return;
      try {
        setSyncStatus('SYNCING');
        await fetch(config.webAppUrl, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'upsert', table, record }),
        });
        setSyncStatus('OK');
      } catch {
        setSyncStatus('ERROR');
      }
    },
    []
  );

  // Abrir turno para operador
  const openShift = useCallback(
    (usuarioId: string, sedeId: string, tipoTurno: ShiftType): Turno => {
      // Si el operador ya tiene un turno ABIERTO en esa sede, reutilizarlo
      const existing = db.turnos.find(
        (t) => t.usuario_id === usuarioId && t.sede_id === sedeId && t.estado === 'ABIERTO'
      );
      if (existing) return existing;

      const now = new Date();
      const nuevoTurno: Turno = {
        id: generateId('tur'),
        usuario_id: usuarioId,
        sede_id: sedeId,
        tipo_turno: tipoTurno,
        dia_semana: now.getDay(),
        fecha_inicio: now.toISOString(),
        fecha_cierre: null,
        estado: 'ABIERTO',
        total_ingresos_motos: 0,
        total_salidas_motos: 0,
        total_efectivo: 0,
        total_transferencia: 0,
        total_gastos: 0,
        efectivo_neto_entregar: 0,
        observaciones_cierre: '',
      };

      setDb((prev) => ({
        ...prev,
        turnos: [nuevoTurno, ...prev.turnos],
      }));
      void pushToGas('turnos', nuevoTurno, db.gasConfig);
      return nuevoTurno;
    },
    [db.turnos, db.gasConfig, pushToGas]
  );

  // Registrar entrada de moto
  const registerEntry = useCallback(
    (params: {
      placa: string;
      sedeId: string;
      pisoId: string;
      cantidadCascos: 0 | 1 | 2;
      fotoCascosUrl: string | null;
      turnoId: string;
      usuarioId: string;
    }): { ok: boolean; error?: string; ticket?: Ticket } => {
      const cleanPlaca = normalizePlaca(params.placa);
      if (cleanPlaca.length < 5) {
        return { ok: false, error: 'Ingresa una placa válida (mínimo 5 caracteres).' };
      }

      const alreadyInside = db.tickets.find(
        (t) => t.estado === 'ACTIVO' && normalizePlaca(t.placa) === cleanPlaca
      );
      if (alreadyInside) {
        return {
          ok: false,
          error: `La moto ${cleanPlaca} ya tiene un ticket activo (${alreadyInside.consecutivo}).`,
        };
      }

      const piso = db.pisos.find((p) => p.id === params.pisoId);
      if (piso) {
        const ocupados = db.tickets.filter(
          (t) => t.estado === 'ACTIVO' && t.piso_id === piso.id
        ).length;
        if (ocupados >= piso.capacidad) {
          return { ok: false, error: `El ${piso.nombre} está lleno (${ocupados}/${piso.capacidad}).` };
        }
      }

      const mCheck = checkMensualidadStatus(cleanPlaca, db.mensualidades);
      const esMensualidad = mCheck.status === 'ACTIVA' || mCheck.status === 'POR_VENCER';

      const nextNum = (db.consecutivos[params.sedeId] || 1000) + 1;
      const prefix = params.sedeId === 'sede-1' ? 'S1' : 'S2';
      const consecutivo = `${prefix}-${String(nextNum).padStart(6, '0')}`;

      const newTicket: Ticket = {
        id: `TK-${nextNum}`,
        consecutivo,
        sede_id: params.sedeId,
        piso_id: params.pisoId,
        placa: cleanPlaca,
        fecha_entrada: new Date().toISOString(),
        fecha_salida: null,
        turno_entrada_id: params.turnoId,
        usuario_entrada_id: params.usuarioId,
        turno_salida_id: null,
        usuario_salida_id: null,
        cantidad_cascos: params.cantidadCascos,
        foto_cascos_url: params.cantidadCascos > 0 ? params.fotoCascosUrl : null,
        cascos_entregados: params.cantidadCascos === 0,
        es_mensualidad: esMensualidad,
        dias_cobrados: 1,
        valor_cobrado: 0,
        metodo_pago: null,
        estado: 'ACTIVO',
      };

      setDb((prev) => ({
        ...prev,
        consecutivos: { ...prev.consecutivos, [params.sedeId]: nextNum },
        tickets: [newTicket, ...prev.tickets],
        turnos: prev.turnos.map((t) =>
          t.id === params.turnoId
            ? { ...t, total_ingresos_motos: t.total_ingresos_motos + 1 }
            : t
        ),
      }));

      void pushToGas('tickets', newTicket, db.gasConfig);
      return { ok: true, ticket: newTicket };
    },
    [db.tickets, db.pisos, db.mensualidades, db.consecutivos, db.gasConfig, pushToGas]
  );

  // Registrar salida de moto
  const registerExit = useCallback(
    (params: {
      ticketId: string;
      metodoPago: PaymentMethod | 'MENSUALIDAD';
      cascosEntregados: boolean;
      turnoId: string;
      usuarioId: string;
    }): { ok: boolean; error?: string; ticket?: Ticket } => {
      const target = db.tickets.find((t) => t.id === params.ticketId && t.estado === 'ACTIVO');
      if (!target) {
        return { ok: false, error: 'Ticket no encontrado o ya fue cerrado.' };
      }
      if (target.cantidad_cascos > 0 && !params.cascosEntregados) {
        return {
          ok: false,
          error: 'Debes confirmar la entrega de los cascos antes de cerrar la salida.',
        };
      }

      const mCheck = checkMensualidadStatus(target.placa, db.mensualidades);
      const isActiveMensualidad =
        target.es_mensualidad || mCheck.status === 'ACTIVA' || mCheck.status === 'POR_VENCER';
      const charge = calculateExitCharge(target.fecha_entrada, isActiveMensualidad);
      const finalMethod = isActiveMensualidad ? 'MENSUALIDAD' : params.metodoPago;

      const updatedTicket: Ticket = {
        ...target,
        fecha_salida: new Date().toISOString(),
        turno_salida_id: params.turnoId,
        usuario_salida_id: params.usuarioId,
        cascos_entregados: true,
        es_mensualidad: isActiveMensualidad,
        dias_cobrados: charge.dias,
        valor_cobrado: charge.valor,
        metodo_pago: finalMethod,
        estado: 'FINALIZADO',
      };

      setDb((prev) => ({
        ...prev,
        tickets: prev.tickets.map((t) => (t.id === target.id ? updatedTicket : t)),
        turnos: prev.turnos.map((tur) => {
          if (tur.id !== params.turnoId) return tur;
          const addEfectivo = finalMethod === 'EFECTIVO' ? charge.valor : 0;
          const addTransf = finalMethod === 'TRANSFERENCIA' ? charge.valor : 0;
          const newEfectivo = tur.total_efectivo + addEfectivo;
          return {
            ...tur,
            total_salidas_motos: tur.total_salidas_motos + 1,
            total_efectivo: newEfectivo,
            total_transferencia: tur.total_transferencia + addTransf,
            efectivo_neto_entregar: newEfectivo - tur.total_gastos,
          };
        }),
      }));

      void pushToGas('tickets', updatedTicket, db.gasConfig);
      return { ok: true, ticket: updatedTicket };
    },
    [db.tickets, db.mensualidades, db.gasConfig, pushToGas]
  );

  // Renovar o crear mensualidad ($50.000 COP / 30 días)
  const renewOrCreateMensualidad = useCallback(
    (params: {
      placa: string;
      nombreCliente: string;
      telefonoCliente: string;
      sedeId: string;
      metodoPago: PaymentMethod;
      turnoId: string | null;
      usuarioId: string;
    }): Mensualidad => {
      const cleanPlaca = normalizePlaca(params.placa);
      const now = new Date();
      const existing = db.mensualidades.find((m) => normalizePlaca(m.placa) === cleanPlaca);

      // Si aún tiene días vigentes, sumar 30 días a su vencimiento actual; si no, desde hoy
      let baseDate = now;
      if (existing) {
        const currentEnd = new Date(existing.fecha_vencimiento);
        if (currentEnd.getTime() > now.getTime()) {
          baseDate = currentEnd;
        }
      }
      const newEnd = new Date(baseDate);
      newEnd.setDate(newEnd.getDate() + VIGENCIA_MENSUALIDAD_DIAS);

      const updated: Mensualidad = {
        id: existing ? existing.id : generateId('men'),
        placa: cleanPlaca,
        nombre_cliente: params.nombreCliente || existing?.nombre_cliente || 'Cliente Mensual',
        telefono_cliente: params.telefonoCliente || existing?.telefono_cliente || '',
        sede_id: params.sedeId || existing?.sede_id || 'AMBAS',
        fecha_inicio: now.toISOString(),
        fecha_vencimiento: newEnd.toISOString(),
        valor_pagado: TARIFA_MENSUALIDAD_COP,
        metodo_pago: params.metodoPago,
      };

      const pago: PagoMensualidad = {
        id: generateId('pm'),
        mensualidad_id: updated.id,
        placa: cleanPlaca,
        valor: TARIFA_MENSUALIDAD_COP,
        metodo_pago: params.metodoPago,
        turno_id: params.turnoId || 'ADMIN',
        sede_id: params.sedeId,
        usuario_id: params.usuarioId,
        fecha: now.toISOString(),
      };

      setDb((prev) => ({
        ...prev,
        mensualidades: existing
          ? prev.mensualidades.map((m) => (m.id === existing.id ? updated : m))
          : [updated, ...prev.mensualidades],
        pagos_mensualidad: [pago, ...prev.pagos_mensualidad],
        turnos: params.turnoId
          ? prev.turnos.map((tur) => {
              if (tur.id !== params.turnoId) return tur;
              const addEf = params.metodoPago === 'EFECTIVO' ? TARIFA_MENSUALIDAD_COP : 0;
              const addTr = params.metodoPago === 'TRANSFERENCIA' ? TARIFA_MENSUALIDAD_COP : 0;
              const newEf = tur.total_efectivo + addEf;
              return {
                ...tur,
                total_efectivo: newEf,
                total_transferencia: tur.total_transferencia + addTr,
                efectivo_neto_entregar: newEf - tur.total_gastos,
              };
            })
          : prev.turnos,
      }));

      void pushToGas('mensualidades', updated, db.gasConfig);
      void pushToGas('pagos_mensualidad', pago, db.gasConfig);
      return updated;
    },
    [db.mensualidades, db.gasConfig, pushToGas]
  );

  // Registrar gasto de caja menor (descuenta automáticamente del efectivo)
  const registerExpense = useCallback(
    (params: {
      turnoId: string;
      sedeId: string;
      usuarioId: string;
      concepto: string;
      valor: number;
      observacion: string;
      fotoReciboUrl: string;
    }): { ok: boolean; error?: string; gasto?: Gasto } => {
      if (!params.concepto.trim()) {
        return { ok: false, error: 'Ingresa el concepto del gasto.' };
      }
      if (!params.valor || params.valor <= 0) {
        return { ok: false, error: 'Ingresa un valor válido mayor a $0.' };
      }
      if (!params.fotoReciboUrl) {
        return { ok: false, error: 'La foto del recibo o factura es obligatoria.' };
      }

      const nuevoGasto: Gasto = {
        id: generateId('gas'),
        turno_id: params.turnoId,
        sede_id: params.sedeId,
        usuario_id: params.usuarioId,
        concepto: params.concepto.trim(),
        valor: Math.round(params.valor),
        observacion: params.observacion.trim(),
        foto_recibo_url: params.fotoReciboUrl,
        fecha: new Date().toISOString(),
      };

      setDb((prev) => ({
        ...prev,
        gastos: [nuevoGasto, ...prev.gastos],
        turnos: prev.turnos.map((tur) => {
          if (tur.id !== params.turnoId) return tur;
          const newGastos = tur.total_gastos + nuevoGasto.valor;
          return {
            ...tur,
            total_gastos: newGastos,
            efectivo_neto_entregar: tur.total_efectivo - newGastos,
          };
        }),
      }));

      void pushToGas('gastos', nuevoGasto, db.gasConfig);
      return { ok: true, gasto: nuevoGasto };
    },
    [db.gasConfig, pushToGas]
  );

  // Cerrar turno activo
  const closeShift = useCallback(
    (turnoId: string, observaciones: string) => {
      let closedRecord: Turno | null = null;
      setDb((prev) => ({
        ...prev,
        turnos: prev.turnos.map((tur) => {
          if (tur.id !== turnoId) return tur;
          closedRecord = {
            ...tur,
            estado: 'CERRADO',
            fecha_cierre: new Date().toISOString(),
            efectivo_neto_entregar: tur.total_efectivo - tur.total_gastos,
            observaciones_cierre: observaciones.trim(),
          };
          return closedRecord;
        }),
      }));
      if (closedRecord) {
        void pushToGas('turnos', closedRecord, db.gasConfig);
      }
    },
    [db.gasConfig, pushToGas]
  );

  // CRUD Empleados (Admin)
  const upsertEmployee = useCallback(
    (emp: { id?: string; nombre: string; pin: string; activo: boolean }): { ok: boolean; error?: string } => {
      if (!emp.nombre.trim()) return { ok: false, error: 'Ingresa el nombre del empleado.' };
      if (!/^\d{4}$/.test(emp.pin)) return { ok: false, error: 'El PIN debe ser de exactamente 4 dígitos numéricos.' };

      const duplicate = db.usuarios.find(
        (u) => u.rol === 'OPERADOR' && u.pin === emp.pin && u.id !== emp.id
      );
      if (duplicate) {
        return { ok: false, error: `El PIN ${emp.pin} ya está asignado a ${duplicate.nombre}.` };
      }

      if (emp.id) {
        setDb((prev) => ({
          ...prev,
          usuarios: prev.usuarios.map((u) =>
            u.id === emp.id ? { ...u, nombre: emp.nombre.trim(), pin: emp.pin, activo: emp.activo } : u
          ),
        }));
      } else {
        const nuevo: Usuario = {
          id: generateId('usr-op'),
          nombre: emp.nombre.trim(),
          rol: 'OPERADOR',
          pin: emp.pin,
          activo: emp.activo,
          creado_en: new Date().toISOString(),
        };
        setDb((prev) => ({ ...prev, usuarios: [...prev.usuarios, nuevo] }));
        void pushToGas('usuarios', nuevo, db.gasConfig);
      }
      return { ok: true };
    },
    [db.usuarios, db.gasConfig, pushToGas]
  );

  const deleteMensualidad = useCallback((id: string) => {
    setDb((prev) => ({
      ...prev,
      mensualidades: prev.mensualidades.filter((m) => m.id !== id),
    }));
  }, []);

  const updateGasConfig = useCallback((config: Partial<GasConfig>) => {
    setDb((prev) => ({
      ...prev,
      gasConfig: { ...prev.gasConfig, ...config },
    }));
  }, []);

  const bulkSyncToGas = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    if (!db.gasConfig.webAppUrl) {
      return { ok: false, message: 'Configura primero la URL de la Web App de Google Apps Script.' };
    }
    try {
      setSyncStatus('SYNCING');
      await fetch(db.gasConfig.webAppUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'bulkSync',
          data: {
            sedes: db.sedes,
            pisos: db.pisos,
            usuarios: db.usuarios,
            turnos: db.turnos,
            tickets: db.tickets,
            mensualidades: db.mensualidades,
            pagos_mensualidad: db.pagos_mensualidad,
            gastos: db.gastos,
          },
        }),
      });
      setDb((prev) => ({
        ...prev,
        gasConfig: { ...prev.gasConfig, lastSyncAt: new Date().toISOString() },
      }));
      setSyncStatus('OK');
      return { ok: true, message: 'Datos enviados a Google Sheets correctamente.' };
    } catch (err) {
      setSyncStatus('ERROR');
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Error al sincronizar con Google Sheets.',
      };
    }
  }, [db]);

  const resetSeedData = useCallback(() => {
    const fresh = createSeedDatabase();
    setDb(fresh);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
  }, []);

  return {
    db,
    syncStatus,
    openShift,
    registerEntry,
    registerExit,
    renewOrCreateMensualidad,
    registerExpense,
    closeShift,
    upsertEmployee,
    deleteMensualidad,
    updateGasConfig,
    bulkSyncToGas,
    resetSeedData,
  };
}

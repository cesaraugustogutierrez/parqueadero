import { useCallback, useEffect, useState } from 'react';
import { createSeedDatabase } from '../data/seed';
import {
  SPREADSHEET_ID_DEFAULT,
  type BillingMode,
  type ColaboradorRestricciones,
  type ConfiguracionHorarioSede,
  type GasConfig,
  type Gasto,
  type Mensualidad,
  type PagoMensualidad,
  type ParkingDatabase,
  type PaymentMethod,
  type Piso,
  type ProgramacionMensual,
  type Sede,
  type ShiftType,
  type Ticket,
  type TipoNivel,
  type TipoSangre,
  type Turno,
  type Usuario,
  type VehicleTariffConfig,
  type VehicleTypeId,
} from '../types/parking';
import { checkMensualidadStatus, generateId, normalizePlaca } from '../utils/formatters';
import {
  calculateVehicleExitCharge,
  getTariffForVehicle,
  normalizeVehicleIdentifier,
} from '../utils/pricing';
import { createDefaultScheduleConfig, normalizeRestrictions } from '../utils/scheduler';

const STORAGE_KEY = 'parkity_db_v1';
const LEGACY_STORAGE_KEY = 'motopark_pro_db_v1';
const OLD_SCRIPT_ID_AS_SHEET = '1GJjE_d8HEdC614dHzpgW8wmAUTseoSl-9PYO-bqFm5uv9PC43-Xa3UYD';

export interface UpsertEmployeeInput {
  id?: string;
  nombre: string;
  pin: string;
  activo: boolean;
  cedula?: string;
  telefono?: string;
  direccion?: string;
  tipo_sangre?: TipoSangre | '';
  contacto_emergencia_nombre?: string;
  contacto_emergencia_parentesco?: string;
  contacto_emergencia_telefono?: string;
  eps?: string;
  fecha_ingreso?: string;
  cargo?: string;
  observaciones?: string;
  restricciones_horario?: ColaboradorRestricciones;
}

function serializeUsuarioForGas(u: Usuario) {
  return {
    ...u,
    restricciones_json: u.restricciones_horario ? JSON.stringify(u.restricciones_horario) : '',
  };
}

function serializeHorarioForGas(h: ConfiguracionHorarioSede) {
  return {
    sede_id: h.sede_id,
    modo: h.modo,
    hora_apertura: h.hora_apertura,
    hora_cierre: h.hora_cierre,
    config_json: JSON.stringify(h),
    actualizado_en: new Date().toISOString(),
  };
}

function serializeProgramacionForGas(p: ProgramacionMensual) {
  return {
    id: p.id,
    sede_id: p.sede_id,
    anio: p.anio,
    mes: p.mes,
    modo: p.modo,
    puestos_cubiertos: p.puestos_cubiertos,
    total_puestos: p.total_puestos,
    programacion_json: JSON.stringify(p),
    creado_en: p.creado_en,
  };
}

function serializeTariffForGas(t: VehicleTariffConfig) {
  return {
    id: t.id,
    nombre: t.nombre,
    codigo_corto: t.codigo_corto,
    activo: t.activo,
    modo_cobro: t.modo_cobro,
    valor_minuto: t.valor_minuto,
    valor_fraccion: t.valor_fraccion,
    minutos_fraccion: t.minutos_fraccion,
    valor_hora: t.valor_hora,
    valor_dia: t.valor_dia,
    valor_mensualidad: t.valor_mensualidad,
    config_json: JSON.stringify(t),
  };
}

export interface UpsertSedeInput {
  id?: string;
  nombre: string;
  direccion: string;
  telefono: string;
  activa: boolean;
  capacidadInicial?: number;
}

export function sortNiveles(niveles: Piso[]): Piso[] {
  return [...niveles].sort((a, b) => {
    const tipoA = a.tipo || 'PISO';
    const tipoB = b.tipo || 'PISO';
    if (tipoA !== tipoB) return tipoA === 'PISO' ? -1 : 1;
    return a.numero - b.numero;
  });
}

function normalizeDatabase(parsed: Partial<ParkingDatabase>, seed: ParkingDatabase): ParkingDatabase {
  const spreadsheetId =
    !parsed.gasConfig?.spreadsheetId || parsed.gasConfig.spreadsheetId === OLD_SCRIPT_ID_AS_SHEET
      ? SPREADSHEET_ID_DEFAULT
      : parsed.gasConfig.spreadsheetId;

  const sedes =
    Array.isArray(parsed.sedes) && parsed.sedes.length > 0 ? parsed.sedes : seed.sedes;

  const pisos: Piso[] = (
    Array.isArray(parsed.pisos) && parsed.pisos.length > 0 ? parsed.pisos : seed.pisos
  ).map((p) => {
    const tipo: TipoNivel = p.tipo === 'SOTANO' ? 'SOTANO' : 'PISO';
    const numero = Number(p.numero) || 1;
    const codigo = p.codigo || `${tipo === 'SOTANO' ? 'S' : 'P'}${numero}`;
    return {
      ...p,
      tipo,
      numero,
      codigo,
      nombre: p.nombre || (tipo === 'SOTANO' ? `Sótano ${numero} (${codigo})` : `Piso ${numero}`),
    };
  });

  const usuarios: Usuario[] = (
    Array.isArray(parsed.usuarios) && parsed.usuarios.length > 0 ? parsed.usuarios : seed.usuarios
  ).map((u) => {
    if (u.rol !== 'OPERADOR') return u;
    return {
      ...u,
      restricciones_horario: normalizeRestrictions(u.restricciones_horario, sedes[0]?.id),
    };
  });

  let tarifas_vehiculos: VehicleTariffConfig[] =
    Array.isArray(parsed.tarifas_vehiculos) && parsed.tarifas_vehiculos.length > 0
      ? parsed.tarifas_vehiculos
      : seed.tarifas_vehiculos;

  if (!tarifas_vehiculos.some((t) => t.activo) && tarifas_vehiculos.length > 0) {
    tarifas_vehiculos = tarifas_vehiculos.map((t, idx) =>
      idx === 0 ? { ...t, activo: true } : t
    );
  }

  return {
    ...seed,
    ...parsed,
    sedes,
    pisos,
    usuarios,
    tarifas_vehiculos,
    gasConfig: {
      ...seed.gasConfig,
      ...(parsed.gasConfig || {}),
      spreadsheetId,
    },
    horarios_config:
      Array.isArray(parsed.horarios_config) && parsed.horarios_config.length > 0
        ? parsed.horarios_config
        : seed.horarios_config,
    programaciones_mensuales: Array.isArray(parsed.programaciones_mensuales)
      ? parsed.programaciones_mensuales
      : [],
  };
}

function loadDatabase(): ParkingDatabase {
  const seed = createSeedDatabase();
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ParkingDatabase>;
      if (parsed && Array.isArray(parsed.sedes) && Array.isArray(parsed.usuarios)) {
        const normalized = normalizeDatabase(parsed, seed);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
        return normalized;
      }
    }
  } catch {
    // fallback to seed
  }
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

  // Registrar entrada de vehículo
  const registerEntry = useCallback(
    (params: {
      placa: string;
      tipoVehiculo?: VehicleTypeId;
      sedeId: string;
      pisoId: string;
      cantidadCascos: 0 | 1 | 2;
      fotoCascosUrl: string | null;
      turnoId: string;
      usuarioId: string;
    }): { ok: boolean; error?: string; ticket?: Ticket } => {
      const tariff = getTariffForVehicle(db.tarifas_vehiculos, params.tipoVehiculo);
      const cleanPlaca = normalizeVehicleIdentifier(params.placa, tariff.requiere_placa);
      const minLen = tariff.requiere_placa ? 5 : 3;
      if (cleanPlaca.length < minLen) {
        return {
          ok: false,
          error: tariff.requiere_placa
            ? `Ingresa una placa válida de ${tariff.nombre} (mínimo ${minLen} caracteres).`
            : `Ingresa un código/identificador válido para ${tariff.nombre} (mínimo ${minLen} caracteres).`,
        };
      }

      const alreadyInside = db.tickets.find(
        (t) =>
          t.estado === 'ACTIVO' &&
          normalizeVehicleIdentifier(t.placa, tariff.requiere_placa) === cleanPlaca
      );
      if (alreadyInside) {
        return {
          ok: false,
          error: `El vehículo ${cleanPlaca} ya tiene un ticket activo (${alreadyInside.consecutivo}).`,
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
      const esMensualidad =
        tariff.mensualidad_activa &&
        (mCheck.status === 'ACTIVA' || mCheck.status === 'POR_VENCER');

      const nextNum = (db.consecutivos[params.sedeId] || 1000) + 1;
      const sedeIdx = db.sedes.findIndex((s) => s.id === params.sedeId);
      const prefix = `S${sedeIdx >= 0 ? sedeIdx + 1 : 1}`;
      const consecutivo = `${prefix}-${String(nextNum).padStart(6, '0')}`;

      const finalCascos: 0 | 1 | 2 = tariff.acepta_cascos ? params.cantidadCascos : 0;

      const newTicket: Ticket = {
        id: `TK-${nextNum}`,
        consecutivo,
        sede_id: params.sedeId,
        piso_id: params.pisoId,
        tipo_vehiculo: tariff.id,
        placa: cleanPlaca,
        fecha_entrada: new Date().toISOString(),
        fecha_salida: null,
        turno_entrada_id: params.turnoId,
        usuario_entrada_id: params.usuarioId,
        turno_salida_id: null,
        usuario_salida_id: null,
        cantidad_cascos: finalCascos,
        foto_cascos_url: finalCascos > 0 ? params.fotoCascosUrl : null,
        cascos_entregados: finalCascos === 0,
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
    [
      db.tickets,
      db.pisos,
      db.sedes,
      db.mensualidades,
      db.consecutivos,
      db.tarifas_vehiculos,
      db.gasConfig,
      pushToGas,
    ]
  );

  // Registrar salida de vehículo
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

      const tariff = getTariffForVehicle(db.tarifas_vehiculos, target.tipo_vehiculo);
      const mCheck = checkMensualidadStatus(target.placa, db.mensualidades);
      const isActiveMensualidad =
        target.es_mensualidad || mCheck.status === 'ACTIVA' || mCheck.status === 'POR_VENCER';
      const charge = calculateVehicleExitCharge({
        fechaEntradaIso: target.fecha_entrada,
        esMensualidadActiva: isActiveMensualidad,
        tariff,
      });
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
    [db.tickets, db.mensualidades, db.tarifas_vehiculos, db.gasConfig, pushToGas]
  );

  // Cambiar método de pago de una salida recién cerrada (útil tras salida rápida por QR)
  const updateExitPaymentMethod = useCallback(
    (ticketId: string, newMethod: PaymentMethod): { ok: boolean; ticket?: Ticket } => {
      const target = db.tickets.find(
        (t) =>
          t.id === ticketId &&
          t.estado === 'FINALIZADO' &&
          t.valor_cobrado > 0 &&
          (t.metodo_pago === 'EFECTIVO' || t.metodo_pago === 'TRANSFERENCIA')
      );
      if (!target || target.metodo_pago === newMethod) {
        return { ok: false };
      }

      const oldMethod = target.metodo_pago;
      const updatedTicket: Ticket = {
        ...target,
        metodo_pago: newMethod,
      };

      const targetTurno = target.turno_salida_id
        ? db.turnos.find((tur) => tur.id === target.turno_salida_id)
        : undefined;

      let updatedTurno: Turno | undefined;
      if (targetTurno) {
        const deltaEf =
          newMethod === 'EFECTIVO' && oldMethod === 'TRANSFERENCIA'
            ? target.valor_cobrado
            : newMethod === 'TRANSFERENCIA' && oldMethod === 'EFECTIVO'
            ? -target.valor_cobrado
            : 0;
        const deltaTr = -deltaEf;
        const newEfectivo = targetTurno.total_efectivo + deltaEf;
        updatedTurno = {
          ...targetTurno,
          total_efectivo: newEfectivo,
          total_transferencia: targetTurno.total_transferencia + deltaTr,
          efectivo_neto_entregar: newEfectivo - targetTurno.total_gastos,
        };
      }

      setDb((prev) => ({
        ...prev,
        tickets: prev.tickets.map((t) => (t.id === ticketId ? updatedTicket : t)),
        turnos: updatedTurno
          ? prev.turnos.map((tur) => (tur.id === updatedTurno.id ? updatedTurno : tur))
          : prev.turnos,
      }));

      void pushToGas('tickets', updatedTicket, db.gasConfig);
      if (updatedTurno) {
        void pushToGas('turnos', updatedTurno, db.gasConfig);
      }
      return { ok: true, ticket: updatedTicket };
    },
    [db.tickets, db.turnos, db.gasConfig, pushToGas]
  );

  // Renovar o crear mensualidad según tarifa del tipo de vehículo
  const renewOrCreateMensualidad = useCallback(
    (params: {
      placa: string;
      tipoVehiculo?: VehicleTypeId;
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
      const tariff = getTariffForVehicle(
        db.tarifas_vehiculos,
        params.tipoVehiculo || existing?.tipo_vehiculo
      );
      const valorMensual = Math.max(0, tariff.valor_mensualidad || 50000);
      const vigenciaDias = Math.max(1, tariff.vigencia_mensualidad_dias || 30);

      // Si aún tiene días vigentes, sumar vigencia a su vencimiento actual; si no, desde hoy
      let baseDate = now;
      if (existing) {
        const currentEnd = new Date(existing.fecha_vencimiento);
        if (currentEnd.getTime() > now.getTime()) {
          baseDate = currentEnd;
        }
      }
      const newEnd = new Date(baseDate);
      newEnd.setDate(newEnd.getDate() + vigenciaDias);

      const updated: Mensualidad = {
        id: existing ? existing.id : generateId('men'),
        placa: cleanPlaca,
        tipo_vehiculo: tariff.id,
        nombre_cliente: params.nombreCliente || existing?.nombre_cliente || 'Cliente Mensual',
        telefono_cliente: params.telefonoCliente || existing?.telefono_cliente || '',
        sede_id: params.sedeId || existing?.sede_id || 'AMBAS',
        fecha_inicio: now.toISOString(),
        fecha_vencimiento: newEnd.toISOString(),
        valor_pagado: valorMensual,
        metodo_pago: params.metodoPago,
      };

      const pago: PagoMensualidad = {
        id: generateId('pm'),
        mensualidad_id: updated.id,
        placa: cleanPlaca,
        valor: valorMensual,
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
              const addEf = params.metodoPago === 'EFECTIVO' ? valorMensual : 0;
              const addTr = params.metodoPago === 'TRANSFERENCIA' ? valorMensual : 0;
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
    [db.mensualidades, db.tarifas_vehiculos, db.gasConfig, pushToGas]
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

  // CRUD Empleados / Colaboradores (Admin)
  const upsertEmployee = useCallback(
    (emp: UpsertEmployeeInput): { ok: boolean; error?: string } => {
      if (!emp.nombre.trim()) return { ok: false, error: 'Ingresa el nombre del colaborador.' };
      if (!/^\d{4}$/.test(emp.pin)) return { ok: false, error: 'El PIN debe ser de exactamente 4 dígitos numéricos.' };

      const duplicate = db.usuarios.find(
        (u) => u.rol === 'OPERADOR' && u.pin === emp.pin && u.id !== emp.id
      );
      if (duplicate) {
        return { ok: false, error: `El PIN ${emp.pin} ya está asignado a ${duplicate.nombre}.` };
      }

      const profileFields = {
        nombre: emp.nombre.trim(),
        pin: emp.pin,
        activo: emp.activo,
        cedula: emp.cedula?.trim() || '',
        telefono: emp.telefono?.trim() || '',
        direccion: emp.direccion?.trim() || '',
        tipo_sangre: (emp.tipo_sangre || '') as TipoSangre | '',
        contacto_emergencia_nombre: emp.contacto_emergencia_nombre?.trim() || '',
        contacto_emergencia_parentesco: emp.contacto_emergencia_parentesco?.trim() || '',
        contacto_emergencia_telefono: emp.contacto_emergencia_telefono?.trim() || '',
        eps: emp.eps?.trim() || '',
        fecha_ingreso: emp.fecha_ingreso || '',
        cargo: emp.cargo?.trim() || '',
        observaciones: emp.observaciones?.trim() || '',
      };

      if (emp.id) {
        const existing = db.usuarios.find((u) => u.id === emp.id);
        if (existing) {
          const updatedUser: Usuario = {
            ...existing,
            ...profileFields,
            restricciones_horario: emp.restricciones_horario ?? existing.restricciones_horario,
          };
          setDb((prev) => ({
            ...prev,
            usuarios: prev.usuarios.map((u) => (u.id === emp.id ? updatedUser : u)),
          }));
          void pushToGas('usuarios', serializeUsuarioForGas(updatedUser), db.gasConfig);
        }
      } else {
        const nuevo: Usuario = {
          id: generateId('usr-op'),
          rol: 'OPERADOR',
          creado_en: new Date().toISOString(),
          ...profileFields,
          restricciones_horario: emp.restricciones_horario,
        };
        setDb((prev) => ({ ...prev, usuarios: [...prev.usuarios, nuevo] }));
        void pushToGas('usuarios', serializeUsuarioForGas(nuevo), db.gasConfig);
      }
      return { ok: true };
    },
    [db.usuarios, db.gasConfig, pushToGas]
  );

  // Actualizar condiciones/restricciones de horario de un colaborador
  const updateEmployeeRestrictions = useCallback(
    (usuarioId: string, restricciones: ColaboradorRestricciones) => {
      const existing = db.usuarios.find((u) => u.id === usuarioId);
      if (!existing) return;
      const updatedUser: Usuario = { ...existing, restricciones_horario: restricciones };
      setDb((prev) => ({
        ...prev,
        usuarios: prev.usuarios.map((u) => (u.id === usuarioId ? updatedUser : u)),
      }));
      void pushToGas('usuarios', serializeUsuarioForGas(updatedUser), db.gasConfig);
    },
    [db.usuarios, db.gasConfig, pushToGas]
  );

  // Guardar configuración de horario y roles de una sede
  const updateScheduleConfig = useCallback(
    (config: ConfiguracionHorarioSede) => {
      setDb((prev) => {
        const exists = prev.horarios_config.some((h) => h.sede_id === config.sede_id);
        return {
          ...prev,
          horarios_config: exists
            ? prev.horarios_config.map((h) => (h.sede_id === config.sede_id ? config : h))
            : [...prev.horarios_config, config],
        };
      });
      void pushToGas('horarios_config', serializeHorarioForGas(config), db.gasConfig);
    },
    [db.gasConfig, pushToGas]
  );

  // Guardar o actualizar programación mensual generada/editada
  const saveMonthlySchedule = useCallback(
    (prog: ProgramacionMensual) => {
      setDb((prev) => {
        const exists = prev.programaciones_mensuales.some(
          (p) => p.sede_id === prog.sede_id && p.anio === prog.anio && p.mes === prog.mes
        );
        return {
          ...prev,
          programaciones_mensuales: exists
            ? prev.programaciones_mensuales.map((p) =>
                p.sede_id === prog.sede_id && p.anio === prog.anio && p.mes === prog.mes ? prog : p
              )
            : [prog, ...prev.programaciones_mensuales],
        };
      });
      void pushToGas('programacion_mensual', serializeProgramacionForGas(prog), db.gasConfig);
    },
    [db.gasConfig, pushToGas]
  );

  // Guardar lote de programaciones mensuales (ej. al programar todas las sedes)
  const saveAllMonthlySchedules = useCallback(
    (progs: ProgramacionMensual[]) => {
      setDb((prev) => {
        const nextList = [...prev.programaciones_mensuales];
        progs.forEach((prog) => {
          const idx = nextList.findIndex(
            (p) => p.sede_id === prog.sede_id && p.anio === prog.anio && p.mes === prog.mes
          );
          if (idx >= 0) {
            nextList[idx] = prog;
          } else {
            nextList.unshift(prog);
          }
        });
        return { ...prev, programaciones_mensuales: nextList };
      });
      progs.forEach((prog) => {
        void pushToGas('programacion_mensual', serializeProgramacionForGas(prog), db.gasConfig);
      });
    },
    [db.gasConfig, pushToGas]
  );

  // CRUD Sedes, Pisos y Sótanos
  const upsertSede = useCallback(
    (input: UpsertSedeInput): { ok: boolean; error?: string; sede?: Sede } => {
      if (!input.nombre.trim()) {
        return { ok: false, error: 'Ingresa el nombre de la sede.' };
      }

      if (input.id) {
        const existing = db.sedes.find((s) => s.id === input.id);
        if (!existing) {
          return { ok: false, error: 'Sede no encontrada.' };
        }
        const updatedSede: Sede = {
          ...existing,
          nombre: input.nombre.trim(),
          direccion: input.direccion.trim(),
          telefono: input.telefono.trim(),
          activa: input.activa,
        };
        setDb((prev) => ({
          ...prev,
          sedes: prev.sedes.map((s) => (s.id === input.id ? updatedSede : s)),
        }));
        void pushToGas('sedes', updatedSede, db.gasConfig);
        return { ok: true, sede: updatedSede };
      }

      const sedeNum = db.sedes.length + 1;
      const candidateId = `sede-${sedeNum}`;
      const sedeId = db.sedes.some((s) => s.id === candidateId)
        ? generateId('sede')
        : candidateId;

      const nuevaSede: Sede = {
        id: sedeId,
        nombre: input.nombre.trim(),
        direccion: input.direccion.trim(),
        telefono: input.telefono.trim(),
        activa: input.activa,
      };

      const capInicial = Math.max(1, Math.round(input.capacidadInicial || 50));
      const primerPiso: Piso = {
        id: generateId('lvl'),
        sede_id: sedeId,
        tipo: 'PISO',
        codigo: 'P1',
        numero: 1,
        nombre: 'Piso 1',
        capacidad: capInicial,
      };

      const horarioInicial = createDefaultScheduleConfig(sedeId, 'HORARIO_FIJO');

      setDb((prev) => ({
        ...prev,
        sedes: [...prev.sedes, nuevaSede],
        pisos: [...prev.pisos, primerPiso],
        horarios_config: [...prev.horarios_config, horarioInicial],
        consecutivos: {
          ...prev.consecutivos,
          [sedeId]: sedeNum * 1000,
        },
      }));

      void pushToGas('sedes', nuevaSede, db.gasConfig);
      void pushToGas('pisos', primerPiso, db.gasConfig);
      void pushToGas('horarios_config', serializeHorarioForGas(horarioInicial), db.gasConfig);
      return { ok: true, sede: nuevaSede };
    },
    [db.sedes, db.gasConfig, pushToGas]
  );

  const addLevelToSede = useCallback(
    (sedeId: string, tipo: TipoNivel, capacidad = 40): { ok: boolean; error?: string; nivel?: Piso } => {
      const sede = db.sedes.find((s) => s.id === sedeId);
      if (!sede) return { ok: false, error: 'Sede no encontrada.' };

      const existingSameType = db.pisos.filter(
        (p) => p.sede_id === sedeId && (p.tipo || 'PISO') === tipo
      );
      const nextNum =
        existingSameType.reduce((max, p) => Math.max(max, p.numero), 0) + 1;
      const codigo = `${tipo === 'SOTANO' ? 'S' : 'P'}${nextNum}`;
      const nombre =
        tipo === 'SOTANO' ? `Sótano ${nextNum} (${codigo})` : `Piso ${nextNum}`;

      const nuevoNivel: Piso = {
        id: generateId('lvl'),
        sede_id: sedeId,
        tipo,
        codigo,
        numero: nextNum,
        nombre,
        capacidad: Math.max(1, Math.round(capacidad || 40)),
      };

      setDb((prev) => ({
        ...prev,
        pisos: [...prev.pisos, nuevoNivel],
      }));
      void pushToGas('pisos', nuevoNivel, db.gasConfig);
      return { ok: true, nivel: nuevoNivel };
    },
    [db.sedes, db.pisos, db.gasConfig, pushToGas]
  );

  const updateLevel = useCallback(
    (nivelId: string, updates: { nombre?: string; capacidad?: number }): { ok: boolean; error?: string } => {
      const target = db.pisos.find((p) => p.id === nivelId);
      if (!target) return { ok: false, error: 'Nivel no encontrado.' };

      const nextCap =
        updates.capacidad !== undefined
          ? Math.round(updates.capacidad)
          : target.capacidad;
      if (!Number.isFinite(nextCap) || nextCap < 1) {
        return { ok: false, error: 'La capacidad mínima debe ser 1 cupo.' };
      }

      const updatedNivel: Piso = {
        ...target,
        nombre: updates.nombre !== undefined ? updates.nombre.trim() || target.nombre : target.nombre,
        capacidad: nextCap,
      };

      setDb((prev) => ({
        ...prev,
        pisos: prev.pisos.map((p) => (p.id === nivelId ? updatedNivel : p)),
      }));
      void pushToGas('pisos', updatedNivel, db.gasConfig);
      return { ok: true };
    },
    [db.pisos, db.gasConfig, pushToGas]
  );

  const deleteLevel = useCallback(
    (nivelId: string): { ok: boolean; error?: string } => {
      const target = db.pisos.find((p) => p.id === nivelId);
      if (!target) return { ok: false, error: 'Nivel no encontrado.' };

      const sameSedeCount = db.pisos.filter((p) => p.sede_id === target.sede_id).length;
      if (sameSedeCount <= 1) {
        return { ok: false, error: 'La sede debe tener al menos 1 piso o sótano.' };
      }

      const activeMotos = db.tickets.filter(
        (t) => t.estado === 'ACTIVO' && t.piso_id === nivelId
      ).length;
      if (activeMotos > 0) {
        return {
          ok: false,
          error: `No se puede eliminar "${target.nombre}" porque tiene ${activeMotos} moto(s) parqueada(s) adentro.`,
        };
      }

      setDb((prev) => ({
        ...prev,
        pisos: prev.pisos.filter((p) => p.id !== nivelId),
      }));
      return { ok: true };
    },
    [db.pisos, db.tickets]
  );

  // CRUD Tarifas y Tipos de Vehículo
  const upsertVehicleTariff = useCallback(
    (tariff: VehicleTariffConfig): { ok: boolean; error?: string } => {
      if (!tariff.nombre.trim()) {
        return { ok: false, error: 'El tipo de vehículo debe tener un nombre.' };
      }

      const nextList = db.tarifas_vehiculos.some((t) => t.id === tariff.id)
        ? db.tarifas_vehiculos.map((t) => (t.id === tariff.id ? tariff : t))
        : [...db.tarifas_vehiculos, tariff];

      if (!nextList.some((t) => t.activo)) {
        return {
          ok: false,
          error: 'Debe permanecer al menos 1 tipo de vehículo activo para operar.',
        };
      }

      setDb((prev) => ({
        ...prev,
        tarifas_vehiculos: nextList,
      }));
      void pushToGas('tarifas_vehiculos', serializeTariffForGas(tariff), db.gasConfig);
      return { ok: true };
    },
    [db.tarifas_vehiculos, db.gasConfig, pushToGas]
  );

  const createCustomVehicleTariff = useCallback(
    (input: {
      nombre: string;
      acepta_cascos: boolean;
      requiere_placa: boolean;
      modo_cobro: BillingMode;
      valor_base: number;
      valor_mensualidad: number;
    }): { ok: boolean; error?: string; tariff?: VehicleTariffConfig } => {
      const cleanName = input.nombre.trim();
      if (!cleanName) {
        return { ok: false, error: 'Ingresa el nombre del tipo de vehículo.' };
      }
      const id = cleanName
        .toUpperCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^_|_$/g, '');

      if (!id || db.tarifas_vehiculos.some((t) => t.id === id)) {
        return { ok: false, error: `Ya existe un tipo de vehículo llamado "${cleanName}".` };
      }

      const baseVal = Math.max(0, Math.round(input.valor_base || 0));
      const newTariff: VehicleTariffConfig = {
        id,
        nombre: cleanName,
        codigo_corto: id.slice(0, 6),
        activo: true,
        acepta_cascos: input.acepta_cascos,
        requiere_placa: input.requiere_placa,
        modo_cobro: input.modo_cobro,
        valor_minuto: input.modo_cobro === 'MINUTO' ? baseVal : 50,
        valor_fraccion: input.modo_cobro === 'FRACCION' ? baseVal : 1200,
        minutos_fraccion: 30,
        valor_hora: input.modo_cobro === 'HORA' ? baseVal : 2000,
        valor_dia: input.modo_cobro === 'DIA' ? baseVal : 4000,
        tarifa_minima: 0,
        minutos_gracia: 0,
        tope_maximo_dia: 0,
        mensualidad_activa: input.valor_mensualidad > 0,
        valor_mensualidad: Math.max(0, Math.round(input.valor_mensualidad || 0)),
        vigencia_mensualidad_dias: 30,
      };

      setDb((prev) => ({
        ...prev,
        tarifas_vehiculos: [...prev.tarifas_vehiculos, newTariff],
      }));
      void pushToGas('tarifas_vehiculos', serializeTariffForGas(newTariff), db.gasConfig);
      return { ok: true, tariff: newTariff };
    },
    [db.tarifas_vehiculos, db.gasConfig, pushToGas]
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
            usuarios: db.usuarios.map(serializeUsuarioForGas),
            turnos: db.turnos,
            tickets: db.tickets,
            mensualidades: db.mensualidades,
            pagos_mensualidad: db.pagos_mensualidad,
            gastos: db.gastos,
            horarios_config: db.horarios_config.map(serializeHorarioForGas),
            programacion_mensual: db.programaciones_mensuales.map(serializeProgramacionForGas),
            tarifas_vehiculos: db.tarifas_vehiculos.map(serializeTariffForGas),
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
    updateExitPaymentMethod,
    renewOrCreateMensualidad,
    registerExpense,
    closeShift,
    upsertEmployee,
    updateEmployeeRestrictions,
    updateScheduleConfig,
    saveMonthlySchedule,
    saveAllMonthlySchedules,
    upsertSede,
    addLevelToSede,
    updateLevel,
    deleteLevel,
    upsertVehicleTariff,
    createCustomVehicleTariff,
    deleteMensualidad,
    updateGasConfig,
    bulkSyncToGas,
    resetSeedData,
  };
}

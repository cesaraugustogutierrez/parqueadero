import { useCallback, useEffect, useState } from 'react';
import { createSeedDatabase } from '../data/seed';
import {
  DEFAULT_PARQUEADERO_ID,
  SPREADSHEET_ID_DEFAULT,
  type BackupConfig,
  type BackupLogEntry,
  type BillingMode,
  type ColaboradorRestricciones,
  type ConfiguracionHorarioSede,
  type GasConfig,
  type Gasto,
  type Mensualidad,
  type PagoMensualidad,
  type PagoParqueadero,
  type ParkingDatabase,
  type Parqueadero,
  type ParqueaderoEstado,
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
  createDefaultVehicleTariffs,
  getTariffForVehicle,
  normalizeVehicleIdentifier,
} from '../utils/pricing';
import { createDefaultScheduleConfig, normalizeRestrictions } from '../utils/scheduler';
import { computeNextDueDate, resolveParqueaderoId, toYmd } from '../utils/tenant';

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
    parqueadero_id: u.rol === 'SUPER_ADMIN' ? '' : resolveParqueaderoId(u.parqueadero_id),
    restricciones_json: u.restricciones_horario ? JSON.stringify(u.restricciones_horario) : '',
  };
}

function serializeHorarioForGas(h: ConfiguracionHorarioSede) {
  return {
    sede_id: h.sede_id,
    parqueadero_id: resolveParqueaderoId(h.parqueadero_id),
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
    parqueadero_id: resolveParqueaderoId(p.parqueadero_id),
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
  const pkId = resolveParqueaderoId(t.parqueadero_id);
  return {
    id: `${pkId}::${t.id}`,
    parqueadero_id: pkId,
    tipo_id: t.id,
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
    config_json: JSON.stringify({ ...t, parqueadero_id: pkId }),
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

export interface CreateParqueaderoInput {
  nombre: string;
  codigo?: string;
  ciudad: string;
  nit_rut?: string;
  nombre_contacto: string;
  telefono_contacto: string;
  email_contacto?: string;
  estado: ParqueaderoEstado;
  plan_nombre: string;
  valor_mensual: number;
  dia_pago: number;
  fecha_proximo_pago: string;
  notas?: string;
  admin_nombre: string;
  admin_usuario: string;
  admin_password: string;
  sede_inicial_nombre?: string;
  capacidad_inicial?: number;
}

export interface UpdateParqueaderoInput {
  id: string;
  nombre: string;
  codigo?: string;
  ciudad: string;
  nit_rut?: string;
  nombre_contacto: string;
  telefono_contacto: string;
  email_contacto?: string;
  estado: ParqueaderoEstado;
  plan_nombre: string;
  valor_mensual: number;
  dia_pago: number;
  fecha_proximo_pago: string;
  notas?: string;
  admin_nombre?: string;
  admin_usuario?: string;
  admin_password?: string;
}

export interface RegisterParqueaderoPaymentInput {
  parqueaderoId: string;
  valor: number;
  metodoPago: PaymentMethod;
  periodo: string;
  referencia: string;
  observacion: string;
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

  const parqueaderos: Parqueadero[] =
    Array.isArray(parsed.parqueaderos) && parsed.parqueaderos.length > 0
      ? parsed.parqueaderos.map((p) => ({
          ...p,
          id: resolveParqueaderoId(p.id),
          estado: p.estado || 'ACTIVO',
          dia_pago: Math.min(31, Math.max(1, Number(p.dia_pago) || 5)),
          valor_mensual: Math.max(0, Number(p.valor_mensual) || 0),
          ultimo_pago_fecha: p.ultimo_pago_fecha ?? null,
          notas: p.notas || '',
        }))
      : seed.parqueaderos;

  const sedes: Sede[] = (
    Array.isArray(parsed.sedes) && parsed.sedes.length > 0 ? parsed.sedes : seed.sedes
  ).map((s) => ({
    ...s,
    parqueadero_id: resolveParqueaderoId(s.parqueadero_id),
  }));

  const sedeTenantMap = new Map<string, string>();
  sedes.forEach((s) => {
    sedeTenantMap.set(s.id, resolveParqueaderoId(s.parqueadero_id));
  });

  const pisos: Piso[] = (
    Array.isArray(parsed.pisos) && parsed.pisos.length > 0 ? parsed.pisos : seed.pisos
  ).map((p) => {
    const tipo: TipoNivel = p.tipo === 'SOTANO' ? 'SOTANO' : 'PISO';
    const numero = Number(p.numero) || 1;
    const codigo = p.codigo || `${tipo === 'SOTANO' ? 'S' : 'P'}${numero}`;
    return {
      ...p,
      parqueadero_id: resolveParqueaderoId(p.parqueadero_id || sedeTenantMap.get(p.sede_id)),
      tipo,
      numero,
      codigo,
      nombre: p.nombre || (tipo === 'SOTANO' ? `Sótano ${numero} (${codigo})` : `Piso ${numero}`),
    };
  });

  const rawUsuarios: Usuario[] =
    Array.isArray(parsed.usuarios) && parsed.usuarios.length > 0 ? parsed.usuarios : seed.usuarios;

  const hasSuperAdmin = rawUsuarios.some((u) => u.rol === 'SUPER_ADMIN');
  const seedMaster = seed.usuarios.find((u) => u.rol === 'SUPER_ADMIN');
  const usuariosWithMaster =
    hasSuperAdmin || !seedMaster ? rawUsuarios : [seedMaster, ...rawUsuarios];

  const usuarios: Usuario[] = usuariosWithMaster.map((u) => {
    if (u.rol === 'SUPER_ADMIN') {
      return { ...u, parqueadero_id: undefined };
    }
    const pkId = resolveParqueaderoId(u.parqueadero_id);
    if (u.rol !== 'OPERADOR') {
      return { ...u, parqueadero_id: pkId };
    }
    const firstTenantSede = sedes.find((s) => resolveParqueaderoId(s.parqueadero_id) === pkId);
    return {
      ...u,
      parqueadero_id: pkId,
      restricciones_horario: normalizeRestrictions(u.restricciones_horario, firstTenantSede?.id),
    };
  });

  let tarifas_vehiculos: VehicleTariffConfig[] =
    Array.isArray(parsed.tarifas_vehiculos) && parsed.tarifas_vehiculos.length > 0
      ? parsed.tarifas_vehiculos.map((t) => ({
          ...t,
          parqueadero_id: resolveParqueaderoId(t.parqueadero_id),
        }))
      : seed.tarifas_vehiculos;

  // Garantizar que cada parqueadero tenga tarifas propias y al menos una activa
  parqueaderos.forEach((pk) => {
    const tenantTariffs = tarifas_vehiculos.filter(
      (t) => resolveParqueaderoId(t.parqueadero_id) === pk.id
    );
    if (tenantTariffs.length === 0) {
      tarifas_vehiculos = [
        ...tarifas_vehiculos,
        ...createDefaultVehicleTariffs().map((t) => ({ ...t, parqueadero_id: pk.id })),
      ];
    } else if (!tenantTariffs.some((t) => t.activo)) {
      const firstId = tenantTariffs[0].id;
      tarifas_vehiculos = tarifas_vehiculos.map((t) =>
        resolveParqueaderoId(t.parqueadero_id) === pk.id && t.id === firstId
          ? { ...t, activo: true }
          : t
      );
    }
  });

  const stampFromSede = <T extends { parqueadero_id?: string; sede_id?: string }>(items: T[]): T[] =>
    items.map((item) => ({
      ...item,
      parqueadero_id: resolveParqueaderoId(
        item.parqueadero_id || (item.sede_id ? sedeTenantMap.get(item.sede_id) : undefined)
      ),
    }));

  return {
    ...seed,
    ...parsed,
    parqueaderos,
    pagos_parqueaderos: Array.isArray(parsed.pagos_parqueaderos)
      ? parsed.pagos_parqueaderos
      : seed.pagos_parqueaderos,
    backup_config: {
      ...seed.backup_config,
      ...(parsed.backup_config || {}),
    },
    backups_log: Array.isArray(parsed.backups_log) ? parsed.backups_log : [],
    sedes,
    pisos,
    usuarios,
    turnos: stampFromSede(Array.isArray(parsed.turnos) ? parsed.turnos : seed.turnos),
    tickets: stampFromSede(Array.isArray(parsed.tickets) ? parsed.tickets : seed.tickets),
    mensualidades: stampFromSede(
      Array.isArray(parsed.mensualidades) ? parsed.mensualidades : seed.mensualidades
    ),
    pagos_mensualidad: stampFromSede(
      Array.isArray(parsed.pagos_mensualidad) ? parsed.pagos_mensualidad : seed.pagos_mensualidad
    ),
    gastos: stampFromSede(Array.isArray(parsed.gastos) ? parsed.gastos : seed.gastos),
    tarifas_vehiculos,
    gasConfig: {
      ...seed.gasConfig,
      ...(parsed.gasConfig || {}),
      spreadsheetId,
    },
    horarios_config: stampFromSede(
      Array.isArray(parsed.horarios_config) && parsed.horarios_config.length > 0
        ? parsed.horarios_config
        : seed.horarios_config
    ),
    programaciones_mensuales: stampFromSede(
      Array.isArray(parsed.programaciones_mensuales) ? parsed.programaciones_mensuales : []
    ),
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

      const sedeObj = db.sedes.find((s) => s.id === sedeId);
      const parqueaderoId = resolveParqueaderoId(sedeObj?.parqueadero_id);

      const now = new Date();
      const nuevoTurno: Turno = {
        id: generateId('tur'),
        parqueadero_id: parqueaderoId,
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
    [db.turnos, db.sedes, db.gasConfig, pushToGas]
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
      const sedeObj = db.sedes.find((s) => s.id === params.sedeId);
      const parqueaderoId = resolveParqueaderoId(sedeObj?.parqueadero_id);

      const tenantTariffs = db.tarifas_vehiculos.filter(
        (t) => resolveParqueaderoId(t.parqueadero_id) === parqueaderoId
      );
      const tenantTickets = db.tickets.filter(
        (t) => resolveParqueaderoId(t.parqueadero_id) === parqueaderoId
      );
      const tenantMensualidades = db.mensualidades.filter(
        (m) => resolveParqueaderoId(m.parqueadero_id) === parqueaderoId
      );
      const tenantSedes = db.sedes.filter(
        (s) => resolveParqueaderoId(s.parqueadero_id) === parqueaderoId
      );

      const tariff = getTariffForVehicle(tenantTariffs, params.tipoVehiculo);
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

      const alreadyInside = tenantTickets.find(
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
        const ocupados = tenantTickets.filter(
          (t) => t.estado === 'ACTIVO' && t.piso_id === piso.id
        ).length;
        if (ocupados >= piso.capacidad) {
          return { ok: false, error: `El ${piso.nombre} está lleno (${ocupados}/${piso.capacidad}).` };
        }
      }

      const mCheck = checkMensualidadStatus(cleanPlaca, tenantMensualidades);
      const esMensualidad =
        tariff.mensualidad_activa &&
        (mCheck.status === 'ACTIVA' || mCheck.status === 'POR_VENCER');

      const nextNum = (db.consecutivos[params.sedeId] || 1000) + 1;
      const sedeIdx = tenantSedes.findIndex((s) => s.id === params.sedeId);
      const prefix = `S${sedeIdx >= 0 ? sedeIdx + 1 : 1}`;
      const consecutivo = `${prefix}-${String(nextNum).padStart(6, '0')}`;

      const finalCascos: 0 | 1 | 2 = tariff.acepta_cascos ? params.cantidadCascos : 0;

      const newTicket: Ticket = {
        id: generateId('TK'),
        parqueadero_id: parqueaderoId,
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

      const parqueaderoId = resolveParqueaderoId(target.parqueadero_id);
      const tenantTariffs = db.tarifas_vehiculos.filter(
        (t) => resolveParqueaderoId(t.parqueadero_id) === parqueaderoId
      );
      const tenantMensualidades = db.mensualidades.filter(
        (m) => resolveParqueaderoId(m.parqueadero_id) === parqueaderoId
      );

      const tariff = getTariffForVehicle(tenantTariffs, target.tipo_vehiculo);
      const mCheck = checkMensualidadStatus(target.placa, tenantMensualidades);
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
    (
      params: {
        placa: string;
        tipoVehiculo?: VehicleTypeId;
        nombreCliente: string;
        telefonoCliente: string;
        sedeId: string;
        metodoPago: PaymentMethod;
        turnoId: string | null;
        usuarioId: string;
      },
      explicitParqueaderoId?: string
    ): Mensualidad => {
      const cleanPlaca = normalizePlaca(params.placa);
      const now = new Date();
      const sedeObj = db.sedes.find((s) => s.id === params.sedeId);
      const userObj = db.usuarios.find((u) => u.id === params.usuarioId);
      const parqueaderoId = resolveParqueaderoId(
        explicitParqueaderoId || sedeObj?.parqueadero_id || userObj?.parqueadero_id
      );

      const tenantMensualidades = db.mensualidades.filter(
        (m) => resolveParqueaderoId(m.parqueadero_id) === parqueaderoId
      );
      const tenantTariffs = db.tarifas_vehiculos.filter(
        (t) => resolveParqueaderoId(t.parqueadero_id) === parqueaderoId
      );

      const existing = tenantMensualidades.find((m) => normalizePlaca(m.placa) === cleanPlaca);
      const tariff = getTariffForVehicle(
        tenantTariffs,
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
        parqueadero_id: parqueaderoId,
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
        parqueadero_id: parqueaderoId,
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
    [db.mensualidades, db.tarifas_vehiculos, db.sedes, db.usuarios, db.gasConfig, pushToGas]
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

      const sedeObj = db.sedes.find((s) => s.id === params.sedeId);
      const parqueaderoId = resolveParqueaderoId(sedeObj?.parqueadero_id);

      const nuevoGasto: Gasto = {
        id: generateId('gas'),
        parqueadero_id: parqueaderoId,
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
    [db.sedes, db.gasConfig, pushToGas]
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

  // CRUD Empleados / Colaboradores (Admin por parqueadero)
  const upsertEmployee = useCallback(
    (emp: UpsertEmployeeInput, parqueaderoId = DEFAULT_PARQUEADERO_ID): { ok: boolean; error?: string } => {
      if (!emp.nombre.trim()) return { ok: false, error: 'Ingresa el nombre del colaborador.' };
      if (!/^\d{4}$/.test(emp.pin)) return { ok: false, error: 'El PIN debe ser de exactamente 4 dígitos numéricos.' };

      const targetTenant = resolveParqueaderoId(parqueaderoId);
      const duplicate = db.usuarios.find(
        (u) =>
          u.rol === 'OPERADOR' &&
          resolveParqueaderoId(u.parqueadero_id) === targetTenant &&
          u.pin === emp.pin &&
          u.id !== emp.id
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
            parqueadero_id: resolveParqueaderoId(existing.parqueadero_id || targetTenant),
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
          parqueadero_id: targetTenant,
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
      const sedeObj = db.sedes.find((s) => s.id === config.sede_id);
      const stamped: ConfiguracionHorarioSede = {
        ...config,
        parqueadero_id: resolveParqueaderoId(config.parqueadero_id || sedeObj?.parqueadero_id),
      };
      setDb((prev) => {
        const exists = prev.horarios_config.some((h) => h.sede_id === stamped.sede_id);
        return {
          ...prev,
          horarios_config: exists
            ? prev.horarios_config.map((h) => (h.sede_id === stamped.sede_id ? stamped : h))
            : [...prev.horarios_config, stamped],
        };
      });
      void pushToGas('horarios_config', serializeHorarioForGas(stamped), db.gasConfig);
    },
    [db.sedes, db.gasConfig, pushToGas]
  );

  // Guardar o actualizar programación mensual generada/editada
  const saveMonthlySchedule = useCallback(
    (prog: ProgramacionMensual) => {
      const sedeObj = db.sedes.find((s) => s.id === prog.sede_id);
      const stamped: ProgramacionMensual = {
        ...prog,
        parqueadero_id: resolveParqueaderoId(prog.parqueadero_id || sedeObj?.parqueadero_id),
      };
      setDb((prev) => {
        const exists = prev.programaciones_mensuales.some(
          (p) => p.sede_id === stamped.sede_id && p.anio === stamped.anio && p.mes === stamped.mes
        );
        return {
          ...prev,
          programaciones_mensuales: exists
            ? prev.programaciones_mensuales.map((p) =>
                p.sede_id === stamped.sede_id && p.anio === stamped.anio && p.mes === stamped.mes
                  ? stamped
                  : p
              )
            : [stamped, ...prev.programaciones_mensuales],
        };
      });
      void pushToGas('programacion_mensual', serializeProgramacionForGas(stamped), db.gasConfig);
    },
    [db.sedes, db.gasConfig, pushToGas]
  );

  // Guardar lote de programaciones mensuales (ej. al programar todas las sedes)
  const saveAllMonthlySchedules = useCallback(
    (progs: ProgramacionMensual[]) => {
      const stampedProgs = progs.map((prog) => {
        const sedeObj = db.sedes.find((s) => s.id === prog.sede_id);
        return {
          ...prog,
          parqueadero_id: resolveParqueaderoId(prog.parqueadero_id || sedeObj?.parqueadero_id),
        };
      });
      setDb((prev) => {
        const nextList = [...prev.programaciones_mensuales];
        stampedProgs.forEach((prog) => {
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
      stampedProgs.forEach((prog) => {
        void pushToGas('programacion_mensual', serializeProgramacionForGas(prog), db.gasConfig);
      });
    },
    [db.sedes, db.gasConfig, pushToGas]
  );

  // CRUD Sedes, Pisos y Sótanos
  const upsertSede = useCallback(
    (input: UpsertSedeInput, parqueaderoId = DEFAULT_PARQUEADERO_ID): { ok: boolean; error?: string; sede?: Sede } => {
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
          parqueadero_id: resolveParqueaderoId(existing.parqueadero_id || parqueaderoId),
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

      const targetTenant = resolveParqueaderoId(parqueaderoId);
      const tenantSedes = db.sedes.filter(
        (s) => resolveParqueaderoId(s.parqueadero_id) === targetTenant
      );
      const sedeNum = tenantSedes.length + 1;
      const candidateId =
        targetTenant === DEFAULT_PARQUEADERO_ID
          ? `sede-${sedeNum}`
          : `${targetTenant}-sede-${sedeNum}`;
      const sedeId = db.sedes.some((s) => s.id === candidateId)
        ? generateId('sede')
        : candidateId;

      const nuevaSede: Sede = {
        id: sedeId,
        parqueadero_id: targetTenant,
        nombre: input.nombre.trim(),
        direccion: input.direccion.trim(),
        telefono: input.telefono.trim(),
        activa: input.activa,
      };

      const capInicial = Math.max(1, Math.round(input.capacidadInicial || 50));
      const primerPiso: Piso = {
        id: generateId('lvl'),
        parqueadero_id: targetTenant,
        sede_id: sedeId,
        tipo: 'PISO',
        codigo: 'P1',
        numero: 1,
        nombre: 'Piso 1',
        capacidad: capInicial,
      };

      const horarioInicial: ConfiguracionHorarioSede = {
        ...createDefaultScheduleConfig(sedeId, 'HORARIO_FIJO'),
        parqueadero_id: targetTenant,
      };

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
        parqueadero_id: resolveParqueaderoId(sede.parqueadero_id),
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

  // CRUD Tarifas y Tipos de Vehículo (aislado por parqueadero)
  const upsertVehicleTariff = useCallback(
    (
      tariff: VehicleTariffConfig,
      parqueaderoId = DEFAULT_PARQUEADERO_ID
    ): { ok: boolean; error?: string } => {
      if (!tariff.nombre.trim()) {
        return { ok: false, error: 'El tipo de vehículo debe tener un nombre.' };
      }

      const targetTenant = resolveParqueaderoId(tariff.parqueadero_id || parqueaderoId);
      const stampedTariff: VehicleTariffConfig = { ...tariff, parqueadero_id: targetTenant };

      const tenantTariffs = db.tarifas_vehiculos.filter(
        (t) => resolveParqueaderoId(t.parqueadero_id) === targetTenant
      );
      const existsInTenant = tenantTariffs.some((t) => t.id === stampedTariff.id);
      const nextTenantList = existsInTenant
        ? tenantTariffs.map((t) => (t.id === stampedTariff.id ? stampedTariff : t))
        : [...tenantTariffs, stampedTariff];

      if (!nextTenantList.some((t) => t.activo)) {
        return {
          ok: false,
          error: 'Debe permanecer al menos 1 tipo de vehículo activo para operar.',
        };
      }

      setDb((prev) => ({
        ...prev,
        tarifas_vehiculos: existsInTenant
          ? prev.tarifas_vehiculos.map((t) =>
              t.id === stampedTariff.id && resolveParqueaderoId(t.parqueadero_id) === targetTenant
                ? stampedTariff
                : t
            )
          : [...prev.tarifas_vehiculos, stampedTariff],
      }));
      void pushToGas('tarifas_vehiculos', serializeTariffForGas(stampedTariff), db.gasConfig);
      return { ok: true };
    },
    [db.tarifas_vehiculos, db.gasConfig, pushToGas]
  );

  const createCustomVehicleTariff = useCallback(
    (
      input: {
        nombre: string;
        acepta_cascos: boolean;
        requiere_placa: boolean;
        modo_cobro: BillingMode;
        valor_base: number;
        valor_mensualidad: number;
      },
      parqueaderoId = DEFAULT_PARQUEADERO_ID
    ): { ok: boolean; error?: string; tariff?: VehicleTariffConfig } => {
      const cleanName = input.nombre.trim();
      if (!cleanName) {
        return { ok: false, error: 'Ingresa el nombre del tipo de vehículo.' };
      }
      const targetTenant = resolveParqueaderoId(parqueaderoId);
      const id = cleanName
        .toUpperCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^_|_$/g, '');

      const duplicate = db.tarifas_vehiculos.some(
        (t) => resolveParqueaderoId(t.parqueadero_id) === targetTenant && t.id === id
      );
      if (!id || duplicate) {
        return { ok: false, error: `Ya existe un tipo de vehículo llamado "${cleanName}".` };
      }

      const baseVal = Math.max(0, Math.round(input.valor_base || 0));
      const newTariff: VehicleTariffConfig = {
        id,
        parqueadero_id: targetTenant,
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

  // =========================================================================
  // ADMINISTRADOR MAESTRO: Multi-Parqueadero, Facturación SaaS y Backups
  // =========================================================================

  const createParqueadero = useCallback(
    (input: CreateParqueaderoInput): { ok: boolean; error?: string; parqueadero?: Parqueadero } => {
      if (!input.nombre.trim()) {
        return { ok: false, error: 'Ingresa el nombre del parqueadero.' };
      }
      const adminUserClean = input.admin_usuario.trim().toLowerCase();
      if (adminUserClean.length < 3) {
        return { ok: false, error: 'El usuario administrador debe tener al menos 3 caracteres.' };
      }
      if (input.admin_password.trim().length < 4) {
        return { ok: false, error: 'La contraseña del administrador debe tener mínimo 4 caracteres.' };
      }
      const userTaken = db.usuarios.some(
        (u) =>
          (u.rol === 'ADMIN' || u.rol === 'SUPER_ADMIN') &&
          (u.usuario_admin || '').trim().toLowerCase() === adminUserClean
      );
      if (userTaken) {
        return {
          ok: false,
          error: `El usuario "${input.admin_usuario.trim()}" ya está asignado a otro parqueadero.`,
        };
      }

      const now = new Date();
      const pkId = generateId('pk');
      const codigoAuto =
        (input.codigo || input.nombre)
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9]+/g, '')
          .slice(0, 10) || pkId.toUpperCase();

      const nuevoPk: Parqueadero = {
        id: pkId,
        codigo: codigoAuto,
        nombre: input.nombre.trim(),
        ciudad: input.ciudad.trim() || 'Colombia',
        nit_rut: (input.nit_rut || '').trim(),
        nombre_contacto: input.nombre_contacto.trim() || input.admin_nombre.trim(),
        telefono_contacto: input.telefono_contacto.trim(),
        email_contacto: (input.email_contacto || '').trim(),
        estado: input.estado || 'ACTIVO',
        plan_nombre: input.plan_nombre.trim() || 'Estándar',
        valor_mensual: Math.max(0, Math.round(input.valor_mensual || 0)),
        dia_pago: Math.min(31, Math.max(1, Math.round(input.dia_pago || 5))),
        fecha_proximo_pago:
          input.fecha_proximo_pago || computeNextDueDate(undefined, input.dia_pago || 5, now),
        ultimo_pago_fecha: null,
        notas: (input.notas || '').trim(),
        creado_en: now.toISOString(),
      };

      const adminUser: Usuario = {
        id: generateId('usr-adm'),
        parqueadero_id: pkId,
        nombre: input.admin_nombre.trim() || `Admin ${nuevoPk.nombre}`,
        rol: 'ADMIN',
        usuario_admin: input.admin_usuario.trim(),
        password_admin: input.admin_password.trim(),
        activo: true,
        creado_en: now.toISOString(),
      };

      const sedeId = `${pkId}-sede-1`;
      const sedeInicial: Sede = {
        id: sedeId,
        parqueadero_id: pkId,
        nombre: (input.sede_inicial_nombre || 'Sede 1 - Principal').trim(),
        direccion: nuevoPk.ciudad,
        telefono: nuevoPk.telefono_contacto,
        activa: true,
      };

      const primerPiso: Piso = {
        id: generateId('lvl'),
        parqueadero_id: pkId,
        sede_id: sedeId,
        tipo: 'PISO',
        codigo: 'P1',
        numero: 1,
        nombre: 'Piso 1',
        capacidad: Math.max(1, Math.round(input.capacidad_inicial || 50)),
      };

      const horarioInicial: ConfiguracionHorarioSede = {
        ...createDefaultScheduleConfig(sedeId, 'HORARIO_FIJO'),
        parqueadero_id: pkId,
      };

      const tarifasIniciales: VehicleTariffConfig[] = createDefaultVehicleTariffs().map((t) => ({
        ...t,
        parqueadero_id: pkId,
      }));

      setDb((prev) => ({
        ...prev,
        parqueaderos: [...prev.parqueaderos, nuevoPk],
        usuarios: [...prev.usuarios, adminUser],
        sedes: [...prev.sedes, sedeInicial],
        pisos: [...prev.pisos, primerPiso],
        horarios_config: [...prev.horarios_config, horarioInicial],
        tarifas_vehiculos: [...prev.tarifas_vehiculos, ...tarifasIniciales],
        consecutivos: {
          ...prev.consecutivos,
          [sedeId]: 1000,
        },
      }));

      void pushToGas('parqueaderos', nuevoPk, db.gasConfig);
      void pushToGas('usuarios', serializeUsuarioForGas(adminUser), db.gasConfig);
      void pushToGas('sedes', sedeInicial, db.gasConfig);
      void pushToGas('pisos', primerPiso, db.gasConfig);
      void pushToGas('horarios_config', serializeHorarioForGas(horarioInicial), db.gasConfig);
      tarifasIniciales.forEach((t) => {
        void pushToGas('tarifas_vehiculos', serializeTariffForGas(t), db.gasConfig);
      });

      return { ok: true, parqueadero: nuevoPk };
    },
    [db.usuarios, db.gasConfig, pushToGas]
  );

  const updateParqueadero = useCallback(
    (input: UpdateParqueaderoInput): { ok: boolean; error?: string } => {
      const target = db.parqueaderos.find((p) => p.id === input.id);
      if (!target) return { ok: false, error: 'Parqueadero no encontrado.' };
      if (!input.nombre.trim()) return { ok: false, error: 'El nombre no puede estar vacío.' };

      const existingAdmin = db.usuarios.find(
        (u) => u.rol === 'ADMIN' && resolveParqueaderoId(u.parqueadero_id) === input.id
      );

      if (input.admin_usuario !== undefined) {
        const cleanUser = input.admin_usuario.trim().toLowerCase();
        if (cleanUser.length < 3) {
          return { ok: false, error: 'El usuario administrador debe tener al menos 3 caracteres.' };
        }
        const collision = db.usuarios.some(
          (u) =>
            (u.rol === 'ADMIN' || u.rol === 'SUPER_ADMIN') &&
            u.id !== existingAdmin?.id &&
            (u.usuario_admin || '').trim().toLowerCase() === cleanUser
        );
        if (collision) {
          return {
            ok: false,
            error: `El usuario "${input.admin_usuario.trim()}" ya pertenece a otro administrador.`,
          };
        }
      }

      const updatedPk: Parqueadero = {
        ...target,
        nombre: input.nombre.trim(),
        codigo: (input.codigo || target.codigo).trim().toUpperCase(),
        ciudad: input.ciudad.trim(),
        nit_rut: (input.nit_rut ?? target.nit_rut).trim(),
        nombre_contacto: input.nombre_contacto.trim(),
        telefono_contacto: input.telefono_contacto.trim(),
        email_contacto: (input.email_contacto ?? target.email_contacto).trim(),
        estado: input.estado,
        plan_nombre: input.plan_nombre.trim() || target.plan_nombre,
        valor_mensual: Math.max(0, Math.round(input.valor_mensual || 0)),
        dia_pago: Math.min(31, Math.max(1, Math.round(input.dia_pago || target.dia_pago))),
        fecha_proximo_pago: input.fecha_proximo_pago || target.fecha_proximo_pago,
        notas: (input.notas ?? target.notas).trim(),
      };

      let updatedAdmin: Usuario | null = null;
      let createdAdmin: Usuario | null = null;

      if (existingAdmin && (input.admin_usuario || input.admin_password || input.admin_nombre)) {
        updatedAdmin = {
          ...existingAdmin,
          nombre: input.admin_nombre?.trim() || existingAdmin.nombre,
          usuario_admin: input.admin_usuario?.trim() || existingAdmin.usuario_admin,
          password_admin:
            input.admin_password && input.admin_password.trim().length >= 4
              ? input.admin_password.trim()
              : existingAdmin.password_admin,
        };
      } else if (!existingAdmin && input.admin_usuario && input.admin_password) {
        createdAdmin = {
          id: generateId('usr-adm'),
          parqueadero_id: input.id,
          nombre: input.admin_nombre?.trim() || `Admin ${updatedPk.nombre}`,
          rol: 'ADMIN',
          usuario_admin: input.admin_usuario.trim(),
          password_admin: input.admin_password.trim(),
          activo: true,
          creado_en: new Date().toISOString(),
        };
      }

      setDb((prev) => ({
        ...prev,
        parqueaderos: prev.parqueaderos.map((p) => (p.id === input.id ? updatedPk : p)),
        usuarios: updatedAdmin
          ? prev.usuarios.map((u) => (u.id === updatedAdmin.id ? updatedAdmin : u))
          : createdAdmin
          ? [...prev.usuarios, createdAdmin]
          : prev.usuarios,
      }));

      void pushToGas('parqueaderos', updatedPk, db.gasConfig);
      if (updatedAdmin) {
        void pushToGas('usuarios', serializeUsuarioForGas(updatedAdmin), db.gasConfig);
      } else if (createdAdmin) {
        void pushToGas('usuarios', serializeUsuarioForGas(createdAdmin), db.gasConfig);
      }

      return { ok: true };
    },
    [db.parqueaderos, db.usuarios, db.gasConfig, pushToGas]
  );

  const toggleParqueaderoEstado = useCallback(
    (parqueaderoId: string, estado: ParqueaderoEstado) => {
      const target = db.parqueaderos.find((p) => p.id === parqueaderoId);
      if (!target) return;
      const updatedPk: Parqueadero = { ...target, estado };
      setDb((prev) => ({
        ...prev,
        parqueaderos: prev.parqueaderos.map((p) => (p.id === parqueaderoId ? updatedPk : p)),
      }));
      void pushToGas('parqueaderos', updatedPk, db.gasConfig);
    },
    [db.parqueaderos, db.gasConfig, pushToGas]
  );

  const registerParqueaderoPayment = useCallback(
    (
      input: RegisterParqueaderoPaymentInput
    ): { ok: boolean; error?: string; pago?: PagoParqueadero } => {
      const target = db.parqueaderos.find((p) => p.id === input.parqueaderoId);
      if (!target) return { ok: false, error: 'Parqueadero no encontrado.' };
      if (!input.valor || input.valor <= 0) {
        return { ok: false, error: 'Ingresa un valor de pago mayor a $0.' };
      }

      const now = new Date();
      const pago: PagoParqueadero = {
        id: generateId('ppk'),
        parqueadero_id: target.id,
        valor: Math.round(input.valor),
        metodo_pago: input.metodoPago,
        periodo:
          input.periodo.trim() ||
          `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`,
        fecha_pago: now.toISOString(),
        referencia: input.referencia.trim(),
        observacion: input.observacion.trim(),
      };

      const nextDue = computeNextDueDate(target.fecha_proximo_pago, target.dia_pago, now);
      const updatedPk: Parqueadero = {
        ...target,
        ultimo_pago_fecha: toYmd(now),
        fecha_proximo_pago: nextDue,
        estado: target.estado === 'SUSPENDIDO' ? 'ACTIVO' : target.estado,
      };

      setDb((prev) => ({
        ...prev,
        pagos_parqueaderos: [pago, ...prev.pagos_parqueaderos],
        parqueaderos: prev.parqueaderos.map((p) => (p.id === target.id ? updatedPk : p)),
      }));

      void pushToGas('pagos_parqueaderos', pago, db.gasConfig);
      void pushToGas('parqueaderos', updatedPk, db.gasConfig);
      return { ok: true, pago };
    },
    [db.parqueaderos, db.gasConfig, pushToGas]
  );

  const updateMasterCredentials = useCallback(
    (usuarioAdmin: string, passwordAdmin: string): { ok: boolean; error?: string } => {
      const cleanUser = usuarioAdmin.trim();
      const cleanPass = passwordAdmin.trim();
      if (cleanUser.length < 3) {
        return { ok: false, error: 'El usuario maestro debe tener mínimo 3 caracteres.' };
      }
      if (cleanPass.length < 4) {
        return { ok: false, error: 'La contraseña maestra debe tener mínimo 4 caracteres.' };
      }
      const master = db.usuarios.find((u) => u.rol === 'SUPER_ADMIN');
      if (!master) return { ok: false, error: 'Usuario maestro no encontrado.' };

      const collision = db.usuarios.some(
        (u) =>
          u.id !== master.id &&
          (u.usuario_admin || '').trim().toLowerCase() === cleanUser.toLowerCase()
      );
      if (collision) {
        return { ok: false, error: 'Ese nombre de usuario ya está siendo usado.' };
      }

      const updated: Usuario = {
        ...master,
        usuario_admin: cleanUser,
        password_admin: cleanPass,
      };
      setDb((prev) => ({
        ...prev,
        usuarios: prev.usuarios.map((u) => (u.id === master.id ? updated : u)),
      }));
      void pushToGas('usuarios', serializeUsuarioForGas(updated), db.gasConfig);
      return { ok: true };
    },
    [db.usuarios, db.gasConfig, pushToGas]
  );

  const updateBackupConfig = useCallback((partial: Partial<BackupConfig>) => {
    setDb((prev) => ({
      ...prev,
      backup_config: {
        ...prev.backup_config,
        ...partial,
      },
    }));
  }, []);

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
            parqueaderos: db.parqueaderos,
            pagos_parqueaderos: db.pagos_parqueaderos,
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
            backups_log: db.backups_log,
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

  const fetchGasBackupStatus = useCallback(async (): Promise<{
    ok: boolean;
    message?: string;
    triggerInstalled?: boolean;
    folderUrl?: string | null;
  }> => {
    if (!db.gasConfig.webAppUrl) {
      return { ok: false, message: 'No hay URL de Apps Script configurada.' };
    }
    try {
      const res = await fetch(`${db.gasConfig.webAppUrl}?action=backupStatus`);
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        enabled?: boolean;
        hour?: number;
        retentionDays?: number;
        triggerInstalled?: boolean;
        lastBackupAt?: string | null;
        folderUrl?: string | null;
        logs?: BackupLogEntry[];
      };
      if (!json.ok) {
        return { ok: false, message: json.error || 'No se pudo consultar el estado de backups.' };
      }
      setDb((prev) => ({
        ...prev,
        backup_config: {
          ...prev.backup_config,
          activo: Boolean(json.enabled ?? prev.backup_config.activo),
          hora_madrugada:
            typeof json.hour === 'number' ? json.hour : prev.backup_config.hora_madrugada,
          retencion_dias:
            typeof json.retentionDays === 'number'
              ? json.retentionDays
              : prev.backup_config.retencion_dias,
          ultimo_backup_en: json.lastBackupAt || prev.backup_config.ultimo_backup_en,
          carpeta_drive_url: json.folderUrl || prev.backup_config.carpeta_drive_url,
          trigger_instalado: Boolean(json.triggerInstalled),
        },
        backups_log:
          Array.isArray(json.logs) && json.logs.length > 0 ? json.logs : prev.backups_log,
      }));
      return {
        ok: true,
        triggerInstalled: Boolean(json.triggerInstalled),
        folderUrl: json.folderUrl || null,
      };
    } catch (err) {
      return {
        ok: false,
        message:
          err instanceof Error
            ? err.message
            : 'No fue posible consultar el estado remoto en Google Drive.',
      };
    }
  }, [db.gasConfig.webAppUrl]);

  const setupGasDailyBackup = useCallback(
    async (
      horaMadrugada: number,
      retencionDias: number
    ): Promise<{
      ok: boolean;
      message: string;
      needsAuthorization?: boolean;
      authUrl?: string;
    }> => {
      const hora = Math.min(5, Math.max(0, Math.round(horaMadrugada)));
      const retencion = Math.min(365, Math.max(7, Math.round(retencionDias || 30)));
      updateBackupConfig({ activo: true, hora_madrugada: hora, retencion_dias: retencion });

      if (!db.gasConfig.webAppUrl) {
        return {
          ok: false,
          message: 'Configura la URL de Google Apps Script para activar el trigger en la nube.',
        };
      }
      try {
        const res = await fetch(
          `${db.gasConfig.webAppUrl}?action=setupDailyBackup&hora=${hora}&retencion=${retencion}`
        );
        const json = (await res.json()) as {
          ok?: boolean;
          message?: string;
          error?: string;
          needsAuthorization?: boolean;
          authUrl?: string;
          folderUrl?: string | null;
        };
        if (json.ok) {
          updateBackupConfig({
            activo: true,
            hora_madrugada: hora,
            retencion_dias: retencion,
            trigger_instalado: true,
            carpeta_drive_url: json.folderUrl || db.backup_config.carpeta_drive_url,
          });
          return {
            ok: true,
            message:
              json.message ||
              `Backup diario activado todos los días a las 0${hora}:00 AM (Colombia).`,
          };
        }
        return {
          ok: false,
          needsAuthorization: Boolean(json.needsAuthorization),
          authUrl: json.authUrl,
          message: json.error || 'No se pudo programar el backup diario en Apps Script.',
        };
      } catch (err) {
        return {
          ok: false,
          message:
            err instanceof Error
              ? err.message
              : 'Error de red al programar el backup diario en Apps Script.',
        };
      }
    },
    [db.gasConfig.webAppUrl, db.backup_config.carpeta_drive_url, updateBackupConfig]
  );

  const disableGasDailyBackup = useCallback(async (): Promise<{
    ok: boolean;
    message: string;
  }> => {
    updateBackupConfig({ activo: false, trigger_instalado: false });
    if (!db.gasConfig.webAppUrl) {
      return { ok: true, message: 'Backup automático desactivado localmente.' };
    }
    try {
      const res = await fetch(`${db.gasConfig.webAppUrl}?action=disableDailyBackup`);
      const json = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      return {
        ok: Boolean(json.ok),
        message: json.message || json.error || 'Backup diario desactivado.',
      };
    } catch {
      return { ok: false, message: 'No se pudo comunicar con Apps Script.' };
    }
  }, [db.gasConfig.webAppUrl, updateBackupConfig]);

  const runGasBackupNow = useCallback(async (): Promise<{
    ok: boolean;
    message: string;
    entry?: BackupLogEntry;
  }> => {
    if (!db.gasConfig.webAppUrl) {
      return { ok: false, message: 'Configura primero la URL de Apps Script.' };
    }
    try {
      await bulkSyncToGas();
      const res = await fetch(`${db.gasConfig.webAppUrl}?action=runBackup`);
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        folderUrl?: string | null;
        entry?: BackupLogEntry;
      };
      if (!json.ok || !json.entry) {
        return { ok: false, message: json.error || 'No se pudo ejecutar el backup en Google Drive.' };
      }
      const cloudEntry = json.entry;
      setDb((prev) => ({
        ...prev,
        backup_config: {
          ...prev.backup_config,
          ultimo_backup_en: cloudEntry.fecha,
          carpeta_drive_url: json.folderUrl || prev.backup_config.carpeta_drive_url,
        },
        backups_log: [cloudEntry, ...prev.backups_log.filter((b) => b.id !== cloudEntry.id)].slice(
          0,
          60
        ),
      }));
      return {
        ok: true,
        entry: cloudEntry,
        message: `Copia guardada en Google Drive (${cloudEntry.archivo_sheet_nombre}).`,
      };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Error ejecutando copia de seguridad en Drive.',
      };
    }
  }, [db.gasConfig.webAppUrl, bulkSyncToGas]);

  const exportLocalBackupJson = useCallback((): BackupLogEntry => {
    const now = new Date();
    const stamp = `${toYmd(now)}_${String(now.getHours()).padStart(2, '0')}${String(
      now.getMinutes()
    ).padStart(2, '0')}`;
    const fileName = `PARKITY_Backup_${stamp}.json`;
    const totalRegistros =
      db.parqueaderos.length +
      db.sedes.length +
      db.usuarios.length +
      db.tickets.length +
      db.mensualidades.length +
      db.turnos.length +
      db.gastos.length;

    const payload = JSON.stringify(
      {
        app: 'PARKITY',
        version: '3.0',
        exportedAt: now.toISOString(),
        data: db,
      },
      null,
      2
    );

    const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    const logEntry: BackupLogEntry = {
      id: generateId('bkp'),
      fecha: now.toISOString(),
      origen: 'MANUAL_LOCAL',
      estado: 'OK',
      archivo_sheet_nombre: fileName,
      archivo_sheet_url: '',
      archivo_json_url: '',
      total_registros: totalRegistros,
      detalle: 'Descarga JSON local completa desde navegador',
    };

    setDb((prev) => ({
      ...prev,
      backup_config: {
        ...prev.backup_config,
        ultimo_backup_en: now.toISOString(),
      },
      backups_log: [logEntry, ...prev.backups_log].slice(0, 60),
    }));

    return logEntry;
  }, [db]);

  const importLocalBackupJson = useCallback(
    (jsonText: string): { ok: boolean; error?: string } => {
      try {
        const parsedRaw = JSON.parse(jsonText) as
          | { data?: Partial<ParkingDatabase> }
          | Partial<ParkingDatabase>;
        const candidate =
          parsedRaw && typeof parsedRaw === 'object' && 'data' in parsedRaw && parsedRaw.data
            ? parsedRaw.data
            : (parsedRaw as Partial<ParkingDatabase>);
        if (!candidate || !Array.isArray(candidate.sedes) || !Array.isArray(candidate.usuarios)) {
          return {
            ok: false,
            error: 'El archivo JSON no corresponde a una copia de seguridad válida de PARKITY.',
          };
        }
        const restored = normalizeDatabase(candidate, createSeedDatabase());
        setDb(restored);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(restored));
        return { ok: true };
      } catch {
        return { ok: false, error: 'No se pudo leer el archivo JSON de respaldo.' };
      }
    },
    []
  );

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
    createParqueadero,
    updateParqueadero,
    toggleParqueaderoEstado,
    registerParqueaderoPayment,
    updateMasterCredentials,
    updateBackupConfig,
    fetchGasBackupStatus,
    setupGasDailyBackup,
    disableGasDailyBackup,
    runGasBackupNow,
    exportLocalBackupJson,
    importLocalBackupJson,
    deleteMensualidad,
    updateGasConfig,
    bulkSyncToGas,
    resetSeedData,
  };
}

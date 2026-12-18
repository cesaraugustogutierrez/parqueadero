import {
  DEFAULT_PARQUEADERO_ID,
  type PagoParqueadero,
  type ParkingDatabase,
  type Parqueadero,
  type ParqueaderoPagoEstado,
} from '../types/parking';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Resuelve el ID de parqueadero asignando el tenant por defecto a registros heredados.
 */
export function resolveParqueaderoId(id?: string | null): string {
  return id && id.trim() ? id.trim() : DEFAULT_PARQUEADERO_ID;
}

/**
 * Formatea una fecha local como YYYY-MM-DD.
 */
export function toYmd(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseLocalYmd(ymd: string | undefined | null): Date | null {
  if (!ymd) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const d = new Date(year, month, day);
  if (Number.isNaN(d.getTime())) return null;
  d.setHours(0, 0, 0, 0);
  return d;
}

/**
 * Devuelve una vista completamente aislada de la base de datos para un único parqueadero.
 */
export function filterDatabaseByParqueadero(
  db: ParkingDatabase,
  parqueaderoId: string
): ParkingDatabase {
  const targetId = resolveParqueaderoId(parqueaderoId);
  const belongs = <T extends { parqueadero_id?: string }>(item: T): boolean =>
    resolveParqueaderoId(item.parqueadero_id) === targetId;

  return {
    ...db,
    parqueaderos: db.parqueaderos.filter((p) => p.id === targetId),
    pagos_parqueaderos: db.pagos_parqueaderos.filter((p) => p.parqueadero_id === targetId),
    sedes: db.sedes.filter(belongs),
    pisos: db.pisos.filter(belongs),
    usuarios: db.usuarios.filter((u) => u.rol !== 'SUPER_ADMIN' && belongs(u)),
    turnos: db.turnos.filter(belongs),
    tickets: db.tickets.filter(belongs),
    mensualidades: db.mensualidades.filter(belongs),
    pagos_mensualidad: db.pagos_mensualidad.filter(belongs),
    gastos: db.gastos.filter(belongs),
    horarios_config: db.horarios_config.filter(belongs),
    programaciones_mensuales: db.programaciones_mensuales.filter(belongs),
    tarifas_vehiculos: db.tarifas_vehiculos.filter(belongs),
  };
}

/**
 * Evalúa el estado de pago mensual de un parqueadero cliente y los días restantes/vencidos.
 */
export function getParqueaderoPaymentStatus(
  parqueadero: Parqueadero,
  now = new Date()
): { status: ParqueaderoPagoEstado; diasRestantes: number } {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const due = parseLocalYmd(parqueadero.fecha_proximo_pago);
  if (!due) {
    return { status: 'AL_DIA', diasRestantes: 30 };
  }
  const diffDays = Math.round((due.getTime() - today.getTime()) / MS_PER_DAY);
  if (diffDays < 0) {
    return { status: 'VENCIDO', diasRestantes: diffDays };
  }
  if (diffDays <= 5) {
    return { status: 'POR_VENCER', diasRestantes: diffDays };
  }
  return { status: 'AL_DIA', diasRestantes: diffDays };
}

/**
 * Calcula la siguiente fecha de vencimiento (1 mes calendario hacia adelante) respetando diaPago.
 */
export function computeNextDueDate(
  currentDueYmd: string | undefined | null,
  diaPago: number,
  now = new Date()
): string {
  const clampedDay = Math.min(31, Math.max(1, Math.round(diaPago || 1)));
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const parsedCurrent = parseLocalYmd(currentDueYmd);
  const base = parsedCurrent && parsedCurrent.getTime() >= today.getTime() ? parsedCurrent : today;

  const targetMonthIndex = base.getMonth() + 1;
  const targetYear = base.getFullYear() + Math.floor(targetMonthIndex / 12);
  const targetMonth = targetMonthIndex % 12;
  const lastDayOfTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
  const nextDate = new Date(targetYear, targetMonth, Math.min(clampedDay, lastDayOfTargetMonth));
  return toYmd(nextDate);
}

export interface SaasSummary {
  total: number;
  activos: number;
  prueba: number;
  suspendidos: number;
  alDia: number;
  porVencer: number;
  vencidos: number;
  mrrProyectado: number;
  cobradoMesActual: number;
  cobradoTotal: number;
}

/**
 * Calcula indicadores consolidados del negocio SaaS para el Administrador Maestro.
 */
export function calculateSaasSummary(
  parqueaderos: Parqueadero[],
  pagos: PagoParqueadero[],
  now = new Date()
): SaasSummary {
  const currentMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  let activos = 0;
  let prueba = 0;
  let suspendidos = 0;
  let alDia = 0;
  let porVencer = 0;
  let vencidos = 0;
  let mrrProyectado = 0;

  parqueaderos.forEach((p) => {
    if (p.estado === 'ACTIVO') {
      activos += 1;
      mrrProyectado += Number(p.valor_mensual) || 0;
    } else if (p.estado === 'PRUEBA') {
      prueba += 1;
    } else {
      suspendidos += 1;
    }

    if (p.estado !== 'SUSPENDIDO') {
      const { status } = getParqueaderoPaymentStatus(p, now);
      if (status === 'VENCIDO') vencidos += 1;
      else if (status === 'POR_VENCER') porVencer += 1;
      else alDia += 1;
    }
  });

  let cobradoMesActual = 0;
  let cobradoTotal = 0;
  pagos.forEach((pago) => {
    const val = Number(pago.valor) || 0;
    cobradoTotal += val;
    if (String(pago.fecha_pago || '').startsWith(currentMonthPrefix)) {
      cobradoMesActual += val;
    }
  });

  return {
    total: parqueaderos.length,
    activos,
    prueba,
    suspendidos,
    alDia,
    porVencer,
    vencidos,
    mrrProyectado,
    cobradoMesActual,
    cobradoTotal,
  };
}

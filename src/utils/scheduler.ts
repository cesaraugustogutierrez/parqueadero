import {
  type AsignacionPuesto,
  type AsignacionTurnoDia,
  type ColaboradorRestricciones,
  type ConfiguracionHorarioSede,
  type DiaProgramacion,
  type ModoHorario,
  type ProgramacionMensual,
  type ResumenColaboradorMes,
  type Sede,
  type ShiftSlotCode,
  type TipoSangre,
  type TurnoPlantilla,
  type Usuario,
} from '../types/parking';
import { DIAS_SEMANA, generateId } from './formatters';

export const DEFAULT_ROLES_CATALOG = ['Cajero', 'Aparcador', 'Supervisor', 'Auxiliar'];

export const TIPOS_SANGRE: TipoSangre[] = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];

export const MESES_NOMBRE = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

export function getDefaultRestrictions(sedeId?: string): ColaboradorRestricciones {
  return {
    turnos_permitidos: ['A', 'B', 'C'],
    dias_no_disponibles: [],
    max_turnos_semana: 6,
    modalidad_sede: 'ROTATIVO',
    sede_principal_id: sedeId || '',
    sedes_permitidas: [],
    roles_habilitados: [],
  };
}

export function normalizeRestrictions(
  r?: Partial<ColaboradorRestricciones>,
  fallbackSedeId?: string
): ColaboradorRestricciones {
  const base = getDefaultRestrictions(fallbackSedeId);
  if (!r) return base;
  const sedesPerm = Array.isArray(r.sedes_permitidas) ? r.sedes_permitidas : [];
  const inferredMode =
    r.modalidad_sede || (sedesPerm.length === 1 ? 'SEDE_FIJA' : 'ROTATIVO');
  const sedePrincipal =
    r.sede_principal_id || (inferredMode === 'SEDE_FIJA' ? sedesPerm[0] || fallbackSedeId || '' : '');

  return {
    turnos_permitidos:
      Array.isArray(r.turnos_permitidos) && r.turnos_permitidos.length > 0
        ? r.turnos_permitidos
        : base.turnos_permitidos,
    dias_no_disponibles: Array.isArray(r.dias_no_disponibles) ? r.dias_no_disponibles : [],
    max_turnos_semana: r.max_turnos_semana || 6,
    modalidad_sede: inferredMode,
    sede_principal_id: sedePrincipal,
    sedes_permitidas: sedesPerm,
    roles_habilitados: Array.isArray(r.roles_habilitados) ? r.roles_habilitados : [],
  };
}

export function isUserAllowedInSede(usuario: Usuario, sedeId: string): boolean {
  const r = normalizeRestrictions(usuario.restricciones_horario);
  if (r.modalidad_sede === 'SEDE_FIJA') {
    const fixedSede = r.sede_principal_id || r.sedes_permitidas[0];
    return !fixedSede || fixedSede === sedeId;
  }
  return r.sedes_permitidas.length === 0 || r.sedes_permitidas.includes(sedeId);
}

export function buildRolesForCount(
  cantidad: number,
  currentRoles: string[],
  catalogo: string[]
): string[] {
  const safeCount = Math.max(1, Math.min(8, Math.round(cantidad || 1)));
  if (safeCount <= 1) {
    return ['Operador Único'];
  }
  const pool = catalogo.length > 0 ? catalogo : DEFAULT_ROLES_CATALOG;
  const result: string[] = [];
  for (let i = 0; i < safeCount; i++) {
    const prev = currentRoles[i];
    if (prev && prev !== 'Operador Único') {
      result.push(prev);
    } else {
      result.push(pool[i % pool.length]);
    }
  }
  return result;
}

export function createDefaultScheduleConfig(
  sedeId: string,
  modo: ModoHorario = 'HORARIO_FIJO'
): ConfiguracionHorarioSede {
  const catalogo = [...DEFAULT_ROLES_CATALOG];
  if (modo === '24_HORAS') {
    return {
      sede_id: sedeId,
      modo: '24_HORAS',
      hora_apertura: '00:00',
      hora_cierre: '24:00',
      dias_operacion: [0, 1, 2, 3, 4, 5, 6],
      catalogo_roles: catalogo,
      evitar_doble_turno_mismo_dia: true,
      evitar_noche_a_manana: true,
      equilibrar_fines_de_semana: true,
      turnos: [
        {
          codigo: 'A',
          nombre: 'Turno A · Mañana',
          hora_inicio: '06:00',
          hora_fin: '14:00',
          activo: true,
          cantidad_personal: 1,
          roles_requeridos: ['Operador Único'],
        },
        {
          codigo: 'B',
          nombre: 'Turno B · Tarde',
          hora_inicio: '14:00',
          hora_fin: '22:00',
          activo: true,
          cantidad_personal: 1,
          roles_requeridos: ['Operador Único'],
        },
        {
          codigo: 'C',
          nombre: 'Turno C · Trasnocho',
          hora_inicio: '22:00',
          hora_fin: '06:00',
          activo: true,
          cantidad_personal: 1,
          roles_requeridos: ['Operador Único'],
        },
      ],
    };
  }

  return {
    sede_id: sedeId,
    modo: 'HORARIO_FIJO',
    hora_apertura: '06:00',
    hora_cierre: '20:00',
    dias_operacion: [0, 1, 2, 3, 4, 5, 6],
    catalogo_roles: catalogo,
    evitar_doble_turno_mismo_dia: true,
    evitar_noche_a_manana: true,
    equilibrar_fines_de_semana: true,
    turnos: [
      {
        codigo: 'A',
        nombre: 'Turno A · Apertura',
        hora_inicio: '06:00',
        hora_fin: '13:00',
        activo: true,
        cantidad_personal: 2,
        roles_requeridos: ['Cajero', 'Aparcador'],
      },
      {
        codigo: 'B',
        nombre: 'Turno B · Cierre',
        hora_inicio: '13:00',
        hora_fin: '20:00',
        activo: true,
        cantidad_personal: 2,
        roles_requeridos: ['Cajero', 'Aparcador'],
      },
      {
        codigo: 'C',
        nombre: 'Turno C · Trasnocho',
        hora_inicio: '20:00',
        hora_fin: '06:00',
        activo: false,
        cantidad_personal: 1,
        roles_requeridos: ['Operador Único'],
      },
    ],
  };
}

/**
 * Devuelve una clave de semana calendario (Lunes-Domingo) para controlar max_turnos_semana.
 */
function getWeekKey(anio: number, mes: number, diaMes: number): string {
  const date = new Date(anio, mes - 1, diaMes);
  const day = date.getDay(); // 0=Dom .. 6=Sab
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(anio, mes - 1, diaMes + diffToMonday);
  const y = monday.getFullYear();
  const m = String(monday.getMonth() + 1).padStart(2, '0');
  const d = String(monday.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatIsoDate(anio: number, mes: number, diaMes: number): string {
  return `${anio}-${String(mes).padStart(2, '0')}-${String(diaMes).padStart(2, '0')}`;
}

function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => Number(n) || 0);
  return h * 60 + m;
}

export function timesOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string
): boolean {
  const a1 = hhmmToMinutes(startA);
  let a2 = hhmmToMinutes(endA);
  if (a2 <= a1) a2 += 1440;

  const b1 = hhmmToMinutes(startB);
  let b2 = hhmmToMinutes(endB);
  if (b2 <= b1) b2 += 1440;

  return a1 < b2 && b1 < a2;
}

export interface ExternalAssignmentInfo {
  sede_id: string;
  sede_nombre: string;
  turno_codigo: ShiftSlotCode;
  hora_inicio: string;
  hora_fin: string;
}

export interface ExternalCommitments {
  byUserDay: Map<string, ExternalAssignmentInfo[]>; // key: `${userId}|${diaMes}`
  weekCounts: Map<string, number>; // key: `${userId}|${weekKey}`
  totalByUser: Map<string, number>;
  weekendByUser: Map<string, number>;
  turnCByDay: Map<number, Set<string>>; // diaMes -> users doing Turno C in other sedes
  turnAByDay: Map<number, Set<string>>; // diaMes -> users doing Turno A in other sedes
}

export function buildExternalCommitments(
  otherSchedules: ProgramacionMensual[] | undefined,
  sedes: Sede[] | undefined,
  currentSedeId: string,
  anio: number,
  mes: number
): ExternalCommitments {
  const byUserDay = new Map<string, ExternalAssignmentInfo[]>();
  const weekCounts = new Map<string, number>();
  const totalByUser = new Map<string, number>();
  const weekendByUser = new Map<string, number>();
  const turnCByDay = new Map<number, Set<string>>();
  const turnAByDay = new Map<number, Set<string>>();

  if (!otherSchedules || otherSchedules.length === 0) {
    return { byUserDay, weekCounts, totalByUser, weekendByUser, turnCByDay, turnAByDay };
  }

  const relevant = otherSchedules.filter(
    (p) => p.sede_id !== currentSedeId && p.anio === anio && p.mes === mes
  );

  for (const prog of relevant) {
    const sedeNombre =
      sedes?.find((s) => s.id === prog.sede_id)?.nombre || prog.sede_id;

    for (const dia of prog.dias) {
      if (!dia.abierto) continue;
      const weekKey = getWeekKey(anio, mes, dia.dia_mes);
      const isWeekend = dia.dia_semana === 0 || dia.dia_semana === 6;
      const seenWeekendUser = new Set<string>();

      for (const turno of dia.turnos) {
        for (const puesto of turno.puestos) {
          if (!puesto.usuario_id) continue;
          const uid = puesto.usuario_id;
          const dayKey = `${uid}|${dia.dia_mes}`;
          const list = byUserDay.get(dayKey) || [];
          list.push({
            sede_id: prog.sede_id,
            sede_nombre: sedeNombre,
            turno_codigo: turno.turno_codigo,
            hora_inicio: turno.hora_inicio,
            hora_fin: turno.hora_fin,
          });
          byUserDay.set(dayKey, list);

          weekCounts.set(`${uid}|${weekKey}`, (weekCounts.get(`${uid}|${weekKey}`) || 0) + 1);
          totalByUser.set(uid, (totalByUser.get(uid) || 0) + 1);

          if (isWeekend && !seenWeekendUser.has(uid)) {
            weekendByUser.set(uid, (weekendByUser.get(uid) || 0) + 1);
            seenWeekendUser.add(uid);
          }

          if (turno.turno_codigo === 'C') {
            if (!turnCByDay.has(dia.dia_mes)) turnCByDay.set(dia.dia_mes, new Set());
            turnCByDay.get(dia.dia_mes)!.add(uid);
          }
          if (turno.turno_codigo === 'A') {
            if (!turnAByDay.has(dia.dia_mes)) turnAByDay.set(dia.dia_mes, new Set());
            turnAByDay.get(dia.dia_mes)!.add(uid);
          }
        }
      }
    }
  }

  return { byUserDay, weekCounts, totalByUser, weekendByUser, turnCByDay, turnAByDay };
}

export interface CandidateValidationInput {
  usuario: Usuario;
  sedeId: string;
  diaMes: number;
  diaSemana: number;
  turnoCodigo: ShiftSlotCode;
  horaInicio: string;
  horaFin: string;
  rolRequerido: string;
  assignedSameShift: Set<string>;
  assignedSameDay: Set<string>;
  prevDayTurnC: Set<string>;
  weekTurnCount: number;
  external?: ExternalCommitments;
  weekKey: string;
  evitarDobleTurnoMismoDia: boolean;
  evitarNocheAManana: boolean;
}

export function validateCandidateForSlot(input: CandidateValidationInput): {
  eligible: boolean;
  reasons: string[];
} {
  const { usuario } = input;
  const reasons: string[] = [];

  if (usuario.rol !== 'OPERADOR' || !usuario.activo) {
    reasons.push('Colaborador inactivo o no operador');
  }

  const r = normalizeRestrictions(usuario.restricciones_horario);

  if (!isUserAllowedInSede(usuario, input.sedeId)) {
    reasons.push(
      r.modalidad_sede === 'SEDE_FIJA' ? 'Pertenece a otra sede fija' : 'No habilitado en esta sede'
    );
  }
  if (r.dias_no_disponibles.includes(input.diaSemana)) {
    reasons.push(`No trabaja los ${DIAS_SEMANA[input.diaSemana]}`);
  }
  if (r.turnos_permitidos.length > 0 && !r.turnos_permitidos.includes(input.turnoCodigo)) {
    reasons.push(`No habilitado en Turno ${input.turnoCodigo}`);
  }
  if (
    input.rolRequerido !== 'Operador Único' &&
    r.roles_habilitados.length > 0 &&
    !r.roles_habilitados.includes(input.rolRequerido)
  ) {
    reasons.push(`Sin rol ${input.rolRequerido}`);
  }
  if (input.assignedSameShift.has(usuario.id)) {
    reasons.push('Ya asignado en el mismo turno');
  }
  if (input.evitarDobleTurnoMismoDia && input.assignedSameDay.has(usuario.id)) {
    reasons.push('Doble turno en el mismo día');
  }
  if (input.evitarNocheAManana && input.turnoCodigo === 'A' && input.prevDayTurnC.has(usuario.id)) {
    reasons.push('Salió de Turno C la noche anterior');
  }

  // Validaciones contra turnos asignados en otras sedes
  const extDay = input.external?.byUserDay.get(`${usuario.id}|${input.diaMes}`) || [];
  if (extDay.length > 0) {
    const overlap = extDay.find((e) =>
      timesOverlap(input.horaInicio, input.horaFin, e.hora_inicio, e.hora_fin)
    );
    if (overlap) {
      reasons.push(`Cruce horario con ${overlap.sede_nombre} (Turno ${overlap.turno_codigo})`);
    } else if (input.evitarDobleTurnoMismoDia) {
      reasons.push(`Ya tiene Turno ${extDay[0].turno_codigo} en ${extDay[0].sede_nombre}`);
    }
  }

  if (input.evitarNocheAManana) {
    if (
      input.turnoCodigo === 'A' &&
      input.external?.turnCByDay.get(input.diaMes - 1)?.has(usuario.id)
    ) {
      reasons.push('Salió de Turno C la noche anterior en otra sede');
    }
    if (
      input.turnoCodigo === 'C' &&
      input.external?.turnAByDay.get(input.diaMes + 1)?.has(usuario.id)
    ) {
      reasons.push('Tiene Turno A al día siguiente en otra sede');
    }
  }

  const extWeekCount = input.external?.weekCounts.get(`${usuario.id}|${input.weekKey}`) || 0;
  if (input.weekTurnCount + extWeekCount >= (r.max_turnos_semana || 6)) {
    reasons.push(`Alcanzó máximo semanal (${r.max_turnos_semana || 6})`);
  }

  return { eligible: reasons.length === 0, reasons };
}

function getCandidateFlexibility(u: Usuario, activeTurnCodes: ShiftSlotCode[]): number {
  const r = normalizeRestrictions(u.restricciones_horario);
  const turnosCount =
    r.turnos_permitidos.length > 0 ? r.turnos_permitidos.length : activeTurnCodes.length;
  const rolesCount = r.roles_habilitados.length > 0 ? r.roles_habilitados.length : 4;
  const availableDays = 7 - r.dias_no_disponibles.length;
  return turnosCount * 3 + rolesCount + availableDays;
}

export function generateMonthlySchedule(params: {
  config: ConfiguracionHorarioSede;
  usuarios: Usuario[];
  anio: number;
  mes: number;
  otherSchedules?: ProgramacionMensual[];
  sedes?: Sede[];
}): ProgramacionMensual {
  const { config, usuarios, anio, mes, otherSchedules, sedes } = params;
  const operators = usuarios.filter((u) => u.rol === 'OPERADOR' && u.activo);
  const activeTurnos = config.turnos.filter((t) => t.activo);
  const activeCodes = activeTurnos.map((t) => t.codigo);
  const daysInMonth = new Date(anio, mes, 0).getDate();

  const external = buildExternalCommitments(
    otherSchedules,
    sedes,
    config.sede_id,
    anio,
    mes
  );

  // Contadores acumulados para balanceo justo
  const totalTurnosMes = new Map<string, number>();
  const finesSemanaMes = new Map<string, number>();
  const turnosPorCodigoMes = new Map<string, Record<ShiftSlotCode, number>>();
  const weekCounts = new Map<string, number>(); // key: `${userId}|${weekKey}`
  const lastDayWorked = new Map<string, number>();
  const consecutiveDays = new Map<string, number>();
  const lastShiftCode = new Map<string, ShiftSlotCode>();
  let prevDayTurnC = new Set<string>();

  operators.forEach((op) => {
    totalTurnosMes.set(op.id, 0);
    finesSemanaMes.set(op.id, 0);
    turnosPorCodigoMes.set(op.id, { A: 0, B: 0, C: 0 });
  });

  const dias: DiaProgramacion[] = [];

  for (let diaMes = 1; diaMes <= daysInMonth; diaMes++) {
    const dateObj = new Date(anio, mes - 1, diaMes);
    const diaSemana = dateObj.getDay();
    const fecha = formatIsoDate(anio, mes, diaMes);
    const abierto = config.dias_operacion.includes(diaSemana);
    const weekKey = getWeekKey(anio, mes, diaMes);
    const esFinDeSemana = diaSemana === 0 || diaSemana === 6;

    if (!abierto || activeTurnos.length === 0) {
      dias.push({
        fecha,
        dia_mes: diaMes,
        dia_semana: diaSemana,
        abierto: false,
        turnos: [],
      });
      prevDayTurnC = new Set<string>();
      continue;
    }

    const assignedSameDay = new Set<string>();
    const assignedByShift = new Map<ShiftSlotCode, Set<string>>();
    activeTurnos.forEach((t) => assignedByShift.set(t.codigo, new Set<string>()));

    // Preparar estructura del día y lista plana de puestos por cubrir
    interface PendingSlot {
      turno: TurnoPlantilla;
      puestoIndex: number;
      rolRequerido: string;
      assignedUser: Usuario | null;
    }

    const pendingSlots: PendingSlot[] = [];
    activeTurnos.forEach((turno) => {
      const roles = buildRolesForCount(
        turno.cantidad_personal,
        turno.roles_requeridos,
        config.catalogo_roles
      );
      for (let i = 0; i < roles.length; i++) {
        pendingSlots.push({
          turno,
          puestoIndex: i + 1,
          rolRequerido: roles[i],
          assignedUser: null,
        });
      }
    });

    // Asignación iterativa eligiendo primero el puesto con menos candidatos elegibles (MRV)
    const remaining = [...pendingSlots];
    while (remaining.length > 0) {
      let bestSlotIdx = 0;
      let bestCandidates: Usuario[] = [];
      let minCandidatesCount = Infinity;

      for (let idx = 0; idx < remaining.length; idx++) {
        const slot = remaining[idx];
        const sameShift = assignedByShift.get(slot.turno.codigo)!;
        const candidates = operators.filter((op) => {
          const wCount = weekCounts.get(`${op.id}|${weekKey}`) || 0;
          return validateCandidateForSlot({
            usuario: op,
            sedeId: config.sede_id,
            diaMes,
            diaSemana,
            turnoCodigo: slot.turno.codigo,
            horaInicio: slot.turno.hora_inicio,
            horaFin: slot.turno.hora_fin,
            rolRequerido: slot.rolRequerido,
            assignedSameShift: sameShift,
            assignedSameDay,
            prevDayTurnC,
            weekTurnCount: wCount,
            external,
            weekKey,
            evitarDobleTurnoMismoDia: config.evitar_doble_turno_mismo_dia,
            evitarNocheAManana: config.evitar_noche_a_manana,
          }).eligible;
        });

        if (candidates.length < minCandidatesCount) {
          minCandidatesCount = candidates.length;
          bestSlotIdx = idx;
          bestCandidates = candidates;
          if (minCandidatesCount <= 1) break;
        }
      }

      const chosenSlot = remaining.splice(bestSlotIdx, 1)[0];
      if (bestCandidates.length === 0) {
        chosenSlot.assignedUser = null;
        continue;
      }

      // Escoger el candidato con menor puntaje (mayor equidad global entre sedes y continuidad)
      let picked = bestCandidates[0];
      let bestScore = Infinity;

      for (const op of bestCandidates) {
        const total = (totalTurnosMes.get(op.id) || 0) + (external.totalByUser.get(op.id) || 0);
        const weekCount =
          (weekCounts.get(`${op.id}|${weekKey}`) || 0) +
          (external.weekCounts.get(`${op.id}|${weekKey}`) || 0);
        const fds =
          (finesSemanaMes.get(op.id) || 0) + (external.weekendByUser.get(op.id) || 0);
        const lastDay = lastDayWorked.get(op.id);
        const consec = lastDay === diaMes - 1 ? consecutiveDays.get(op.id) || 0 : 0;
        const codeCount = turnosPorCodigoMes.get(op.id)?.[chosenSlot.turno.codigo] || 0;
        const flex = getCandidateFlexibility(op, activeCodes);
        const prevShift = lastShiftCode.get(op.id);
        const r = normalizeRestrictions(op.restricciones_horario);
        const rotativoPenalty = r.modalidad_sede === 'ROTATIVO' ? 3 : 0;

        const score =
          total * 10 +
          weekCount * 15 +
          consec * 8 +
          (esFinDeSemana && config.equilibrar_fines_de_semana ? fds * 12 : 0) +
          codeCount * 3 +
          flex * 2 +
          rotativoPenalty +
          (prevShift && prevShift !== chosenSlot.turno.codigo ? 4 : 0);

        if (score < bestScore) {
          bestScore = score;
          picked = op;
        }
      }

      chosenSlot.assignedUser = picked;
      assignedSameDay.add(picked.id);
      assignedByShift.get(chosenSlot.turno.codigo)!.add(picked.id);
      totalTurnosMes.set(picked.id, (totalTurnosMes.get(picked.id) || 0) + 1);
      if (esFinDeSemana) {
        finesSemanaMes.set(picked.id, (finesSemanaMes.get(picked.id) || 0) + 1);
      }
      const codeMap = turnosPorCodigoMes.get(picked.id)!;
      codeMap[chosenSlot.turno.codigo] = (codeMap[chosenSlot.turno.codigo] || 0) + 1;
      weekCounts.set(`${picked.id}|${weekKey}`, (weekCounts.get(`${picked.id}|${weekKey}`) || 0) + 1);

      const prevWorkedDay = lastDayWorked.get(picked.id);
      if (prevWorkedDay === diaMes - 1) {
        consecutiveDays.set(picked.id, (consecutiveDays.get(picked.id) || 0) + 1);
      } else if (prevWorkedDay !== diaMes) {
        consecutiveDays.set(picked.id, 1);
      }
      lastDayWorked.set(picked.id, diaMes);
      lastShiftCode.set(picked.id, chosenSlot.turno.codigo);
    }

    const turnosDia: AsignacionTurnoDia[] = activeTurnos.map((turno) => {
      const slotsDelTurno = pendingSlots
        .filter((s) => s.turno.codigo === turno.codigo)
        .sort((a, b) => a.puestoIndex - b.puestoIndex);

      const puestos: AsignacionPuesto[] = slotsDelTurno.map((s) => ({
        puesto_index: s.puestoIndex,
        rol_requerido: s.rolRequerido,
        usuario_id: s.assignedUser ? s.assignedUser.id : null,
        usuario_nombre: s.assignedUser ? s.assignedUser.nombre : null,
        conflicto: s.assignedUser ? undefined : 'Sin colaborador disponible según restricciones',
      }));

      return {
        turno_codigo: turno.codigo,
        turno_nombre: turno.nombre,
        hora_inicio: turno.hora_inicio,
        hora_fin: turno.hora_fin,
        puestos,
      };
    });

    dias.push({
      fecha,
      dia_mes: diaMes,
      dia_semana: diaSemana,
      abierto: true,
      turnos: turnosDia,
    });

    prevDayTurnC = assignedByShift.get('C') || new Set<string>();
  }

  const baseProgramacion: ProgramacionMensual = {
    id: generateId('prog'),
    sede_id: config.sede_id,
    anio,
    mes,
    creado_en: new Date().toISOString(),
    modo: config.modo,
    dias,
    resumen: [],
    total_puestos: 0,
    puestos_cubiertos: 0,
    alertas: [],
  };

  return recalculateScheduleStats(baseProgramacion, usuarios, config, otherSchedules, sedes);
}

export function recalculateScheduleStats(
  prog: ProgramacionMensual,
  usuarios: Usuario[],
  config?: ConfiguracionHorarioSede,
  otherSchedules?: ProgramacionMensual[],
  sedes?: Sede[]
): ProgramacionMensual {
  const operators = usuarios.filter((u) => u.rol === 'OPERADOR' && u.activo);
  const external = buildExternalCommitments(
    otherSchedules,
    sedes,
    prog.sede_id,
    prog.anio,
    prog.mes
  );

  const summaryMap = new Map<string, ResumenColaboradorMes>();
  const diasTrabajadosMap = new Map<string, Set<number>>();

  operators.forEach((op) => {
    summaryMap.set(op.id, {
      usuario_id: op.id,
      nombre: op.nombre,
      total_turnos: 0,
      turnos_otras_sedes: external.totalByUser.get(op.id) || 0,
      por_turno: { A: 0, B: 0, C: 0 },
      fines_de_semana: 0,
      dias_libres: prog.dias.length,
    });
    diasTrabajadosMap.set(op.id, new Set<number>());
  });

  let totalPuestos = 0;
  let puestosCubiertos = 0;
  const alertas: string[] = [];
  const weekCounts = new Map<string, number>();
  let prevDayTurnC = new Set<string>();

  const updatedDias: DiaProgramacion[] = prog.dias.map((dia) => {
    if (!dia.abierto) {
      prevDayTurnC = new Set<string>();
      return dia;
    }

    const weekKey = getWeekKey(prog.anio, prog.mes, dia.dia_mes);
    const assignedSameDayCount = new Map<string, number>();
    dia.turnos.forEach((t) => {
      t.puestos.forEach((p) => {
        if (p.usuario_id) {
          assignedSameDayCount.set(p.usuario_id, (assignedSameDayCount.get(p.usuario_id) || 0) + 1);
        }
      });
    });

    const todayTurnC = new Set<string>();
    const esFinDeSemana = dia.dia_semana === 0 || dia.dia_semana === 6;

    const turnosActualizados = dia.turnos.map((turno) => {
      const sameShiftCount = new Map<string, number>();
      turno.puestos.forEach((p) => {
        if (p.usuario_id) {
          sameShiftCount.set(p.usuario_id, (sameShiftCount.get(p.usuario_id) || 0) + 1);
        }
      });

      const puestosActualizados = turno.puestos.map((puesto) => {
        totalPuestos++;
        if (!puesto.usuario_id) {
          alertas.push(
            `Día ${dia.dia_mes} (${DIAS_SEMANA[dia.dia_semana]}) · ${turno.turno_nombre} · ${puesto.rol_requerido}: sin cubrir`
          );
          return {
            ...puesto,
            usuario_nombre: null,
            conflicto: 'Sin colaborador asignado',
          };
        }

        puestosCubiertos++;
        if (turno.turno_codigo === 'C') {
          todayTurnC.add(puesto.usuario_id);
        }

        const user = usuarios.find((u) => u.id === puesto.usuario_id);
        const nombre = user?.nombre || puesto.usuario_nombre || 'Colaborador';

        if (user) {
          if (!summaryMap.has(user.id)) {
            summaryMap.set(user.id, {
              usuario_id: user.id,
              nombre: user.nombre,
              total_turnos: 0,
              turnos_otras_sedes: external.totalByUser.get(user.id) || 0,
              por_turno: { A: 0, B: 0, C: 0 },
              fines_de_semana: 0,
              dias_libres: prog.dias.length,
            });
            diasTrabajadosMap.set(user.id, new Set<number>());
          }
          const sum = summaryMap.get(user.id)!;
          sum.total_turnos += 1;
          sum.por_turno[turno.turno_codigo] = (sum.por_turno[turno.turno_codigo] || 0) + 1;
          const workedDays = diasTrabajadosMap.get(user.id)!;
          if (!workedDays.has(dia.dia_mes) && esFinDeSemana) {
            sum.fines_de_semana += 1;
          }
          workedDays.add(dia.dia_mes);
        }

        // Verificar conflictos para ediciones manuales y cruces entre sedes
        const conflictReasons: string[] = [];
        if (user) {
          const r = normalizeRestrictions(user.restricciones_horario);
          if (!isUserAllowedInSede(user, prog.sede_id)) {
            conflictReasons.push(
              r.modalidad_sede === 'SEDE_FIJA'
                ? 'Asignado a otra sede fija'
                : 'No habilitado en esta sede'
            );
          }
          if (r.dias_no_disponibles.includes(dia.dia_semana)) {
            conflictReasons.push(`No trabaja ${DIAS_SEMANA[dia.dia_semana]}`);
          }
          if (r.turnos_permitidos.length > 0 && !r.turnos_permitidos.includes(turno.turno_codigo)) {
            conflictReasons.push(`Restringido a turnos ${r.turnos_permitidos.join(', ')}`);
          }
          if (
            puesto.rol_requerido !== 'Operador Único' &&
            r.roles_habilitados.length > 0 &&
            !r.roles_habilitados.includes(puesto.rol_requerido)
          ) {
            conflictReasons.push(`Sin rol ${puesto.rol_requerido}`);
          }
          if ((sameShiftCount.get(user.id) || 0) > 1) {
            conflictReasons.push('Repetido en el mismo turno');
          }
          if (
            (config?.evitar_doble_turno_mismo_dia ?? true) &&
            (assignedSameDayCount.get(user.id) || 0) > 1
          ) {
            conflictReasons.push('Doble turno en el día');
          }
          if (
            (config?.evitar_noche_a_manana ?? true) &&
            turno.turno_codigo === 'A' &&
            prevDayTurnC.has(user.id)
          ) {
            conflictReasons.push('Viene de Turno C la noche anterior');
          }

          // Cruces con otras sedes
          const extDay = external.byUserDay.get(`${user.id}|${dia.dia_mes}`) || [];
          if (extDay.length > 0) {
            const overlap = extDay.find((e) =>
              timesOverlap(turno.hora_inicio, turno.hora_fin, e.hora_inicio, e.hora_fin)
            );
            if (overlap) {
              conflictReasons.push(
                `Cruce horario con ${overlap.sede_nombre} (Turno ${overlap.turno_codigo})`
              );
            } else if (config?.evitar_doble_turno_mismo_dia ?? true) {
              conflictReasons.push(
                `Ya tiene Turno ${extDay[0].turno_codigo} en ${extDay[0].sede_nombre}`
              );
            }
          }

          if (config?.evitar_noche_a_manana ?? true) {
            if (
              turno.turno_codigo === 'A' &&
              external.turnCByDay.get(dia.dia_mes - 1)?.has(user.id)
            ) {
              conflictReasons.push('Viene de Turno C en otra sede');
            }
            if (
              turno.turno_codigo === 'C' &&
              external.turnAByDay.get(dia.dia_mes + 1)?.has(user.id)
            ) {
              conflictReasons.push('Tiene Turno A al día siguiente en otra sede');
            }
          }

          const nextWeekCount = (weekCounts.get(`${user.id}|${weekKey}`) || 0) + 1;
          weekCounts.set(`${user.id}|${weekKey}`, nextWeekCount);
          const extWeekCount = external.weekCounts.get(`${user.id}|${weekKey}`) || 0;
          if (nextWeekCount + extWeekCount > (r.max_turnos_semana || 6)) {
            conflictReasons.push(
              extWeekCount > 0
                ? `Supera ${r.max_turnos_semana || 6} turnos/sem (con otras sedes)`
                : `Supera ${r.max_turnos_semana || 6} turnos/sem`
            );
          }
        }

        return {
          ...puesto,
          usuario_nombre: nombre,
          conflicto: conflictReasons.length > 0 ? conflictReasons.join(' · ') : undefined,
        };
      });

      return { ...turno, puestos: puestosActualizados };
    });

    prevDayTurnC = todayTurnC;
    return { ...dia, turnos: turnosActualizados };
  });

  const resumen: ResumenColaboradorMes[] = Array.from(summaryMap.values()).map((r) => {
    const worked = diasTrabajadosMap.get(r.usuario_id)?.size || 0;
    return {
      ...r,
      dias_libres: Math.max(0, prog.dias.length - worked),
    };
  });

  return {
    ...prog,
    dias: updatedDias,
    resumen,
    total_puestos: totalPuestos,
    puestos_cubiertos: puestosCubiertos,
    alertas,
  };
}

export function generateAllSedesMonthlySchedules(params: {
  sedes: Sede[];
  configs: ConfiguracionHorarioSede[];
  usuarios: Usuario[];
  anio: number;
  mes: number;
}): ProgramacionMensual[] {
  const activeSedes = params.sedes.filter((s) => s.activa);
  const generated: ProgramacionMensual[] = [];

  for (const sede of activeSedes) {
    const cfg =
      params.configs.find((c) => c.sede_id === sede.id) ||
      createDefaultScheduleConfig(sede.id, 'HORARIO_FIJO');

    const prog = generateMonthlySchedule({
      config: cfg,
      usuarios: params.usuarios,
      anio: params.anio,
      mes: params.mes,
      otherSchedules: generated,
      sedes: activeSedes,
    });
    generated.push(prog);
  }

  return generated;
}

export function exportScheduleToCsv(prog: ProgramacionMensual, sedeNombre: string): string {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows: string[] = [
    ['Sede', 'Fecha', 'Día', 'Estado', 'Turno', 'Horario', 'Puesto / Rol', 'Colaborador', 'Alerta / Conflicto']
      .map(escape)
      .join(','),
  ];

  prog.dias.forEach((dia) => {
    const diaNombre = DIAS_SEMANA[dia.dia_semana] || '';
    if (!dia.abierto) {
      rows.push(
        [sedeNombre, dia.fecha, diaNombre, 'CERRADO', '-', '-', '-', '-', ''].map(escape).join(',')
      );
      return;
    }
    dia.turnos.forEach((t) => {
      const horario = `${t.hora_inicio} - ${t.hora_fin}`;
      t.puestos.forEach((p) => {
        rows.push(
          [
            sedeNombre,
            dia.fecha,
            diaNombre,
            'ABIERTO',
            t.turno_nombre,
            horario,
            p.rol_requerido,
            p.usuario_nombre || 'SIN ASIGNAR',
            p.conflicto || '',
          ]
            .map(escape)
            .join(',')
        );
      });
    });
  });

  return `\uFEFF${rows.join('\n')}`;
}

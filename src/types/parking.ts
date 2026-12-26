export type UserRole = 'OPERADOR' | 'ADMIN' | 'SUPER_ADMIN';
export type ShiftType = 'MAÑANA' | 'TARDE' | 'TRASNOCHO';
export type PaymentMethod = 'EFECTIVO' | 'TRANSFERENCIA';
export type TicketPaymentMethod = PaymentMethod | 'MENSUALIDAD';
export type TicketStatus = 'ACTIVO' | 'FINALIZADO' | 'ANULADO';
export type PrinterWidth = '58mm' | '80mm';
export type TipoSangre = 'O+' | 'O-' | 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-';
export type ShiftSlotCode = 'A' | 'B' | 'C';
export type ModoHorario = 'HORARIO_FIJO' | '24_HORAS';
export type TipoNivel = 'PISO' | 'SOTANO';
export type ModalidadSede = 'SEDE_FIJA' | 'ROTATIVO';
export type VehicleTypeId = 'MOTO' | 'CARRO' | 'BICICLETA' | 'MOTO_ELECTRICA' | 'SCOOTER' | string;
export type BillingMode = 'MINUTO' | 'FRACCION' | 'HORA' | 'DIA';
export type ParqueaderoEstado = 'ACTIVO' | 'PRUEBA' | 'SUSPENDIDO';
export type ParqueaderoPagoEstado = 'AL_DIA' | 'POR_VENCER' | 'VENCIDO';

export const TARIFA_DIA_COP = 3800;
export const TARIFA_MENSUALIDAD_COP = 50000;
export const VIGENCIA_MENSUALIDAD_DIAS = 30;
export const DEFAULT_PARQUEADERO_ID = 'pk-1';
export const SPREADSHEET_ID_DEFAULT = '1DZZFVlA_nCvy_d5xpBwR8I4BkcmiwwrVz6AmgjgYfxY';
export const GAS_WEB_APP_URL_DEFAULT =
  'https://script.google.com/macros/s/AKfycbx1rPTgYpw91uthGF156xRkYLLWiw0oO_XerRamzbt6ApPRxBEN-hkCgNOe4MTEus7x8Q/exec';

export interface Parqueadero {
  id: string;
  codigo: string;
  nombre: string;
  ciudad: string;
  nit_rut: string;
  nombre_contacto: string;
  telefono_contacto: string;
  email_contacto: string;
  estado: ParqueaderoEstado;
  plan_nombre: string;
  valor_mensual: number;
  dia_pago: number;
  fecha_proximo_pago: string; // YYYY-MM-DD
  ultimo_pago_fecha: string | null; // YYYY-MM-DD | null
  notas: string;
  creado_en: string;
}

export interface PagoParqueadero {
  id: string;
  parqueadero_id: string;
  valor: number;
  metodo_pago: PaymentMethod;
  periodo: string;
  fecha_pago: string;
  referencia: string;
  observacion: string;
}

export interface BackupConfig {
  activo: boolean;
  hora_madrugada: number; // 0..5
  retencion_dias: number;
  ultimo_backup_en: string | null;
  carpeta_drive_url: string | null;
  trigger_instalado: boolean;
}

export interface BackupLogEntry {
  id: string;
  fecha: string;
  origen: 'AUTOMATICO_MADRUGADA' | 'MANUAL_CLOUD' | 'MANUAL_LOCAL';
  estado: 'OK' | 'ERROR';
  archivo_sheet_nombre: string;
  archivo_sheet_url: string;
  archivo_json_url: string;
  total_registros: number;
  detalle: string;
}

export interface Sede {
  id: string;
  parqueadero_id?: string;
  nombre: string;
  direccion: string;
  telefono: string;
  activa: boolean;
}

export interface Piso {
  id: string;
  parqueadero_id?: string;
  sede_id: string;
  tipo: TipoNivel;
  codigo: string; // 'P1', 'P2', 'P3', 'S1', 'S2'...
  numero: number; // 1, 2, 3...
  nombre: string; // 'Piso 1', 'Sótano 1 (S1)', etc.
  capacidad: number;
}

export interface ColaboradorRestricciones {
  turnos_permitidos: ShiftSlotCode[]; // vacío = todos
  dias_no_disponibles: number[]; // 0 = Domingo ... 6 = Sábado
  max_turnos_semana: number;
  modalidad_sede: ModalidadSede;
  sede_principal_id?: string;
  sedes_permitidas: string[]; // vacío = todas (para ROTATIVO)
  roles_habilitados: string[]; // vacío = cualquiera
}

export interface Usuario {
  id: string;
  parqueadero_id?: string;
  nombre: string;
  rol: UserRole;
  usuario?: string; // Nombre de usuario único para iniciar sesión (todos los roles)
  usuario_admin?: string; // Alias heredado (compatibilidad)
  sede_default_id?: string; // Sede asignada por defecto al colaborador
  activo: boolean;
  creado_en: string;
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

export interface Turno {
  id: string;
  parqueadero_id?: string;
  usuario_id: string;
  sede_id: string;
  tipo_turno: ShiftType;
  dia_semana: number; // 0 = Domingo ... 6 = Sábado
  fecha_inicio: string;
  fecha_cierre: string | null;
  estado: 'ABIERTO' | 'CERRADO';
  total_ingresos_motos: number;
  total_salidas_motos: number;
  total_efectivo: number;
  total_transferencia: number;
  total_gastos: number;
  efectivo_neto_entregar: number;
  observaciones_cierre: string;
}

export interface Ticket {
  id: string;
  parqueadero_id?: string;
  consecutivo: string;
  sede_id: string;
  piso_id: string;
  tipo_vehiculo?: VehicleTypeId;
  placa: string;
  fecha_entrada: string;
  fecha_salida: string | null;
  turno_entrada_id: string;
  usuario_entrada_id: string;
  turno_salida_id: string | null;
  usuario_salida_id: string | null;
  cantidad_cascos: 0 | 1 | 2;
  foto_cascos_url: string | null;
  cascos_entregados: boolean;
  es_mensualidad: boolean;
  dias_cobrados: number;
  valor_cobrado: number;
  metodo_pago: TicketPaymentMethod | null;
  estado: TicketStatus;
}

export interface Mensualidad {
  id: string;
  parqueadero_id?: string;
  placa: string;
  tipo_vehiculo?: VehicleTypeId;
  nombre_cliente: string;
  telefono_cliente: string;
  sede_id: string; // 'sede-1' | 'sede-2' | 'AMBAS'
  fecha_inicio: string;
  fecha_vencimiento: string;
  valor_pagado: number;
  metodo_pago: PaymentMethod;
}

export interface PagoMensualidad {
  id: string;
  parqueadero_id?: string;
  mensualidad_id: string;
  placa: string;
  valor: number;
  metodo_pago: PaymentMethod;
  turno_id: string;
  sede_id: string;
  usuario_id: string;
  fecha: string;
}

export interface Gasto {
  id: string;
  parqueadero_id?: string;
  turno_id: string;
  sede_id: string;
  usuario_id: string;
  concepto: string;
  valor: number;
  observacion: string;
  foto_recibo_url: string;
  fecha: string;
}

export interface GasConfig {
  webAppUrl: string;
  spreadsheetId: string;
  autoSync: boolean;
  lastSyncAt: string | null;
}

export interface TurnoPlantilla {
  codigo: ShiftSlotCode;
  nombre: string;
  hora_inicio: string;
  hora_fin: string;
  activo: boolean;
  cantidad_personal: number;
  roles_requeridos: string[];
}

export interface ConfiguracionHorarioSede {
  sede_id: string;
  parqueadero_id?: string;
  modo: ModoHorario;
  hora_apertura: string;
  hora_cierre: string;
  dias_operacion: number[];
  turnos: TurnoPlantilla[];
  catalogo_roles: string[];
  evitar_doble_turno_mismo_dia: boolean;
  evitar_noche_a_manana: boolean;
  equilibrar_fines_de_semana: boolean;
}

export interface AsignacionPuesto {
  puesto_index: number;
  rol_requerido: string;
  usuario_id: string | null;
  usuario_nombre: string | null;
  conflicto?: string;
}

export interface AsignacionTurnoDia {
  turno_codigo: ShiftSlotCode;
  turno_nombre: string;
  hora_inicio: string;
  hora_fin: string;
  puestos: AsignacionPuesto[];
}

export interface DiaProgramacion {
  fecha: string; // YYYY-MM-DD
  dia_mes: number;
  dia_semana: number;
  abierto: boolean;
  turnos: AsignacionTurnoDia[];
}

export interface ResumenColaboradorMes {
  usuario_id: string;
  nombre: string;
  total_turnos: number;
  turnos_otras_sedes: number;
  por_turno: Record<ShiftSlotCode, number>;
  fines_de_semana: number;
  dias_libres: number;
}

export interface ProgramacionMensual {
  id: string;
  parqueadero_id?: string;
  sede_id: string;
  anio: number;
  mes: number; // 1..12
  creado_en: string;
  modo: ModoHorario;
  dias: DiaProgramacion[];
  resumen: ResumenColaboradorMes[];
  total_puestos: number;
  puestos_cubiertos: number;
  alertas: string[];
}

export interface VehicleTariffConfig {
  id: VehicleTypeId;
  parqueadero_id?: string;
  nombre: string;
  codigo_corto: string;
  activo: boolean;
  acepta_cascos: boolean;
  requiere_placa: boolean;
  modo_cobro: BillingMode;
  valor_minuto: number;
  valor_fraccion: number;
  minutos_fraccion: number;
  valor_hora: number;
  valor_dia: number;
  tarifa_minima: number;
  minutos_gracia: number;
  tope_maximo_dia: number;
  mensualidad_activa: boolean;
  valor_mensualidad: number;
  vigencia_mensualidad_dias: number;
}

export interface ParkingDatabase {
  parqueaderos: Parqueadero[];
  pagos_parqueaderos: PagoParqueadero[];
  backup_config: BackupConfig;
  backups_log: BackupLogEntry[];
  sedes: Sede[];
  pisos: Piso[];
  usuarios: Usuario[];
  turnos: Turno[];
  tickets: Ticket[];
  mensualidades: Mensualidad[];
  pagos_mensualidad: PagoMensualidad[];
  gastos: Gasto[];
  consecutivos: Record<string, number>;
  gasConfig: GasConfig;
  horarios_config: ConfiguracionHorarioSede[];
  programaciones_mensuales: ProgramacionMensual[];
  tarifas_vehiculos: VehicleTariffConfig[];
}

export interface MensualidadCheckResult {
  mensualidad: Mensualidad | null;
  status: 'NINGUNA' | 'ACTIVA' | 'POR_VENCER' | 'VENCIDA';
  diasRestantes: number;
}

export type UserRole = 'OPERADOR' | 'ADMIN';
export type ShiftType = 'MAÑANA' | 'TARDE' | 'TRASNOCHO';
export type PaymentMethod = 'EFECTIVO' | 'TRANSFERENCIA';
export type TicketPaymentMethod = PaymentMethod | 'MENSUALIDAD';
export type TicketStatus = 'ACTIVO' | 'FINALIZADO' | 'ANULADO';
export type PrinterWidth = '58mm' | '80mm';

export const TARIFA_DIA_COP = 3800;
export const TARIFA_MENSUALIDAD_COP = 50000;
export const VIGENCIA_MENSUALIDAD_DIAS = 30;
export const SPREADSHEET_ID_DEFAULT = '1GJjE_d8HEdC614dHzpgW8wmAUTseoSl-9PYO-bqFm5uv9PC43-Xa3UYD';

export interface Sede {
  id: string;
  nombre: string;
  direccion: string;
  telefono: string;
  activa: boolean;
}

export interface Piso {
  id: string;
  sede_id: string;
  numero: 1 | 2;
  nombre: string;
  capacidad: number;
}

export interface Usuario {
  id: string;
  nombre: string;
  rol: UserRole;
  pin?: string; // 4 dígitos para operadores
  usuario_admin?: string;
  password_admin?: string;
  activo: boolean;
  creado_en: string;
}

export interface Turno {
  id: string;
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
  consecutivo: string;
  sede_id: string;
  piso_id: string;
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
  placa: string;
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

export interface ParkingDatabase {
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
}

export interface MensualidadCheckResult {
  mensualidad: Mensualidad | null;
  status: 'NINGUNA' | 'ACTIVA' | 'POR_VENCER' | 'VENCIDA';
  diasRestantes: number;
}

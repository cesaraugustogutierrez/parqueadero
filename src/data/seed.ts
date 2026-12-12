import {
  SPREADSHEET_ID_DEFAULT,
  TARIFA_DIA_COP,
  TARIFA_MENSUALIDAD_COP,
  type Gasto,
  type Mensualidad,
  type PagoMensualidad,
  type ParkingDatabase,
  type Piso,
  type Sede,
  type Ticket,
  type Turno,
  type Usuario,
} from '../types/parking';

function makeHelmetSvgDataUrl(label: string, color1: string, color2?: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="300" viewBox="0 0 420 300">
    <rect width="420" height="300" fill="#0f172a"/>
    <rect x="16" y="16" width="388" height="268" rx="18" fill="#1e293b" stroke="#334155" stroke-width="2"/>
    <circle cx="${color2 ? 145 : 210}" cy="135" r="56" fill="${color1}"/>
    <path d="M ${color2 ? 105 : 170} 125 Q ${color2 ? 145 : 210} 95 ${color2 ? 195 : 260} 125 L ${color2 ? 190 : 255} 152 Q ${color2 ? 145 : 210} 142 ${color2 ? 105 : 170} 152 Z" fill="#0f172a"/>
    ${
      color2
        ? `<circle cx="275" cy="135" r="56" fill="${color2}"/>
           <path d="M 235 125 Q 275 95 325 125 L 320 152 Q 275 142 235 152 Z" fill="#0f172a"/>`
        : ''
    }
    <text x="210" y="232" fill="#e2e8f0" font-family="sans-serif" font-size="16" font-weight="700" text-anchor="middle">${label}</text>
    <text x="210" y="256" fill="#94a3b8" font-family="monospace" font-size="12" text-anchor="middle">EVIDENCIA DE CASCOS - MOTOPARK PRO</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function makeReceiptSvgDataUrl(concepto: string, valor: string, fecha: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="380" height="440" viewBox="0 0 380 440">
    <rect width="380" height="440" fill="#e2e8f0"/>
    <rect x="40" y="24" width="300" height="392" rx="8" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
    <text x="190" y="68" fill="#0f172a" font-family="monospace" font-size="18" font-weight="700" text-anchor="middle">COMPROBANTE DE GASTO</text>
    <line x1="64" y1="88" x2="316" y2="88" stroke="#94a3b8" stroke-dasharray="4 4"/>
    <text x="68" y="132" fill="#475569" font-family="monospace" font-size="13">CONCEPTO:</text>
    <text x="68" y="156" fill="#0f172a" font-family="monospace" font-size="15" font-weight="700">${concepto}</text>
    <text x="68" y="204" fill="#475569" font-family="monospace" font-size="13">FECHA:</text>
    <text x="68" y="226" fill="#0f172a" font-family="monospace" font-size="14">${fecha}</text>
    <line x1="64" y1="264" x2="316" y2="264" stroke="#94a3b8" stroke-dasharray="4 4"/>
    <text x="68" y="308" fill="#475569" font-family="monospace" font-size="14">TOTAL PAGADO:</text>
    <text x="312" y="308" fill="#0f172a" font-family="monospace" font-size="22" font-weight="700" text-anchor="end">${valor}</text>
    <rect x="85" y="346" width="210" height="36" rx="6" fill="#ecfdf5" stroke="#10b981"/>
    <text x="190" y="369" fill="#047857" font-family="sans-serif" font-size="13" font-weight="700" text-anchor="middle">RECIBO VERIFICADO</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function addDays(base: Date, days: number): string {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d.toISOString();
}

function addHours(base: Date, hours: number): string {
  const d = new Date(base);
  d.setTime(d.getTime() + hours * 60 * 60 * 1000);
  return d.toISOString();
}

export function createSeedDatabase(): ParkingDatabase {
  const now = new Date();

  const sedes: Sede[] = [
    {
      id: 'sede-1',
      nombre: 'Sede 1 - Centro',
      direccion: 'Cra 10 # 18-45, Centro',
      telefono: '310 455 8890',
      activa: true,
    },
    {
      id: 'sede-2',
      nombre: 'Sede 2 - Norte',
      direccion: 'Av. 6N # 28-12, Granada',
      telefono: '311 782 3410',
      activa: true,
    },
  ];

  const pisos: Piso[] = [
    { id: 's1-p1', sede_id: 'sede-1', numero: 1, nombre: 'Piso 1', capacidad: 50 },
    { id: 's1-p2', sede_id: 'sede-1', numero: 2, nombre: 'Piso 2', capacidad: 45 },
    { id: 's2-p1', sede_id: 'sede-2', numero: 1, nombre: 'Piso 1', capacidad: 60 },
    { id: 's2-p2', sede_id: 'sede-2', numero: 2, nombre: 'Piso 2', capacidad: 40 },
  ];

  const usuarios: Usuario[] = [
    {
      id: 'usr-admin',
      nombre: 'Carlos Mendoza (Dueño)',
      rol: 'ADMIN',
      usuario_admin: 'admin',
      password_admin: 'admin123',
      activo: true,
      creado_en: addDays(now, -120),
    },
    {
      id: 'usr-op-1',
      nombre: 'Andrés Gómez',
      rol: 'OPERADOR',
      pin: '1111',
      activo: true,
      creado_en: addDays(now, -90),
    },
    {
      id: 'usr-op-2',
      nombre: 'Camila Torres',
      rol: 'OPERADOR',
      pin: '2222',
      activo: true,
      creado_en: addDays(now, -80),
    },
    {
      id: 'usr-op-3',
      nombre: 'Julián Rojas',
      rol: 'OPERADOR',
      pin: '3333',
      activo: true,
      creado_en: addDays(now, -60),
    },
    {
      id: 'usr-op-4',
      nombre: 'Valentina Díaz',
      rol: 'OPERADOR',
      pin: '4444',
      activo: true,
      creado_en: addDays(now, -45),
    },
  ];

  const mensualidades: Mensualidad[] = [
    {
      id: 'men-1',
      placa: 'ABC12D',
      nombre_cliente: 'Mateo Salazar',
      telefono_cliente: '3004125566',
      sede_id: 'AMBAS',
      fecha_inicio: addDays(now, -12),
      fecha_vencimiento: addDays(now, 18),
      valor_pagado: TARIFA_MENSUALIDAD_COP,
      metodo_pago: 'TRANSFERENCIA',
    },
    {
      id: 'men-2',
      placa: 'XYZ98F',
      nombre_cliente: 'Laura Patiño',
      telefono_cliente: '3157789012',
      sede_id: 'sede-1',
      fecha_inicio: addDays(now, -29),
      fecha_vencimiento: addDays(now, 1), // Próxima a vencer (1 día)
      valor_pagado: TARIFA_MENSUALIDAD_COP,
      metodo_pago: 'EFECTIVO',
    },
    {
      id: 'men-3',
      placa: 'MNO45G',
      nombre_cliente: 'Diego Restrepo',
      telefono_cliente: '3209871122',
      sede_id: 'sede-1',
      fecha_inicio: addDays(now, -33),
      fecha_vencimiento: addDays(now, -3), // Vencida hace 3 días
      valor_pagado: TARIFA_MENSUALIDAD_COP,
      metodo_pago: 'EFECTIVO',
    },
    {
      id: 'men-4',
      placa: 'KLP77H',
      nombre_cliente: 'Sofía Mejía',
      telefono_cliente: '3123345566',
      sede_id: 'sede-2',
      fecha_inicio: addDays(now, -5),
      fecha_vencimiento: addDays(now, 25),
      valor_pagado: TARIFA_MENSUALIDAD_COP,
      metodo_pago: 'TRANSFERENCIA',
    },
    {
      id: 'men-5',
      placa: 'QWE33J',
      nombre_cliente: 'Felipe Ospina',
      telefono_cliente: '3186543210',
      sede_id: 'sede-2',
      fecha_inicio: addDays(now, -28),
      fecha_vencimiento: addDays(now, 2), // Próxima a vencer (2 días)
      valor_pagado: TARIFA_MENSUALIDAD_COP,
      metodo_pago: 'EFECTIVO',
    },
  ];

  // Turnos históricos cerrados para alimentar el módulo de auditoría anti-fraude
  // Incluye comparativo de Viernes Mañana (día 5) entre Andrés (normal), Camila (normal) y Julián (alerta: alto volumen pero recaudo bajo + gastos altos)
  const turnos: Turno[] = [
    {
      id: 'tur-hist-1',
      usuario_id: 'usr-op-1', // Andrés Gómez
      sede_id: 'sede-1',
      tipo_turno: 'MAÑANA',
      dia_semana: 5, // Viernes
      fecha_inicio: addDays(now, -14),
      fecha_cierre: addHours(new Date(addDays(now, -14)), 8),
      estado: 'CERRADO',
      total_ingresos_motos: 58,
      total_salidas_motos: 54,
      total_efectivo: 148200,
      total_transferencia: 57000,
      total_gastos: 8000,
      efectivo_neto_entregar: 140200,
      observaciones_cierre: 'Turno fluido sin novedades.',
    },
    {
      id: 'tur-hist-2',
      usuario_id: 'usr-op-2', // Camila Torres
      sede_id: 'sede-1',
      tipo_turno: 'MAÑANA',
      dia_semana: 5, // Viernes
      fecha_inicio: addDays(now, -7),
      fecha_cierre: addHours(new Date(addDays(now, -7)), 8),
      estado: 'CERRADO',
      total_ingresos_motos: 61,
      total_salidas_motos: 58,
      total_efectivo: 163400,
      total_transferencia: 64600,
      total_gastos: 6000,
      efectivo_neto_entregar: 157400,
      observaciones_cierre: 'Compra de 2 rollos de papel térmico.',
    },
    {
      id: 'tur-hist-3',
      usuario_id: 'usr-op-3', // Julián Rojas (ANOMALÍA ANTI-FRAUDE: 60 motos pero solo $121.600 + $32.000 gastos)
      sede_id: 'sede-1',
      tipo_turno: 'MAÑANA',
      dia_semana: 5, // Viernes
      fecha_inicio: addDays(now, -1),
      fecha_cierre: addHours(new Date(addDays(now, -1)), 8),
      estado: 'CERRADO',
      total_ingresos_motos: 60,
      total_salidas_motos: 55,
      total_efectivo: 98800,
      total_transferencia: 22800,
      total_gastos: 32000,
      efectivo_neto_entregar: 66800,
      observaciones_cierre: 'Varios clientes frecuentes.',
    },
    {
      id: 'tur-hist-4',
      usuario_id: 'usr-op-4', // Valentina Díaz
      sede_id: 'sede-2',
      tipo_turno: 'MAÑANA',
      dia_semana: 5, // Viernes
      fecha_inicio: addDays(now, -1),
      fecha_cierre: addHours(new Date(addDays(now, -1)), 8),
      estado: 'CERRADO',
      total_ingresos_motos: 52,
      total_salidas_motos: 49,
      total_efectivo: 136800,
      total_transferencia: 49400,
      total_gastos: 5000,
      efectivo_neto_entregar: 131800,
      observaciones_cierre: 'Normal.',
    },
    {
      id: 'tur-hist-5',
      usuario_id: 'usr-op-2', // Camila Torres
      sede_id: 'sede-1',
      tipo_turno: 'TARDE',
      dia_semana: 4, // Jueves
      fecha_inicio: addDays(now, -2),
      fecha_cierre: addHours(new Date(addDays(now, -2)), 8),
      estado: 'CERRADO',
      total_ingresos_motos: 48,
      total_salidas_motos: 47,
      total_efectivo: 129200,
      total_transferencia: 45600,
      total_gastos: 0,
      efectivo_neto_entregar: 129200,
      observaciones_cierre: 'Todo en orden.',
    },
    {
      id: 'tur-hist-6',
      usuario_id: 'usr-op-3', // Julián Rojas
      sede_id: 'sede-2',
      tipo_turno: 'TARDE',
      dia_semana: 4, // Jueves
      fecha_inicio: addDays(now, -2),
      fecha_cierre: addHours(new Date(addDays(now, -2)), 8),
      estado: 'CERRADO',
      total_ingresos_motos: 46,
      total_salidas_motos: 44,
      total_efectivo: 87400,
      total_transferencia: 19000,
      total_gastos: 24000,
      efectivo_neto_entregar: 63400,
      observaciones_cierre: 'Gasto mantenimiento bombillos.',
    },
    // Turno activo de hoy en Sede 1 (Andrés) y Sede 2 (Valentina) para que el Dashboard muestre movimiento en vivo
    {
      id: 'tur-hoy-s1',
      usuario_id: 'usr-op-1',
      sede_id: 'sede-1',
      tipo_turno: 'MAÑANA',
      dia_semana: now.getDay(),
      fecha_inicio: addHours(now, -3),
      fecha_cierre: null,
      estado: 'ABIERTO',
      total_ingresos_motos: 10,
      total_salidas_motos: 5,
      total_efectivo: 65200, // 4 salidas efectivo (15200) + 1 mensualidad efectivo (50000)
      total_transferencia: 3800,
      total_gastos: 12000,
      efectivo_neto_entregar: 53200,
      observaciones_cierre: '',
    },
    {
      id: 'tur-hoy-s2',
      usuario_id: 'usr-op-4',
      sede_id: 'sede-2',
      tipo_turno: 'MAÑANA',
      dia_semana: now.getDay(),
      fecha_inicio: addHours(now, -2.5),
      fecha_cierre: null,
      estado: 'ABIERTO',
      total_ingresos_motos: 7,
      total_salidas_motos: 3,
      total_efectivo: 7600,
      total_transferencia: 3800,
      total_gastos: 8500,
      efectivo_neto_entregar: -900,
      observaciones_cierre: '',
    },
  ];

  // Tickets activos y finalizados de hoy
  const tickets: Ticket[] = [
    // --- SEDE 1 ACTIVOS ---
    {
      id: 'TK-1001',
      consecutivo: 'S1-001001',
      sede_id: 'sede-1',
      piso_id: 's1-p1',
      placa: 'JKL45E',
      fecha_entrada: addHours(now, -2.6),
      fecha_salida: null,
      turno_entrada_id: 'tur-hoy-s1',
      usuario_entrada_id: 'usr-op-1',
      turno_salida_id: null,
      usuario_salida_id: null,
      cantidad_cascos: 2,
      foto_cascos_url: makeHelmetSvgDataUrl('2 CASCOS - PLACA JKL45E', '#ef4444', '#3b82f6'),
      cascos_entregados: false,
      es_mensualidad: false,
      dias_cobrados: 1,
      valor_cobrado: 0,
      metodo_pago: null,
      estado: 'ACTIVO',
    },
    {
      id: 'TK-1002',
      consecutivo: 'S1-001002',
      sede_id: 'sede-1',
      piso_id: 's1-p1',
      placa: 'ABC12D', // Mensualidad activa
      fecha_entrada: addHours(now, -2.1),
      fecha_salida: null,
      turno_entrada_id: 'tur-hoy-s1',
      usuario_entrada_id: 'usr-op-1',
      turno_salida_id: null,
      usuario_salida_id: null,
      cantidad_cascos: 1,
      foto_cascos_url: makeHelmetSvgDataUrl('1 CASCO - PLACA ABC12D', '#10b981'),
      cascos_entregados: false,
      es_mensualidad: true,
      dias_cobrados: 1,
      valor_cobrado: 0,
      metodo_pago: null,
      estado: 'ACTIVO',
    },
    {
      id: 'TK-1003',
      consecutivo: 'S1-001003',
      sede_id: 'sede-1',
      piso_id: 's1-p2',
      placa: 'PQR88C',
      fecha_entrada: addHours(now, -27), // Más de 24h -> cobrará 2 días ($7.600)
      fecha_salida: null,
      turno_entrada_id: 'tur-hoy-s1',
      usuario_entrada_id: 'usr-op-1',
      turno_salida_id: null,
      usuario_salida_id: null,
      cantidad_cascos: 1,
      foto_cascos_url: makeHelmetSvgDataUrl('1 CASCO - PLACA PQR88C', '#f59e0b'),
      cascos_entregados: false,
      es_mensualidad: false,
      dias_cobrados: 2,
      valor_cobrado: 0,
      metodo_pago: null,
      estado: 'ACTIVO',
    },
    {
      id: 'TK-1004',
      consecutivo: 'S1-001004',
      sede_id: 'sede-1',
      piso_id: 's1-p1',
      placa: 'DFG19B',
      fecha_entrada: addHours(now, -1.2),
      fecha_salida: null,
      turno_entrada_id: 'tur-hoy-s1',
      usuario_entrada_id: 'usr-op-1',
      turno_salida_id: null,
      usuario_salida_id: null,
      cantidad_cascos: 0,
      foto_cascos_url: null,
      cascos_entregados: true,
      es_mensualidad: false,
      dias_cobrados: 1,
      valor_cobrado: 0,
      metodo_pago: null,
      estado: 'ACTIVO',
    },
    {
      id: 'TK-1005',
      consecutivo: 'S1-001005',
      sede_id: 'sede-1',
      piso_id: 's1-p2',
      placa: 'HJK62F',
      fecha_entrada: addHours(now, -0.5),
      fecha_salida: null,
      turno_entrada_id: 'tur-hoy-s1',
      usuario_entrada_id: 'usr-op-1',
      turno_salida_id: null,
      usuario_salida_id: null,
      cantidad_cascos: 2,
      foto_cascos_url: makeHelmetSvgDataUrl('2 CASCOS - PLACA HJK62F', '#8b5cf6', '#ec4899'),
      cascos_entregados: false,
      es_mensualidad: false,
      dias_cobrados: 1,
      valor_cobrado: 0,
      metodo_pago: null,
      estado: 'ACTIVO',
    },
    // --- SEDE 1 FINALIZADOS HOY ---
    ...[1, 2, 3, 4].map<Ticket>((n) => ({
      id: `TK-099${n}`,
      consecutivo: `S1-00099${n}`,
      sede_id: 'sede-1',
      piso_id: n % 2 === 0 ? 's1-p2' : 's1-p1',
      placa: `MOT1${n}A`,
      fecha_entrada: addHours(now, -3 - n * 0.3),
      fecha_salida: addHours(now, -1 - n * 0.2),
      turno_entrada_id: 'tur-hoy-s1',
      usuario_entrada_id: 'usr-op-1',
      turno_salida_id: 'tur-hoy-s1',
      usuario_salida_id: 'usr-op-1',
      cantidad_cascos: 1,
      foto_cascos_url: null,
      cascos_entregados: true,
      es_mensualidad: false,
      dias_cobrados: 1,
      valor_cobrado: TARIFA_DIA_COP,
      metodo_pago: 'EFECTIVO',
      estado: 'FINALIZADO',
    })),
    {
      id: 'TK-0995',
      consecutivo: 'S1-000995',
      sede_id: 'sede-1',
      piso_id: 's1-p1',
      placa: 'TRN55G',
      fecha_entrada: addHours(now, -2.9),
      fecha_salida: addHours(now, -0.7),
      turno_entrada_id: 'tur-hoy-s1',
      usuario_entrada_id: 'usr-op-1',
      turno_salida_id: 'tur-hoy-s1',
      usuario_salida_id: 'usr-op-1',
      cantidad_cascos: 0,
      foto_cascos_url: null,
      cascos_entregados: true,
      es_mensualidad: false,
      dias_cobrados: 1,
      valor_cobrado: TARIFA_DIA_COP,
      metodo_pago: 'TRANSFERENCIA',
      estado: 'FINALIZADO',
    },
    // --- SEDE 2 ACTIVOS ---
    {
      id: 'TK-2001',
      consecutivo: 'S2-002001',
      sede_id: 'sede-2',
      piso_id: 's2-p1',
      placa: 'KLP77H', // Mensualidad activa
      fecha_entrada: addHours(now, -2.2),
      fecha_salida: null,
      turno_entrada_id: 'tur-hoy-s2',
      usuario_entrada_id: 'usr-op-4',
      turno_salida_id: null,
      usuario_salida_id: null,
      cantidad_cascos: 1,
      foto_cascos_url: makeHelmetSvgDataUrl('1 CASCO - PLACA KLP77H', '#06b6d4'),
      cascos_entregados: false,
      es_mensualidad: true,
      dias_cobrados: 1,
      valor_cobrado: 0,
      metodo_pago: null,
      estado: 'ACTIVO',
    },
    {
      id: 'TK-2002',
      consecutivo: 'S2-002002',
      sede_id: 'sede-2',
      piso_id: 's2-p1',
      placa: 'VBN24D',
      fecha_entrada: addHours(now, -1.7),
      fecha_salida: null,
      turno_entrada_id: 'tur-hoy-s2',
      usuario_entrada_id: 'usr-op-4',
      turno_salida_id: null,
      usuario_salida_id: null,
      cantidad_cascos: 2,
      foto_cascos_url: makeHelmetSvgDataUrl('2 CASCOS - PLACA VBN24D', '#f97316', '#eab308'),
      cascos_entregados: false,
      es_mensualidad: false,
      dias_cobrados: 1,
      valor_cobrado: 0,
      metodo_pago: null,
      estado: 'ACTIVO',
    },
    {
      id: 'TK-2003',
      consecutivo: 'S2-002003',
      sede_id: 'sede-2',
      piso_id: 's2-p2',
      placa: 'RTY90E',
      fecha_entrada: addHours(now, -0.9),
      fecha_salida: null,
      turno_entrada_id: 'tur-hoy-s2',
      usuario_entrada_id: 'usr-op-4',
      turno_salida_id: null,
      usuario_salida_id: null,
      cantidad_cascos: 0,
      foto_cascos_url: null,
      cascos_entregados: true,
      es_mensualidad: false,
      dias_cobrados: 1,
      valor_cobrado: 0,
      metodo_pago: null,
      estado: 'ACTIVO',
    },
    {
      id: 'TK-2004',
      consecutivo: 'S2-002004',
      sede_id: 'sede-2',
      piso_id: 's2-p2',
      placa: 'ZXC71H',
      fecha_entrada: addHours(now, -0.4),
      fecha_salida: null,
      turno_entrada_id: 'tur-hoy-s2',
      usuario_entrada_id: 'usr-op-4',
      turno_salida_id: null,
      usuario_salida_id: null,
      cantidad_cascos: 1,
      foto_cascos_url: makeHelmetSvgDataUrl('1 CASCO - PLACA ZXC71H', '#22c55e'),
      cascos_entregados: false,
      es_mensualidad: false,
      dias_cobrados: 1,
      valor_cobrado: 0,
      metodo_pago: null,
      estado: 'ACTIVO',
    },
    // --- SEDE 2 FINALIZADOS HOY ---
    {
      id: 'TK-1998',
      consecutivo: 'S2-001998',
      sede_id: 'sede-2',
      piso_id: 's2-p1',
      placa: 'NRT11B',
      fecha_entrada: addHours(now, -2.4),
      fecha_salida: addHours(now, -0.8),
      turno_entrada_id: 'tur-hoy-s2',
      usuario_entrada_id: 'usr-op-4',
      turno_salida_id: 'tur-hoy-s2',
      usuario_salida_id: 'usr-op-4',
      cantidad_cascos: 0,
      foto_cascos_url: null,
      cascos_entregados: true,
      es_mensualidad: false,
      dias_cobrados: 1,
      valor_cobrado: TARIFA_DIA_COP,
      metodo_pago: 'EFECTIVO',
      estado: 'FINALIZADO',
    },
    {
      id: 'TK-1999',
      consecutivo: 'S2-001999',
      sede_id: 'sede-2',
      piso_id: 's2-p1',
      placa: 'NRT22C',
      fecha_entrada: addHours(now, -2.1),
      fecha_salida: addHours(now, -0.5),
      turno_entrada_id: 'tur-hoy-s2',
      usuario_entrada_id: 'usr-op-4',
      turno_salida_id: 'tur-hoy-s2',
      usuario_salida_id: 'usr-op-4',
      cantidad_cascos: 1,
      foto_cascos_url: null,
      cascos_entregados: true,
      es_mensualidad: false,
      dias_cobrados: 1,
      valor_cobrado: TARIFA_DIA_COP,
      metodo_pago: 'EFECTIVO',
      estado: 'FINALIZADO',
    },
    {
      id: 'TK-2000',
      consecutivo: 'S2-002000',
      sede_id: 'sede-2',
      piso_id: 's2-p2',
      placa: 'NRT33D',
      fecha_entrada: addHours(now, -1.9),
      fecha_salida: addHours(now, -0.3),
      turno_entrada_id: 'tur-hoy-s2',
      usuario_entrada_id: 'usr-op-4',
      turno_salida_id: 'tur-hoy-s2',
      usuario_salida_id: 'usr-op-4',
      cantidad_cascos: 0,
      foto_cascos_url: null,
      cascos_entregados: true,
      es_mensualidad: false,
      dias_cobrados: 1,
      valor_cobrado: TARIFA_DIA_COP,
      metodo_pago: 'TRANSFERENCIA',
      estado: 'FINALIZADO',
    },
  ];

  const pagos_mensualidad: PagoMensualidad[] = [
    {
      id: 'pm-1',
      mensualidad_id: 'men-1',
      placa: 'ABC12D',
      valor: TARIFA_MENSUALIDAD_COP,
      metodo_pago: 'EFECTIVO',
      turno_id: 'tur-hoy-s1',
      sede_id: 'sede-1',
      usuario_id: 'usr-op-1',
      fecha: addHours(now, -2.3),
    },
  ];

  const gastos: Gasto[] = [
    {
      id: 'gas-1',
      turno_id: 'tur-hoy-s1',
      sede_id: 'sede-1',
      usuario_id: 'usr-op-1',
      concepto: 'Rollos papel térmico 58mm (x4)',
      valor: 12000,
      observacion: 'Papelería La 10 - Factura #4482',
      foto_recibo_url: makeReceiptSvgDataUrl('Rollos papel termico x4', '$12.000', 'Hoy'),
      fecha: addHours(now, -1.8),
    },
    {
      id: 'gas-2',
      turno_id: 'tur-hoy-s2',
      sede_id: 'sede-2',
      usuario_id: 'usr-op-4',
      concepto: 'Insumos de aseo (Escoba y cloro)',
      valor: 8500,
      observacion: 'Tienda de la esquina',
      foto_recibo_url: makeReceiptSvgDataUrl('Insumos de aseo', '$8.500', 'Hoy'),
      fecha: addHours(now, -1.1),
    },
    {
      id: 'gas-3',
      turno_id: 'tur-hist-3',
      sede_id: 'sede-1',
      usuario_id: 'usr-op-3',
      concepto: 'Mantenimiento candado y aceite',
      valor: 32000,
      observacion: 'Sin detalle adicional',
      foto_recibo_url: makeReceiptSvgDataUrl('Mantenimiento candado', '$32.000', 'Ayer'),
      fecha: addDays(now, -1),
    },
  ];

  return {
    sedes,
    pisos,
    usuarios,
    turnos,
    tickets,
    mensualidades,
    pagos_mensualidad,
    gastos,
    consecutivos: {
      'sede-1': 1005,
      'sede-2': 2004,
    },
    gasConfig: {
      webAppUrl:
        'https://script.google.com/macros/s/AKfycbx1rPTgYpw91uthGF156xRkYLLWiw0oO_XerRamzbt6ApPRxBEN-hkCgNOe4MTEus7x8Q/exec',
      spreadsheetId: SPREADSHEET_ID_DEFAULT,
      autoSync: true,
      lastSyncAt: null,
    },
  };
}

import type { BillingMode, VehicleTariffConfig, VehicleTypeId } from '../types/parking';
import { formatCOP } from './formatters';

export const BILLING_MODE_LABELS: Record<BillingMode, string> = {
  MINUTO: 'Por Minuto',
  FRACCION: 'Por Fracción',
  HORA: 'Por Hora',
  DIA: 'Por Día',
};

export function createDefaultVehicleTariffs(): VehicleTariffConfig[] {
  return [
    {
      id: 'MOTO',
      nombre: 'Moto',
      codigo_corto: 'MOTO',
      activo: true,
      acepta_cascos: true,
      requiere_placa: true,
      modo_cobro: 'DIA',
      valor_minuto: 60,
      valor_fraccion: 1200,
      minutos_fraccion: 30,
      valor_hora: 2000,
      valor_dia: 3800,
      tarifa_minima: 1000,
      minutos_gracia: 0,
      tope_maximo_dia: 0,
      mensualidad_activa: true,
      valor_mensualidad: 50000,
      vigencia_mensualidad_dias: 30,
    },
    {
      id: 'CARRO',
      nombre: 'Carro',
      codigo_corto: 'CARRO',
      activo: false,
      acepta_cascos: false,
      requiere_placa: true,
      modo_cobro: 'HORA',
      valor_minuto: 110,
      valor_fraccion: 2500,
      minutos_fraccion: 30,
      valor_hora: 4500,
      valor_dia: 18000,
      tarifa_minima: 3000,
      minutos_gracia: 5,
      tope_maximo_dia: 18000,
      mensualidad_activa: true,
      valor_mensualidad: 180000,
      vigencia_mensualidad_dias: 30,
    },
    {
      id: 'BICICLETA',
      nombre: 'Bicicleta',
      codigo_corto: 'BICI',
      activo: false,
      acepta_cascos: true,
      requiere_placa: false,
      modo_cobro: 'DIA',
      valor_minuto: 25,
      valor_fraccion: 600,
      minutos_fraccion: 30,
      valor_hora: 1000,
      valor_dia: 2500,
      tarifa_minima: 1000,
      minutos_gracia: 0,
      tope_maximo_dia: 0,
      mensualidad_activa: true,
      valor_mensualidad: 30000,
      vigencia_mensualidad_dias: 30,
    },
    {
      id: 'MOTO_ELECTRICA',
      nombre: 'Moto Eléctrica',
      codigo_corto: 'MOTO-E',
      activo: false,
      acepta_cascos: true,
      requiere_placa: false,
      modo_cobro: 'DIA',
      valor_minuto: 50,
      valor_fraccion: 1000,
      minutos_fraccion: 30,
      valor_hora: 1800,
      valor_dia: 3500,
      tarifa_minima: 1000,
      minutos_gracia: 0,
      tope_maximo_dia: 0,
      mensualidad_activa: true,
      valor_mensualidad: 45000,
      vigencia_mensualidad_dias: 30,
    },
    {
      id: 'SCOOTER',
      nombre: 'Scooter / Patinete',
      codigo_corto: 'SCOOT',
      activo: false,
      acepta_cascos: true,
      requiere_placa: false,
      modo_cobro: 'HORA',
      valor_minuto: 35,
      valor_fraccion: 800,
      minutos_fraccion: 30,
      valor_hora: 1500,
      valor_dia: 3000,
      tarifa_minima: 1000,
      minutos_gracia: 0,
      tope_maximo_dia: 3000,
      mensualidad_activa: true,
      valor_mensualidad: 35000,
      vigencia_mensualidad_dias: 30,
    },
  ];
}

export function getTariffForVehicle(
  tarifas: VehicleTariffConfig[],
  tipoVehiculo?: VehicleTypeId
): VehicleTariffConfig {
  if (tipoVehiculo) {
    const exact = tarifas.find((t) => t.id === tipoVehiculo);
    if (exact) return exact;
  }
  return tarifas.find((t) => t.activo) || tarifas[0] || createDefaultVehicleTariffs()[0];
}

export function normalizeVehicleIdentifier(input: string, requierePlaca: boolean): string {
  if (requierePlaca) {
    return input.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7);
  }
  return input.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12);
}

export function formatTariffSummary(tariff: VehicleTariffConfig): string {
  const topeSuffix =
    tariff.modo_cobro !== 'DIA' && tariff.tope_maximo_dia > 0
      ? ` (Tope ${formatCOP(tariff.tope_maximo_dia)}/día)`
      : '';
  switch (tariff.modo_cobro) {
    case 'MINUTO':
      return `Minuto: ${formatCOP(tariff.valor_minuto)}/min${topeSuffix}`;
    case 'FRACCION':
      return `Fracción ${tariff.minutos_fraccion}m: ${formatCOP(tariff.valor_fraccion)}${topeSuffix}`;
    case 'HORA':
      return `Hora: ${formatCOP(tariff.valor_hora)}/h${topeSuffix}`;
    case 'DIA':
    default:
      return `Tarifa Día: ${formatCOP(tariff.valor_dia)}`;
  }
}

export interface VehicleExitChargeResult {
  dias: number;
  unidadesCobradas: number;
  etiquetaUnidad: string;
  detalleCalculo: string;
  valor: number;
  duracionMinutos: number;
  textoDuracion: string;
}

function applyDailyCapForBlocks(
  totalUnits: number,
  unitsPerDay: number,
  unitPrice: number,
  topeMaximoDia: number
): number {
  if (topeMaximoDia <= 0) {
    return totalUnits * unitPrice;
  }
  const fullBlocks = Math.floor(totalUnits / unitsPerDay);
  const remUnits = totalUnits % unitsPerDay;
  const fullBlockCost = Math.min(topeMaximoDia, unitsPerDay * unitPrice);
  const remCost = remUnits > 0 ? Math.min(topeMaximoDia, remUnits * unitPrice) : 0;
  return fullBlocks * fullBlockCost + remCost;
}

export function calculateVehicleExitCharge(params: {
  fechaEntradaIso: string;
  esMensualidadActiva: boolean;
  tariff: VehicleTariffConfig;
  now?: Date;
}): VehicleExitChargeResult {
  const { fechaEntradaIso, esMensualidadActiva, tariff, now = new Date() } = params;
  const entrada = new Date(fechaEntradaIso);
  const diffMs = Math.max(0, now.getTime() - entrada.getTime());
  const duracionMinutos = Math.floor(diffMs / 60000);
  const horas = Math.floor(duracionMinutos / 60);
  const mins = duracionMinutos % 60;
  const textoDuracion = horas > 0 ? `${horas}h ${mins}m` : `${mins} min`;
  const dias = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));

  if (esMensualidadActiva) {
    return {
      dias,
      unidadesCobradas: 0,
      etiquetaUnidad: 'Mensualidad',
      detalleCalculo: 'Cubierto por mensualidad vigente ($0)',
      valor: 0,
      duracionMinutos,
      textoDuracion,
    };
  }

  if (tariff.minutos_gracia > 0 && duracionMinutos <= tariff.minutos_gracia) {
    return {
      dias,
      unidadesCobradas: 0,
      etiquetaUnidad: 'Gracia',
      detalleCalculo: `Dentro de ${tariff.minutos_gracia} min de gracia ($0)`,
      valor: 0,
      duracionMinutos,
      textoDuracion,
    };
  }

  let unidades = 1;
  let etiquetaUnidad = 'día';
  let valor = 0;
  let detalleCalculo = '';

  if (tariff.modo_cobro === 'MINUTO') {
    unidades = Math.max(1, Math.ceil(diffMs / 60000));
    etiquetaUnidad = unidades === 1 ? 'minuto' : 'minutos';
    valor = applyDailyCapForBlocks(unidades, 1440, tariff.valor_minuto, tariff.tope_maximo_dia);
    detalleCalculo = `${unidades} ${etiquetaUnidad} × ${formatCOP(tariff.valor_minuto)}`;
  } else if (tariff.modo_cobro === 'FRACCION') {
    const tamFrac = Math.max(1, tariff.minutos_fraccion || 30);
    unidades = Math.max(1, Math.ceil(diffMs / (tamFrac * 60000)));
    const fracsPorDia = Math.max(1, Math.ceil(1440 / tamFrac));
    etiquetaUnidad = unidades === 1 ? `fracción (${tamFrac}m)` : `fracciones (${tamFrac}m)`;
    valor = applyDailyCapForBlocks(
      unidades,
      fracsPorDia,
      tariff.valor_fraccion,
      tariff.tope_maximo_dia
    );
    detalleCalculo = `${unidades} ${etiquetaUnidad} × ${formatCOP(tariff.valor_fraccion)}`;
  } else if (tariff.modo_cobro === 'HORA') {
    unidades = Math.max(1, Math.ceil(diffMs / (60 * 60000)));
    etiquetaUnidad = unidades === 1 ? 'hora' : 'horas';
    valor = applyDailyCapForBlocks(unidades, 24, tariff.valor_hora, tariff.tope_maximo_dia);
    detalleCalculo = `${unidades} ${etiquetaUnidad} × ${formatCOP(tariff.valor_hora)}`;
  } else {
    unidades = dias;
    etiquetaUnidad = unidades === 1 ? 'día' : 'días';
    valor = unidades * tariff.valor_dia;
    detalleCalculo = `${unidades} ${etiquetaUnidad} × ${formatCOP(tariff.valor_dia)}`;
  }

  if (tariff.modo_cobro !== 'DIA' && tariff.tope_maximo_dia > 0) {
    detalleCalculo += ` · Tope ${formatCOP(tariff.tope_maximo_dia)}/día`;
  }

  if (valor > 0 && tariff.tarifa_minima > 0 && valor < tariff.tarifa_minima) {
    valor = tariff.tarifa_minima;
    detalleCalculo += ` · Tarifa mínima ${formatCOP(tariff.tarifa_minima)}`;
  }

  return {
    dias,
    unidadesCobradas: unidades,
    etiquetaUnidad,
    detalleCalculo,
    valor: Math.round(valor),
    duracionMinutos,
    textoDuracion,
  };
}

import type { Piso, PrinterWidth, Sede, Ticket, Usuario, VehicleTariffConfig } from '../types/parking';
import { formatDateTime } from './formatters';
import { formatTariffSummary } from './pricing';

export interface ThermalTicketPayload {
  ticket: Ticket;
  sede: Sede;
  piso: Piso;
  operador: Usuario;
  width: PrinterWidth;
  tariff?: VehicleTariffConfig;
  nombreParqueadero?: string;
}

/**
 * Construye comandos ESC/POS en bytes listos para impresoras térmicas Bluetooth de 58mm o 80mm.
 * Incluye código QR nativo ESC/POS (GS ( k) con el ID del ticket y placa.
 */
export function buildEscPosTicket(payload: ThermalTicketPayload): Uint8Array {
  const {
    ticket,
    sede,
    piso,
    operador,
    width,
    tariff,
    nombreParqueadero = 'PARKITY',
  } = payload;

  const cols = width === '80mm' ? 42 : 32;
  const divider = '-'.repeat(cols) + '\n';
  const qrData = JSON.stringify({ id: ticket.id, placa: ticket.placa, c: ticket.consecutivo });

  const bytes: number[] = [];
  const push = (...arr: number[]) => bytes.push(...arr);
  const pushText = (text: string) => {
    // Normalizar tildes para compatibilidad ESC/POS estándar PC437/CP850
    const clean = text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/ñ/g, 'n')
      .replace(/Ñ/g, 'N');
    for (let i = 0; i < clean.length; i++) {
      bytes.push(clean.charCodeAt(i) & 0xff);
    }
  };

  // Inicializar impresora
  push(0x1b, 0x40);
  // Centrar
  push(0x1b, 0x61, 0x01);
  // Negrita + Doble altura/ancho
  push(0x1b, 0x45, 0x01);
  push(0x1d, 0x21, 0x11);
  pushText(`${nombreParqueadero}\n`);
  // Tamaño normal
  push(0x1d, 0x21, 0x00);
  pushText(`${sede.nombre}\n`);
  push(0x1b, 0x45, 0x00);
  pushText(`${sede.direccion}\n`);
  pushText(`Tel: ${sede.telefono}\n`);
  pushText(divider);

  // Placa gigante
  push(0x1b, 0x45, 0x01);
  push(0x1d, 0x21, 0x22);
  pushText(`${ticket.placa}\n`);
  push(0x1d, 0x21, 0x00);
  if (tariff) {
    pushText(`Tipo: ${tariff.nombre}\n`);
  }
  const tariffLine = ticket.es_mensualidad
    ? '*** MENSUALIDAD ACTIVA ***'
    : tariff
    ? formatTariffSummary(tariff)
    : 'TARIFA DIA: $3.800';
  pushText(`${tariffLine}\n`);
  push(0x1b, 0x45, 0x00);
  pushText(divider);

  // Alinear izquierda
  push(0x1b, 0x61, 0x00);
  pushText(`Consecutivo : ${ticket.consecutivo}\n`);
  pushText(`Entrada     : ${formatDateTime(ticket.fecha_entrada)}\n`);
  pushText(`Ubicacion   : ${piso.nombre}\n`);
  if (tariff?.acepta_cascos || ticket.cantidad_cascos > 0) {
    pushText(`Cascos      : ${ticket.cantidad_cascos} ${ticket.foto_cascos_url ? '(Con Foto)' : ''}\n`);
  }
  pushText(`Operador    : ${operador.nombre}\n`);
  pushText(divider);

  // Centrar QR nativo ESC/POS
  push(0x1b, 0x61, 0x01);
  pushText('ESCANEA PARA SALIDA RAPIDA\n');

  // QR Model 2
  push(0x1d, 0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00);
  // QR Size (module size 6 para 58mm, 7 para 80mm)
  push(0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, width === '80mm' ? 0x07 : 0x06);
  // Error correction L (48)
  push(0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x45, 0x30);
  // Store QR data
  const qrLen = qrData.length + 3;
  const pL = qrLen & 0xff;
  const pH = (qrLen >> 8) & 0xff;
  push(0x1d, 0x28, 0x6b, pL, pH, 0x31, 0x50, 0x30);
  pushText(qrData);
  // Print QR
  push(0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x51, 0x30);

  pushText(`\nID: ${ticket.id}\n`);
  pushText('Conserve este tiquete para\nretirar su vehiculo.\n');
  pushText('\n\n\n');
  // Corte parcial (si la impresora soporta)
  push(0x1d, 0x56, 0x42, 0x00);

  return new Uint8Array(bytes);
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Envía el tiquete ESC/POS directamente a la app RawBT en Android usando su esquema de URL.
 */
export function printViaRawBT(payload: ThermalTicketPayload): void {
  const escpos = buildEscPosTicket(payload);
  const b64 = uint8ToBase64(escpos);
  const url = `rawbt:base64,${b64}`;
  window.location.href = url;
}

/**
 * Conecta e imprime usando Web Bluetooth API (Chrome Android / Desktop con impresora BLE POS).
 */
export async function printViaWebBluetooth(
  payload: ThermalTicketPayload
): Promise<{ ok: boolean; message: string }> {
  const nav = navigator as Navigator & {
    bluetooth?: {
      requestDevice: (opts: Record<string, unknown>) => Promise<{
        name?: string;
        gatt?: {
          connect: () => Promise<{
            getPrimaryServices: () => Promise<
              Array<{
                getCharacteristics: () => Promise<
                  Array<{
                    properties: { write?: boolean; writeWithoutResponse?: boolean };
                    writeValue: (data: BufferSource) => Promise<void>;
                  }>
                >;
              }>
            >;
          }>;
        };
      }>;
    };
  };

  if (!nav.bluetooth) {
    return {
      ok: false,
      message: 'Web Bluetooth no está disponible en este navegador. Usa Chrome en Android o el botón RawBT.',
    };
  }

  try {
    const device = await nav.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: [
        '000018f0-0000-1000-8000-00805f9b34fb',
        'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
        '49535343-fe7d-4ae5-8fa9-9fafd205e455',
      ],
    });

    const server = await device.gatt?.connect();
    if (!server) {
      return { ok: false, message: 'No se pudo conectar al servidor GATT de la impresora.' };
    }

    const services = await server.getPrimaryServices();
    let writableChar: { writeValue: (data: BufferSource) => Promise<void> } | null = null;

    for (const service of services) {
      const chars = await service.getCharacteristics();
      for (const ch of chars) {
        if (ch.properties.write || ch.properties.writeWithoutResponse) {
          writableChar = ch;
          break;
        }
      }
      if (writableChar) break;
    }

    if (!writableChar) {
      return { ok: false, message: 'No se encontró característica de escritura en la impresora Bluetooth.' };
    }

    const escpos = buildEscPosTicket(payload);
    // Enviar en bloques de 100 bytes para evitar saturar el MTU BLE
    const chunkSize = 100;
    for (let i = 0; i < escpos.length; i += chunkSize) {
      await writableChar.writeValue(escpos.slice(i, i + chunkSize));
    }

    return { ok: true, message: `Tiquete enviado a ${device.name || 'Impresora Bluetooth'}.` };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Error al conectar con impresora Bluetooth.',
    };
  }
}

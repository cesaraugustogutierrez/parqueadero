import { TARIFA_DIA_COP, type Mensualidad, type MensualidadCheckResult } from '../types/parking';

export const DIAS_SEMANA = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
];

export function formatCOP(value: number): string {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(value || 0);
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleString('es-CO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatTimeOnly(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString('es-CO', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatDateOnly(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('es-CO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function normalizePlaca(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7);
}

export function checkMensualidadStatus(
  placa: string,
  mensualidades: Mensualidad[],
  now: Date = new Date()
): MensualidadCheckResult {
  const clean = normalizePlaca(placa);
  if (!clean) {
    return { mensualidad: null, status: 'NINGUNA', diasRestantes: 0 };
  }
  const found = mensualidades.find((m) => normalizePlaca(m.placa) === clean);
  if (!found) {
    return { mensualidad: null, status: 'NINGUNA', diasRestantes: 0 };
  }

  const end = new Date(found.fecha_vencimiento);
  const diffMs = end.getTime() - now.getTime();
  const diasRestantes = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

  if (diasRestantes < 0) {
    return { mensualidad: found, status: 'VENCIDA', diasRestantes };
  }
  if (diasRestantes <= 2) {
    return { mensualidad: found, status: 'POR_VENCER', diasRestantes };
  }
  return { mensualidad: found, status: 'ACTIVA', diasRestantes };
}

export function calculateExitCharge(
  fechaEntradaIso: string,
  esMensualidadActiva: boolean,
  now: Date = new Date()
): { dias: number; valor: number; duracionMinutos: number; textoDuracion: string } {
  const entrada = new Date(fechaEntradaIso);
  const diffMs = Math.max(0, now.getTime() - entrada.getTime());
  const duracionMinutos = Math.floor(diffMs / (1000 * 60));
  const horas = Math.floor(duracionMinutos / 60);
  const mins = duracionMinutos % 60;
  const textoDuracion = horas > 0 ? `${horas}h ${mins}m` : `${mins} min`;

  // Tarifa plana por día ($3.800) - si pasa de 24h cobra múltiplos de días (amanecida)
  const dias = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
  const valor = esMensualidadActiva ? 0 : dias * TARIFA_DIA_COP;

  return { dias, valor, duracionMinutos, textoDuracion };
}

export function compressImageFile(file: File, maxWidth = 800, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Imagen inválida'));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

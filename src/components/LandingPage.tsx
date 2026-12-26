import React from 'react';
import {
  ArrowRight,
  Building2,
  CalendarClock,
  Camera,
  CheckCircle2,
  CloudCog,
  CreditCard,
  Layers,
  Lock,
  MessageCircle,
  Printer,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';

interface LandingPageProps {
  onGoToLogin: () => void;
}

const WHATSAPP_NUMBER = '573188741217';
const WHATSAPP_DISPLAY = '+57 318 874 1217';
const WHATSAPP_URL = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
  'Hola, quiero conocer más sobre PARKITY y solicitar una demostración para mi parqueadero.'
)}`;

const FEATURES = [
  {
    icon: QrCode,
    title: 'Entradas y Salidas Ultrarrápidas con QR',
    description:
      'Registra ingresos en segundos, escanea el tiquete QR con la cámara del celular para liquidar al instante y reduce filas en hora pico.',
    accent: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
  },
  {
    icon: Camera,
    title: 'Evidencia Fotográfica de Cascos y Gastos',
    description:
      'Toma foto a los cascos recibidos y exige confirmación de entrega en la salida. Cada gasto de caja menor queda respaldado con foto del recibo.',
    accent: 'text-sky-400 bg-sky-500/10 border-sky-500/20',
  },
  {
    icon: CreditCard,
    title: 'Tarifas Flexibles Multi-Vehículo',
    description:
      'Configura motos, carros, bicicletas, motos eléctricas o vehículos personalizados por minuto, fracción, hora, día o mensualidad, con tope diario y gracia.',
    accent: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20',
  },
  {
    icon: Printer,
    title: 'Impresión Térmica Bluetooth (58mm y 80mm)',
    description:
      'Imprime tiquetes profesionales con código QR directamente desde el celular o tablet hacia impresoras térmicas POS Bluetooth o USB.',
    accent: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
  },
  {
    icon: Wallet,
    title: 'Cierre de Turno y Auditoría Anti-Fraude',
    description:
      'Control exacto de efectivo, transferencias, mensualidades y gastos por turno y colaborador. Detecta descuadres y compara recaudo por día de la semana.',
    accent: 'text-rose-400 bg-rose-500/10 border-rose-500/20',
  },
  {
    icon: Building2,
    title: 'Multisede, Pisos y Sótanos en Tiempo Real',
    description:
      'Administra una o varias sedes con control de cupos independiente por piso o sótano, mensualidades válidas por sede y ocupación en vivo.',
    accent: 'text-teal-400 bg-teal-500/10 border-teal-500/20',
  },
  {
    icon: CalendarClock,
    title: 'Programador Inteligente de Horarios',
    description:
      'Genera la malla mensual de turnos (Mañana, Tarde y Trasnocho) respetando descansos, sedes asignadas, rotación y carga laboral de tu equipo.',
    accent: 'text-purple-400 bg-purple-500/10 border-purple-500/20',
  },
  {
    icon: CloudCog,
    title: 'Nube Privada, Respaldos y Operación Resiliente',
    description:
      'Tus datos se sincronizan de forma cifrada con respaldos automáticos diarios. Si falla el internet en medio del turno, el operador sigue operando y sincroniza al volver.',
    accent: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20',
  },
];

const HIGHLIGHTS = [
  'Acceso seguro por usuario y contraseña cifrada',
  'App instalable (PWA) para celular, tablet y PC',
  'Control independiente por cada parqueadero y sede',
  'Sin instalación de servidores ni equipos costosos',
];

export const LandingPage: React.FC<LandingPageProps> = ({ onGoToLogin }) => {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 font-black text-lg text-slate-950 shadow-lg shadow-emerald-500/25">
              P
            </div>
            <div>
              <div className="text-lg font-black tracking-tight text-white leading-none">
                PARKITY
              </div>
              <div className="text-[11px] font-medium text-emerald-400">
                Gestión Inteligente de Parqueaderos
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500/20"
            >
              <MessageCircle className="h-4 w-4" />
              WhatsApp
            </a>
            <button
              type="button"
              onClick={onGoToLogin}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs sm:text-sm font-black text-slate-950 shadow-lg shadow-emerald-500/25 transition hover:bg-emerald-400"
            >
              <Lock className="h-4 w-4" />
              Iniciar Sesión
            </button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-slate-800/70">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-emerald-500/15 via-slate-950 to-slate-950" />
        <div className="relative mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
          <div className="mx-auto max-w-3xl text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1.5 text-xs font-bold text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" />
              Software POS &amp; Auditoría para Parqueaderos Modernos
            </div>

            <h1 className="mt-6 text-4xl font-black tracking-tight text-white sm:text-5xl lg:text-6xl leading-[1.08]">
              Controla tu parqueadero en tiempo real,{' '}
              <span className="bg-gradient-to-r from-emerald-400 to-teal-300 bg-clip-text text-transparent">
                sin fugas de dinero
              </span>
            </h1>

            <p className="mt-5 text-base sm:text-lg text-slate-300 leading-relaxed">
              <strong className="text-white">PARKITY</strong> centraliza ingresos y salidas con
              código QR, tarifas por tipo de vehículo, impresión térmica Bluetooth, control de
              cascos, mensualidades, turnos y reportes gerenciales desde cualquier celular o
              computador.
            </p>

            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
              <a
                href={WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 rounded-2xl bg-emerald-500 px-6 py-4 text-sm sm:text-base font-black text-slate-950 shadow-xl shadow-emerald-500/25 transition hover:bg-emerald-400 active:scale-[0.99]"
              >
                <MessageCircle className="h-5 w-5" />
                Solicitar Demo por WhatsApp
              </a>
              <button
                type="button"
                onClick={onGoToLogin}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-700 bg-slate-900 px-6 py-4 text-sm sm:text-base font-bold text-white transition hover:border-slate-600 hover:bg-slate-800"
              >
                Ingresar a mi Cuenta
                <ArrowRight className="h-4 w-4 text-emerald-400" />
              </button>
            </div>

            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left max-w-2xl mx-auto">
              {HIGHLIGHTS.map((item) => (
                <div
                  key={item}
                  className="flex items-center gap-2 rounded-xl border border-slate-800/80 bg-slate-900/60 px-3.5 py-2.5 text-xs font-semibold text-slate-300"
                >
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Funcionalidades */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-xs font-black uppercase tracking-widest text-emerald-400">
            Funcionalidades
          </span>
          <h2 className="mt-2 text-3xl font-black tracking-tight text-white sm:text-4xl">
            Todo lo que necesita tu operación diaria
          </h2>
          <p className="mt-3 text-sm sm:text-base text-slate-400">
            Diseñado para la velocidad en portería y la tranquilidad total del dueño del negocio.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/80 p-5 transition hover:border-slate-700 hover:bg-slate-900"
              >
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-xl border ${feat.accent}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-extrabold text-white">{feat.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-400">{feat.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Cómo trabaja el equipo */}
      <section className="border-y border-slate-800/70 bg-slate-900/40">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-black uppercase tracking-widest text-indigo-400">
              Roles claros y seguros
            </span>
            <h2 className="mt-2 text-3xl font-black tracking-tight text-white">
              Pensado para dueños, administradores y operadores
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                <Smartphone className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-lg font-extrabold text-white">Operadores en Portería</h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-400">
                Inician sesión con su usuario y contraseña personal, cargan automáticamente su sede
                asignada, eligen su turno y operan entradas, salidas, cascos y recibos en segundos.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
                <Users className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-lg font-extrabold text-white">
                Dueños y Administradores
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-400">
                Crean sus sedes, pisos, tarifas y colaboradores, auditan cierres de caja en vivo,
                revisan fotos de evidencias y programan turnos mensuales desde cualquier lugar.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-lg font-extrabold text-white">
                Seguridad y Aislamiento Total
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-400">
                Cada parqueadero cuenta con información aislada, contraseñas cifradas en servidor,
                sesiones firmadas y respaldos automáticos diarios en la nube.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Final */}
      <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
        <div className="rounded-3xl border border-emerald-500/25 bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/40 p-8 sm:p-12 text-center shadow-2xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
            <Layers className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-2xl sm:text-3xl font-black text-white">
            ¿Quieres implementar PARKITY en tu parqueadero?
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm text-slate-300">
            Escríbenos por WhatsApp para mostrarte una demostración en vivo y activar tu cuenta en
            minutos.
          </p>
          <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3">
            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 rounded-2xl bg-emerald-500 px-6 py-3.5 text-sm font-black text-slate-950 shadow-lg shadow-emerald-500/25 transition hover:bg-emerald-400"
            >
              <MessageCircle className="h-5 w-5" />
              Hablar por WhatsApp ({WHATSAPP_DISPLAY})
            </a>
            <button
              type="button"
              onClick={onGoToLogin}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-700 bg-slate-950/80 px-6 py-3.5 text-sm font-bold text-slate-200 transition hover:bg-slate-800"
            >
              <Lock className="h-4 w-4 text-emerald-400" />
              Ya tengo cuenta · Iniciar Sesión
            </button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-slate-800/80 bg-slate-950 py-6">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-3 px-4 sm:px-6 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span className="font-black text-slate-300">PARKITY</span>
            <span>·</span>
            <span>Plataforma Multi-Parqueadero</span>
          </div>
          <a
            href={WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-semibold text-emerald-400 hover:text-emerald-300"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            WhatsApp: {WHATSAPP_DISPLAY}
          </a>
        </div>
      </footer>
    </div>
  );
};

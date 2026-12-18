# PARKITY — PWA Mobile-First para Parqueadero de Motos Multisede

Aplicación Web Progresiva (PWA) **Mobile-First** diseñada para operación ultra-rápida desde el celular del empleado y control financiero / auditoría anti-fraude para el dueño.

## Características Principales

- **Sedes, Pisos y Sótanos Dinámicos:** Inicia con 1 sede y 1 piso (`P1`) y permite crear nuevas sedes y agregar pisos (`P2`, `P3`...) o sótanos (`S1`, `S2`...) con capacidad independiente en tiempo real.
- **Tarifas Personalizables y Multi-Vehículo:** Activa uno o varios tipos de vehículo (**Moto**, **Carro**, **Bicicleta**, **Moto Eléctrica**, **Scooter** o tipos propios) y configura cobro por **Minuto, Fracción, Hora, Día o Mensualidad**, con tarifa mínima, minutos de gracia y tope diario.
- **Acceso Rápido Operador:** Teclado numérico táctil con **PIN de 4 dígitos** + selección de Sede y Turno (Mañana, Tarde, Trasnocho).
- **Entrada Ultra-Rápida:** Placa en mayúsculas automática, validación instantánea de mensualidad (activa / por vencer con renovación rápida / vencida), selector de piso y módulo de **Cascos (0, 1 o 2)** con foto desde cámara.
- **Impresión POS Bluetooth (58 mm / 80 mm):** Comandos ESC/POS nativos con código QR compatible con **Web Bluetooth API**, **RawBT (Android)** e impresión del navegador.
- **Salida con Escáner QR + Evidencia de Cascos:** Escaneo QR por cámara o búsqueda por placa, foto de cascos con confirmación obligatoria de entrega y cobro en **Efectivo** o **Transferencia**.
- **Gastos de Caja Menor:** Foto obligatoria del recibo y descuento automático del **Efectivo Neto** en el cierre de turno.
- **Panel Administrador (Dueño):** Filtro global por sedes, KPIs en vivo, **Auditoría Anti-Fraude** (comparativo por empleado, día de la semana y turno cruzando recaudo vs. volumen de motos y gastos), **Gestión de Sedes, Pisos y Sótanos**, **Ficha Completa de Colaboradores** (cédula, RH, contacto de emergencia, dirección, EPS, PIN y modalidad Sede Fija vs Rotativo), **Horarios y Programación Mensual Multisede** (horario fijo o 24h, roles como Cajero/Aparcador, restricciones y coordinación automática entre sedes para rotativos), gestión de mensualidades y galería de fotos.
- **Integración Google Apps Script:** Backend listo en [`gas-deploy/Código.js`](./gas-deploy/Código.js) y [`gas/Code.gs`](./gas/Code.gs) vinculado a la hoja `1DZZFVlA_nCvy_d5xpBwR8I4BkcmiwwrVz6AmgjgYfxY`.

## Credenciales Demo (Seed)

- **Operadores / Colaboradores (PIN de 4 dígitos):**
  - Andrés Gómez: `1111`
  - Camila Torres: `2222`
  - Julián Rojas: `3333` *(incluye datos históricos con alerta anti-fraude en Viernes Mañana)*
  - Valentina Díaz: `4444`
  - Diego Herrera: `5555`
  - Sofía Morales: `6666`
- **Administrador (Dueño):**
  - Usuario: `admin` · Contraseña: `admin123`
- **Placas con Mensualidad de prueba:**
  - `ABC12D` (Activa)
  - `XYZ98F` (Próxima a vencer — 1 día)
  - `MNO45G` (Vencida — 3 días)

## Ejecutar en Desarrollo

```bash
npm install
npm run dev
```

## Compilar para Producción

```bash
npm run build
```

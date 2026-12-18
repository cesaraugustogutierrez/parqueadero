# Esquema de Base de Datos — PARKITY (Multisede)

Este modelo está diseñado para funcionar de forma idéntica tanto en **modo local / offline-first (PWA)** como sincronizado con **Google Sheets + Google Apps Script** (ID de hoja configurado: `1DZZFVlA_nCvy_d5xpBwR8I4BkcmiwwrVz6AmgjgYfxY`).

## Diagrama Entidad-Relación

```mermaid
erDiagram
    SEDES ||--|{ PISOS : "tiene"
    SEDES ||--|{ TURNOS : "opera"
    SEDES ||--|{ TICKETS : "registra"
    SEDES ||--|{ GASTOS : "asume"
    PISOS ||--|{ TICKETS : "ubica"
    USUARIOS ||--|{ TURNOS : "abre/cierra"
    USUARIOS ||--|{ TICKETS : "ingresa/cobra"
    USUARIOS ||--|{ GASTOS : "reporta"
    TURNOS ||--|{ TICKETS : "asocia entrada/salida"
    TURNOS ||--|{ GASTOS : "descuenta de efectivo"
    TURNOS ||--|{ PAGOS_MENSUALIDAD : "recauda"
    MENSUALIDADES ||--|{ PAGOS_MENSUALIDAD : "historial renovaciones"
```

## Tablas / Colecciones (Hojas en Google Sheets)

### 1. `sedes`
| Columna | Tipo | Descripción |
|---|---|---|
| `id` | `string` (PK) | Identificador único (`sede-1`, `sede-2`) |
| `nombre` | `string` | Nombre de la sede |
| `direccion` | `string` | Dirección física (se imprime en el tiquete) |
| `telefono` | `string` | Teléfono de contacto |
| `activa` | `boolean` | Estado operativo |

### 2. `pisos` (Pisos y Sótanos)
| Columna | Tipo | Descripción |
|---|---|---|
| `id` | `string` (PK) | Identificador único (`s1-p1`, `lvl-...`) |
| `sede_id` | `string` (FK) | Referencia a `sedes.id` |
| `tipo` | `enum` | `PISO` \| `SOTANO` |
| `codigo` | `string` | Código corto (`P1`, `P2`, `S1`, `S2`, ...) |
| `numero` | `number` | `1`, `2`, `3`... |
| `nombre` | `string` | `Piso 1`, `Sótano 1 (S1)`, etc. |
| `capacidad` | `number` | Cupo máximo independiente por nivel |

### 3. `usuarios`
| Columna | Tipo | Descripción |
|---|---|---|
| `id` | `string` (PK) | Identificador único |
| `nombre` | `string` | Nombre completo del empleado o dueño |
| `rol` | `enum` | `OPERADOR` \| `ADMIN` |
| `pin` | `string(4)` | PIN personal único de 4 dígitos (para operadores) |
| `usuario_admin` | `string?` | Usuario para acceso administrativo |
| `password_admin` | `string?` | Contraseña para acceso administrativo |
| `activo` | `boolean` | Habilitado para operar |
| `creado_en` | `ISO8601` | Fecha de creación |
| `cedula` | `string?` | Cédula / Documento de identidad |
| `telefono` | `string?` | Teléfono personal |
| `direccion` | `string?` | Dirección de residencia |
| `tipo_sangre` | `enum?` | `O+`, `O-`, `A+`, `A-`, `B+`, `B-`, `AB+`, `AB-` |
| `contacto_emergencia_nombre` | `string?` | Nombre de contacto en caso de emergencia |
| `contacto_emergencia_parentesco` | `string?` | Parentesco del contacto |
| `contacto_emergencia_telefono` | `string?` | Teléfono de emergencia |
| `eps` | `string?` | EPS afiliada |
| `fecha_ingreso` | `string?` | Fecha de ingreso (`YYYY-MM-DD`) |
| `cargo` | `string?` | Cargo principal |
| `observaciones` | `string?` | Notas adicionales |
| `restricciones_json` | `JSON?` | Restricciones de turnos, días bloqueados, roles y máximo semanal |

### 4. `turnos`
| Columna | Tipo | Descripción |
|---|---|---|
| `id` | `string` (PK) | Identificador único de turno |
| `usuario_id` | `string` (FK) | Operador responsable |
| `sede_id` | `string` (FK) | Sede donde abrió caja |
| `tipo_turno` | `enum` | `MAÑANA` \| `TARDE` \| `TRASNOCHO` |
| `dia_semana` | `number` | `0` (Dom) a `6` (Sáb) — clave para auditoría comparativa |
| `fecha_inicio` | `ISO8601` | Apertura de caja |
| `fecha_cierre` | `ISO8601?` | Cierre de caja |
| `estado` | `enum` | `ABIERTO` \| `CERRADO` |
| `total_ingresos_motos` | `number` | Cantidad de motos ingresadas |
| `total_salidas_motos` | `number` | Cantidad de motos liquidadas |
| `total_efectivo` | `number` | Recaudo bruto en efectivo (tickets + mensualidades) |
| `total_transferencia` | `number` | Recaudo en transferencia (tickets + mensualidades) |
| `total_gastos` | `number` | Suma de gastos de caja menor |
| `efectivo_neto_entregar` | `number` | `total_efectivo - total_gastos` |
| `observaciones_cierre` | `string` | Novedades al cerrar turno |

### 5. `tickets`
| Columna | Tipo | Descripción |
|---|---|---|
| `id` | `string` (PK) | ID único codificado en el QR |
| `consecutivo` | `string` | Consecutivo legible (`S1-000125`) |
| `sede_id` | `string` (FK) | Sede del ingreso |
| `piso_id` | `string` (FK) | Piso asignado |
| `tipo_vehiculo` | `string?` | Tipo (`MOTO`, `CARRO`, `BICICLETA`, `MOTO_ELECTRICA`, `SCOOTER`, ...) |
| `placa` | `string` | Placa o código corto en mayúsculas |
| `fecha_entrada` | `ISO8601` | Timestamp exacto de entrada |
| `fecha_salida` | `ISO8601?` | Timestamp exacto de salida |
| `turno_entrada_id` | `string` (FK) | Turno que registró el ingreso |
| `usuario_entrada_id` | `string` (FK) | Operador que registró el ingreso |
| `turno_salida_id` | `string?` (FK) | Turno que cobró la salida |
| `usuario_salida_id` | `string?` (FK) | Operador que cobró la salida |
| `cantidad_cascos` | `0 \| 1 \| 2` | Número de cascos dejados |
| `foto_cascos_url` | `string?` | Foto de evidencia (Base64 local / URL Drive en GAS) |
| `cascos_entregados` | `boolean` | Confirmación obligatoria en salida |
| `es_mensualidad` | `boolean` | `true` si tenía mensualidad vigente |
| `dias_cobrados` | `number` | Días calendario o bloques de 24h (tarifa plana `$3.800`) |
| `valor_cobrado` | `number` | `$0` si mensualidad, sino `3800 * dias_cobrados` |
| `metodo_pago` | `enum?` | `EFECTIVO` \| `TRANSFERENCIA` \| `MENSUALIDAD` |
| `estado` | `enum` | `ACTIVO` \| `FINALIZADO` \| `ANULADO` |

### 6. `mensualidades`
| Columna | Tipo | Descripción |
|---|---|---|
| `id` | `string` (PK) | Identificador único |
| `placa` | `string` (UNIQUE) | Placa o código del vehículo |
| `tipo_vehiculo` | `string?` | Tipo de vehículo de la mensualidad |
| `nombre_cliente` | `string` | Propietario |
| `telefono_cliente` | `string` | Teléfono WhatsApp |
| `sede_id` | `string` | Sede principal o `AMBAS` |
| `fecha_inicio` | `ISO8601` | Inicio de vigencia |
| `fecha_vencimiento` | `ISO8601` | Fin de vigencia (+30 días) |
| `valor_pagado` | `number` | `$50.000` COP |
| `metodo_pago` | `enum` | `EFECTIVO` \| `TRANSFERENCIA` |

### 7. `pagos_mensualidad`
| Columna | Tipo | Descripción |
|---|---|---|
| `id` | `string` (PK) | Identificador único |
| `mensualidad_id` | `string` (FK) | Mensualidad asociada |
| `placa` | `string` | Placa |
| `valor` | `number` | `$50.000` COP |
| `metodo_pago` | `enum` | `EFECTIVO` \| `TRANSFERENCIA` |
| `turno_id` | `string` (FK) | Turno que recibió el pago |
| `sede_id` | `string` (FK) | Sede donde se pagó |
| `usuario_id` | `string` (FK) | Operador que cobró |
| `fecha` | `ISO8601` | Fecha del pago |

### 8. `gastos`
| Columna | Tipo | Descripción |
|---|---|---|
| `id` | `string` (PK) | Identificador único |
| `turno_id` | `string` (FK) | Turno activo |
| `sede_id` | `string` (FK) | Sede |
| `usuario_id` | `string` (FK) | Operador que registró el gasto |
| `concepto` | `string` | Descripción breve del gasto |
| `valor` | `number` | Valor en COP (descuenta del efectivo) |
| `observacion` | `string` | Detalle adicional |
| `foto_recibo_url` | `string` | Foto obligatoria del recibo/factura |
| `fecha` | `ISO8601` | Timestamp |

### 9. `horarios_config`
| Columna | Tipo | Descripción |
|---|---|---|
| `sede_id` | `string` (PK) | Sede configurada |
| `modo` | `enum` | `HORARIO_FIJO` \| `24_HORAS` |
| `hora_apertura` | `string` | Hora de apertura (`HH:MM`) |
| `hora_cierre` | `string` | Hora de cierre (`HH:MM`) |
| `config_json` | `JSON` | Turnos A/B/C, puestos, roles requeridos y reglas del generador |
| `actualizado_en` | `ISO8601` | Última actualización |

### 10. `programacion_mensual`
| Columna | Tipo | Descripción |
|---|---|---|
| `id` | `string` (PK) | Identificador único de la malla |
| `sede_id` | `string` (FK) | Sede programada |
| `anio` | `number` | Año (`YYYY`) |
| `mes` | `number` | Mes (`1` a `12`) |
| `modo` | `enum` | `HORARIO_FIJO` \| `24_HORAS` |
| `puestos_cubiertos` | `number` | Puestos cubiertos en el mes |
| `total_puestos` | `number` | Total de puestos requeridos en el mes |
| `programacion_json` | `JSON` | Días, turnos, puestos y resumen por colaborador |
| `creado_en` | `ISO8601` | Fecha de generación/edición |

### 11. `tarifas_vehiculos`
| Columna | Tipo | Descripción |
|---|---|---|
| `id` | `string` (PK) | Identificador (`MOTO`, `CARRO`, `BICICLETA`, `MOTO_ELECTRICA`, `SCOOTER`, ...) |
| `nombre` | `string` | Nombre visible del tipo de vehículo |
| `codigo_corto` | `string` | Prefijo/etiqueta corta |
| `activo` | `boolean` | Si está habilitado para operar |
| `modo_cobro` | `enum` | `MINUTO` \| `FRACCION` \| `HORA` \| `DIA` |
| `valor_minuto` | `number` | Valor por minuto (COP) |
| `valor_fraccion` | `number` | Valor por fracción (COP) |
| `minutos_fraccion` | `number` | Duración en minutos de cada fracción |
| `valor_hora` | `number` | Valor por hora (COP) |
| `valor_dia` | `number` | Valor tarifa plana por día (COP) |
| `valor_mensualidad` | `number` | Valor mensualidad (COP) |
| `config_json` | `JSON` | Configuración completa (incluye tarifa mínima, gracia, tope diario, cascos y placa) |

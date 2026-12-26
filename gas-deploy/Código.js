/**
 * PARKITY - Google Apps Script (Web App + API Segura Multi-Parqueadero + Backups)
 * Script ID: 1GJjE_d8HEdC614dHzpgW8wmAUTseoSl-9PYO-bqFm5uv9PC43-Xa3UYD
 *
 * Seguridad:
 * - Contraseñas cifradas con SHA-256 iterado + salt único por usuario + pepper privado en ScriptProperties.
 * - Sesiones autenticadas con token HMAC-SHA256 firmado (24h).
 * - Ningún endpoint público devuelve datos ni hashes de contraseñas.
 * - Aislamiento estricto por parqueadero_id en el servidor.
 */

const DB_NAME = 'MotoPark_Pro_BaseDeDatos';
const DRIVE_FOLDER_NAME = 'MotoPark_Evidencias';
const BACKUP_FOLDER_NAME = 'PARKITY_Backups';
const SCRIPT_EDITOR_URL = 'https://script.google.com/d/1GJjE_d8HEdC614dHzpgW8wmAUTseoSl-9PYO-bqFm5uv9PC43-Xa3UYD/edit';
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas
const HASH_ITERATIONS = 250;

const SCHEMAS = {
  parqueaderos: [
    'id', 'codigo', 'nombre', 'ciudad', 'nit_rut',
    'nombre_contacto', 'telefono_contacto', 'email_contacto', 'estado',
    'plan_nombre', 'valor_mensual', 'dia_pago', 'fecha_proximo_pago',
    'ultimo_pago_fecha', 'notas', 'creado_en'
  ],
  pagos_parqueaderos: [
    'id', 'parqueadero_id', 'valor', 'metodo_pago', 'periodo',
    'fecha_pago', 'referencia', 'observacion'
  ],
  sedes: ['id', 'nombre', 'direccion', 'telefono', 'activa', 'parqueadero_id'],
  pisos: ['id', 'sede_id', 'tipo', 'codigo', 'numero', 'nombre', 'capacidad', 'parqueadero_id'],
  usuarios: [
    'id', 'nombre', 'rol', 'usuario', 'password_hash', 'password_salt', 'activo', 'creado_en',
    'sede_default_id', 'cedula', 'telefono', 'direccion', 'tipo_sangre',
    'contacto_emergencia_nombre', 'contacto_emergencia_parentesco', 'contacto_emergencia_telefono',
    'eps', 'fecha_ingreso', 'cargo', 'observaciones', 'restricciones_json', 'parqueadero_id'
  ],
  turnos: [
    'id', 'usuario_id', 'sede_id', 'tipo_turno', 'dia_semana',
    'fecha_inicio', 'fecha_cierre', 'estado',
    'total_ingresos_motos', 'total_salidas_motos',
    'total_efectivo', 'total_transferencia', 'total_gastos',
    'efectivo_neto_entregar', 'observaciones_cierre', 'parqueadero_id'
  ],
  tickets: [
    'id', 'consecutivo', 'sede_id', 'piso_id', 'tipo_vehiculo', 'placa',
    'fecha_entrada', 'fecha_salida',
    'turno_entrada_id', 'usuario_entrada_id',
    'turno_salida_id', 'usuario_salida_id',
    'cantidad_cascos', 'foto_cascos_url', 'cascos_entregados',
    'es_mensualidad', 'dias_cobrados', 'valor_cobrado',
    'metodo_pago', 'estado', 'parqueadero_id'
  ],
  mensualidades: [
    'id', 'placa', 'tipo_vehiculo', 'nombre_cliente', 'telefono_cliente',
    'sede_id', 'fecha_inicio', 'fecha_vencimiento',
    'valor_pagado', 'metodo_pago', 'parqueadero_id'
  ],
  pagos_mensualidad: [
    'id', 'mensualidad_id', 'placa', 'valor',
    'metodo_pago', 'turno_id', 'sede_id', 'usuario_id', 'fecha', 'parqueadero_id'
  ],
  gastos: [
    'id', 'turno_id', 'sede_id', 'usuario_id',
    'concepto', 'valor', 'observacion', 'foto_recibo_url', 'fecha', 'parqueadero_id'
  ],
  horarios_config: [
    'sede_id', 'modo', 'hora_apertura', 'hora_cierre', 'config_json', 'actualizado_en', 'parqueadero_id'
  ],
  programacion_mensual: [
    'id', 'sede_id', 'anio', 'mes', 'modo',
    'puestos_cubiertos', 'total_puestos', 'programacion_json', 'creado_en', 'parqueadero_id'
  ],
  tarifas_vehiculos: [
    'id', 'nombre', 'codigo_corto', 'activo', 'modo_cobro',
    'valor_minuto', 'valor_fraccion', 'minutos_fraccion',
    'valor_hora', 'valor_dia', 'valor_mensualidad', 'config_json', 'parqueadero_id', 'tipo_id'
  ],
  backups_log: [
    'id', 'fecha', 'origen', 'estado', 'archivo_sheet_nombre',
    'archivo_sheet_url', 'archivo_json_url', 'total_registros', 'detalle'
  ]
};

const OPERATOR_ALLOWED_TABLES = {
  turnos: true,
  tickets: true,
  mensualidades: true,
  pagos_mensualidad: true,
  gastos: true
};

const ADMIN_ALLOWED_TABLES = {
  sedes: true,
  pisos: true,
  usuarios: true,
  turnos: true,
  tickets: true,
  mensualidades: true,
  pagos_mensualidad: true,
  gastos: true,
  horarios_config: true,
  programacion_mensual: true,
  tarifas_vehiculos: true
};

// ============================================================================
// SEGURIDAD: HASHING, SALT, PEPPER Y TOKENS HMAC-SHA256
// ============================================================================

function getAuthSecret() {
  const props = PropertiesService.getScriptProperties();
  let secret = props.getProperty('AUTH_SECRET');
  if (!secret || secret.length < 32) {
    secret =
      Utilities.getUuid().replace(/-/g, '') +
      Utilities.getUuid().replace(/-/g, '') +
      String(Date.now());
    props.setProperty('AUTH_SECRET', secret);
  }
  return secret;
}

function bytesToHex(bytes) {
  return bytes
    .map(function (b) {
      const v = b < 0 ? b + 256 : b;
      return (v < 16 ? '0' : '') + v.toString(16);
    })
    .join('');
}

function base64UrlEncode(input) {
  const encoded =
    typeof input === 'string'
      ? Utilities.base64EncodeWebSafe(input, Utilities.Charset.UTF_8)
      : Utilities.base64EncodeWebSafe(input);
  return encoded.replace(/=+$/, '');
}

function base64UrlDecodeString(str) {
  let padded = str;
  while (padded.length % 4 !== 0) {
    padded += '=';
  }
  const bytes = Utilities.base64DecodeWebSafe(padded);
  return Utilities.newBlob(bytes).getDataAsString('UTF-8');
}

function constantTimeEquals(a, b) {
  const sa = String(a || '');
  const sb = String(b || '');
  if (sa.length !== sb.length) return false;
  let diff = 0;
  for (let i = 0; i < sa.length; i++) {
    diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  }
  return diff === 0;
}

function generateSalt() {
  return Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 16);
}

function hashPassword(plainPassword, salt) {
  const secret = getAuthSecret();
  let digest = salt + ':' + secret + ':' + String(plainPassword);
  for (let i = 0; i < HASH_ITERATIONS; i++) {
    const raw = Utilities.computeDigest(
      Utilities.DigestAlgorithm.SHA_256,
      digest + ':' + salt + ':' + i,
      Utilities.Charset.UTF_8
    );
    digest = bytesToHex(raw);
  }
  return 'sha256$' + HASH_ITERATIONS + '$' + digest;
}

function verifyPassword(plainPassword, storedHash, storedSalt) {
  if (!plainPassword || !storedHash || !storedSalt) return false;
  const computed = hashPassword(plainPassword, storedSalt);
  return constantTimeEquals(computed, storedHash);
}

function createSessionToken(user) {
  const now = Date.now();
  const payload = {
    uid: String(user.id),
    rol: String(user.rol),
    pkId: user.rol === 'SUPER_ADMIN' ? '' : String(user.parqueadero_id || ''),
    iat: now,
    exp: now + TOKEN_TTL_MS
  };
  const payloadB64 = base64UrlEncode(JSON.stringify(payload));
  const sigBytes = Utilities.computeHmacSha256Signature(payloadB64, getAuthSecret());
  const sigB64 = base64UrlEncode(sigBytes);
  return payloadB64 + '.' + sigB64;
}

function verifySessionToken(token) {
  if (!token || typeof token !== 'string' || token.indexOf('.') === -1) {
    return { ok: false, error: 'Sesión inválida o no iniciada.' };
  }
  const parts = token.split('.');
  if (parts.length !== 2) {
    return { ok: false, error: 'Token malformado.' };
  }
  const payloadB64 = parts[0];
  const sigB64 = parts[1];
  const expectedSig = base64UrlEncode(
    Utilities.computeHmacSha256Signature(payloadB64, getAuthSecret())
  );
  if (!constantTimeEquals(sigB64, expectedSig)) {
    return { ok: false, error: 'Firma de sesión inválida.' };
  }

  let payload;
  try {
    payload = JSON.parse(base64UrlDecodeString(payloadB64));
  } catch (_err) {
    return { ok: false, error: 'Token corrupto.' };
  }

  if (!payload.exp || Date.now() > Number(payload.exp)) {
    return { ok: false, error: 'Tu sesión expiró. Inicia sesión nuevamente.' };
  }

  const usuarios = readTable('usuarios');
  const user = usuarios.find(function (u) {
    return String(u.id) === String(payload.uid);
  });
  if (!user || !isTruthy(user.activo)) {
    return { ok: false, error: 'Usuario inactivo o no encontrado.' };
  }

  if (user.rol !== 'SUPER_ADMIN') {
    const parqueaderos = readTable('parqueaderos');
    const pk = parqueaderos.find(function (p) {
      return String(p.id) === String(user.parqueadero_id || '');
    });
    if (pk && String(pk.estado).toUpperCase() === 'SUSPENDIDO') {
      return {
        ok: false,
        error: 'Este parqueadero se encuentra suspendido. Contacta al administrador maestro.'
      };
    }
  }

  return { ok: true, user: user, payload: payload };
}

function sanitizeUser(u) {
  if (!u) return null;
  const clean = {};
  Object.keys(u).forEach(function (k) {
    if (
      k === 'password_hash' ||
      k === 'password_salt' ||
      k === 'password_admin' ||
      k === 'password' ||
      k === 'pin'
    ) {
      return;
    }
    clean[k] = u[k];
  });
  // Normalizar campo usuario
  clean.usuario = String(u.usuario || u.usuario_admin || '').trim();
  clean.activo = isTruthy(u.activo);
  return clean;
}

function isTruthy(val) {
  return val === true || val === 'true' || val === 'TRUE' || val === 1 || val === '1';
}

// ============================================================================
// UTILIDADES DE SPREADSHEET Y DRIVE
// ============================================================================

function getSpreadsheet() {
  const props = PropertiesService.getScriptProperties();
  const savedId = props.getProperty('SPREADSHEET_ID');
  if (savedId) {
    try {
      return SpreadsheetApp.openById(savedId);
    } catch (_err) {
      // Si fue eliminada, se busca o se crea abajo
    }
  }
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    props.setProperty('SPREADSHEET_ID', active.getId());
    return active;
  }
  const files = DriveApp.getFilesByName(DB_NAME);
  if (files.hasNext()) {
    const ss = SpreadsheetApp.open(files.next());
    props.setProperty('SPREADSHEET_ID', ss.getId());
    return ss;
  }
  const created = SpreadsheetApp.create(DB_NAME);
  props.setProperty('SPREADSHEET_ID', created.getId());
  return created;
}

function getBackupFolder() {
  const folders = DriveApp.getFoldersByName(BACKUP_FOLDER_NAME);
  if (folders.hasNext()) {
    return folders.next();
  }
  return DriveApp.createFolder(BACKUP_FOLDER_NAME);
}

function ensureSheetHeaders(sheet, expectedHeaders) {
  const lastCol = sheet.getLastColumn();
  if (lastCol === 0 || sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, expectedHeaders.length).setValues([expectedHeaders]);
    sheet.getRange(1, 1, 1, expectedHeaders.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
    return expectedHeaders;
  }

  const currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });

  const missing = expectedHeaders.filter(function (h) {
    return currentHeaders.indexOf(h) === -1;
  });

  if (missing.length > 0) {
    const merged = currentHeaders.concat(missing);
    sheet.getRange(1, 1, 1, merged.length).setValues([merged]);
    sheet.getRange(1, 1, 1, merged.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
    return merged;
  }

  return currentHeaders;
}

function inicializarBaseDeDatos() {
  const ss = getSpreadsheet();
  Object.keys(SCHEMAS).forEach(function (sheetName) {
    let sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
    }
    ensureSheetHeaders(sheet, SCHEMAS[sheetName]);
  });
  return { ok: true, spreadsheetUrl: ss.getUrl(), spreadsheetId: ss.getId() };
}

/**
 * Función manual (ejecutable desde el editor de Google Apps Script) para crear o restablecer
 * la contraseña del Administrador Maestro (César) sin exponer contraseñas en el código fuente.
 *
 * Uso desde el editor:
 *   configurarSuperAdmin('MiClaveSegura2026!', 'admin')
 */
function configurarSuperAdmin(nuevaClave, nuevoUsuario) {
  const password = String(nuevaClave || '').trim();
  const username = String(nuevoUsuario || 'admin').trim().toLowerCase();
  if (password.length < 8) {
    throw new Error('La contraseña debe tener mínimo 8 caracteres.');
  }
  inicializarBaseDeDatos();
  const usuarios = readTable('usuarios');
  const existing = usuarios.find(function (u) {
    return u.rol === 'SUPER_ADMIN';
  });

  const salt = generateSalt();
  const hash = hashPassword(password, salt);

  const masterRecord = existing
    ? Object.assign({}, existing, {
        usuario: username,
        password_hash: hash,
        password_salt: salt,
        activo: true
      })
    : {
        id: 'usr-master',
        nombre: 'César Gutiérrez (Administrador Maestro)',
        rol: 'SUPER_ADMIN',
        usuario: username,
        password_hash: hash,
        password_salt: salt,
        activo: true,
        creado_en: new Date().toISOString(),
        parqueadero_id: ''
      };

  upsertRow('usuarios', masterRecord);
  return { ok: true, usuario: username, id: masterRecord.id };
}

/**
 * Función manual opcional (editor de Apps Script) para limpiar filas de demostración
 * dejando las hojas listas para producción.
 */
function limpiarBaseDeDatosProduccion() {
  const ss = getSpreadsheet();
  Object.keys(SCHEMAS).forEach(function (sheetName) {
    let sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
    }
    const headers = SCHEMAS[sheetName];
    sheet.clearContents();
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  });
  return { ok: true, message: 'Base de datos limpiada para producción.' };
}

// ============================================================================
// DATOS AISLADOS POR TENANT (PARQUEADERO)
// ============================================================================

function hasConfiguredMaster() {
  const usuarios = readTable('usuarios');
  return usuarios.some(function (u) {
    return u.rol === 'SUPER_ADMIN' && u.password_hash && u.password_salt;
  });
}

function getScopedDatabase(sessionUser) {
  const isMaster = sessionUser.rol === 'SUPER_ADMIN';
  const targetPkId = String(sessionUser.parqueadero_id || '');
  const data = {};

  Object.keys(SCHEMAS).forEach(function (table) {
    const rows = readTable(table);
    if (isMaster) {
      data[table] = table === 'usuarios' ? rows.map(sanitizeUser) : rows;
      return;
    }

    if (table === 'backups_log') {
      data[table] = [];
      return;
    }
    if (table === 'parqueaderos') {
      data[table] = rows.filter(function (r) {
        return String(r.id) === targetPkId;
      });
      return;
    }
    if (table === 'pagos_parqueaderos') {
      data[table] = rows.filter(function (r) {
        return String(r.parqueadero_id) === targetPkId;
      });
      return;
    }
    if (table === 'usuarios') {
      data[table] = rows
        .filter(function (u) {
          return u.rol !== 'SUPER_ADMIN' && String(u.parqueadero_id || '') === targetPkId;
        })
        .map(sanitizeUser);
      return;
    }

    data[table] = rows.filter(function (r) {
      return String(r.parqueadero_id || '') === targetPkId;
    });
  });

  return data;
}

// ============================================================================
// BACKUPS AUTOMÁTICOS EN GOOGLE DRIVE
// ============================================================================

function cleanupOldBackups(folder, retentionDays) {
  const limitMs = Math.max(1, retentionDays) * 24 * 60 * 60 * 1000;
  const cutoff = Date.now() - limitMs;
  let removed = 0;
  const files = folder.getFiles();
  while (files.hasNext()) {
    const file = files.next();
    if (file.getDateCreated().getTime() < cutoff) {
      file.setTrashed(true);
      removed += 1;
    }
  }
  return removed;
}

function ejecutarBackupDiario(origenOrEvent) {
  const origen =
    typeof origenOrEvent === 'string' && origenOrEvent
      ? origenOrEvent
      : 'AUTOMATICO_MADRUGADA';

  inicializarBaseDeDatos();
  const props = PropertiesService.getScriptProperties();
  const retentionDays = Math.min(
    365,
    Math.max(1, Number(props.getProperty('BACKUP_RETENTION_DAYS') || 30))
  );

  const ss = getSpreadsheet();
  const folder = getBackupFolder();
  const now = new Date();
  const stamp = Utilities.formatDate(now, 'America/Bogota', 'yyyy-MM-dd_HH-mm');
  const sheetBackupName = 'PARKITY_Backup_' + stamp;
  const jsonBackupName = 'PARKITY_Backup_' + stamp + '.json';

  const ssFile = DriveApp.getFileById(ss.getId());
  const copiedFile = ssFile.makeCopy(sheetBackupName, folder);

  const snapshot = {};
  let totalRegistros = 0;
  Object.keys(SCHEMAS).forEach(function (table) {
    if (table === 'backups_log') return;
    const rows = readTable(table);
    snapshot[table] = rows;
    totalRegistros += rows.length;
  });

  const jsonBlob = Utilities.newBlob(
    JSON.stringify(
      {
        app: 'PARKITY',
        exportedAt: now.toISOString(),
        origen: origen,
        spreadsheetId: ss.getId(),
        data: snapshot
      },
      null,
      2
    ),
    'application/json',
    jsonBackupName
  );
  const jsonFile = folder.createFile(jsonBlob);
  const removedOld = cleanupOldBackups(folder, retentionDays);

  const entry = {
    id: 'bkp-' + now.getTime(),
    fecha: now.toISOString(),
    origen: origen,
    estado: 'OK',
    archivo_sheet_nombre: sheetBackupName,
    archivo_sheet_url: copiedFile.getUrl(),
    archivo_json_url: jsonFile.getUrl(),
    total_registros: totalRegistros,
    detalle:
      'Copia completa en Google Drive (carpeta ' +
      BACKUP_FOLDER_NAME +
      '). Antiguas depuradas: ' +
      removedOld
  };

  upsertRow('backups_log', entry);
  props.setProperty('LAST_BACKUP_AT', now.toISOString());

  return {
    ok: true,
    entry: entry,
    folderUrl: folder.getUrl()
  };
}

function configurarBackupDiario(horaMadrugada, retencionDias) {
  const hour = Math.min(5, Math.max(0, Math.round(Number(horaMadrugada !== undefined ? horaMadrugada : 2))));
  const retention = Math.min(365, Math.max(7, Math.round(Number(retencionDias || 30))));
  const props = PropertiesService.getScriptProperties();
  props.setProperty('BACKUP_HOUR', String(hour));
  props.setProperty('BACKUP_RETENTION_DAYS', String(retention));
  props.setProperty('BACKUP_ENABLED', 'true');

  try {
    const existing = ScriptApp.getProjectTriggers();
    existing.forEach(function (tr) {
      if (tr.getHandlerFunction() === 'ejecutarBackupDiario') {
        ScriptApp.deleteTrigger(tr);
      }
    });

    ScriptApp.newTrigger('ejecutarBackupDiario')
      .timeBased()
      .everyDays(1)
      .atHour(hour)
      .create();

    const folder = getBackupFolder();
    return {
      ok: true,
      hour: hour,
      retentionDays: retention,
      triggerInstalled: true,
      folderUrl: folder.getUrl(),
      message: 'Backup diario programado automáticamente todos los días a las 0' + hour + ':00 AM (Colombia).'
    };
  } catch (err) {
    return {
      ok: false,
      needsAuthorization: true,
      authUrl: SCRIPT_EDITOR_URL,
      error:
        'Para activar el disparador automático de madrugada necesitas autorizar una vez el script en Google Apps Script. Detalle: ' +
        String(err)
    };
  }
}

function desactivarBackupDiario() {
  const props = PropertiesService.getScriptProperties();
  props.setProperty('BACKUP_ENABLED', 'false');
  try {
    const existing = ScriptApp.getProjectTriggers();
    existing.forEach(function (tr) {
      if (tr.getHandlerFunction() === 'ejecutarBackupDiario') {
        ScriptApp.deleteTrigger(tr);
      }
    });
    return { ok: true, message: 'Backup automático diario pausado.' };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

function obtenerEstadoBackups() {
  inicializarBaseDeDatos();
  const props = PropertiesService.getScriptProperties();
  const hour = Number(props.getProperty('BACKUP_HOUR') || 2);
  const retentionDays = Number(props.getProperty('BACKUP_RETENTION_DAYS') || 30);
  const enabled = props.getProperty('BACKUP_ENABLED') !== 'false';
  const lastBackupAt = props.getProperty('LAST_BACKUP_AT') || null;

  let triggerInstalled = false;
  try {
    triggerInstalled = ScriptApp.getProjectTriggers().some(function (tr) {
      return tr.getHandlerFunction() === 'ejecutarBackupDiario';
    });
  } catch (_err) {
    triggerInstalled = false;
  }

  let folderUrl = null;
  try {
    folderUrl = getBackupFolder().getUrl();
  } catch (_err) {
    folderUrl = null;
  }

  const logs = readTable('backups_log').reverse().slice(0, 40);
  return {
    ok: true,
    enabled: enabled,
    hour: hour,
    retentionDays: retentionDays,
    triggerInstalled: triggerInstalled,
    lastBackupAt: lastBackupAt,
    folderUrl: folderUrl,
    logs: logs
  };
}

// ============================================================================
// CONTROLADORES HTTP (doGet / doPost)
// ============================================================================

function doGet(e) {
  const action = e && e.parameter && e.parameter.action;

  if (!action) {
    return jsonResponse({
      ok: true,
      service: 'PARKITY Secure API',
      timestamp: new Date().toISOString()
    });
  }

  try {
    if (action === 'ping') {
      inicializarBaseDeDatos();
      return jsonResponse({
        ok: true,
        timestamp: new Date().toISOString()
      });
    }

    if (action === 'authStatus') {
      inicializarBaseDeDatos();
      return jsonResponse({
        ok: true,
        hasMaster: hasConfiguredMaster()
      });
    }

    // Acciones autenticadas por token
    const token = e.parameter.token || '';
    const auth = verifySessionToken(token);
    if (!auth.ok) {
      return jsonResponse({ ok: false, unauthorized: true, error: auth.error });
    }

    if (action === 'syncAll') {
      inicializarBaseDeDatos();
      return jsonResponse({
        ok: true,
        user: sanitizeUser(auth.user),
        data: getScopedDatabase(auth.user)
      });
    }

    if (auth.user.rol !== 'SUPER_ADMIN') {
      return jsonResponse({ ok: false, error: 'Permisos insuficientes.' });
    }

    if (action === 'backupStatus') {
      return jsonResponse(obtenerEstadoBackups());
    }
    if (action === 'runBackup') {
      return jsonResponse(ejecutarBackupDiario('MANUAL_CLOUD'));
    }
    if (action === 'setupDailyBackup') {
      const hora = e.parameter.hora !== undefined ? Number(e.parameter.hora) : 2;
      const retencion = e.parameter.retencion !== undefined ? Number(e.parameter.retencion) : 30;
      return jsonResponse(configurarBackupDiario(hora, retencion));
    }
    if (action === 'disableDailyBackup') {
      return jsonResponse(desactivarBackupDiario());
    }

    return jsonResponse({ ok: false, error: 'Acción GET no soportada: ' + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents || '{}');
    const action = body.action;

    if (action === 'ping') {
      inicializarBaseDeDatos();
      return jsonResponse({ ok: true, timestamp: new Date().toISOString() });
    }

    if (action === 'authStatus') {
      inicializarBaseDeDatos();
      return jsonResponse({ ok: true, hasMaster: hasConfiguredMaster() });
    }

    // Configuración única del Administrador Maestro cuando la BD está limpia
    if (action === 'setupMaster') {
      inicializarBaseDeDatos();
      if (hasConfiguredMaster()) {
        return jsonResponse({
          ok: false,
          error: 'El administrador maestro ya está configurado. Inicia sesión con tu usuario y contraseña.'
        });
      }
      const username = String(body.username || 'admin').trim().toLowerCase();
      const password = String(body.password || '').trim();
      const nombre = String(body.nombre || 'César Gutiérrez (Administrador Maestro)').trim();
      if (username.length < 3) {
        return jsonResponse({ ok: false, error: 'El usuario debe tener mínimo 3 caracteres.' });
      }
      if (password.length < 8) {
        return jsonResponse({ ok: false, error: 'La contraseña debe tener mínimo 8 caracteres.' });
      }

      const salt = generateSalt();
      const hash = hashPassword(password, salt);
      const masterRecord = {
        id: 'usr-master',
        nombre: nombre,
        rol: 'SUPER_ADMIN',
        usuario: username,
        password_hash: hash,
        password_salt: salt,
        activo: true,
        creado_en: new Date().toISOString(),
        parqueadero_id: ''
      };
      upsertRow('usuarios', masterRecord);
      const token = createSessionToken(masterRecord);
      return jsonResponse({
        ok: true,
        token: token,
        user: sanitizeUser(masterRecord),
        data: getScopedDatabase(masterRecord)
      });
    }

    // Login unificado (SUPER_ADMIN, ADMIN, OPERADOR)
    if (action === 'login') {
      inicializarBaseDeDatos();
      const username = String(body.username || '').trim().toLowerCase();
      const password = String(body.password || '');
      if (!username || !password) {
        return jsonResponse({ ok: false, error: 'Ingresa tu usuario y contraseña.' });
      }

      const usuarios = readTable('usuarios');
      const user = usuarios.find(function (u) {
        const uName = String(u.usuario || u.usuario_admin || '').trim().toLowerCase();
        return uName === username;
      });

      if (!user || !verifyPassword(password, user.password_hash, user.password_salt)) {
        return jsonResponse({ ok: false, error: 'Usuario o contraseña incorrectos.' });
      }

      if (!isTruthy(user.activo)) {
        return jsonResponse({
          ok: false,
          error: 'Tu cuenta está inactiva. Comunícate con el administrador.'
        });
      }

      if (user.rol !== 'SUPER_ADMIN') {
        const parqueaderos = readTable('parqueaderos');
        const pk = parqueaderos.find(function (p) {
          return String(p.id) === String(user.parqueadero_id || '');
        });
        if (pk && String(pk.estado).toUpperCase() === 'SUSPENDIDO') {
          return jsonResponse({
            ok: false,
            error: 'Este parqueadero está suspendido. Comunícate con el administrador maestro.'
          });
        }
      }

      const token = createSessionToken(user);
      return jsonResponse({
        ok: true,
        token: token,
        user: sanitizeUser(user),
        data: getScopedDatabase(user)
      });
    }

    // Todas las demás acciones requieren token válido
    const auth = verifySessionToken(body.token);
    if (!auth.ok) {
      return jsonResponse({ ok: false, unauthorized: true, error: auth.error });
    }
    const sessionUser = auth.user;

    if (action === 'syncAll') {
      inicializarBaseDeDatos();
      return jsonResponse({
        ok: true,
        user: sanitizeUser(sessionUser),
        data: getScopedDatabase(sessionUser)
      });
    }

    if (action === 'upsert') {
      inicializarBaseDeDatos();
      const table = body.table;
      const record = Object.assign({}, body.record || {});
      if (!SCHEMAS[table]) {
        return jsonResponse({ ok: false, error: 'Tabla inválida: ' + table });
      }

      // Control de permisos por rol y parqueadero
      if (sessionUser.rol === 'OPERADOR') {
        if (!OPERATOR_ALLOWED_TABLES[table]) {
          return jsonResponse({ ok: false, error: 'No tienes permiso para modificar ' + table });
        }
        record.parqueadero_id = String(sessionUser.parqueadero_id || '');
      } else if (sessionUser.rol === 'ADMIN') {
        if (!ADMIN_ALLOWED_TABLES[table]) {
          return jsonResponse({ ok: false, error: 'No tienes permiso para modificar ' + table });
        }
        record.parqueadero_id = String(sessionUser.parqueadero_id || '');
      }

      if (table === 'usuarios') {
        const resUser = handleSecureUserUpsert(sessionUser, record, body.password);
        return jsonResponse(resUser);
      }

      if (record.foto_cascos_url && String(record.foto_cascos_url).indexOf('data:image') === 0) {
        record.foto_cascos_url = saveBase64ToDrive(
          record.foto_cascos_url,
          'casco_' + (record.placa || 'veh') + '_' + (record.id || Date.now()) + '.jpg'
        );
      }
      if (record.foto_recibo_url && String(record.foto_recibo_url).indexOf('data:image') === 0) {
        record.foto_recibo_url = saveBase64ToDrive(
          record.foto_recibo_url,
          'gasto_' + (record.id || Date.now()) + '.jpg'
        );
      }

      upsertRow(table, record);
      return jsonResponse({ ok: true, table: table, record: record });
    }

    if (action === 'updateMasterCredentials') {
      if (sessionUser.rol !== 'SUPER_ADMIN') {
        return jsonResponse({ ok: false, error: 'Solo el administrador maestro puede realizar esta acción.' });
      }
      inicializarBaseDeDatos();
      const newUsername = String(body.username || '').trim().toLowerCase();
      const newPassword = String(body.password || '').trim();
      if (newUsername.length < 3) {
        return jsonResponse({ ok: false, error: 'El usuario debe tener mínimo 3 caracteres.' });
      }
      if (newPassword && newPassword.length < 8) {
        return jsonResponse({ ok: false, error: 'La contraseña debe tener mínimo 8 caracteres.' });
      }

      const usuarios = readTable('usuarios');
      const collision = usuarios.some(function (u) {
        return (
          String(u.id) !== String(sessionUser.id) &&
          String(u.usuario || '').trim().toLowerCase() === newUsername
        );
      });
      if (collision) {
        return jsonResponse({ ok: false, error: 'Ese nombre de usuario ya está en uso.' });
      }

      const updated = Object.assign({}, sessionUser, { usuario: newUsername });
      if (newPassword) {
        const salt = generateSalt();
        updated.password_salt = salt;
        updated.password_hash = hashPassword(newPassword, salt);
      }
      upsertRow('usuarios', updated);
      const newToken = createSessionToken(updated);
      return jsonResponse({ ok: true, token: newToken, user: sanitizeUser(updated) });
    }

    if (action === 'bulkSync') {
      if (sessionUser.rol === 'OPERADOR') {
        return jsonResponse({ ok: false, error: 'Permisos insuficientes para sincronización masiva.' });
      }
      inicializarBaseDeDatos();
      const payload = body.data || {};
      const existingUsers = readTable('usuarios');
      const existingUserMap = {};
      existingUsers.forEach(function (u) {
        existingUserMap[String(u.id)] = u;
      });

      Object.keys(SCHEMAS).forEach(function (table) {
        if (!Array.isArray(payload[table])) return;
        if (sessionUser.rol === 'ADMIN' && !ADMIN_ALLOWED_TABLES[table]) return;

        if (table === 'usuarios') {
          payload[table].forEach(function (rec) {
            if (sessionUser.rol === 'ADMIN' && rec.rol !== 'OPERADOR') return;
            const prev = existingUserMap[String(rec.id)];
            const merged = Object.assign({}, prev || {}, rec);
            if (sessionUser.rol === 'ADMIN') {
              merged.parqueadero_id = String(sessionUser.parqueadero_id || '');
            }
            // Preservar hash/salt existente si no viene nueva contraseña
            if (rec.password && String(rec.password).trim().length >= 6) {
              const salt = generateSalt();
              merged.password_salt = salt;
              merged.password_hash = hashPassword(String(rec.password).trim(), salt);
            } else if (prev) {
              merged.password_hash = prev.password_hash;
              merged.password_salt = prev.password_salt;
            }
            delete merged.password;
            delete merged.password_admin;
            delete merged.pin;
            upsertRow('usuarios', merged);
          });
          return;
        }

        if (sessionUser.rol === 'SUPER_ADMIN') {
          replaceTable(table, payload[table]);
        } else {
          // ADMIN: solo actualiza registros de su propio parqueadero
          const myPk = String(sessionUser.parqueadero_id || '');
          payload[table].forEach(function (rec) {
            const stamped = Object.assign({}, rec, { parqueadero_id: myPk });
            upsertRow(table, stamped);
          });
        }
      });

      return jsonResponse({ ok: true, message: 'Sincronización completada con seguridad.' });
    }

    if (sessionUser.rol !== 'SUPER_ADMIN') {
      return jsonResponse({ ok: false, error: 'Permisos insuficientes.' });
    }

    if (action === 'runBackup') {
      return jsonResponse(ejecutarBackupDiario('MANUAL_CLOUD'));
    }
    if (action === 'setupDailyBackup') {
      return jsonResponse(configurarBackupDiario(body.hora, body.retencion));
    }
    if (action === 'disableDailyBackup') {
      return jsonResponse(desactivarBackupDiario());
    }

    return jsonResponse({ ok: false, error: 'Acción POST no soportada: ' + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

function handleSecureUserUpsert(sessionUser, record, rawPassword) {
  const rol = String(record.rol || 'OPERADOR').toUpperCase();
  if (sessionUser.rol === 'ADMIN' && rol !== 'OPERADOR') {
    return { ok: false, error: 'Un administrador solo puede gestionar colaboradores (OPERADOR).' };
  }

  const username = String(record.usuario || record.usuario_admin || '').trim().toLowerCase();
  if (username.length < 3) {
    return { ok: false, error: 'El nombre de usuario debe tener mínimo 3 caracteres.' };
  }

  const usuarios = readTable('usuarios');
  const existing = usuarios.find(function (u) {
    return String(u.id) === String(record.id || '');
  });

  if (existing && sessionUser.rol === 'ADMIN') {
    if (
      existing.rol !== 'OPERADOR' ||
      String(existing.parqueadero_id || '') !== String(sessionUser.parqueadero_id || '')
    ) {
      return { ok: false, error: 'No puedes modificar usuarios de otro parqueadero.' };
    }
  }

  const duplicate = usuarios.find(function (u) {
    return (
      String(u.id) !== String(record.id || '') &&
      String(u.usuario || u.usuario_admin || '').trim().toLowerCase() === username
    );
  });
  if (duplicate) {
    return { ok: false, error: 'El usuario "' + username + '" ya existe. Elige otro.' };
  }

  const plainPass = String(rawPassword || record.password || '').trim();
  if (!existing && plainPass.length < 6) {
    return { ok: false, error: 'La contraseña inicial debe tener mínimo 6 caracteres.' };
  }
  if (existing && plainPass && plainPass.length < 6) {
    return { ok: false, error: 'La nueva contraseña debe tener mínimo 6 caracteres.' };
  }

  const toSave = Object.assign({}, existing || {}, record, {
    rol: rol,
    usuario: username,
    parqueadero_id: rol === 'SUPER_ADMIN' ? '' : String(record.parqueadero_id || sessionUser.parqueadero_id || '')
  });

  if (plainPass) {
    const salt = generateSalt();
    toSave.password_salt = salt;
    toSave.password_hash = hashPassword(plainPass, salt);
  } else if (existing) {
    toSave.password_hash = existing.password_hash;
    toSave.password_salt = existing.password_salt;
  }

  delete toSave.password;
  delete toSave.password_admin;
  delete toSave.pin;

  upsertRow('usuarios', toSave);
  return { ok: true, table: 'usuarios', record: sanitizeUser(toSave) };
}

// ============================================================================
// LECTURA / ESCRITURA DINÁMICA POR ENCABEZADOS
// ============================================================================

function readTable(sheetName) {
  const ss = getSpreadsheet();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const lastCol = sheet.getLastColumn();
  if (lastCol === 0) return [];
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });
  const values = sheet.getRange(2, 1, sheet.getLastRow() - 1, lastCol).getValues();
  return values
    .filter(function (row) {
      return row.some(function (cell) {
        return cell !== '' && cell !== null && cell !== undefined;
      });
    })
    .map(function (row) {
      const obj = {};
      headers.forEach(function (h, i) {
        if (!h) return;
        obj[h] = row[i] === '' ? null : row[i];
      });
      return obj;
    });
}

function cellValue(val) {
  if (val === undefined || val === null) return '';
  if (typeof val === 'object') return JSON.stringify(val);
  return val;
}

function upsertRow(sheetName, record) {
  const ss = getSpreadsheet();
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }
  const headers = ensureSheetHeaders(sheet, SCHEMAS[sheetName]);
  const pkField = SCHEMAS[sheetName][0];
  const pkColIdx = headers.indexOf(pkField);
  const pkValue = record[pkField];
  const rowData = headers.map(function (h) {
    return cellValue(record[h]);
  });

  const lastRow = sheet.getLastRow();
  if (lastRow >= 2 && pkColIdx >= 0 && pkValue !== undefined && pkValue !== null && pkValue !== '') {
    const ids = sheet.getRange(2, pkColIdx + 1, lastRow - 1, 1).getValues();
    for (let i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === String(pkValue)) {
        sheet.getRange(i + 2, 1, 1, headers.length).setValues([rowData]);
        return;
      }
    }
  }
  sheet.appendRow(rowData);
}

function replaceTable(sheetName, records) {
  const ss = getSpreadsheet();
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }
  const headers = SCHEMAS[sheetName];
  sheet.clearContents();
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  sheet.setFrozenRows(1);
  if (records.length > 0) {
    const rows = records.map(function (rec) {
      return headers.map(function (h) {
        return cellValue(rec[h]);
      });
    });
    sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
  }
}

function saveBase64ToDrive(dataUrl, fileName) {
  const parts = dataUrl.split(',');
  const mimeMatch = parts[0].match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const bytes = Utilities.base64Decode(parts[1]);
  const blob = Utilities.newBlob(bytes, mime, fileName);

  const folders = DriveApp.getFoldersByName(DRIVE_FOLDER_NAME);
  const folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(DRIVE_FOLDER_NAME);
  const file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return 'https://drive.google.com/uc?export=view&id=' + file.getId();
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

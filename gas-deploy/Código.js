/**
 * PARKITY - Google Apps Script (Web App + REST API + Base de Datos Google Sheets + Backups)
 * Script ID: 1GJjE_d8HEdC614dHzpgW8wmAUTseoSl-9PYO-bqFm5uv9PC43-Xa3UYD
 */

const DB_NAME = 'MotoPark_Pro_BaseDeDatos';
const DRIVE_FOLDER_NAME = 'MotoPark_Evidencias';
const BACKUP_FOLDER_NAME = 'PARKITY_Backups';
const SCRIPT_EDITOR_URL = 'https://script.google.com/d/1GJjE_d8HEdC614dHzpgW8wmAUTseoSl-9PYO-bqFm5uv9PC43-Xa3UYD/edit';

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
    'id', 'nombre', 'rol', 'pin', 'usuario_admin', 'password_admin', 'activo', 'creado_en',
    'cedula', 'telefono', 'direccion', 'tipo_sangre',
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

function inicializarBaseDeDatos() {
  const ss = getSpreadsheet();
  Object.keys(SCHEMAS).forEach(function (sheetName) {
    let sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
    }
    const headers = SCHEMAS[sheetName];
    const currentLastCol = sheet.getLastColumn();
    const firstRow = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
    const needsHeaderUpdate =
      !firstRow[0] ||
      currentLastCol < headers.length ||
      headers.some(function (h, idx) {
        return firstRow[idx] !== h;
      });
    if (needsHeaderUpdate) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
      sheet.setFrozenRows(1);
    }
  });
  return { ok: true, spreadsheetUrl: ss.getUrl(), spreadsheetId: ss.getId() };
}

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
        data: snapshot,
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
      removedOld,
  };

  upsertRow('backups_log', entry);
  props.setProperty('LAST_BACKUP_AT', now.toISOString());

  return {
    ok: true,
    entry: entry,
    folderUrl: folder.getUrl(),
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
      message: 'Backup diario programado automáticamente todos los días a las 0' + hour + ':00 AM (Colombia).',
    };
  } catch (err) {
    return {
      ok: false,
      needsAuthorization: true,
      authUrl: SCRIPT_EDITOR_URL,
      error:
        'Para activar el disparador automático de madrugada necesitas autorizar una vez el script en el editor de Google Apps Script y ejecutar configurarBackupDiario(2, 30). Detalle: ' +
        String(err),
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
    logs: logs,
  };
}

function doGet(e) {
  const action = e && e.parameter && e.parameter.action;

  // Si no hay parámetro action, servir la aplicación web PARKITY directamente
  if (!action) {
    return HtmlService.createHtmlOutputFromFile('Index')
      .setTitle('PARKITY | Plataforma Multi-Parqueadero')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
      .addMetaTag('viewport', 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no');
  }

  try {
    if (action === 'ping') {
      const info = inicializarBaseDeDatos();
      return jsonResponse({
        ok: true,
        spreadsheetId: info.spreadsheetId,
        spreadsheetUrl: info.spreadsheetUrl,
        timestamp: new Date().toISOString()
      });
    }
    if (action === 'syncAll') {
      inicializarBaseDeDatos();
      const data = {};
      Object.keys(SCHEMAS).forEach(function (sheetName) {
        data[sheetName] = readTable(sheetName);
      });
      return jsonResponse({ ok: true, data: data });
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
    const body = JSON.parse(e.postData.contents);
    const action = body.action;

    if (action === 'upsert') {
      inicializarBaseDeDatos();
      const table = body.table;
      const record = body.record;
      if (!SCHEMAS[table]) {
        return jsonResponse({ ok: false, error: 'Tabla inválida: ' + table });
      }
      if (record.foto_cascos_url && String(record.foto_cascos_url).indexOf('data:image') === 0) {
        record.foto_cascos_url = saveBase64ToDrive(record.foto_cascos_url, 'casco_' + record.placa + '_' + record.id + '.jpg');
      }
      if (record.foto_recibo_url && String(record.foto_recibo_url).indexOf('data:image') === 0) {
        record.foto_recibo_url = saveBase64ToDrive(record.foto_recibo_url, 'gasto_' + record.id + '.jpg');
      }
      upsertRow(table, record);
      return jsonResponse({ ok: true, table: table, record: record });
    }

    if (action === 'bulkSync') {
      const info = inicializarBaseDeDatos();
      const payload = body.data || {};
      Object.keys(SCHEMAS).forEach(function (table) {
        if (Array.isArray(payload[table])) {
          replaceTable(table, payload[table]);
        }
      });
      return jsonResponse({ ok: true, spreadsheetUrl: info.spreadsheetUrl });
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

function readTable(sheetName) {
  const ss = getSpreadsheet();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const headers = SCHEMAS[sheetName];
  const values = sheet.getRange(2, 1, sheet.getLastRow() - 1, headers.length).getValues();
  return values.map(function (row) {
    const obj = {};
    headers.forEach(function (h, i) {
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
  const sheet = ss.getSheetByName(sheetName);
  const headers = SCHEMAS[sheetName];
  const pkField = headers[0];
  const pkValue = record[pkField];
  const rowData = headers.map(function (h) {
    return cellValue(record[h]);
  });

  const lastRow = sheet.getLastRow();
  if (lastRow >= 2 && pkValue !== undefined && pkValue !== null && pkValue !== '') {
    const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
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
  const sheet = ss.getSheetByName(sheetName);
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
  const mime = parts[0].match(/:(.*?);/)[1];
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

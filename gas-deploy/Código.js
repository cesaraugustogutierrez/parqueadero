/**
 * PARKITY - Google Apps Script (Web App + REST API + Base de Datos Google Sheets)
 * Script ID: 1GJjE_d8HEdC614dHzpgW8wmAUTseoSl-9PYO-bqFm5uv9PC43-Xa3UYD
 */

const DB_NAME = 'MotoPark_Pro_BaseDeDatos';
const DRIVE_FOLDER_NAME = 'MotoPark_Evidencias';

const SCHEMAS = {
  sedes: ['id', 'nombre', 'direccion', 'telefono', 'activa'],
  pisos: ['id', 'sede_id', 'tipo', 'codigo', 'numero', 'nombre', 'capacidad'],
  usuarios: [
    'id', 'nombre', 'rol', 'pin', 'usuario_admin', 'password_admin', 'activo', 'creado_en',
    'cedula', 'telefono', 'direccion', 'tipo_sangre',
    'contacto_emergencia_nombre', 'contacto_emergencia_parentesco', 'contacto_emergencia_telefono',
    'eps', 'fecha_ingreso', 'cargo', 'observaciones', 'restricciones_json'
  ],
  turnos: [
    'id', 'usuario_id', 'sede_id', 'tipo_turno', 'dia_semana',
    'fecha_inicio', 'fecha_cierre', 'estado',
    'total_ingresos_motos', 'total_salidas_motos',
    'total_efectivo', 'total_transferencia', 'total_gastos',
    'efectivo_neto_entregar', 'observaciones_cierre'
  ],
  tickets: [
    'id', 'consecutivo', 'sede_id', 'piso_id', 'tipo_vehiculo', 'placa',
    'fecha_entrada', 'fecha_salida',
    'turno_entrada_id', 'usuario_entrada_id',
    'turno_salida_id', 'usuario_salida_id',
    'cantidad_cascos', 'foto_cascos_url', 'cascos_entregados',
    'es_mensualidad', 'dias_cobrados', 'valor_cobrado',
    'metodo_pago', 'estado'
  ],
  mensualidades: [
    'id', 'placa', 'tipo_vehiculo', 'nombre_cliente', 'telefono_cliente',
    'sede_id', 'fecha_inicio', 'fecha_vencimiento',
    'valor_pagado', 'metodo_pago'
  ],
  pagos_mensualidad: [
    'id', 'mensualidad_id', 'placa', 'valor',
    'metodo_pago', 'turno_id', 'sede_id', 'usuario_id', 'fecha'
  ],
  gastos: [
    'id', 'turno_id', 'sede_id', 'usuario_id',
    'concepto', 'valor', 'observacion', 'foto_recibo_url', 'fecha'
  ],
  horarios_config: [
    'sede_id', 'modo', 'hora_apertura', 'hora_cierre', 'config_json', 'actualizado_en'
  ],
  programacion_mensual: [
    'id', 'sede_id', 'anio', 'mes', 'modo',
    'puestos_cubiertos', 'total_puestos', 'programacion_json', 'creado_en'
  ],
  tarifas_vehiculos: [
    'id', 'nombre', 'codigo_corto', 'activo', 'modo_cobro',
    'valor_minuto', 'valor_fraccion', 'minutos_fraccion',
    'valor_hora', 'valor_dia', 'valor_mensualidad', 'config_json'
  ]
};

function getSpreadsheet() {
  const props = PropertiesService.getScriptProperties();
  const savedId = props.getProperty('SPREADSHEET_ID');
  if (savedId) {
    try {
      return SpreadsheetApp.openById(savedId);
    } catch (e) {
      // Si fue eliminada, se crea de nuevo abajo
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

function doGet(e) {
  const action = e && e.parameter && e.parameter.action;

  // Si no hay parámetro action, servir la aplicación web PARKITY directamente
  if (!action) {
    return HtmlService.createHtmlOutputFromFile('Index')
      .setTitle('PARKITY | Parqueadero de Motos Multisede')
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

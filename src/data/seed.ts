import {
  GAS_WEB_APP_URL_DEFAULT,
  SPREADSHEET_ID_DEFAULT,
  type BackupConfig,
  type ParkingDatabase,
} from '../types/parking';

/**
 * Crea la estructura vacía de producción para PARKITY.
 * No contiene usuarios, contraseñas ni datos ficticios: toda la autenticación
 * y los datos reales provienen del backend privado en Google Apps Script / Sheets.
 */
export function createSeedDatabase(): ParkingDatabase {
  const backup_config: BackupConfig = {
    activo: true,
    hora_madrugada: 2,
    retencion_dias: 30,
    ultimo_backup_en: null,
    carpeta_drive_url: null,
    trigger_instalado: false,
  };

  return {
    parqueaderos: [],
    pagos_parqueaderos: [],
    backup_config,
    backups_log: [],
    sedes: [],
    pisos: [],
    usuarios: [],
    turnos: [],
    tickets: [],
    mensualidades: [],
    pagos_mensualidad: [],
    gastos: [],
    consecutivos: {},
    gasConfig: {
      webAppUrl: GAS_WEB_APP_URL_DEFAULT,
      spreadsheetId: SPREADSHEET_ID_DEFAULT,
      autoSync: true,
      lastSyncAt: null,
    },
    horarios_config: [],
    programaciones_mensuales: [],
    tarifas_vehiculos: [],
  };
}

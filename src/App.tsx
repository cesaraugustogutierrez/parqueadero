import { useMemo, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { LoginScreen } from './components/LoginScreen';
import { MasterDashboard } from './components/MasterDashboard';
import { OperatorDashboard } from './components/OperatorDashboard';
import { sortNiveles, useParkingStore } from './store/useParkingStore';
import {
  DEFAULT_PARQUEADERO_ID,
  type ShiftType,
  type Usuario,
} from './types/parking';
import { filterDatabaseByParqueadero, resolveParqueaderoId } from './utils/tenant';

interface ActiveSession {
  role: 'OPERADOR' | 'ADMIN' | 'SUPER_ADMIN';
  usuarioId: string;
  parqueaderoId?: string;
  sedeId?: string;
  turnoId?: string;
}

export function App() {
  const {
    db,
    syncStatus,
    openShift,
    registerEntry,
    registerExit,
    updateExitPaymentMethod,
    renewOrCreateMensualidad,
    registerExpense,
    closeShift,
    upsertEmployee,
    updateEmployeeRestrictions,
    updateScheduleConfig,
    saveMonthlySchedule,
    saveAllMonthlySchedules,
    upsertSede,
    addLevelToSede,
    updateLevel,
    deleteLevel,
    upsertVehicleTariff,
    createCustomVehicleTariff,
    createParqueadero,
    updateParqueadero,
    toggleParqueaderoEstado,
    registerParqueaderoPayment,
    updateMasterCredentials,
    updateBackupConfig,
    fetchGasBackupStatus,
    setupGasDailyBackup,
    disableGasDailyBackup,
    runGasBackupNow,
    exportLocalBackupJson,
    importLocalBackupJson,
    deleteMensualidad,
    updateGasConfig,
    bulkSyncToGas,
    resetSeedData,
  } = useParkingStore();

  const [session, setSession] = useState<ActiveSession | null>(null);
  const [impersonatedParqueaderoId, setImpersonatedParqueaderoId] = useState<string | null>(null);

  const currentUser = useMemo(
    () => db.usuarios.find((u) => u.id === session?.usuarioId) || null,
    [db.usuarios, session?.usuarioId]
  );

  const activeParqueaderoId = useMemo(() => {
    if (!session || !currentUser) return DEFAULT_PARQUEADERO_ID;
    if (session.role === 'SUPER_ADMIN') {
      return impersonatedParqueaderoId || DEFAULT_PARQUEADERO_ID;
    }
    return resolveParqueaderoId(session.parqueaderoId || currentUser.parqueadero_id);
  }, [session, currentUser, impersonatedParqueaderoId]);

  const scopedDb = useMemo(
    () => filterDatabaseByParqueadero(db, activeParqueaderoId),
    [db, activeParqueaderoId]
  );

  const activeParqueadero = useMemo(
    () => db.parqueaderos.find((p) => p.id === activeParqueaderoId) || db.parqueaderos[0],
    [db.parqueaderos, activeParqueaderoId]
  );

  const currentSede = useMemo(
    () => scopedDb.sedes.find((s) => s.id === session?.sedeId) || scopedDb.sedes[0],
    [scopedDb.sedes, session?.sedeId]
  );

  const currentTurno = useMemo(
    () => scopedDb.turnos.find((t) => t.id === session?.turnoId) || null,
    [scopedDb.turnos, session?.turnoId]
  );

  const handleOperatorLogin = (usuario: Usuario, sedeId: string, shiftType: ShiftType) => {
    const sedeObj = db.sedes.find((s) => s.id === sedeId);
    const pkId = resolveParqueaderoId(usuario.parqueadero_id || sedeObj?.parqueadero_id);
    const turno = openShift(usuario.id, sedeId, shiftType);
    setImpersonatedParqueaderoId(null);
    setSession({
      role: 'OPERADOR',
      usuarioId: usuario.id,
      parqueaderoId: pkId,
      sedeId,
      turnoId: turno.id,
    });
  };

  const handleAdminLogin = (usuario: Usuario) => {
    const pkId = resolveParqueaderoId(usuario.parqueadero_id);
    setImpersonatedParqueaderoId(null);
    setSession({
      role: 'ADMIN',
      usuarioId: usuario.id,
      parqueaderoId: pkId,
    });
  };

  const handleMasterLogin = (usuario: Usuario) => {
    setImpersonatedParqueaderoId(null);
    setSession({
      role: 'SUPER_ADMIN',
      usuarioId: usuario.id,
    });
  };

  const handleLogout = () => {
    setImpersonatedParqueaderoId(null);
    setSession(null);
  };

  if (!session || !currentUser) {
    return (
      <LoginScreen
        parqueaderos={db.parqueaderos}
        usuarios={db.usuarios}
        sedes={db.sedes}
        onOperatorLogin={handleOperatorLogin}
        onAdminLogin={handleAdminLogin}
        onMasterLogin={handleMasterLogin}
      />
    );
  }

  if (session.role === 'SUPER_ADMIN' && !impersonatedParqueaderoId) {
    return (
      <MasterDashboard
        master={currentUser}
        db={db}
        syncStatus={syncStatus}
        onCreateParqueadero={createParqueadero}
        onUpdateParqueadero={updateParqueadero}
        onToggleParqueaderoEstado={toggleParqueaderoEstado}
        onRegisterParqueaderoPayment={registerParqueaderoPayment}
        onEnterParqueadero={(pkId) => setImpersonatedParqueaderoId(pkId)}
        onUpdateMasterCredentials={updateMasterCredentials}
        onUpdateBackupConfig={updateBackupConfig}
        onFetchGasBackupStatus={fetchGasBackupStatus}
        onSetupGasDailyBackup={setupGasDailyBackup}
        onDisableGasDailyBackup={disableGasDailyBackup}
        onRunGasBackupNow={runGasBackupNow}
        onExportLocalBackupJson={exportLocalBackupJson}
        onImportLocalBackupJson={importLocalBackupJson}
        onBulkSyncToGas={bulkSyncToGas}
        onLogout={handleLogout}
      />
    );
  }

  if (
    session.role === 'ADMIN' ||
    (session.role === 'SUPER_ADMIN' && impersonatedParqueaderoId)
  ) {
    const tenantAdmin =
      session.role === 'ADMIN'
        ? currentUser
        : scopedDb.usuarios.find((u) => u.rol === 'ADMIN') || currentUser;

    return (
      <AdminDashboard
        admin={tenantAdmin}
        parqueaderoNombre={activeParqueadero?.nombre}
        isMasterSupportMode={session.role === 'SUPER_ADMIN'}
        onBackToMaster={() => setImpersonatedParqueaderoId(null)}
        db={scopedDb}
        syncStatus={syncStatus}
        onUpsertEmployee={(emp) => upsertEmployee(emp, activeParqueaderoId)}
        onUpdateEmployeeRestrictions={updateEmployeeRestrictions}
        onUpdateScheduleConfig={updateScheduleConfig}
        onSaveMonthlySchedule={saveMonthlySchedule}
        onSaveAllMonthlySchedules={saveAllMonthlySchedules}
        onUpsertSede={(input) => upsertSede(input, activeParqueaderoId)}
        onAddLevel={addLevelToSede}
        onUpdateLevel={updateLevel}
        onDeleteLevel={deleteLevel}
        onUpsertVehicleTariff={(tariff) => upsertVehicleTariff(tariff, activeParqueaderoId)}
        onCreateCustomVehicleTariff={(input) =>
          createCustomVehicleTariff(input, activeParqueaderoId)
        }
        onRenewMensualidad={(params) => renewOrCreateMensualidad(params, activeParqueaderoId)}
        onDeleteMensualidad={deleteMensualidad}
        onUpdateGasConfig={updateGasConfig}
        onBulkSyncToGas={bulkSyncToGas}
        onResetSeed={resetSeedData}
        onLogout={handleLogout}
      />
    );
  }

  if (!currentTurno || !currentSede) {
    return (
      <LoginScreen
        parqueaderos={db.parqueaderos}
        usuarios={db.usuarios}
        sedes={db.sedes}
        onOperatorLogin={handleOperatorLogin}
        onAdminLogin={handleAdminLogin}
        onMasterLogin={handleMasterLogin}
      />
    );
  }

  const sedePisos = sortNiveles(scopedDb.pisos.filter((p) => p.sede_id === currentSede.id));

  return (
    <OperatorDashboard
      operador={currentUser}
      sede={currentSede}
      pisos={sedePisos}
      turno={currentTurno}
      tarifasVehiculos={scopedDb.tarifas_vehiculos}
      tickets={scopedDb.tickets}
      mensualidades={scopedDb.mensualidades}
      gastos={scopedDb.gastos}
      onRegisterEntry={registerEntry}
      onRegisterExit={registerExit}
      onUpdateExitPaymentMethod={updateExitPaymentMethod}
      onRenewMensualidad={(params) => renewOrCreateMensualidad(params, activeParqueaderoId)}
      onRegisterExpense={registerExpense}
      onCloseShift={closeShift}
      onLogout={handleLogout}
    />
  );
}

export default App;

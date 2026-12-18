import { useMemo, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { LoginScreen } from './components/LoginScreen';
import { OperatorDashboard } from './components/OperatorDashboard';
import { sortNiveles, useParkingStore } from './store/useParkingStore';
import type { ShiftType, Usuario } from './types/parking';

interface ActiveSession {
  role: 'OPERADOR' | 'ADMIN';
  usuarioId: string;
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
    deleteMensualidad,
    updateGasConfig,
    bulkSyncToGas,
    resetSeedData,
  } = useParkingStore();

  const [session, setSession] = useState<ActiveSession | null>(null);

  const currentUser = useMemo(
    () => db.usuarios.find((u) => u.id === session?.usuarioId) || null,
    [db.usuarios, session?.usuarioId]
  );

  const currentSede = useMemo(
    () => db.sedes.find((s) => s.id === session?.sedeId) || db.sedes[0],
    [db.sedes, session?.sedeId]
  );

  const currentTurno = useMemo(
    () => db.turnos.find((t) => t.id === session?.turnoId) || null,
    [db.turnos, session?.turnoId]
  );

  const handleOperatorLogin = (usuario: Usuario, sedeId: string, shiftType: ShiftType) => {
    const turno = openShift(usuario.id, sedeId, shiftType);
    setSession({
      role: 'OPERADOR',
      usuarioId: usuario.id,
      sedeId,
      turnoId: turno.id,
    });
  };

  const handleAdminLogin = (usuario: Usuario) => {
    setSession({
      role: 'ADMIN',
      usuarioId: usuario.id,
    });
  };

  const handleLogout = () => {
    setSession(null);
  };

  if (!session || !currentUser) {
    return (
      <LoginScreen
        usuarios={db.usuarios}
        sedes={db.sedes}
        onOperatorLogin={handleOperatorLogin}
        onAdminLogin={handleAdminLogin}
      />
    );
  }

  if (session.role === 'ADMIN') {
    return (
      <AdminDashboard
        admin={currentUser}
        db={db}
        syncStatus={syncStatus}
        onUpsertEmployee={upsertEmployee}
        onUpdateEmployeeRestrictions={updateEmployeeRestrictions}
        onUpdateScheduleConfig={updateScheduleConfig}
        onSaveMonthlySchedule={saveMonthlySchedule}
        onSaveAllMonthlySchedules={saveAllMonthlySchedules}
        onUpsertSede={upsertSede}
        onAddLevel={addLevelToSede}
        onUpdateLevel={updateLevel}
        onDeleteLevel={deleteLevel}
        onUpsertVehicleTariff={upsertVehicleTariff}
        onCreateCustomVehicleTariff={createCustomVehicleTariff}
        onRenewMensualidad={renewOrCreateMensualidad}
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
        usuarios={db.usuarios}
        sedes={db.sedes}
        onOperatorLogin={handleOperatorLogin}
        onAdminLogin={handleAdminLogin}
      />
    );
  }

  const sedePisos = sortNiveles(db.pisos.filter((p) => p.sede_id === currentSede.id));

  return (
    <OperatorDashboard
      operador={currentUser}
      sede={currentSede}
      pisos={sedePisos}
      turno={currentTurno}
      tarifasVehiculos={db.tarifas_vehiculos}
      tickets={db.tickets}
      mensualidades={db.mensualidades}
      gastos={db.gastos}
      onRegisterEntry={registerEntry}
      onRegisterExit={registerExit}
      onUpdateExitPaymentMethod={updateExitPaymentMethod}
      onRenewMensualidad={renewOrCreateMensualidad}
      onRegisterExpense={registerExpense}
      onCloseShift={closeShift}
      onLogout={handleLogout}
    />
  );
}

export default App;

import { useEffect, useMemo, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { LandingPage } from './components/LandingPage';
import { LoginScreen, type LoginResult } from './components/LoginScreen';
import { MasterDashboard } from './components/MasterDashboard';
import { OperatorDashboard } from './components/OperatorDashboard';
import { sortNiveles, useParkingStore } from './store/useParkingStore';
import {
  DEFAULT_PARQUEADERO_ID,
  type Sede,
  type ShiftType,
  type Usuario,
} from './types/parking';
import { filterDatabaseByParqueadero, resolveParqueaderoId } from './utils/tenant';

const SESSION_STORAGE_KEY = 'parkity_session_v2';

interface ActiveSession {
  role: 'OPERADOR' | 'ADMIN' | 'SUPER_ADMIN';
  usuarioId: string;
  parqueaderoId?: string;
  sedeId?: string;
  turnoId?: string;
}

interface PendingOperatorState {
  user: Usuario;
  sedes: Sede[];
  parqueaderoNombre?: string;
}

function loadSavedSession(): ActiveSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveSession;
    if (parsed && parsed.role && parsed.usuarioId) return parsed;
  } catch {
    // ignore
  }
  return null;
}

export function App() {
  const {
    db,
    authToken,
    syncStatus,
    checkAuthStatus,
    setupMaster,
    loginWithGas,
    syncFromGas,
    logoutAuth,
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
  } = useParkingStore();

  const [session, setSession] = useState<ActiveSession | null>(() => {
    const saved = loadSavedSession();
    return saved && localStorage.getItem('parkity_auth_token_v2') ? saved : null;
  });
  const [showLoginView, setShowLoginView] = useState<boolean>(false);
  const [pendingOperator, setPendingOperator] = useState<PendingOperatorState | null>(null);
  const [impersonatedParqueaderoId, setImpersonatedParqueaderoId] = useState<string | null>(null);

  useEffect(() => {
    try {
      if (session) {
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
      } else {
        localStorage.removeItem(SESSION_STORAGE_KEY);
      }
    } catch {
      // ignore
    }
  }, [session]);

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

  const handleUnifiedLogin = async (username: string, password: string): Promise<LoginResult> => {
    const res = await loginWithGas(username, password);
    if (!res.ok || !res.user) return res;

    setImpersonatedParqueaderoId(null);
    if (res.user.rol === 'SUPER_ADMIN') {
      setPendingOperator(null);
      setSession({
        role: 'SUPER_ADMIN',
        usuarioId: res.user.id,
      });
    } else if (res.user.rol === 'ADMIN') {
      setPendingOperator(null);
      setSession({
        role: 'ADMIN',
        usuarioId: res.user.id,
        parqueaderoId: resolveParqueaderoId(res.user.parqueadero_id),
      });
    } else {
      setPendingOperator({
        user: res.user,
        sedes: res.sedes || [],
        parqueaderoNombre: res.parqueaderoNombre,
      });
    }
    return res;
  };

  const handleSetupMaster = async (
    username: string,
    password: string,
    nombre: string
  ): Promise<LoginResult> => {
    const res = await setupMaster(username, password, nombre);
    if (!res.ok || !res.user) return res;
    setImpersonatedParqueaderoId(null);
    setPendingOperator(null);
    setSession({
      role: 'SUPER_ADMIN',
      usuarioId: res.user.id,
    });
    return res;
  };

  const handleOperatorStartShift = (usuario: Usuario, sedeId: string, shiftType: ShiftType) => {
    const sedeObj = db.sedes.find((s) => s.id === sedeId);
    const pkId = resolveParqueaderoId(usuario.parqueadero_id || sedeObj?.parqueadero_id);
    const turno = openShift(usuario.id, sedeId, shiftType);
    setPendingOperator(null);
    setImpersonatedParqueaderoId(null);
    setSession({
      role: 'OPERADOR',
      usuarioId: usuario.id,
      parqueaderoId: pkId,
      sedeId,
      turnoId: turno.id,
    });
  };

  const handleLogout = () => {
    setImpersonatedParqueaderoId(null);
    setPendingOperator(null);
    setSession(null);
    setShowLoginView(false);
    logoutAuth();
  };

  // Paso de apertura de turno para operador ya autenticado
  if (pendingOperator) {
    return (
      <LoginScreen
        onLogin={handleUnifiedLogin}
        onCheckAuthStatus={checkAuthStatus}
        onSetupMaster={handleSetupMaster}
        onOperatorStartShift={handleOperatorStartShift}
        onCancelOperatorShift={handleLogout}
        onBackToLanding={() => {
          handleLogout();
        }}
        pendingOperator={pendingOperator}
      />
    );
  }

  // Sin sesión activa -> Landing Page o Pantalla de Login
  if (!session || !currentUser || !authToken) {
    if (!showLoginView) {
      return <LandingPage onGoToLogin={() => setShowLoginView(true)} />;
    }
    return (
      <LoginScreen
        onLogin={handleUnifiedLogin}
        onCheckAuthStatus={checkAuthStatus}
        onSetupMaster={handleSetupMaster}
        onOperatorStartShift={handleOperatorStartShift}
        onCancelOperatorShift={handleLogout}
        onBackToLanding={() => setShowLoginView(false)}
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
        onSyncFromGas={syncFromGas}
        onLogout={handleLogout}
      />
    );
  }

  if (!currentTurno || !currentSede) {
    return (
      <LoginScreen
        onLogin={handleUnifiedLogin}
        onCheckAuthStatus={checkAuthStatus}
        onSetupMaster={handleSetupMaster}
        onOperatorStartShift={handleOperatorStartShift}
        onCancelOperatorShift={handleLogout}
        onBackToLanding={handleLogout}
        pendingOperator={{
          user: currentUser,
          sedes: scopedDb.sedes,
          parqueaderoNombre: activeParqueadero?.nombre,
        }}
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

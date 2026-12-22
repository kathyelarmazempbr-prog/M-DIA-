import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { collection, doc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { User, Trip, PerformanceThresholds, RouteOption } from '../types';
import { INITIAL_USERS, DEFAULT_THRESHOLDS, POPULAR_ROUTES } from '../data/mockData';
import {
  salvarLancamento,
  ouvirLancamentosEmTempoReal,
  excluirLancamento,
  atualizarLancamento,
  autenticarNoFirebase,
  criarUsuarioAuthSemDeslogarAdmin,
  deslogarDoFirebase,
  apagarTodosLancamentos,
  buscarUsuariosFirestore,
  buscarUsuarioPorIdFirestore,
  ouvirUsuariosEmTempoReal,
  salvarUsuarioFirestore,
  excluirUsuarioFirestore,
  inicializarUsuariosSeVazioFirestore,
  registrarEventoLoginFirestore,
  criarSessaoFirestore,
  buscarSessaoFirestore,
  encerrarSessaoFirestore,
  carregarOuInicializarConfigSistemaFirestore,
  ouvirConfigSistemaEmTempoReal,
} from '../lib/firebaseService';

const SESSION_ID_STORAGE_KEY = 'mediaplus_session_id';
const SESSION_UID_STORAGE_KEY = 'mediaplus_session_uid';

interface AppContextType {
  currentUser: User | null;
  isRestoringSession: boolean;
  users: User[];
  trips: Trip[];
  thresholds: PerformanceThresholds;
  routes: RouteOption[];
  login: (emailOrCode: string, pass: string) => Promise<boolean>;
  logout: () => Promise<void>;
  addTrip: (newTrip: Omit<Trip, 'id' | 'createdAt' | 'status'>) => Promise<Trip>;
  updateTrip: (updatedTrip: Trip) => Promise<void>;
  deleteTrip: (tripId: string) => Promise<void>;
  addUser: (newUser: Omit<User, 'id'>) => Promise<User>;
  updateUser: (updatedUser: User) => Promise<User>;
  deleteUser: (userId: string) => Promise<void>;
  clearAllTrips: () => Promise<void>;
  getPerformanceLevel: (kml: number) => 'excellent' | 'regular' | 'low';
  getPerformanceColor: (kml: number) => {
    bg: string;
    text: string;
    border: string;
    badge: string;
    label: string;
  };
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [users, setUsers] = useState<User[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(SESSION_ID_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [isRestoringSession, setIsRestoringSession] = useState<boolean>(true);
  const [thresholds, setThresholds] = useState<PerformanceThresholds>(DEFAULT_THRESHOLDS);
  const [routes, setRoutes] = useState<RouteOption[]>(POPULAR_ROUTES);

  // Limpa caches legados locais para garantir exclusividade absoluta ao Firestore (media-plus-3ce69)
  useEffect(() => {
    try {
      localStorage.removeItem('mediaplus_trips');
      localStorage.removeItem('app_users');
      localStorage.removeItem('mediaplus_session_user');
    } catch {
      // ignora em contextos restritos
    }
  }, []);

  // Restaura sessão ativa exclusivamente do Firestore (media-plus-3ce69) e carrega configurações
  useEffect(() => {
    let active = true;

    const bootstrapFromFirestore = async () => {
      try {
        await inicializarUsuariosSeVazioFirestore(INITIAL_USERS);

        const sysCfg = await carregarOuInicializarConfigSistemaFirestore({
          excellentMin: DEFAULT_THRESHOLDS.excellentMin,
          regularMin: DEFAULT_THRESHOLDS.regularMin,
          rotas: POPULAR_ROUTES,
        }).catch(() => null);

        if (active && sysCfg) {
          setThresholds({
            excellentMin: sysCfg.excellentMin,
            regularMin: sysCfg.regularMin,
          });
          setRoutes(sysCfg.rotas);
        }

        const storedSessionId = localStorage.getItem(SESSION_ID_STORAGE_KEY);
        const storedSessionUid = localStorage.getItem(SESSION_UID_STORAGE_KEY);

        if (storedSessionId) {
          let resolvedUserId = storedSessionUid || '';
          const cloudSession = await buscarSessaoFirestore(storedSessionId).catch(() => null);
          if (cloudSession && cloudSession.ativa && cloudSession.usuario_id) {
            resolvedUserId = cloudSession.usuario_id;
          }

          if (resolvedUserId) {
            const cloudUser = await buscarUsuarioPorIdFirestore(resolvedUserId).catch(() => null);
            const sessionMatches =
              cloudUser &&
              cloudUser.active !== false &&
              (!cloudUser.sessaoAtivaId || cloudUser.sessaoAtivaId === storedSessionId || Boolean(cloudSession?.ativa));

            if (active && cloudUser && sessionMatches) {
              setSessionId(storedSessionId);
              setCurrentUser(cloudUser);
            } else {
              localStorage.removeItem(SESSION_ID_STORAGE_KEY);
              localStorage.removeItem(SESSION_UID_STORAGE_KEY);
              if (active) {
                setSessionId(null);
                setCurrentUser(null);
              }
            }
          } else {
            localStorage.removeItem(SESSION_ID_STORAGE_KEY);
            localStorage.removeItem(SESSION_UID_STORAGE_KEY);
            if (active) {
              setSessionId(null);
              setCurrentUser(null);
            }
          }
        }
      } catch (err) {
        console.error('Erro ao restaurar dados iniciais do Firestore (media-plus-3ce69):', err);
      } finally {
        if (active) {
          setIsRestoringSession(false);
        }
      }
    };

    bootstrapFromFirestore();

    const unsubConfig = ouvirConfigSistemaEmTempoReal((cfg) => {
      if (cfg.excellentMin !== undefined && cfg.regularMin !== undefined) {
        setThresholds({ excellentMin: cfg.excellentMin, regularMin: cfg.regularMin });
      }
      if (cfg.rotas && cfg.rotas.length > 0) {
        setRoutes(cfg.rotas);
      }
    });

    return () => {
      active = false;
      unsubConfig();
    };
  }, []);

  // Ouve usuários em tempo real do Firestore enquanto houver sessão ativa
  useEffect(() => {
    if (!currentUser) {
      setUsers([]);
      return;
    }

    const unsubUsers = ouvirUsuariosEmTempoReal((cloudUsers) => {
      setUsers(cloudUsers);
      setCurrentUser((prev) => {
        if (!prev) return null;
        const updatedSelf = cloudUsers.find((u) => u.id === prev.id);
        if (!updatedSelf) return prev;
        if (updatedSelf.active === false) {
          localStorage.removeItem(SESSION_ID_STORAGE_KEY);
          setSessionId(null);
          return null;
        }
        return updatedSelf;
      });
    });

    return () => {
      if (typeof unsubUsers === 'function') unsubUsers();
    };
  }, [currentUser?.id]);

  // Ouve lançamentos em tempo real exclusivamente do Firestore (media-plus-3ce69)
  useEffect(() => {
    if (!currentUser) {
      setTrips([]);
      return;
    }

    const filtroSeguro =
      currentUser.role === 'driver'
        ? { cod_motorista: currentUser.code, id_motorista: currentUser.id }
        : undefined;

    const unsubscribe = ouvirLancamentosEmTempoReal((firebaseTrips) => {
      setTrips(firebaseTrips);
    }, filtroSeguro);

    return () => {
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
    };
  }, [currentUser?.id, currentUser?.role, currentUser?.code]);

  const login = async (emailOrCode: string, pass: string): Promise<boolean> => {
    const term = emailOrCode ? emailOrCode.trim().toLowerCase() : '';
    const cleanPass = pass ? pass.trim() : '';

    if (!term || !cleanPass) {
      return false;
    }

    // Consulta usuários diretamente no servidor Firestore (media-plus-3ce69)
    let cloudUsers: User[] = [];
    try {
      cloudUsers = await buscarUsuariosFirestore(true);
    } catch {
      cloudUsers = await buscarUsuariosFirestore(false);
    }

    setUsers(cloudUsers);

    const foundUser = cloudUsers.find((u) => {
      const uEmail = (u.email || '').trim().toLowerCase();
      const uCode = (u.code || '').trim().toLowerCase();
      const uName = (u.name || '').trim().toLowerCase();

      return uEmail === term || uCode === term || uName === term;
    });

    if (!foundUser) {
      await registrarEventoLoginFirestore({
        usuario_id: '',
        codigo: '',
        nome: '',
        email: '',
        perfil: '',
        identificador_informado: term,
        status: 'nao_encontrado',
        motivo: 'Usuário não localizado na coleção usuarios do Firestore',
      }).catch(console.error);
      return false;
    }

    const isUserActive = foundUser.active !== false && (foundUser as any).is_active !== false;
    if (!isUserActive) {
      await registrarEventoLoginFirestore({
        usuario_id: foundUser.id,
        codigo: foundUser.code,
        nome: foundUser.name,
        email: foundUser.email,
        perfil: foundUser.role,
        identificador_informado: term,
        status: 'inativo',
        motivo: 'Tentativa de acesso com usuário inativo',
      }).catch(console.error);
      throw new Error('Usuário inativo. Acesso negado.');
    }

    const savedPassword = (foundUser.password || '').trim();
    const passwordMatches = Boolean(savedPassword) && savedPassword === cleanPass;

    if (!passwordMatches) {
      await registrarEventoLoginFirestore({
        usuario_id: foundUser.id,
        codigo: foundUser.code,
        nome: foundUser.name,
        email: foundUser.email,
        perfil: foundUser.role,
        identificador_informado: term,
        status: 'senha_incorreta',
        motivo: 'Senha incorreta informada no login',
      }).catch(console.error);
      return false;
    }

    // Autentica também no Firebase Auth caso provedor Email/Senha esteja habilitado no projeto
    const authEmail =
      foundUser.email && foundUser.email.includes('@')
        ? foundUser.email
        : `${(foundUser.code || 'user').toLowerCase()}@mediaplus.com.br`;

    const fbAuthUser = await autenticarNoFirebase(authEmail, cleanPass);
    if (fbAuthUser && foundUser.authUid !== fbAuthUser.uid) {
      await salvarUsuarioFirestore({ ...foundUser, authUid: fbAuthUser.uid }).catch(console.error);
    }

    // Cria sessão oficial e registra auditoria de login no Firestore (media-plus-3ce69)
    const createdSession = await criarSessaoFirestore(foundUser);
    try {
      localStorage.setItem(SESSION_ID_STORAGE_KEY, createdSession.id);
      localStorage.setItem(SESSION_UID_STORAGE_KEY, foundUser.id);
    } catch {
      // ignora erro de storage
    }
    setSessionId(createdSession.id);

    await registrarEventoLoginFirestore({
      usuario_id: foundUser.id,
      codigo: foundUser.code,
      nome: foundUser.name,
      email: foundUser.email,
      perfil: foundUser.role,
      identificador_informado: term,
      status: 'sucesso',
      motivo: 'Login validado e alocado exclusivamente no banco media-plus-3ce69',
    }).catch(console.error);

    setCurrentUser(foundUser);
    return true;
  };

  const logout = async (): Promise<void> => {
    const userToLog = currentUser;
    const activeSessionId = sessionId;

    setCurrentUser(null);
    setSessionId(null);
    setTrips([]);

    try {
      localStorage.removeItem(SESSION_ID_STORAGE_KEY);
      localStorage.removeItem(SESSION_UID_STORAGE_KEY);
    } catch {
      // ignora
    }

    if (userToLog) {
      await registrarEventoLoginFirestore({
        usuario_id: userToLog.id,
        codigo: userToLog.code,
        nome: userToLog.name,
        email: userToLog.email,
        perfil: userToLog.role,
        identificador_informado: userToLog.email || userToLog.code,
        status: 'logout',
        motivo: 'Saída voluntária do sistema',
      }).catch(console.error);
    }

    if (activeSessionId || userToLog?.id) {
      await encerrarSessaoFirestore(activeSessionId || '', userToLog?.id).catch(console.error);
    }

    await deslogarDoFirebase();
  };

  const addTrip = async (tripData: Omit<Trip, 'id' | 'createdAt' | 'status'>): Promise<Trip> => {
    const tripId = doc(collection(db, 'lancamentos')).id;

    const savedId = await salvarLancamento({
      id: tripId,
      id_motorista: tripData.driverId,
      cod_motorista: tripData.driverCode,
      nome_motorista: tripData.driverName,
      data_registro: tripData.date,
      destino: tripData.destinationName,
      codigo_destino: tripData.destinationCode,
      origem: tripData.originName,
      codigo_origem: tripData.originCode,
      placa_cavalo: tripData.cavaloPlate,
      placa_carreta: tripData.siderPlate,
      media_consumo: tripData.kml,
      url_comprovante: tripData.proofUrl,
      horario_foto: tripData.proofCapturedAt || (tripData.proofUrl ? new Date().toISOString() : undefined),
      observacoes: tripData.notes,
    });

    const newTrip: Trip = {
      ...tripData,
      id: savedId,
      status: 'aprovado',
      createdAt: new Date().toISOString(),
    };

    return newTrip;
  };

  const updateTrip = async (updatedTrip: Trip): Promise<void> => {
    if (!updatedTrip || !updatedTrip.id) return;

    await atualizarLancamento(updatedTrip.id, {
      data_registro: updatedTrip.date,
      destino: updatedTrip.destinationName,
      codigo_destino: updatedTrip.destinationCode,
      origem: updatedTrip.originName,
      codigo_origem: updatedTrip.originCode,
      placa_cavalo: updatedTrip.cavaloPlate,
      placa_carreta: updatedTrip.siderPlate,
      media_consumo: updatedTrip.kml,
      url_comprovante: updatedTrip.proofUrl,
      horario_foto: updatedTrip.proofCapturedAt,
      observacoes: updatedTrip.notes,
      status: updatedTrip.status || 'aprovado',
    });
  };

  const deleteTrip = async (tripId: string): Promise<void> => {
    if (!tripId) return;
    await excluirLancamento(tripId);
  };

  const addUser = async (userData: Omit<User, 'id'>): Promise<User> => {
    const newUserId = 'usr-' + Date.now();
    const newUser: User = {
      ...userData,
      id: newUserId,
      code: (userData.code || '').trim(),
      email: (userData.email || '').trim().toLowerCase(),
      password: (userData.password || '').trim(),
      active: userData.active ?? true,
    };

    if (newUser.email && newUser.password && newUser.password.length >= 6) {
      const fbUser = await criarUsuarioAuthSemDeslogarAdmin(newUser.email, newUser.password);
      if (fbUser) {
        newUser.authUid = fbUser.uid;
      }
    }

    await salvarUsuarioFirestore(newUser);
    return newUser;
  };

  const updateUser = async (updatedUser: User): Promise<User> => {
    const cleanedUser: User = {
      ...updatedUser,
      code: (updatedUser.code || '').trim(),
      email: (updatedUser.email || '').trim().toLowerCase(),
      password: (updatedUser.password || '').trim(),
      active: updatedUser.active ?? true,
    };

    await salvarUsuarioFirestore(cleanedUser);
    if (currentUser?.id === cleanedUser.id) {
      setCurrentUser(cleanedUser);
    }
    return cleanedUser;
  };

  const deleteUser = async (userId: string): Promise<void> => {
    if (!userId) return;
    await excluirUsuarioFirestore(userId);
    if (currentUser?.id === userId) {
      await logout();
    }
  };

  const clearAllTrips = async (): Promise<void> => {
    await apagarTodosLancamentos();
    setTrips([]);
  };

  const getPerformanceLevel = useCallback(
    (kml: number): 'excellent' | 'regular' | 'low' => {
      if (kml >= thresholds.excellentMin) return 'excellent';
      if (kml >= thresholds.regularMin) return 'regular';
      return 'low';
    },
    [thresholds]
  );

  const getPerformanceColor = useCallback(
    (kml: number) => {
      const level = getPerformanceLevel(kml);
      if (level === 'excellent') {
        return {
          bg: 'bg-emerald-50 dark:bg-emerald-950/40',
          text: 'text-emerald-700 dark:text-emerald-300',
          border: 'border-emerald-200 dark:border-emerald-800',
          badge: 'bg-emerald-500 text-white',
          label: 'Ótima Média (Verde)',
        };
      }
      if (level === 'regular') {
        return {
          bg: 'bg-amber-50 dark:bg-amber-950/40',
          text: 'text-amber-700 dark:text-amber-300',
          border: 'border-amber-200 dark:border-amber-800',
          badge: 'bg-amber-500 text-white',
          label: 'Atenção (Amarelo)',
        };
      }
      return {
        bg: 'bg-rose-50 dark:bg-rose-950/40',
        text: 'text-rose-700 dark:text-rose-300',
        border: 'border-rose-200 dark:border-rose-800',
        badge: 'bg-rose-500 text-white',
        label: 'Abaixo do Alvo (Vermelho)',
      };
    },
    [getPerformanceLevel]
  );

  return (
    <AppContext.Provider
      value={{
        currentUser,
        isRestoringSession,
        users,
        trips,
        thresholds,
        routes,
        login,
        logout,
        addTrip,
        updateTrip,
        deleteTrip,
        addUser,
        updateUser,
        deleteUser,
        clearAllTrips,
        getPerformanceLevel,
        getPerformanceColor,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};

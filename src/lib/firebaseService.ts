import { initializeApp, getApps } from 'firebase/app';
import {
  collection,
  doc,
  setDoc,
  getDoc,
  deleteDoc,
  getDocs,
  getDocsFromServer,
  query,
  where,
  onSnapshot,
  serverTimestamp,
  limit,
} from 'firebase/firestore';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  getAuth,
  User as FirebaseUser,
} from 'firebase/auth';
import { ref, uploadBytes, getDownloadURL, uploadString } from 'firebase/storage';
import {
  db,
  storage,
  auth,
  firebaseConfig,
  OperationType,
  handleFirestoreError,
} from './firebase';
import {
  Trip,
  User,
  UserRole,
  LoginEvent,
  UserSession,
  RouteOption,
  PerformanceThresholds,
} from '../types';

// Coleções exclusivas no Firestore (media-plus-3ce69)
const COLLECTION_LANCAMENTOS = 'lancamentos';
const COLLECTION_USUARIOS = 'usuarios';
const COLLECTION_LOGINS = 'logins';
const COLLECTION_SESSOES = 'sessoes';
const COLLECTION_CONFIGURACOES = 'configuracoes';

export interface LancamentoFirebase {
  id?: string;
  id_motorista: string;
  cod_motorista: string;
  nome_motorista: string;
  data_registro: string; // YYYY-MM-DD
  origem?: string;
  codigo_origem?: string;
  destino: string;
  codigo_destino?: string;
  placa_cavalo: string;
  placa_carreta: string;
  media_consumo: number;
  url_comprovante?: string;
  horario_foto?: string;
  observacoes?: string;
  status: 'aprovado' | 'pendente' | 'corrigido';
  criado_em?: any;
  atualizado_em?: any;
}

export const MOCK_NOTES_LIST = [
  'Pista em boas condições. Velocidade constante mantida.',
  'Condução econômica mantida sem reduções bruscas.',
  'Trânsito moderado no trecho de chegada.',
  'Carga completa com média dentro da meta estabelecida.',
  'Trecho com serra e vento contrário forte.',
  'Puxada tranquila com boa velocidade média.',
  'Giro de motor mantido na faixa verde durante toda a viagem.',
  'Subida de serras exigiu maiores rotações.',
  'Ajustada calibragem de pneus na metade da rota.',
  'Média consistente e condução suave.',
];

export const mapperFirebaseParaTrip = (docId: string, data: any): Trip | null => {
  if (!docId || docId.startsWith('_') || data?._sistema) {
    return null;
  }

  return {
    id: docId,
    date: data.data_registro || new Date().toISOString().split('T')[0],
    driverId: data.id_motorista || '',
    driverCode: data.cod_motorista || '',
    driverName: data.nome_motorista || 'Motorista',
    originCode: data.codigo_origem || '426',
    originName: data.origem || 'FONTE DA MATA-JP',
    destinationCode: data.codigo_destino || '950',
    destinationName: data.destino || 'ITAPISSUMA-PE',
    cavaloPlate: data.placa_cavalo || '',
    siderPlate: data.placa_carreta || '',
    kml: Number(data.media_consumo) || 0,
    proofUrl: data.url_comprovante || '',
    proofCapturedAt:
      data.horario_foto || (data.criado_em?.toDate ? data.criado_em.toDate().toISOString() : undefined),
    notes: data.observacoes || '',
    status: data.status || 'aprovado',
    createdAt: data.criado_em?.toDate ? data.criado_em.toDate().toISOString() : new Date().toISOString(),
  };
};

export const withTimeout = <T>(promise: Promise<T>, timeoutMs = 4000, fallbackValue: T): Promise<T> => {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      resolve(fallbackValue);
    }, timeoutMs);

    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch(() => {
        clearTimeout(timer);
        resolve(fallbackValue);
      });
  });
};

/**
 * 1. SALVAR LANÇAMENTO (CREATE)
 */
export const salvarLancamento = async (dados: {
  id?: string;
  id_motorista: string;
  cod_motorista: string;
  nome_motorista: string;
  data_registro: string;
  destino: string;
  codigo_destino?: string;
  origem?: string;
  codigo_origem?: string;
  placa_cavalo: string;
  placa_carreta: string;
  media_consumo: number;
  url_comprovante?: string;
  horario_foto?: string;
  observacoes?: string;
}): Promise<string> => {
  const colRef = collection(db, COLLECTION_LANCAMENTOS);
  const docRef = dados.id ? doc(colRef, dados.id) : doc(colRef);
  const docId = docRef.id;

  // Se a foto ainda estiver em Data URL, tenta enviar para o Firebase Storage oficial (media-plus-3ce69)
  let finalProofUrl = dados.url_comprovante || '';
  if (finalProofUrl.startsWith('data:image/')) {
    try {
      const uploadedUrl = await withTimeout(
        uploadComprovante(finalProofUrl, `comprovante_${docId}_${Date.now()}.jpg`),
        8000,
        finalProofUrl
      );
      if (uploadedUrl) {
        finalProofUrl = uploadedUrl;
      }
    } catch {
      // Mantém data URL compactada caso o Storage não responda dentro do tempo
    }
  }

  const docData: Omit<LancamentoFirebase, 'id'> & { id: string } = {
    id: docId,
    id_motorista: dados.id_motorista,
    cod_motorista: dados.cod_motorista,
    nome_motorista: dados.nome_motorista,
    data_registro: dados.data_registro,
    origem: dados.origem || 'FONTE DA MATA-JP',
    codigo_origem: dados.codigo_origem || '426',
    destino: dados.destino,
    codigo_destino: dados.codigo_destino || '950',
    placa_cavalo: (dados.placa_cavalo || '').toUpperCase(),
    placa_carreta: (dados.placa_carreta || '').toUpperCase(),
    media_consumo: Number(dados.media_consumo),
    url_comprovante: finalProofUrl,
    horario_foto: dados.horario_foto || (finalProofUrl ? new Date().toISOString() : ''),
    observacoes: dados.observacoes || '',
    status: 'aprovado',
    criado_em: serverTimestamp(),
    atualizado_em: serverTimestamp(),
  };

  try {
    await setDoc(docRef, docData, { merge: true });
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${COLLECTION_LANCAMENTOS}/${docId}`);
  }
};

/**
 * 2. BUSCAR LANÇAMENTOS (READ)
 */
export const buscarLancamentos = async (filtros?: {
  id_motorista?: string;
  cod_motorista?: string;
  texto_destino?: string;
  data_inicio?: string;
  data_fim?: string;
}): Promise<Trip[]> => {
  try {
    const q = query(collection(db, COLLECTION_LANCAMENTOS), limit(1000));
    const snapshot = await getDocs(q);

    let lista: Trip[] = snapshot.docs
      .map((docSnap) => mapperFirebaseParaTrip(docSnap.id, docSnap.data()))
      .filter((t): t is Trip => t !== null);

    if (filtros) {
      const fCode = (filtros.cod_motorista || '').trim().toUpperCase();
      const fId = (filtros.id_motorista || '').trim();
      if (fCode || fId) {
        lista = lista.filter((t) => {
          const tCode = (t.driverCode || '').trim().toUpperCase();
          const tId = (t.driverId || '').trim();
          return (fCode && tCode === fCode) || (fId && tId === fId);
        });
      }

      if (filtros.texto_destino && filtros.texto_destino.trim() !== '') {
        const term = filtros.texto_destino.toLowerCase();
        lista = lista.filter(
          (t) =>
            t.destinationName.toLowerCase().includes(term) ||
            t.originName.toLowerCase().includes(term) ||
            t.cavaloPlate.toLowerCase().includes(term) ||
            t.siderPlate.toLowerCase().includes(term)
        );
      }

      if (filtros.data_inicio) {
        lista = lista.filter((t) => t.date >= filtros.data_inicio!);
      }

      if (filtros.data_fim) {
        lista = lista.filter((t) => t.date <= filtros.data_fim!);
      }
    }

    lista.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    return lista;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COLLECTION_LANCAMENTOS);
  }
};

/**
 * 2b. OUVIR LANÇAMENTOS EM TEMPO REAL
 */
export const ouvirLancamentosEmTempoReal = (
  callback: (trips: Trip[]) => void,
  filtros?: { id_motorista?: string; cod_motorista?: string },
  onError?: (err: unknown) => void
): (() => void) => {
  const colQuery = query(collection(db, COLLECTION_LANCAMENTOS), limit(1000));

  const unsubscribe = onSnapshot(
    colQuery,
    (snapshot) => {
      let lista: Trip[] = snapshot.docs
        .map((docSnap) => mapperFirebaseParaTrip(docSnap.id, docSnap.data()))
        .filter((t): t is Trip => t !== null);

      if (filtros) {
        const fCode = (filtros.cod_motorista || '').trim().toUpperCase();
        const fId = (filtros.id_motorista || '').trim();
        if (fCode || fId) {
          lista = lista.filter((t) => {
            const tCode = (t.driverCode || '').trim().toUpperCase();
            const tId = (t.driverId || '').trim();
            return (
              (fCode && (tCode === fCode || tCode.includes(fCode) || fCode.includes(tCode))) ||
              (fId && tId === fId)
            );
          });
        }
      }

      lista.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      callback(lista);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, COLLECTION_LANCAMENTOS);
      } catch (e) {
        console.error('Listener lancamentos error:', e);
      }
    }
  );

  return unsubscribe;
};

/**
 * 3. MÉTRICAS DO DASHBOARD
 */
export const obterMetricasDashboard = async (filtros?: { id_motorista?: string; cod_motorista?: string }) => {
  const lancamentos = await buscarLancamentos(filtros);

  if (lancamentos.length === 0) {
    return {
      mediaGeral: 0,
      melhorMedia: 0,
      totalLancamentos: 0,
    };
  }

  const somaKml = lancamentos.reduce((acc, curr) => acc + (curr.kml || 0), 0);
  const mediaGeral = Number((somaKml / lancamentos.length).toFixed(2));
  const melhorMedia = Number(Math.max(...lancamentos.map((t) => t.kml || 0)).toFixed(2));

  return {
    mediaGeral,
    melhorMedia,
    totalLancamentos: lancamentos.length,
  };
};

/**
 * 4. UPLOAD DE COMPROVANTE (FIREBASE STORAGE - media-plus-3ce69.firebasestorage.app)
 */
export const uploadComprovante = async (
  arquivoOuBase64: File | string,
  nomeArquivo?: string
): Promise<string> => {
  if (!storage) {
    return typeof arquivoOuBase64 === 'string' ? arquivoOuBase64 : '';
  }
  try {
    const timestamp = Date.now();
    const filename = nomeArquivo || `comprovante_${timestamp}.jpg`;
    const storageRef = ref(storage, `comprovantes/${filename}`);

    if (typeof arquivoOuBase64 === 'string') {
      await uploadString(storageRef, arquivoOuBase64, 'data_url');
    } else {
      await uploadBytes(storageRef, arquivoOuBase64);
    }

    const downloadURL = await getDownloadURL(storageRef);
    return downloadURL;
  } catch (error) {
    console.warn('Falha ao enviar ao Firebase Storage, mantendo cópia compactada no Firestore:', error);
    return typeof arquivoOuBase64 === 'string' ? arquivoOuBase64 : '';
  }
};

/**
 * 5. AUTENTICAÇÃO FIREBASE AUTH (media-plus-3ce69)
 */
export const criarUsuarioAuthSemDeslogarAdmin = async (
  email: string,
  pass: string
): Promise<FirebaseUser | null> => {
  if (!email || !email.includes('@') || !pass || pass.length < 6) {
    return null;
  }
  try {
    const secondaryAppName = 'SecondaryAuthApp';
    let secondaryApp = getApps().find((a) => a.name === secondaryAppName);
    if (!secondaryApp) {
      secondaryApp = initializeApp(firebaseConfig, secondaryAppName);
    }
    const secondaryAuth = getAuth(secondaryApp);
    const userCredential = await createUserWithEmailAndPassword(secondaryAuth, email, pass);
    const newAuthUser = userCredential.user;
    await signOut(secondaryAuth);
    return newAuthUser;
  } catch {
    return null;
  }
};

export const autenticarNoFirebase = async (email: string, pass: string): Promise<FirebaseUser | null> => {
  if (!auth || !email || !email.includes('@') || !pass) {
    return null;
  }
  try {
    const authPromise = signInWithEmailAndPassword(auth, email, pass)
      .then((res) => res.user)
      .catch(() => null);

    return await withTimeout(authPromise, 3000, null);
  } catch {
    return null;
  }
};

export const deslogarDoFirebase = async (): Promise<void> => {
  if (!auth) return;
  try {
    await signOut(auth);
  } catch (error) {
    console.error('Erro ao deslogar do Firebase Auth:', error);
  }
};

export const escutarSessaoFirebase = (callback: (user: FirebaseUser | null) => void): (() => void) => {
  if (!auth) return () => {};
  return onAuthStateChanged(auth, callback);
};

/**
 * 6. ATUALIZAR E EXCLUIR LANÇAMENTOS
 */
export const atualizarLancamento = async (
  docId: string,
  dadosAtuais: Partial<LancamentoFirebase>
): Promise<boolean> => {
  if (!docId) return false;
  try {
    const docRef = doc(db, COLLECTION_LANCAMENTOS, docId);
    await setDoc(
      docRef,
      {
        ...dadosAtuais,
        atualizado_em: serverTimestamp(),
      },
      { merge: true }
    );

    const q = query(collection(db, COLLECTION_LANCAMENTOS), where('id', '==', docId), limit(10));
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      if (d.id !== docId) {
        await setDoc(d.ref, { ...dadosAtuais, atualizado_em: serverTimestamp() }, { merge: true });
      }
    }

    return true;
  } catch (e) {
    handleFirestoreError(e, OperationType.UPDATE, `${COLLECTION_LANCAMENTOS}/${docId}`);
  }
};

export const excluirLancamento = async (docId: string): Promise<boolean> => {
  if (!docId) return false;
  try {
    const docRef = doc(db, COLLECTION_LANCAMENTOS, docId);
    await deleteDoc(docRef);

    const q = query(collection(db, COLLECTION_LANCAMENTOS), where('id', '==', docId), limit(10));
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      if (d.id !== docId) {
        await deleteDoc(d.ref);
      }
    }

    return true;
  } catch (e) {
    handleFirestoreError(e, OperationType.DELETE, `${COLLECTION_LANCAMENTOS}/${docId}`);
  }
};

export const apagarTodosLancamentos = async (): Promise<void> => {
  try {
    const colRef = collection(db, COLLECTION_LANCAMENTOS);
    const snapshot = await getDocs(colRef);
    const deletePromises = snapshot.docs
      .filter((docSnap) => !docSnap.id.startsWith('_'))
      .map((docSnap) => deleteDoc(docSnap.ref));
    await Promise.all(deletePromises);

    const sentinelRef = doc(db, COLLECTION_LANCAMENTOS, '_config_sys_');
    await setDoc(sentinelRef, {
      _sistema: true,
      descricao: 'Documento sentinela de controle de integridade da nuvem',
      data_registro: '2099-12-31',
      media_consumo: 0,
      atualizado_em: serverTimestamp(),
    });
  } catch (e) {
    handleFirestoreError(e, OperationType.DELETE, COLLECTION_LANCAMENTOS);
  }
};

/**
 * 7. GERENCIAMENTO EXCLUSIVO DE USUÁRIOS NO FIRESTORE (media-plus-3ce69)
 */
export const mapperFirebaseParaUser = (docId: string, data: any): User => {
  let role: UserRole = data.role || 'driver';

  const nameUpper = String(data.name || '').toUpperCase();
  const codeUpper = String(data.code || '').toUpperCase();
  const emailLower = String(data.email || '').toLowerCase();

  if (nameUpper.includes('NIXON') || codeUpper.includes('NIXON') || emailLower.includes('nixon')) {
    role = 'supervisor';
  } else if (role === 'admin') {
    role = 'supervisor';
  }

  return {
    id: docId || data.id,
    code: data.code || '',
    name: data.name || '',
    email: data.email || '',
    password: data.password !== undefined && data.password !== null ? String(data.password) : '',
    role,
    phone: data.phone || '',
    active: data.active ?? (data.is_active ?? true),
    cavaloPadrao: data.cavaloPadrao || '',
    siderPadrao: data.siderPadrao || '',
    targetKml: data.targetKml !== undefined && data.targetKml !== null ? Number(data.targetKml) : undefined,
    avatarUrl: data.avatarUrl || '',
    authUid: data.authUid || '',
    sessaoAtivaId: data.sessao_ativa_id || '',
    ultimoLoginIso: data.ultimo_login_iso || '',
    ultimoDispositivo: data.ultimo_dispositivo || '',
  };
};

export const buscarUsuariosFirestore = async (fromServer = false): Promise<User[]> => {
  try {
    const q = query(collection(db, COLLECTION_USUARIOS), limit(500));
    const snapshot = fromServer ? await getDocsFromServer(q) : await getDocs(q);
    return snapshot.docs.map((d) => mapperFirebaseParaUser(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COLLECTION_USUARIOS);
  }
};

export const buscarUsuarioPorIdFirestore = async (userId: string): Promise<User | null> => {
  if (!userId) return null;
  try {
    const snap = await getDoc(doc(db, COLLECTION_USUARIOS, userId));
    if (!snap.exists()) return null;
    return mapperFirebaseParaUser(snap.id, snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `${COLLECTION_USUARIOS}/${userId}`);
  }
};

export const ouvirUsuariosEmTempoReal = (
  callback: (usuarios: User[]) => void,
  onError?: (err: unknown) => void
): (() => void) => {
  const q = query(collection(db, COLLECTION_USUARIOS), limit(500));
  return onSnapshot(
    q,
    (snapshot) => {
      const usuarios: User[] = snapshot.docs.map((d) => mapperFirebaseParaUser(d.id, d.data()));
      callback(usuarios);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, COLLECTION_USUARIOS);
      } catch (e) {
        console.error('Listener usuarios error:', e);
      }
    }
  );
};

export const salvarUsuarioFirestore = async (user: User): Promise<void> => {
  const userDocId = user.id || 'usr-' + Date.now();
  const docRef = doc(db, COLLECTION_USUARIOS, userDocId);
  const docData: Record<string, any> = {
    id: userDocId,
    code: (user.code || '').trim(),
    name: (user.name || '').trim(),
    email: (user.email || '').trim().toLowerCase(),
    password: (user.password || '').trim(),
    role: user.role,
    phone: (user.phone || '').trim(),
    active: user.active ?? true,
    cavaloPadrao: user.cavaloPadrao || '',
    siderPadrao: user.siderPadrao || '',
    targetKml: user.targetKml !== undefined && user.targetKml !== null ? Number(user.targetKml) : null,
    avatarUrl: user.avatarUrl || '',
    authUid: user.authUid || '',
    ...(user.sessaoAtivaId !== undefined ? { sessao_ativa_id: user.sessaoAtivaId } : {}),
    ...(user.ultimoLoginIso !== undefined ? { ultimo_login_iso: user.ultimoLoginIso } : {}),
    ...(user.ultimoDispositivo !== undefined ? { ultimo_dispositivo: user.ultimoDispositivo } : {}),
    atualizado_em: serverTimestamp(),
  };

  try {
    await setDoc(docRef, docData, { merge: true });
  } catch (e) {
    handleFirestoreError(e, OperationType.WRITE, `${COLLECTION_USUARIOS}/${userDocId}`);
  }
};

export const excluirUsuarioFirestore = async (userId: string): Promise<void> => {
  if (!userId) return;
  try {
    await deleteDoc(doc(db, COLLECTION_USUARIOS, userId));
  } catch (e) {
    handleFirestoreError(e, OperationType.DELETE, `${COLLECTION_USUARIOS}/${userId}`);
  }
};

/**
 * Inicializa usuários padrão SOMENTE se o banco estiver 100% vazio no servidor.
 * Nunca sobrescreve usuários existentes nem reinicia senhas já cadastradas no Firestore.
 */
export const inicializarUsuariosSeVazioFirestore = async (initialUsers: User[]): Promise<void> => {
  try {
    const q = query(collection(db, COLLECTION_USUARIOS), limit(1));
    const snapshot = await getDocsFromServer(q);
    if (snapshot.empty) {
      for (const u of initialUsers) {
        await salvarUsuarioFirestore(u);
      }
    }
  } catch (e) {
    console.warn('Não foi possível verificar inicialização de usuários no servidor:', e);
  }
};

/**
 * 8. REGISTRO DE LOGINS E SESSÕES EXCLUSIVAMENTE NO FIRESTORE (media-plus-3ce69)
 */
export const registrarEventoLoginFirestore = async (
  evento: Omit<LoginEvent, 'id' | 'data_hora_iso' | 'dispositivo'>
): Promise<void> => {
  const loginRef = doc(collection(db, COLLECTION_LOGINS));
  const payload = {
    id: loginRef.id,
    usuario_id: evento.usuario_id || '',
    codigo: evento.codigo || '',
    nome: evento.nome || '',
    email: evento.email || '',
    perfil: evento.perfil || '',
    identificador_informado: evento.identificador_informado || '',
    status: evento.status,
    motivo: evento.motivo || '',
    dispositivo: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 480) : 'web',
    data_hora_iso: new Date().toISOString(),
    data_hora: serverTimestamp(),
  };

  try {
    await setDoc(loginRef, payload);
  } catch (error) {
    console.warn('Registro auxiliar na coleção logins não autorizado pelas regras atuais:', error);
  }
};

export const criarSessaoFirestore = async (user: User): Promise<UserSession> => {
  const sessionRef = doc(collection(db, COLLECTION_SESSOES));
  const nowIso = new Date().toISOString();
  const dispositivo = typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 480) : 'web';
  const sessionData: UserSession = {
    id: sessionRef.id,
    usuario_id: user.id,
    codigo: user.code,
    nome: user.name,
    email: user.email || '',
    perfil: user.role,
    ativa: true,
    dispositivo,
    criado_em_iso: nowIso,
    ultimo_acesso_iso: nowIso,
  };

  // Persiste a sessão ativa e o registro de login diretamente no documento do usuário no Firestore (media-plus-3ce69)
  await setDoc(
    doc(db, COLLECTION_USUARIOS, user.id),
    {
      sessao_ativa_id: sessionData.id,
      ultimo_login_iso: nowIso,
      ultimo_dispositivo: dispositivo,
      atualizado_em: serverTimestamp(),
    },
    { merge: true }
  ).catch((error) => {
    handleFirestoreError(error, OperationType.UPDATE, `${COLLECTION_USUARIOS}/${user.id}`);
  });

  // Tenta também espelhar na coleção dedicada sessoes caso as regras tenham sido publicadas
  try {
    await setDoc(sessionRef, {
      ...sessionData,
      atualizado_em: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Espelhamento na coleção sessoes ignorado pelas regras atuais:', error);
  }

  return sessionData;
};

export const buscarSessaoFirestore = async (sessionId: string): Promise<UserSession | null> => {
  if (!sessionId) return null;
  try {
    const snap = await getDoc(doc(db, COLLECTION_SESSOES, sessionId));
    if (!snap.exists()) return null;
    const data = snap.data();
    if (!data?.ativa) return null;
    return {
      id: snap.id,
      usuario_id: data.usuario_id || '',
      codigo: data.codigo || '',
      nome: data.nome || '',
      email: data.email || '',
      perfil: data.perfil || 'driver',
      ativa: Boolean(data.ativa),
      dispositivo: data.dispositivo || '',
      criado_em_iso: data.criado_em_iso || '',
      ultimo_acesso_iso: data.ultimo_acesso_iso || '',
    };
  } catch {
    return null;
  }
};

export const encerrarSessaoFirestore = async (sessionId: string, userId?: string): Promise<void> => {
  if (userId) {
    try {
      await setDoc(
        doc(db, COLLECTION_USUARIOS, userId),
        { sessao_ativa_id: '', atualizado_em: serverTimestamp() },
        { merge: true }
      );
    } catch {
      // ignora
    }
  }
  if (!sessionId) return;
  try {
    await deleteDoc(doc(db, COLLECTION_SESSOES, sessionId));
  } catch {
    // ignora caso coleção sessoes não esteja publicada nas regras
  }
};

/**
 * 9. CONFIGURAÇÕES GLOBAIS & ROTAS NO FIRESTORE (media-plus-3ce69)
 */
export interface SistemaConfigFirestore {
  excellentMin: number;
  regularMin: number;
  rotas: RouteOption[];
}

export const carregarOuInicializarConfigSistemaFirestore = async (
  defaults: SistemaConfigFirestore
): Promise<SistemaConfigFirestore> => {
  const configRef = doc(db, COLLECTION_CONFIGURACOES, 'sistema');
  try {
    const snap = await getDoc(configRef);
    if (snap.exists()) {
      const data = snap.data();
      return {
        excellentMin: typeof data.excellentMin === 'number' ? data.excellentMin : defaults.excellentMin,
        regularMin: typeof data.regularMin === 'number' ? data.regularMin : defaults.regularMin,
        rotas: Array.isArray(data.rotas) && data.rotas.length > 0 ? data.rotas : defaults.rotas,
      };
    }

    await setDoc(configRef, {
      id: 'sistema',
      excellentMin: defaults.excellentMin,
      regularMin: defaults.regularMin,
      rotas: defaults.rotas,
      atualizado_em: serverTimestamp(),
    });
    return defaults;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `${COLLECTION_CONFIGURACOES}/sistema`);
  }
};

export const ouvirConfigSistemaEmTempoReal = (
  callback: (cfg: Partial<SistemaConfigFirestore>) => void
): (() => void) => {
  const configRef = doc(db, COLLECTION_CONFIGURACOES, 'sistema');
  return onSnapshot(
    configRef,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        callback({
          excellentMin: typeof data.excellentMin === 'number' ? data.excellentMin : undefined,
          regularMin: typeof data.regularMin === 'number' ? data.regularMin : undefined,
          rotas: Array.isArray(data.rotas) ? data.rotas : undefined,
        });
      }
    },
    (error) => {
      console.error('Erro ao ouvir configurações do sistema:', error);
    }
  );
};

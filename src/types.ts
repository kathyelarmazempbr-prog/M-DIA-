export type UserRole = 'driver' | 'supervisor' | 'developer' | 'admin';

export interface User {
  id: string;
  code: string; // e.g., MOT-101
  name: string;
  email: string;
  password?: string;
  role: UserRole;
  cavaloPadrao?: string;
  siderPadrao?: string;
  targetKml?: number; // Target average km/l
  phone?: string;
  active: boolean;
  avatarUrl?: string;
  authUid?: string;
  sessaoAtivaId?: string;
  ultimoLoginIso?: string;
  ultimoDispositivo?: string;
}

export interface Trip {
  id: string;
  date: string; // YYYY-MM-DD
  driverId: string;
  driverCode: string;
  driverName: string;
  originCode: string; // e.g., RNO
  originName: string; // e.g., Rondonópolis - MT
  destinationCode: string; // e.g., STS
  destinationName: string; // e.g., Santos - SP
  cavaloPlate: string; // Placa do Cavalo (Trator)
  siderPlate: string; // Placa do Sider (Carreta)
  kml: number; // Média realizada (km/l)
  liters?: number;
  distanceKm?: number;
  proofUrl?: string; // Image or receipt photo preview
  proofCapturedAt?: string; // Horário de captura da foto na câmera para evidência
  notes?: string;
  status: 'aprovado' | 'pendente' | 'corrigido';
  createdAt: string;
  updatedAt?: string;
}

export interface RouteOption {
  code: string;
  name: string;
  cityState: string;
}

export interface PerformanceThresholds {
  excellentMin: number; // >= 2.60 km/l
  regularMin: number;   // 2.40 - 2.59 km/l
}

export interface LoginEvent {
  id?: string;
  usuario_id: string;
  codigo: string;
  nome: string;
  email: string;
  perfil: string;
  identificador_informado: string;
  status: 'sucesso' | 'senha_incorreta' | 'inativo' | 'nao_encontrado' | 'logout';
  motivo?: string;
  dispositivo: string;
  data_hora_iso: string;
}

export interface UserSession {
  id: string;
  usuario_id: string;
  codigo: string;
  nome: string;
  email: string;
  perfil: string;
  ativa: boolean;
  dispositivo: string;
  criado_em_iso: string;
  ultimo_acesso_iso: string;
}

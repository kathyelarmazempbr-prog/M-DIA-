import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { User, UserRole } from '../../types';
import { UserPlus, Edit2, ShieldCheck, UserCheck, Trash2, Check, X, Code, AlertCircle, CheckCircle2, Lock, Eye, EyeOff } from 'lucide-react';

export const UserManagement: React.FC = () => {
  const { users, addUser, updateUser, deleteUser, currentUser } = useApp();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);

  // Notifications and Inline Feedback
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const showToastNotification = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(null);
    }, 4000);
  };

  // Check if current user is developer (exclusive permission for user management)
  const isDeveloper = currentUser?.role === 'developer';
  const canManageUsers = isDeveloper;

  if (!isDeveloper) {
    return (
      <div className="bg-white rounded-2xl p-8 border border-slate-100 shadow-xs text-center space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-100 text-rose-600">
          <Lock className="h-8 w-8" />
        </div>
        <h2 className="text-lg font-bold text-slate-900">Acesso Restrito - Somente Desenvolvedor</h2>
        <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
          O perfil de <strong>Supervisor</strong> não possui permissão para acessar a gestão de usuários, cadastrar, editar ou gerenciar permissões do sistema. Esta funcionalidade é de acesso exclusivo para o perfil <strong>Desenvolvedor</strong>.
        </p>
      </div>
    );
  }

  // Form states
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<UserRole>('driver');
  const [targetKml, setTargetKml] = useState('');
  const [phone, setPhone] = useState('');
  const [active, setActive] = useState(true);

  const openNewUserModal = () => {
    if (!canManageUsers) return;
    setEditingUser(null);
    setFormError(null);
    setName('');
    setCode('');
    setEmail('');
    setPassword('');
    setShowPassword(false);
    setRole('driver');
    setTargetKml('');
    setPhone('');
    setActive(true);
    setIsModalOpen(true);
  };

  const openEditUserModal = (usr: User) => {
    if (!canManageUsers) return;
    setEditingUser(usr);
    setFormError(null);
    setName(usr.name);
    setCode(usr.code);
    setEmail(usr.email || '');
    // Carrega exatamente a senha armazenada no Firestore sem sobrescrever com padrão
    setPassword(usr.password || '');
    setShowPassword(false);
    setRole(usr.role);
    setTargetKml(usr.targetKml !== undefined && usr.targetKml !== null ? String(usr.targetKml) : '');
    setPhone(usr.phone || '');
    setActive(usr.active ?? true);
    setIsModalOpen(true);
  };

  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!canManageUsers) {
      setFormError('Sua conta não possui permissão para cadastrar ou editar usuários.');
      return;
    }

    if (!name.trim()) {
      setFormError('Por favor, preencha o Nome Completo do usuário.');
      return;
    }
    if (!code.trim()) {
      setFormError('Por favor, preencha o Código do usuário (ex: MOT-107).');
      return;
    }
    // Para novo usuário, senha é obrigatória. Na edição, se ficar em branco, mantém a senha atual.
    if (!editingUser && !password.trim()) {
      setFormError('Por favor, preencha a Senha de Acesso para o novo usuário.');
      return;
    }

    setIsSaving(true);
    console.log('[SUBMIT FORM] Iniciando salvamento no banco de dados do usuário:', name.trim());

    const isDriverRole = role === 'driver';
    const parsedTargetKml = isDriverRole && targetKml.trim() !== '' ? parseFloat(targetKml) : undefined;
    const finalPassword = password.trim() ? password.trim() : (editingUser?.password || '');

    if (!finalPassword) {
      setFormError('Por favor, informe uma Senha de Acesso para o usuário.');
      setIsSaving(false);
      return;
    }

    try {
      if (editingUser) {
        await updateUser({
          ...editingUser,
          name: name.trim(),
          code: code.trim().toUpperCase(),
          email: email.trim().toLowerCase(),
          password: finalPassword,
          role,
          targetKml: parsedTargetKml,
          phone: phone.trim(),
          active,
        });
        console.log('[SUBMIT OK] Usuário atualizado com sucesso!');
        setIsModalOpen(false);
        showToastNotification(`Usuário "${name.trim()}" atualizado no banco de dados com sucesso!`, 'success');
      } else {
        await addUser({
          name: name.trim(),
          code: code.trim().toUpperCase(),
          email: email.trim().toLowerCase(),
          password: password.trim(),
          role,
          targetKml: parsedTargetKml,
          phone: phone.trim(),
          active,
        });
        console.log('[SUBMIT OK] Novo usuário cadastrado com sucesso!');
        setIsModalOpen(false);
        showToastNotification(`Novo usuário "${name.trim()}" registrado e sincronizado no banco de dados com sucesso!`, 'success');
      }
    } catch (err: any) {
      console.error('[SUBMIT ERRO] Falha ao cadastrar/atualizar usuário:', err);
      setFormError(`Erro ao salvar no banco de dados: ${err?.message || 'Falha de conexão com a nuvem.'}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteUser = async (e: React.MouseEvent, idToDelete: string, userName: string) => {
    e.stopPropagation();
    e.preventDefault();

    if (!idToDelete) {
      console.warn('[EXCLUSÃO AVISO] Tentativa de excluir usuário sem ID válido.');
      return;
    }

    if (!confirm(`Deseja realmente remover o usuário "${userName}"?`)) {
      return;
    }

    try {
      console.log(`[EXCLUSÃO] Iniciando remoção do usuário por ID único: ${idToDelete}`);
      await deleteUser(idToDelete);
      showToastNotification(`Usuário "${userName}" foi excluído com sucesso do sistema.`, 'error');
    } catch (err: any) {
      console.error('[EXCLUSÃO ERRO] Falha ao remover usuário:', err);
      showToastNotification(`Erro ao excluir usuário: ${err?.message || 'Falha no banco de dados.'}`, 'error');
    }
  };

  return (
    <div className="space-y-6 relative">
      {/* Toast Notification Banner */}
      {toast && (
        <div
          className={`fixed top-4 right-4 z-50 flex items-center gap-2.5 px-4 py-3 rounded-2xl shadow-xl border text-xs font-bold transition-all animate-in slide-in-from-top-2 duration-300 ${
            toast.type === 'success'
              ? 'bg-emerald-600 text-white border-emerald-500 shadow-emerald-900/20'
              : 'bg-rose-600 text-white border-rose-500 shadow-rose-900/20'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="h-5 w-5 shrink-0" />
          ) : (
            <AlertCircle className="h-5 w-5 shrink-0" />
          )}
          <span>{toast.message}</span>
          <button
            onClick={() => setToast(null)}
            className="ml-2 rounded-lg p-0.5 hover:bg-white/20 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Header and Add Button */}
      <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-emerald-600" />
            <span>Gestão de Usuários e Permissões</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Gerencie os acessos do sistema por perfil (Motorista, Supervisor e Desenvolvedor).
          </p>
        </div>

        {canManageUsers && (
          <button
            onClick={openNewUserModal}
            className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-4 py-2.5 text-xs sm:text-sm transition-all shadow-md shadow-emerald-600/20 flex items-center gap-2 shrink-0"
          >
            <UserPlus className="h-4 w-4 stroke-[2.5]" />
            <span>Cadastrar Novo Usuário</span>
          </button>
        )}
      </div>

      {!canManageUsers && (
        <div className="rounded-xl bg-amber-50 p-3.5 text-xs text-amber-800 border border-amber-200 flex items-center gap-2">
          <Lock className="h-4 w-4 text-amber-600 shrink-0" />
          <span>
            <strong>Acesso Restrito:</strong> Seu perfil (Supervisor) possui acesso gerencial de leitura. Apenas o perfil <strong>Desenvolvedor</strong> tem permissão para cadastrar, editar ou excluir usuários.
          </span>
        </div>
      )}

      {/* Users Table */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-xs overflow-hidden">
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 text-slate-400 uppercase text-[10px] font-bold tracking-widest border-b border-slate-100">
              <tr>
                <th className="py-3 px-4">Código / Usuário</th>
                <th className="py-3 px-4">Perfil / Função</th>
                <th className="py-3 px-4">E-mail de Login</th>
                <th className="py-3 px-4 text-center">Meta (km/l)</th>
                <th className="py-3 px-4 text-center">Status</th>
                {canManageUsers && <th className="py-3 px-4 text-right">Ações</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700 font-medium">
              {users.map((usr) => (
                <tr key={usr.id} className="hover:bg-slate-50 transition-colors">
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <div className="font-bold text-slate-800 text-sm">{usr.name}</div>
                    <div className="text-[10px] text-emerald-600 font-mono font-semibold">{usr.code}</div>
                  </td>

                  <td className="py-3.5 px-4 whitespace-nowrap">
                    {usr.role === 'developer' ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                        <Code className="h-3 w-3 text-indigo-600" />
                        <span>Desenvolvedor</span>
                      </span>
                    ) : usr.role === 'supervisor' || usr.role === 'admin' ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <ShieldCheck className="h-3 w-3 text-emerald-600" />
                        <span>Supervisor</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                        <UserCheck className="h-3 w-3 text-amber-600" />
                        <span>Motorista</span>
                      </span>
                    )}
                  </td>

                  <td className="py-3.5 px-4 font-mono text-slate-600">{usr.email}</td>

                  <td className="py-3.5 px-4 text-center font-bold text-emerald-600">
                    {usr.role === 'driver' && usr.targetKml ? `${usr.targetKml.toFixed(2)} km/l` : '—'}
                  </td>

                  <td className="py-3.5 px-4 text-center whitespace-nowrap">
                    <span
                      className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold ${
                        usr.active ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {usr.active ? 'Ativo' : 'Inativo'}
                    </span>
                  </td>

                  {canManageUsers && (
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            e.preventDefault();
                            openEditUserModal(usr);
                          }}
                          className="p-1.5 rounded-lg bg-slate-100 text-amber-600 hover:bg-amber-50 transition-colors"
                          title="Editar Usuário & Alterar Senha"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>

                        {currentUser?.id !== usr.id && (
                          <button
                            type="button"
                            onClick={(e) => handleDeleteUser(e, usr.id, usr.name)}
                            className="p-1.5 rounded-lg bg-slate-100 text-rose-600 hover:bg-rose-50 transition-colors"
                            title="Excluir Usuário"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* User Edit / Create Modal */}
      {isModalOpen && canManageUsers && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="relative max-w-lg w-full rounded-2xl bg-white p-6 text-slate-800 shadow-xl border border-slate-100">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-emerald-600" />
                <span>{editingUser ? 'Editar Usuário / Alterar Senha' : 'Cadastrar Novo Usuário'}</span>
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Inline Error Message Banner */}
            {formError && (
              <div className="mt-3.5 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2 animate-in fade-in duration-150">
                <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} autoComplete="off" className="mt-4 space-y-3.5 text-xs">
              {/* Truque contra preenchimento automático invasivo de navegadores (Chrome/Edge/Safari) */}
              <input type="text" name="fake_username_autofill" style={{ display: 'none' }} tabIndex={-1} aria-hidden="true" autoComplete="off" />
              <input type="password" name="fake_password_autofill" style={{ display: 'none' }} tabIndex={-1} aria-hidden="true" autoComplete="new-password" />

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Nome Completo *</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    autoComplete="off"
                    placeholder="Ex: Pedro Henrique Silva"
                    className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Código (Cód Motorista) *</label>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    required
                    autoComplete="off"
                    placeholder="Ex: 9013 ou G1060"
                    className="w-full uppercase font-mono rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none transition-colors"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">E-mail de Login (Opcional)</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="off"
                    placeholder="exemplo@mediaplus.com.br"
                    className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-slate-600 font-semibold mb-1">
                    Senha de Acesso *
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      id="user-password-input"
                      name="new_user_password_no_autofill"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required={!editingUser}
                      autoComplete="new-password"
                      data-lpignore="true"
                      data-form-type="other"
                      placeholder={editingUser ? 'Senha cadastrada' : 'Digite a senha'}
                      className="w-full rounded-xl bg-slate-50 border border-slate-200 pl-3 pr-9 py-2 text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none font-mono transition-colors text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5 rounded focus:outline-none transition-colors"
                      title={showPassword ? 'Ocultar senha' : 'Ver senha digitada'}
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Perfil de Acesso *</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none transition-colors font-medium"
                  >
                    <option value="driver">Motorista</option>
                    <option value="supervisor">Supervisor</option>
                    <option value="developer">Desenvolvedor</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Telefone (WhatsApp)</label>
                  <input
                    type="text"
                    id="user-phone-input"
                    name="user_phone_no_autofill"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    autoComplete="off"
                    data-lpignore="true"
                    data-form-type="other"
                    placeholder="(66) 99999-8888"
                    className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none transition-colors"
                  />
                </div>
              </div>

              {role === 'driver' && (
                <div className="pt-1">
                  <label className="block text-slate-600 font-semibold mb-1">Meta (km/l)</label>
                  <input
                    type="number"
                    step="0.05"
                    value={targetKml}
                    onChange={(e) => setTargetKml(e.target.value)}
                    autoComplete="off"
                    placeholder="Ex: 2.60"
                    className="w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-emerald-700 font-bold focus:border-emerald-500 focus:bg-white focus:outline-none transition-colors"
                  />
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="activeCheck"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <label htmlFor="activeCheck" className="text-slate-700 font-semibold cursor-pointer">
                  Usuário Ativo no Sistema
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-xl bg-slate-100 px-4 py-2 text-slate-600 hover:bg-slate-200 font-medium transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="rounded-xl bg-emerald-600 px-4 py-2 font-bold text-white hover:bg-emerald-700 flex items-center gap-1.5 shadow-sm transition-colors disabled:opacity-50"
                >
                  {isSaving ? (
                    <>
                      <div className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      <span>Salvando no banco...</span>
                    </>
                  ) : (
                    <>
                      <Check className="h-4 w-4" />
                      <span>Salvar Usuário</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

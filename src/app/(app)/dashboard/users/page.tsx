'use client';

import React, { useEffect, useState } from 'react';
import AdminRoute from '@/components/auth/AdminRoute';

interface User {
  id: string;
  name: string;
  email: string;
  role_id?: string | null;
  roles?: { name: string }[] | { name: string };
}

interface Role {
  id: string;
  name: string;
}

// Esqueleto inicial da página administrativa de usuários/perfis
const UsersAdminPage = () => {
  const [users, setUsers] = useState<User[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [resetLink, setResetLink] = useState<{ email: string; url: string } | null>(null);
  const [updating, setUpdating] = useState<string | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      setError(null);
      try {
        const token = localStorage.getItem('auth_token');
        const headers: Record<string, string> = token
          ? { Authorization: `Bearer ${token}` }
          : {};
        const [usersRes, rolesRes] = await Promise.all([
          fetch('/api/users', { headers }).then(r => r.json()),
          fetch('/api/roles', { headers }).then(r => r.json()),
        ]);
        if ((usersRes as { error?: string }).error) throw new Error((usersRes as { error: string }).error);
        if ((rolesRes as { error?: string }).error) throw new Error((rolesRes as { error: string }).error);
        const usersPayload = usersRes as { data?: User[] } | User[];
        setUsers(Array.isArray(usersPayload) ? usersPayload : usersPayload.data ?? []);
        setRoles(Array.isArray(rolesRes) ? (rolesRes as Role[]) : []);
      } catch (err: any) {
        setError(err.message || 'Erro ao carregar dados');
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const handleRoleChange = async (userId: string, newRoleId: string) => {
    setUpdating(userId);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/users/${userId}/role`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('auth_token') ?? ''}`,
        },
        body: JSON.stringify({ role_id: newRoleId }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Erro ao atualizar perfil');
      setUsers(prev => prev.map(u => u.id === userId ? { ...u, role_id: newRoleId } : u));
      setSuccess('Perfil atualizado com sucesso');
    } catch (err: any) {
      setError(err.message || 'Erro ao atualizar perfil');
    } finally {
      setUpdating(null);
    }
  };

  const handleResetLink = async (user: User) => {
    setUpdating(user.id);
    setError(null);
    setSuccess(null);
    setResetLink(null);
    try {
      const res = await fetch(`/api/users/${user.id}/reset-link`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${localStorage.getItem('auth_token') ?? ''}` },
      });
      const data = (await res.json()) as { error?: string; path?: string };
      if (!res.ok || !data.path) throw new Error(data.error || 'Erro ao gerar link');
      setResetLink({ email: user.email, url: `${window.location.origin}${data.path}` });
    } catch (err: any) {
      setError(err.message || 'Erro ao gerar link');
    } finally {
      setUpdating(null);
    }
  };

  return (
    <AdminRoute>
      <div className="p-8">
        <h1 className="text-2xl font-bold mb-6">Administração de Usuários</h1>
        <div className="bg-gray-800 rounded-lg p-6 shadow">
          {loading && <p>Carregando...</p>}
          {error && <div className="bg-red-700 text-white p-2 mb-4 rounded">{error}</div>}
          {success && <div className="bg-green-700 text-white p-2 mb-4 rounded">{success}</div>}
          {resetLink && (
            <div className="bg-gray-900 text-white p-3 mb-4 rounded">
              <label htmlFor="reset-link" className="block mb-2">
                Link de redefinição para {resetLink.email}. Vale por 30 minutos e um único uso; entregue por um canal confiável.
              </label>
              <input id="reset-link" readOnly value={resetLink.url} onFocus={e => e.target.select()} className="w-full bg-gray-800 rounded px-2 py-1" />
            </div>
          )}
          {!loading && users.length === 0 && <p>Nenhum usuário encontrado.</p>}
          {!loading && users.length > 0 && (
            <table className="min-w-full text-sm">
              <thead>
                <tr className="text-left text-gray-300">
                  <th className="py-2 px-4">Nome</th>
                  <th className="py-2 px-4">Email</th>
                  <th className="py-2 px-4">Perfil</th>
                  <th className="py-2 px-4">Ações</th>
                </tr>
              </thead>
              <tbody>
                {users.map(user => (
                  <tr key={user.id} className="border-b border-gray-700">
                    <td className="py-2 px-4">{user.name}</td>
                    <td className="py-2 px-4">{user.email}</td>
                    <td className="py-2 px-4">
                      <select
                        className="bg-gray-900 text-white rounded px-2 py-1"
                        value={user.role_id ?? ''}
                        disabled={updating === user.id}
                        onChange={e => handleRoleChange(user.id, e.target.value)}
                      >
                        <option value="" disabled>Sem papel</option>
                        {roles.map(role => (
                          <option key={role.id} value={role.id}>{role.name}</option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2 px-4">
                      <button
                        type="button"
                        className="text-blue-400 hover:underline disabled:opacity-50 mr-2"
                        disabled={updating === user.id}
                        onClick={() => handleResetLink(user)}
                      >
                        Gerar link de redefinição
                      </button>
                      {updating === user.id && <span className="text-blue-400">Atualizando...</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </AdminRoute>
  );
};

export default UsersAdminPage;
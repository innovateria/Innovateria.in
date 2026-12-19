'use client';

import { useState, useEffect } from 'react';
import { 
  Users, 
  ShieldCheck, 
  CheckCircle2, 
  RefreshCw,
  Mail,
  Calendar,
  Cloud,
  Download,
  Database
} from 'lucide-react';
import { getFirestoreUsers, updateFirestoreUserRole, FirestoreUser } from '@/lib/firebase';

export default function AdminUsersPage() {
  const [savedMsg, setSavedMsg] = useState('');
  const [users, setUsers] = useState<FirestoreUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [updatingUserUid, setUpdatingUserUid] = useState<string | null>(null);
  const [exportingDb, setExportingDb] = useState(false);
  const [exportError, setExportError] = useState('');

  const handleExportDatabase = async () => {
    setExportingDb(true);
    setExportError('');
    try {
      const res = await fetch('/api/admin/export');
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Could not reach Cloud Firestore to export database.');
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `innovateria-firestore-backup-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      setSavedMsg('Firestore database backup downloaded successfully!');
      setTimeout(() => setSavedMsg(''), 4000);
    } catch (err: any) {
      setExportError(err?.message || 'Error exporting Firestore database.');
      console.error('Error exporting Firestore database:', err);
    } finally {
      setExportingDb(false);
    }
  };

  const fetchUsers = async () => {
    setLoadingUsers(true);
    try {
      // 1. Fetch directly from Cloud Firestore 'users' collection
      const firestoreUsers = await getFirestoreUsers();
      if (firestoreUsers && firestoreUsers.length > 0) {
        setUsers(firestoreUsers);
      } else {
        // Fallback to API endpoint
        const res = await fetch('/api/admin/users');
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.users)) {
            setUsers(data.users);
          }
        }
      }
    } catch (err) {
      console.error('Error fetching admin users:', err);
    } finally {
      setLoadingUsers(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleRoleToggle = async (user: FirestoreUser) => {
    const newRole: 'admin' | 'user' = user.role === 'admin' ? 'user' : 'admin';
    setUpdatingUserUid(user.uid);

    try {
      // 1. Update directly in Firestore 'users' collection
      await updateFirestoreUserRole(user.uid, newRole);

      // 2. Also notify backend API
      try {
        await fetch('/api/admin/users', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            emailOrId: user.uid || user.email,
            role: newRole
          })
        });
      } catch (e) {}

      // 3. Update local state
      setUsers(prev => prev.map(u => u.uid === user.uid ? { ...u, role: newRole } : u));
      setSavedMsg(`Role for ${user.email} updated to '${newRole}' in Firestore!`);
      setTimeout(() => setSavedMsg(''), 4000);
    } catch (err) {
      console.error('Error updating role in Firestore:', err);
    } finally {
      setUpdatingUserUid(null);
    }
  };

  return (
    <div className="flex flex-col h-full space-y-4 w-full min-h-0 overflow-hidden">
      
      {/* Fixed Header */}
      <div className="shrink-0 space-y-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center space-x-2">
            <Users size={24} className="text-brand-500" />
            <span>User & Role Management</span>
          </h1>
          <p className="text-xs text-gray-400 mt-1">
            Manage registered Google (Gmail) users and assign Administrator permissions directly in Cloud Firestore.
          </p>
        </div>

        {savedMsg && (
          <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center space-x-3 text-emerald-400 text-xs w-full shadow-lg shadow-emerald-500/10">
            <CheckCircle2 size={18} className="shrink-0" />
            <span>{savedMsg}</span>
          </div>
        )}

        {exportError && (
          <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center space-x-3 text-red-400 text-xs w-full">
            <span>{exportError}</span>
          </div>
        )}
      </div>

      {/* Scrollable Content Section */}
      <div className="flex-1 min-h-0 overflow-y-auto p-2 pb-12 pr-2 space-y-6">

        {/* Database Export & Backup Card */}
        <div className="glass-card rounded-3xl p-6 border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center space-x-2">
              <Database size={18} className="text-brand-500" />
              <span>Cloud Firestore Database Export</span>
            </h3>
            <p className="text-xs text-gray-400">
              Download a full JSON backup across all 17 Firestore collections (services, projects, jobs, leads, clients, team, FAQs, settings, and users).
            </p>
          </div>

          <button
            type="button"
            onClick={handleExportDatabase}
            disabled={exportingDb}
            className="inline-flex items-center justify-center space-x-2 bg-gradient-brand text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow-lg shadow-brand-500/20 hover:opacity-90 disabled:opacity-60 transition-all shrink-0 cursor-pointer"
          >
            <Download size={15} className={exportingDb ? 'animate-bounce' : ''} />
            <span>{exportingDb ? 'Exporting JSON...' : 'Export Firestore (JSON)'}</span>
          </button>
        </div>

        {/* Google (Gmail) User & Role Management from Firestore */}
        <div className="glass-card rounded-3xl p-6 sm:p-8 border border-white/10 space-y-5">
          <div className="flex items-center justify-between border-b border-white/10 pb-4">
            <div>
              <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center space-x-2">
                <ShieldCheck size={18} className="text-brand-500" />
                <span>Firestore Users Directory & Access Control</span>
              </h3>
              <p className="text-xs text-gray-400 mt-0.5">
                Each registered user is stored in the Cloud Firestore <code className="text-brand-400 font-mono">users</code> collection. Assign the <span className="text-brand-400 font-semibold">admin</span> role to grant CRM portal access; non-admins are restricted to the public website.
              </p>
            </div>
            <button
              onClick={fetchUsers}
              disabled={loadingUsers}
              className="p-2.5 rounded-xl glass-card border border-white/10 text-gray-300 hover:text-white transition-colors cursor-pointer hover:border-brand-500/40"
              title="Refresh User List from Firestore"
            >
              <RefreshCw size={15} className={loadingUsers ? 'animate-spin text-brand-500' : ''} />
            </button>
          </div>

          <div className="space-y-3">
            {users.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {users.map((u) => {
                  const isAdmin = u.role === 'admin';
                  const isUpdating = updatingUserUid === u.uid;
                  const isPrimaryOwner = u.email === 'innovateria.in@gmail.com' || u.email === 'vivekajee@gmail.com';

                  return (
                    <div
                      key={u.uid || u.email}
                      className={`p-4 rounded-2xl border transition-all flex flex-col justify-between space-y-3 ${
                        isAdmin 
                          ? 'bg-brand-500/5 border-brand-500/30' 
                          : 'bg-white/5 border-white/10'
                      }`}
                    >
                      <div className="flex items-start space-x-3">
                        {u.photoURL ? (
                          <img
                            src={u.photoURL}
                            alt={u.displayName || u.email}
                            className="w-10 h-10 rounded-full object-cover border border-white/10 shrink-0 shadow-sm"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-brand-500/20 border border-brand-500/40 flex items-center justify-center text-brand-500 font-bold text-xs shrink-0">
                            {u.displayName ? u.displayName.slice(0, 2).toUpperCase() : 'GM'}
                          </div>
                        )}
                        <div className="overflow-hidden flex-1 min-w-0">
                          <div className="flex items-center justify-between">
                            <h4 className="text-xs font-bold text-white truncate">{u.displayName || 'Google User'}</h4>
                            <span className={`text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-full border ${
                              isAdmin 
                                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' 
                                : 'bg-gray-500/20 text-gray-400 border-gray-500/30'
                            }`}>
                              {u.role}
                            </span>
                          </div>
                          <p className="text-[11px] text-gray-300 truncate flex items-center space-x-1 mt-0.5">
                            <Mail size={11} className="text-brand-500 shrink-0" />
                            <span className="truncate">{u.email}</span>
                          </p>
                          <p className="text-[10px] text-gray-400 mt-1 flex items-center space-x-1">
                            <Calendar size={10} />
                            <span>Last login: {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleDateString() : 'Recent'}</span>
                          </p>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-white/5 flex items-center justify-between">
                        <span className="text-[10px] text-gray-400">
                          {isAdmin ? 'Granted Full CRM Access' : 'Restricted (Redirects to Home)'}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRoleToggle(u)}
                          disabled={isUpdating || isPrimaryOwner}
                          className={`text-xs px-3 py-1.5 rounded-xl font-semibold transition-all cursor-pointer disabled:opacity-40 ${
                            isAdmin 
                              ? 'bg-red-500/20 hover:bg-red-500/30 text-red-300 border border-red-500/30' 
                              : 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30'
                          }`}
                        >
                          {isUpdating 
                            ? 'Updating Firestore...' 
                            : isAdmin 
                            ? 'Demote to User' 
                            : 'Assign Admin Role'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-8 text-center text-xs text-gray-400 glass-card rounded-2xl space-y-2">
                <Cloud size={24} className="mx-auto text-brand-500 opacity-60" />
                <p>No registered Google users found yet in Firestore.</p>
                <p className="text-[11px] text-gray-500">When users sign in via Google, their profile is automatically created in the Firestore <code className="text-brand-400">users</code> collection and will appear here.</p>
              </div>
            )}
          </div>
        </div>

      </div>

    </div>
  );
}

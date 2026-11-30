'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { getSessionUser, signInWithPassword, signOut } from '@/services/authService';
import { getSupabaseClient } from '@/services/supabaseClient';

const AuthContext = createContext(undefined);

function hasSupabaseConfig() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(hasSupabaseConfig);

  async function login(email, password) {
    const response = await signInWithPassword({ email, password });

    if (response.success) {
      setUser(response.data);
    }

    return response;
  }

  async function logout() {
    const response = await signOut();

    if (response.success) {
      setUser(null);
    }

    return response;
  }

  useEffect(() => {
    if (!hasSupabaseConfig()) {
      return undefined;
    }

    const supabase = getSupabaseClient();

    function syncSession(session) {
      setUser(getSessionUser(session));
      setLoading(false);
    }

    void supabase.auth
      .getSession()
      .then(({ data }) => {
        syncSession(data?.session ?? null);
      })
      .catch(() => {
        setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      syncSession(session);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (context === undefined) {
    throw new Error('useAuth precisa ser usado dentro de AuthProvider.');
  }

  return context;
}

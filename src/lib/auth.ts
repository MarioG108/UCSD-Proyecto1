import { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabase";

export type Role = "admin" | "user";
export type Session = { username: string; fullName: string; role: Role; token: string };

type Account = { username: string; full_name: string; role: Role };

const KEY = "ls_session";

function store(s: Session | null) {
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
  } catch {
    /* sin almacenamiento */
  }
}

/** Valida usuario y contraseña en la base. Devuelve null si son incorrectos. */
export async function signIn(username: string, password: string): Promise<Session | null> {
  const { data, error } = await supabase.rpc("app_login", {
    p_username: username,
    p_password: password,
  });
  if (error) throw error;
  const row = (data as (Account & { token: string })[])[0];
  return row
    ? { username: row.username, fullName: row.full_name, role: row.role, token: row.token }
    : null;
}

export function useSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  const login = useCallback((s: Session) => {
    setSession(s);
    store(s);
  }, []);

  const logout = useCallback(() => {
    setSession((current) => {
      if (current) void supabase.rpc("app_logout", { p_token: current.token }).then();
      return null;
    });
    store(null);
  }, []);

  // Al abrir la app, el token guardado se confirma contra la base (rol y cuenta vigentes).
  useEffect(() => {
    const restore = async () => {
      let saved: Session | null = null;
      try {
        saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as Session | null;
      } catch {
        /* sesión ilegible */
      }
      if (!saved?.token) return store(null);
      const { data, error } = await supabase.rpc("app_session", { p_token: saved.token });
      // Sin conexión se conserva la sesión; las acciones protegidas la validan igual.
      if (error) return setSession(saved);
      const row = (data as Account[])[0];
      if (!row) return store(null);
      login({ ...saved, username: row.username, fullName: row.full_name, role: row.role });
    };
    void restore().finally(() => setReady(true));
  }, [login]);

  return { session, ready, login, logout };
}

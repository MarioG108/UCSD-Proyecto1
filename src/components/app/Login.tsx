import { useState } from "react";
import { signIn, type Session } from "@/lib/auth";
import { Icon, btnPrimary, inputCls } from "./shared";
import { useSettings } from "@/lib/settings";

export function Login({ onLogin }: { onLogin: (s: Session) => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const [busy, setBusy] = useState(false);
  const { settings } = useSettings();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const s = await signIn(username, password);
      if (!s) return setError("Usuario o contraseña incorrectos.");
      onLogin(s);
    } catch {
      setError("No se pudo conectar con el servidor. Intente de nuevo.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <form
        onSubmit={submit}
        className="w-full max-w-sm rounded-xl border border-border bg-card p-6 shadow-card"
      >
        <div className="mb-5 flex items-center gap-3">
          {settings.logo_url && (
            <img
              key={settings.logo_url}
              src={settings.logo_url}
              alt=""
              onError={(e) => (e.currentTarget.style.display = "none")}
              className="h-10 w-auto rounded object-contain"
            />
          )}
          <div>
            <div className="text-lg font-semibold text-primary-strong">{settings.company_name}</div>
            <div className="label-caps text-muted-foreground">{settings.subtitle}</div>
          </div>
        </div>
        <label className="mb-3 flex flex-col gap-1">
          <span className="label-caps text-muted-foreground">Usuario</span>
          <input
            className={inputCls}
            value={username}
            onChange={(e) => {
              setUsername(e.target.value);
              setError("");
            }}
            autoFocus
            autoComplete="username"
          />
        </label>
        <label className="mb-3 flex flex-col gap-1">
          <span className="label-caps text-muted-foreground">Contraseña</span>
          <input
            type="password"
            className={inputCls}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setError("");
            }}
            autoComplete="current-password"
          />
        </label>
        {error && (
          <p role="alert" className="mb-3 text-[13px] text-warning-ink">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} className={`${btnPrimary} w-full`}>
          <Icon name="login" className="text-[16px]" />
          Iniciar sesión
        </button>
        <p className="mt-4 text-center font-mono text-[11px] text-muted-foreground">
          Demo: admin / admin · user / user
        </p>
      </form>
    </div>
  );
}

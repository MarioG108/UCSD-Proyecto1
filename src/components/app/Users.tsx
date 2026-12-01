import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import type { Role, Session } from "@/lib/auth";
import { Card, Icon, Modal, btnGhost, btnPrimary, inputCls } from "./shared";
import { Labeled } from "./DeliveryFields";

type AppUser = { id: number; username: string; full_name: string; role: Role; active: boolean };
type Draft = Omit<AppUser, "id"> & { id: number | null; password: string };

const NEW_USER: Draft = {
  id: null,
  username: "",
  full_name: "",
  role: "user",
  active: true,
  password: "",
};

const roleName = (r: Role) => (r === "admin" ? "Administrador" : "Usuario");

function useSaveUser(token: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (u: Draft) => {
      const { error } = await supabase.rpc("app_save_user", {
        p_token: token,
        p_id: u.id,
        p_username: u.username,
        p_full_name: u.full_name,
        p_role: u.role,
        p_password: u.password,
        p_active: u.active,
      });
      if (error) {
        throw new Error(
          error.code === "23505" ? "Ese nombre de usuario ya existe." : error.message,
        );
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["users"] }),
  });
}

function UserForm({
  user,
  session,
  onClose,
}: {
  user: Draft;
  session: Session;
  onClose: () => void;
}) {
  const save = useSaveUser(session.token);
  const [f, setF] = useState(user);
  const self = user.username === session.username;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    save.mutate(f, {
      onSuccess: () => {
        toast.success("Usuario guardado");
        onClose();
      },
      onError: (err) => toast.error(err.message),
    });
  };
  return (
    <Modal
      title={user.id ? "Editar usuario" : "Nuevo usuario"}
      onClose={onClose}
      confirmOutsideClose="Se perderán los cambios sin guardar."
    >
      <form onSubmit={submit} className="flex flex-col gap-3" autoComplete="off">
        <Labeled t="Usuario">
          <input
            required
            pattern="[A-Za-z0-9._\-]{3,30}"
            title="3 a 30 caracteres: letras, números, punto o guion"
            className={inputCls}
            value={f.username}
            onChange={(e) => setF({ ...f, username: e.target.value })}
          />
        </Labeled>
        <Labeled t="Nombre completo">
          <input
            required
            pattern=".*\S.*"
            className={inputCls}
            value={f.full_name}
            onChange={(e) => setF({ ...f, full_name: e.target.value })}
          />
        </Labeled>
        <Labeled t={user.id ? "Nueva contraseña (vacío = no cambiar)" : "Contraseña"}>
          <input
            type="password"
            required={!user.id}
            minLength={4}
            autoComplete="new-password"
            className={inputCls}
            value={f.password}
            onChange={(e) => setF({ ...f, password: e.target.value })}
          />
        </Labeled>
        <Labeled t="Rol">
          <select
            disabled={self}
            className={inputCls}
            value={f.role}
            onChange={(e) => setF({ ...f, role: e.target.value as Role })}
          >
            <option value="user">Usuario</option>
            <option value="admin">Administrador</option>
          </select>
        </Labeled>
        <label className="flex items-center gap-2 text-[13px]">
          <input
            type="checkbox"
            disabled={self}
            checked={f.active}
            onChange={(e) => setF({ ...f, active: e.target.checked })}
          />
          Cuenta activa
        </label>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={btnGhost}>
            Cancelar
          </button>
          <button type="submit" disabled={save.isPending} className={btnPrimary}>
            Guardar
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function UsersView({ session, query }: { session: Session; query: string }) {
  const [editing, setEditing] = useState<Draft | null>(null);
  const users = useQuery({
    queryKey: ["users"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("app_list_users", { p_token: session.token });
      if (error) throw error;
      return data as AppUser[];
    },
    retry: false,
  });
  const q = query.trim().toLowerCase();
  const rows = (users.data ?? []).filter(
    (u) => !q || u.username.includes(q) || u.full_name.toLowerCase().includes(q),
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div data-tour="view-title">
          <h1 className="text-xl font-bold tracking-tight">Usuarios</h1>
          <p className="font-mono text-[11px] text-muted-foreground">Cuentas de acceso y roles</p>
        </div>
        <button onClick={() => setEditing(NEW_USER)} className={btnPrimary}>
          <Icon name="person_add" className="text-[16px]" />
          Nuevo usuario
        </button>
      </div>
      <div data-tour="view-content" className="flex flex-col gap-3">
        {users.isLoading && <p className="text-muted-foreground">Cargando…</p>}
        {users.isError && (
          <p role="alert" className="text-warning-ink">
            {users.error.message}
          </p>
        )}
        {rows.map((u) => (
          <Card
            key={u.id}
            className={`flex flex-wrap items-center justify-between gap-3 p-4 ${u.active ? "" : "opacity-60"}`}
          >
            <div className="min-w-0">
              <div className="font-semibold">
                {u.full_name || u.username}
                {!u.active && (
                  <span className="label-caps ml-2 text-muted-foreground">Inactivo</span>
                )}
              </div>
              <div className="font-mono text-[11px] text-muted-foreground">
                {u.username} • {roleName(u.role)}
              </div>
            </div>
            <button onClick={() => setEditing({ ...u, password: "" })} className={btnGhost}>
              <Icon name="edit" className="text-[14px]" />
              Editar
            </button>
          </Card>
        ))}
      </div>
      {editing && <UserForm user={editing} session={session} onClose={() => setEditing(null)} />}
    </div>
  );
}

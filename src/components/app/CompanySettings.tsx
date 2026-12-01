import { useState } from "react";
import { toast } from "sonner";
import { useSaveSettings, useSettings, type Settings } from "@/lib/settings";
import { Card, btnPrimary, inputCls } from "./shared";
import { Labeled } from "./DeliveryFields";

function Form({ initial, token }: { initial: Settings; token: string }) {
  const save = useSaveSettings(token);
  const [f, setF] = useState(initial);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    save.mutate(f, {
      onSuccess: () => toast.success("Configuración guardada"),
      onError: (err) => toast.error(err.message),
    });
  };
  return (
    <Card className="max-w-lg p-5">
      <form onSubmit={submit} className="flex flex-col gap-3">
        <Labeled t="Nombre de la empresa">
          <input
            required
            pattern=".*\S.*"
            maxLength={40}
            className={inputCls}
            value={f.company_name}
            onChange={(e) => setF({ ...f, company_name: e.target.value })}
          />
        </Labeled>
        <Labeled t="Subtítulo">
          <input
            maxLength={60}
            className={inputCls}
            value={f.subtitle}
            onChange={(e) => setF({ ...f, subtitle: e.target.value })}
          />
        </Labeled>
        <Labeled t="URL del logo (https, opcional)">
          <input
            type="url"
            pattern="https://.*"
            className={inputCls}
            value={f.logo_url}
            onChange={(e) => setF({ ...f, logo_url: e.target.value })}
          />
        </Labeled>
        <button type="submit" disabled={save.isPending} className={`${btnPrimary} self-end`}>
          Guardar
        </button>
      </form>
    </Card>
  );
}

export function CompanySettings({ token }: { token: string }) {
  const { settings, loaded } = useSettings();
  return loaded ? (
    <Form initial={settings} token={token} />
  ) : (
    <p className="text-muted-foreground">Cargando…</p>
  );
}

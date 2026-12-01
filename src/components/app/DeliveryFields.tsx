import type { ReactNode } from "react";
import type { DeliveryData } from "@/lib/db";
import { inputCls } from "./shared";

export function Labeled({ t, children }: { t: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="label-caps text-muted-foreground">{t}</span>
      {children}
    </label>
  );
}

export const EMPTY_DELIVERY: DeliveryData = {
  client: "",
  customer_cedula: "",
  phone: "",
  address: "",
  recipient_name: "",
  address_reference: "",
};

export function toDelivery(d: DeliveryData): DeliveryData {
  return Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v.trim()])) as DeliveryData;
}

/** Datos del cliente y de la entrega. La dirección pertenece al despacho, no al cliente. */
export function DeliveryFields({
  value,
  onChange,
}: {
  value: DeliveryData;
  onChange: (v: DeliveryData) => void;
}) {
  const set =
    (k: keyof DeliveryData) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onChange({ ...value, [k]: e.target.value });
  // pattern ".*\S.*": un campo obligatorio no puede quedar solo con espacios.
  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Labeled t="Cliente">
          <input
            required
            pattern=".*\S.*"
            className={inputCls}
            value={value.client}
            onChange={set("client")}
          />
        </Labeled>
        <Labeled t="Cédula">
          <input
            required
            pattern="\s*\d{3}-?\d{7}-?\d\s*"
            title="Formato 001-1234567-8"
            placeholder="001-1234567-8"
            className={inputCls}
            value={value.customer_cedula}
            onChange={set("customer_cedula")}
          />
        </Labeled>
      </div>
      <Labeled t="Dirección de entrega (de este despacho)">
        <textarea
          required
          rows={2}
          className="rounded-lg border border-border bg-surface-low p-3 text-[13px] focus:outline-none focus:ring-2 focus:ring-ring"
          value={value.address}
          onChange={set("address")}
        />
      </Labeled>
      <Labeled t="Referencia para llegar (opcional)">
        <input
          className={inputCls}
          value={value.address_reference}
          onChange={set("address_reference")}
        />
      </Labeled>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Labeled t="Teléfono de contacto">
          <input
            required
            pattern=".*\d.*"
            className={inputCls}
            value={value.phone}
            onChange={set("phone")}
          />
        </Labeled>
        <Labeled t="Quién recibe (opcional)">
          <input
            placeholder="Si no es el cliente"
            className={inputCls}
            value={value.recipient_name}
            onChange={set("recipient_name")}
          />
        </Labeled>
      </div>
    </>
  );
}

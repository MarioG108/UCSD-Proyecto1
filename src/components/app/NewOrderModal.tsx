import { useState } from "react";
import { toast } from "sonner";
import {
  useBranches,
  useCarriers,
  useCategories,
  useCreateOrder,
  useMaterials,
  type Order,
} from "@/lib/db";
import { Modal, btnGhost, btnPrimary, inputCls } from "./shared";
import { DeliveryFields, EMPTY_DELIVERY, Labeled, toDelivery } from "./DeliveryFields";

export function NewOrderModal({
  orders,
  onClose,
  onCreated,
}: {
  orders: Order[];
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const create = useCreateOrder();
  const carriers = (useCarriers().data ?? []).filter((c) => c.active);
  const materials = (useMaterials().data ?? []).filter((m) => m.active);
  const [item, setItem] = useState("");
  const branches = (useBranches().data ?? []).filter((b) => b.active);
  const [chosen, setBranch] = useState("");
  const branch = branches.some((b) => b.name === chosen) ? chosen : (branches[0]?.name ?? "");
  const categories = (useCategories().data ?? []).filter((c) => c.active);
  const [chosenCategory, setCategory] = useState("");
  const category = categories.some((c) => c.name === chosenCategory)
    ? chosenCategory
    : (categories[0]?.name ?? "");
  const [carrierId, setCarrierId] = useState("");
  const [delivery, setDelivery] = useState(EMPTY_DELIVERY);

  const suggestions = materials.filter((m) => m.category === category);
  const typed = item.trim().toLowerCase();
  const chips = suggestions
    .filter((m) => m.name.toLowerCase().includes(typed) && m.name !== item)
    .slice(0, 6);
  const carrier = carriers.find((c) => String(c.id) === carrierId) ?? carriers[0];

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!carrier) {
      toast.error("No hay cuadrillas activas. Cree una en Mantenimiento.");
      return;
    }
    if (!branch) {
      toast.error("No hay sucursales activas. Cree una en Mantenimiento.");
      return;
    }
    if (!category) {
      toast.error("No hay categorías activas. Cree una en Mantenimiento.");
      return;
    }
    const id = `#LS-${Math.max(98000, ...orders.map((o) => Number(o.id.replace(/\D/g, "")))) + 1}`;
    const d = toDelivery(delivery);
    create.mutate(
      {
        id,
        item: item.trim(),
        branch,
        category,
        crew: carrier.crew,
        driver: carrier.driver,
        vehicle: carrier.vehicle,
        carrier_id: carrier.id,
        material_id: materials.find((m) => m.name === item.trim())?.id ?? null,
        ...d,
        recipient_name: d.recipient_name || null,
        address_reference: d.address_reference || null,
      },
      {
        onSuccess: () => {
          toast.success(`Despacho ${id} creado`);
          onCreated(id);
          onClose();
        },
        onError: (err) => toast.error((err as Error).message),
      },
    );
  };

  return (
    <Modal
      title="Nuevo despacho"
      onClose={onClose}
      confirmOutsideClose="Se perderán los datos del despacho."
    >
      <form onSubmit={submit} className="flex flex-col gap-3">
        <Labeled t="Categoría">
          <select
            className={inputCls}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {categories.map((c) => (
              <option key={c.id}>{c.name}</option>
            ))}
          </select>
        </Labeled>
        <div className="flex flex-col gap-1.5">
          <Labeled t="Artículo">
            <input
              required
              list="article-suggestions"
              placeholder="Escribe o elige una sugerencia…"
              className={inputCls}
              value={item}
              onChange={(e) => setItem(e.target.value)}
            />
          </Labeled>
          <datalist id="article-suggestions">
            {suggestions.map((m) => (
              <option key={m.id} value={m.name} />
            ))}
          </datalist>
          {chips.length > 0 && (
            <div className="flex flex-wrap gap-1.5" aria-label="Sugerencias de artículos">
              {chips.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setItem(m.name)}
                  className="rounded-full border border-border bg-surface-low px-2.5 py-1 font-mono text-[11px] hover:bg-surface-mid"
                >
                  {m.name}
                </button>
              ))}
            </div>
          )}
        </div>
        <DeliveryFields value={delivery} onChange={setDelivery} />
        <div className="grid grid-cols-2 gap-3">
          <Labeled t="Sucursal">
            <select className={inputCls} value={branch} onChange={(e) => setBranch(e.target.value)}>
              {branches.map((b) => (
                <option key={b.id}>{b.name}</option>
              ))}
            </select>
          </Labeled>
          <Labeled t="Cuadrilla">
            <select
              className={inputCls}
              value={carrier ? String(carrier.id) : ""}
              onChange={(e) => setCarrierId(e.target.value)}
            >
              {carriers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.crew} · {c.driver}
                </option>
              ))}
            </select>
          </Labeled>
        </div>
        <div className="mt-1 flex justify-end gap-2">
          <button type="button" onClick={onClose} className={btnGhost}>
            Cancelar
          </button>
          <button type="submit" disabled={create.isPending} className={btnPrimary}>
            Crear despacho
          </button>
        </div>
      </form>
    </Modal>
  );
}

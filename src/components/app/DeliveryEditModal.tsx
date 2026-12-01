import { useState } from "react";
import { toast } from "sonner";
import { useResolveNovelty, useUpdateDelivery, type Order } from "@/lib/db";
import { Modal, btnGhost, btnPrimary, inputCls } from "./shared";
import { DeliveryFields, Labeled, toDelivery } from "./DeliveryFields";

export function DeliveryEditModal({
  order,
  username,
  noveltyId,
  onClose,
}: {
  order: Order;
  username: string;
  /** Novedad de dirección que se puede resolver al guardar. */
  noveltyId?: string;
  onClose: () => void;
}) {
  const update = useUpdateDelivery();
  const resolve = useResolveNovelty();
  const [data, setData] = useState({
    client: order.client,
    customer_cedula: order.customer_cedula,
    phone: order.phone,
    address: order.address,
    recipient_name: order.recipient_name ?? "",
    address_reference: order.address_reference ?? "",
  });
  const [reason, setReason] = useState(noveltyId ? "Dirección errónea" : "");
  const [solve, setSolve] = useState(Boolean(noveltyId));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const n = await update.mutateAsync({
        ...toDelivery(data),
        id: order.id,
        user: username,
        reason,
      });
      if (n === 0) return void toast.info("No hay cambios que guardar.");
      if (noveltyId && solve) await resolve.mutateAsync({ id: noveltyId, order_id: order.id });
      toast.success(`Datos de entrega de ${order.id} actualizados`);
      onClose();
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  return (
    <Modal
      title={`Datos de entrega · ${order.id}`}
      onClose={onClose}
      confirmOutsideClose="Se perderán los cambios sin guardar."
    >
      <form onSubmit={submit} className="flex flex-col gap-3">
        <DeliveryFields value={data} onChange={setData} />
        <Labeled t="Motivo del cambio">
          <input
            required
            pattern=".*\S.*"
            className={inputCls}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </Labeled>
        {noveltyId && (
          <label className="flex items-center gap-2 text-[13px]">
            <input type="checkbox" checked={solve} onChange={(e) => setSolve(e.target.checked)} />
            Marcar la novedad como resuelta
          </label>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={btnGhost}>
            Cancelar
          </button>
          <button
            type="submit"
            disabled={update.isPending || resolve.isPending}
            className={btnPrimary}
          >
            Guardar cambios
          </button>
        </div>
      </form>
    </Modal>
  );
}

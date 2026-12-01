import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "./supabase";

export const STATUSES = [
  "En preparación",
  "Asignado a ruta",
  "En camino",
  "En punto de entrega",
  "Entregado conforme",
  "Novedad en ruta",
] as const;
export type Status = (typeof STATUSES)[number];

export type Order = {
  id: string;
  item: string;
  meta: string;
  note: string | null;
  client: string;
  branch: string;
  category: string;
  crew: string;
  driver: string;
  vehicle: string;
  status: Status;
  customer_cedula: string;
  address: string;
  phone: string;
  recipient_name: string | null;
  address_reference: string | null;
  carrier_id: number | null;
  material_id: number | null;
  delivered_at: string | null;
  created_at: string;
  updated_at: string;
};

export type Novelty = {
  id: string;
  order_id: string;
  type: string;
  description: string;
  resolved: boolean;
  created_at: string;
};

export const NOVELTY_TYPES = ["Avería", "Cliente ausente", "Dirección errónea", "Otro"];

export function useOrders() {
  return useQuery({
    queryKey: ["orders"],
    queryFn: async () => {
      const { data, error } = await supabase.from("dispatch_orders").select("*").order("id");
      if (error) throw error;
      return data as Order[];
    },
  });
}

export function useNovelties() {
  return useQuery({
    queryKey: ["novelties"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("novelties")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Novelty[];
    },
  });
}

function useInvalidating<T>(fn: (v: T) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["novelties"] });
    },
  });
}

const ok = ({ error }: { error: unknown }) => {
  if (error) throw error;
};

export function useUpdateStatus() {
  return useInvalidating(async ({ id, status }: { id: string; status: Status }) =>
    ok(
      await supabase
        .from("dispatch_orders")
        .update({
          status,
          delivered_at: status === "Entregado conforme" ? new Date().toISOString() : null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id),
    ),
  );
}

export type NewOrder = Pick<
  Order,
  | "id"
  | "item"
  | "client"
  | "branch"
  | "category"
  | "crew"
  | "driver"
  | "vehicle"
  | "customer_cedula"
  | "phone"
  | "address"
  | "recipient_name"
  | "address_reference"
  | "carrier_id"
  | "material_id"
>;

export function useCreateOrder() {
  return useInvalidating(async (o: NewOrder) =>
    ok(
      await supabase
        .from("dispatch_orders")
        .insert({ ...o, meta: o.category.split(" (")[0]!, status: "En preparación" }),
    ),
  );
}

export function useReportNovelty() {
  return useInvalidating(
    async ({
      order_id,
      type,
      description,
    }: {
      order_id: string;
      type: string;
      description: string;
    }) => {
      ok(await supabase.from("novelties").insert({ order_id, type, description }));
      ok(
        await supabase
          .from("dispatch_orders")
          .update({
            status: "Novedad en ruta",
            note: description || type,
            updated_at: new Date().toISOString(),
          })
          .eq("id", order_id),
      );
    },
  );
}

export function useResolveNovelty() {
  return useInvalidating(async ({ id, order_id }: { id: string; order_id: string }) => {
    ok(await supabase.from("novelties").update({ resolved: true }).eq("id", id));
    ok(
      await supabase
        .from("dispatch_orders")
        .update({ status: "Asignado a ruta", note: null, updated_at: new Date().toISOString() })
        .eq("id", order_id),
    );
  });
}

export function nextStatus(s: Status): Status | null {
  const flow: Status[] = [
    "En preparación",
    "Asignado a ruta",
    "En camino",
    "En punto de entrega",
    "Entregado conforme",
  ];
  const i = flow.indexOf(s);
  return i >= 0 && i < flow.length - 1 ? flow[i + 1]! : null;
}

/* ---------- Mantenimiento ---------- */
export type Carrier = {
  id: number;
  crew: string;
  driver: string;
  helper: string;
  vehicle: string;
  phone: string;
  active: boolean;
};

export type Material = {
  id: number;
  name: string;
  category: string;
  sku: string | null;
  weight_kg: number | null;
  active: boolean;
};

export type OrderChange = {
  id: number;
  order_id: string;
  field: string;
  old_value: string | null;
  new_value: string | null;
  changed_by: string;
  reason: string;
  changed_at: string;
};

export function useCarriers() {
  return useQuery({
    queryKey: ["carriers"],
    queryFn: async () => {
      const { data, error } = await supabase.from("carriers").select("*").order("crew");
      if (error) throw error;
      return data as Carrier[];
    },
  });
}

export function useMaterials() {
  return useQuery({
    queryKey: ["materials"],
    queryFn: async () => {
      const { data, error } = await supabase.from("materials").select("*").order("name");
      if (error) throw error;
      return data as Material[];
    },
  });
}

export function useOrderChanges(orderId: string) {
  return useQuery({
    queryKey: ["order_changes", orderId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("order_changes")
        .select("*")
        .eq("order_id", orderId)
        .order("id", { ascending: false });
      if (error) throw error;
      return data as OrderChange[];
    },
  });
}

type Draft<T> = { [K in keyof T]?: T[K] | undefined };

// Inserta (sin id) o actualiza (con id) un registro de catálogo.
function useSave<T extends { id?: number | undefined }>(
  table: "carriers" | "materials" | "branches" | "categories",
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...row }: T) =>
      ok(
        id
          ? await supabase.from(table).update(row).eq("id", id)
          : await supabase.from(table).insert(row),
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [table] });
      // Renombrar una sucursal o categoría cambia también los registros que la usan.
      if (table === "branches" || table === "categories") {
        qc.invalidateQueries({ queryKey: ["orders"] });
        qc.invalidateQueries({ queryKey: ["materials"] });
      }
    },
  });
}

export const useSaveCarrier = () => useSave<Draft<Carrier>>("carriers");
export const useSaveMaterial = () => useSave<Draft<Material>>("materials");

// Reasignar los datos de una cuadrilla en las órdenes que aún no se entregan.
export async function syncCarrierOnOpenOrders(c: Carrier) {
  ok(
    await supabase
      .from("dispatch_orders")
      .update({ crew: c.crew, driver: c.driver, vehicle: c.vehicle })
      .eq("carrier_id", c.id)
      .neq("status", "Entregado conforme"),
  );
}

export type DeliveryData = {
  client: string;
  customer_cedula: string;
  phone: string;
  address: string;
  recipient_name: string;
  address_reference: string;
};

export function useUpdateDelivery() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: DeliveryData & { id: string; user: string; reason: string }) => {
      const { data, error } = await supabase.rpc("update_delivery_data", {
        p_order_id: v.id,
        p_client: v.client,
        p_cedula: v.customer_cedula,
        p_phone: v.phone,
        p_address: v.address,
        p_recipient: v.recipient_name,
        p_reference: v.address_reference,
        p_user: v.user,
        p_reason: v.reason,
      });
      if (error) throw error;
      return data as number;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["order_changes"] });
    },
  });
}

export type Branch = {
  id: number;
  name: string;
  address: string;
  phone: string;
  active: boolean;
};

export function useBranches() {
  return useQuery({
    queryKey: ["branches"],
    queryFn: async () => {
      const { data, error } = await supabase.from("branches").select("*").order("name");
      if (error) throw error;
      return data as Branch[];
    },
  });
}

export const useSaveBranch = () => useSave<Draft<Branch>>("branches");

export type Category = { id: number; name: string; active: boolean };

export function useCategories() {
  return useQuery({
    queryKey: ["categories"],
    queryFn: async () => {
      const { data, error } = await supabase.from("categories").select("*").order("name");
      if (error) throw error;
      return data as Category[];
    },
  });
}

export const useSaveCategory = () => useSave<Draft<Category>>("categories");

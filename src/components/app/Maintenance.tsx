import { useState } from "react";
import { toast } from "sonner";
import {
  syncCarrierOnOpenOrders,
  useBranches,
  useCategories,
  useSaveCategory,
  type Category,
  useSaveBranch,
  type Branch,
  useCarriers,
  useMaterials,
  useSaveCarrier,
  useSaveMaterial,
  type Carrier,
  type Material,
} from "@/lib/db";
import { useQueryClient } from "@tanstack/react-query";
import { Card, Icon, Modal, btnGhost, btnPrimary, inputCls } from "./shared";
import { Labeled } from "./DeliveryFields";
import { UsersView } from "./Users";
import { CompanySettings } from "./CompanySettings";
import type { Session } from "@/lib/auth";

const errorText = (e: unknown) =>
  (e as { code?: string }).code === "23505"
    ? "Ya existe un registro con ese nombre o código."
    : (e as Error).message;

function Row({
  title,
  detail,
  active,
  onEdit,
  onToggle,
}: {
  title: string;
  detail: string;
  active: boolean;
  onEdit: () => void;
  onToggle: () => void;
}) {
  return (
    <Card
      className={`flex flex-wrap items-center justify-between gap-3 p-4 ${active ? "" : "opacity-60"}`}
    >
      <div className="min-w-0">
        <div className="font-semibold">
          {title}
          {!active && <span className="label-caps ml-2 text-muted-foreground">Inactivo</span>}
        </div>
        <div className="font-mono text-[11px] text-muted-foreground">{detail}</div>
      </div>
      <div className="flex gap-2">
        <button onClick={onEdit} className={btnGhost}>
          <Icon name="edit" className="text-[14px]" />
          Editar
        </button>
        <button onClick={onToggle} className={btnGhost}>
          {active ? "Desactivar" : "Activar"}
        </button>
      </div>
    </Card>
  );
}

function Actions({ onClose, busy }: { onClose: () => void; busy: boolean }) {
  return (
    <div className="flex justify-end gap-2">
      <button type="button" onClick={onClose} className={btnGhost}>
        Cancelar
      </button>
      <button type="submit" disabled={busy} className={btnPrimary}>
        Guardar
      </button>
    </div>
  );
}

function CarrierForm({ row, onClose }: { row: Partial<Carrier>; onClose: () => void }) {
  const save = useSaveCarrier();
  const qc = useQueryClient();
  const [f, setF] = useState({
    crew: row.crew ?? "",
    driver: row.driver ?? "",
    helper: row.helper ?? "",
    vehicle: row.vehicle ?? "",
    phone: row.phone ?? "",
  });
  const field = (k: keyof typeof f, label: string, required = false) => (
    <Labeled t={label}>
      <input
        required={required}
        pattern={required ? ".*\\S.*" : undefined}
        className={inputCls}
        value={f[k]}
        onChange={(e) => setF({ ...f, [k]: e.target.value })}
      />
    </Labeled>
  );
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim()])) as typeof f;
    try {
      await save.mutateAsync({ id: row.id, ...clean });
      if (row.id) {
        await syncCarrierOnOpenOrders({ ...(row as Carrier), ...clean });
        await qc.invalidateQueries({ queryKey: ["orders"] });
      }
      toast.success("Transportista guardado");
      onClose();
    } catch (err) {
      toast.error(errorText(err));
    }
  };
  return (
    <Modal
      title={row.id ? "Editar transportista" : "Nuevo transportista"}
      onClose={onClose}
      confirmOutsideClose="Se perderán los cambios sin guardar."
    >
      <form onSubmit={submit} className="flex flex-col gap-3">
        {field("crew", "Cuadrilla", true)}
        {field("driver", "Chofer", true)}
        {field("helper", "Auxiliar")}
        {field("vehicle", "Vehículo", true)}
        {field("phone", "Teléfono")}
        {row.id && (
          <p className="text-[13px] text-muted-foreground">
            Los cambios se aplican a las órdenes sin entregar. Las entregadas conservan sus datos.
          </p>
        )}
        <Actions onClose={onClose} busy={save.isPending} />
      </form>
    </Modal>
  );
}

function MaterialForm({ row, onClose }: { row: Partial<Material>; onClose: () => void }) {
  const save = useSaveMaterial();
  // Las inactivas no se ofrecen, salvo la que el material ya tiene.
  const options = (useCategories().data ?? []).filter((c) => c.active || c.name === row.category);
  const [name, setName] = useState(row.name ?? "");
  const [chosen, setCategory] = useState(row.category ?? "");
  const category = chosen || (options[0]?.name ?? "");
  const [sku, setSku] = useState(row.sku ?? "");
  const [weight, setWeight] = useState(row.weight_kg?.toString() ?? "");
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    save.mutate(
      {
        id: row.id,
        name: name.trim(),
        category,
        sku: sku.trim() || null,
        weight_kg: weight ? Number(weight) : null,
      },
      {
        onSuccess: () => {
          toast.success("Material guardado");
          onClose();
        },
        onError: (err) => toast.error(errorText(err)),
      },
    );
  };
  return (
    <Modal
      title={row.id ? "Editar material" : "Nuevo material"}
      onClose={onClose}
      confirmOutsideClose="Se perderán los cambios sin guardar."
    >
      <form onSubmit={submit} className="flex flex-col gap-3">
        <Labeled t="Nombre">
          <input
            required
            pattern=".*\S.*"
            className={inputCls}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Labeled>
        <Labeled t="Categoría">
          <select
            required
            className={inputCls}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {options.map((c) => (
              <option key={c.id}>{c.name}</option>
            ))}
          </select>
        </Labeled>
        <Labeled t="SKU (opcional)">
          <input className={inputCls} value={sku} onChange={(e) => setSku(e.target.value)} />
        </Labeled>
        <Labeled t="Peso en kg (opcional)">
          <input
            type="number"
            min="0.01"
            step="0.01"
            className={inputCls}
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
          />
        </Labeled>
        <Actions onClose={onClose} busy={save.isPending} />
      </form>
    </Modal>
  );
}

function BranchForm({ row, onClose }: { row: Partial<Branch>; onClose: () => void }) {
  const save = useSaveBranch();
  const [name, setName] = useState(row.name ?? "");
  const [address, setAddress] = useState(row.address ?? "");
  const [phone, setPhone] = useState(row.phone ?? "");
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    save.mutate(
      { id: row.id, name: name.trim(), address: address.trim(), phone: phone.trim() },
      {
        onSuccess: () => {
          toast.success("Sucursal guardada");
          onClose();
        },
        onError: (err) => toast.error(errorText(err)),
      },
    );
  };
  return (
    <Modal
      title={row.id ? "Editar sucursal" : "Nueva sucursal"}
      onClose={onClose}
      confirmOutsideClose="Se perderán los cambios sin guardar."
    >
      <form onSubmit={submit} className="flex flex-col gap-3">
        <Labeled t="Nombre">
          <input
            required
            pattern=".*\S.*"
            className={inputCls}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Labeled>
        <Labeled t="Dirección (opcional)">
          <input
            className={inputCls}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
        </Labeled>
        <Labeled t="Teléfono (opcional)">
          <input className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Labeled>
        {row.id && (
          <p className="text-[13px] text-muted-foreground">
            Si cambia el nombre, se actualiza en todos sus despachos.
          </p>
        )}
        <Actions onClose={onClose} busy={save.isPending} />
      </form>
    </Modal>
  );
}

function CategoryForm({ row, onClose }: { row: Partial<Category>; onClose: () => void }) {
  const save = useSaveCategory();
  const [name, setName] = useState(row.name ?? "");
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    save.mutate(
      { id: row.id, name: name.trim() },
      {
        onSuccess: () => {
          toast.success("Categoría guardada");
          onClose();
        },
        onError: (err) => toast.error(errorText(err)),
      },
    );
  };
  return (
    <Modal
      title={row.id ? "Editar categoría" : "Nueva categoría"}
      onClose={onClose}
      confirmOutsideClose="Se perderán los cambios sin guardar."
    >
      <form onSubmit={submit} className="flex flex-col gap-3">
        <Labeled t="Nombre">
          <input
            required
            pattern=".*\S.*"
            className={inputCls}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Labeled>
        {row.id && (
          <p className="text-[13px] text-muted-foreground">
            Si cambia el nombre, se actualiza en sus materiales y despachos.
          </p>
        )}
        <Actions onClose={onClose} busy={save.isPending} />
      </form>
    </Modal>
  );
}

const TABS = [
  { id: "carriers", label: "Transportistas", add: "Nuevo transportista" },
  { id: "materials", label: "Materiales", add: "Nuevo material" },
  { id: "categories", label: "Categorías", add: "Nueva categoría" },
  { id: "branches", label: "Sucursales", add: "Nueva sucursal" },
  { id: "users", label: "Usuarios", add: "" },
  { id: "company", label: "Empresa", add: "" },
] as const;
type Tab = (typeof TABS)[number]["id"];

export function MaintenanceView({ query, session }: { query: string; session: Session }) {
  const [tab, setTab] = useState<Tab>("carriers");
  const categories = useCategories();
  const saveCategory = useSaveCategory();
  const [category, setCategory] = useState<Partial<Category> | null>(null);
  const branches = useBranches();
  const saveBranch = useSaveBranch();
  const [branch, setBranch] = useState<Partial<Branch> | null>(null);
  const carriers = useCarriers();
  const materials = useMaterials();
  const saveCarrier = useSaveCarrier();
  const saveMaterial = useSaveMaterial();
  const [carrier, setCarrier] = useState<Partial<Carrier> | null>(null);
  const [material, setMaterial] = useState<Partial<Material> | null>(null);

  const q = query.trim().toLowerCase();
  const match = (...values: (string | null)[]) =>
    !q || values.some((v) => v?.toLowerCase().includes(q));
  const carrierRows = (carriers.data ?? []).filter((c) => match(c.crew, c.driver, c.vehicle));
  const materialRows = (materials.data ?? []).filter((m) => match(m.name, m.category, m.sku));
  const onError = (e: unknown) => toast.error(errorText(e));
  const categoryRows = (categories.data ?? []).filter((c) => match(c.name));
  const branchRows = (branches.data ?? []).filter((b) => match(b.name, b.address));
  const current = { carriers, materials, categories, branches, users: null, company: null }[tab];
  const count = {
    carriers: carrierRows,
    materials: materialRows,
    categories: categoryRows,
    branches: branchRows,
    users: [],
    company: [],
  }[tab].length;
  const add = {
    carriers: () => setCarrier({}),
    materials: () => setMaterial({}),
    branches: () => setBranch({}),
    categories: () => setCategory({}),
    users: undefined,
    company: undefined,
  }[tab];

  return (
    <div className="flex flex-col gap-4">
      <div data-tour="view-title">
        <h1 className="text-xl font-bold tracking-tight">Mantenimiento</h1>
        <p className="font-mono text-[11px] text-muted-foreground">
          Transportistas, materiales, categorías, sucursales, usuarios y empresa
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {TABS.map((t) => (
            <button
              data-tour={`tab-${t.id}`}
              key={t.id}
              onClick={() => setTab(t.id)}
              className={tab === t.id ? btnPrimary : btnGhost}
            >
              {t.label}
            </button>
          ))}
        </div>
        {add && (
          <button data-tour="maint-add" onClick={add} className={btnPrimary}>
            <Icon name="add" className="text-[16px]" />
            {TABS.find((t) => t.id === tab)!.add}
          </button>
        )}
      </div>
      <div data-tour="view-content" className="flex flex-col gap-3">
        {current?.isLoading && <p className="text-muted-foreground">Cargando…</p>}
        {current?.isError && (
          <p role="alert" className="text-warning-ink">
            No se pudo cargar el catálogo.
          </p>
        )}
        {tab === "company" && <CompanySettings token={session.token} />}
        {tab === "users" && <UsersView session={session} query={query} />}
        {tab === "categories" &&
          categoryRows.map((c) => (
            <Row
              key={c.id}
              title={c.name}
              detail={`${(materials.data ?? []).filter((m) => m.category === c.name).length} materiales`}
              active={c.active}
              onEdit={() => setCategory(c)}
              onToggle={() => saveCategory.mutate({ id: c.id, active: !c.active }, { onError })}
            />
          ))}
        {tab === "branches" &&
          branchRows.map((b) => (
            <Row
              key={b.id}
              title={b.name}
              detail={[b.address, b.phone].filter(Boolean).join(" • ")}
              active={b.active}
              onEdit={() => setBranch(b)}
              onToggle={() => saveBranch.mutate({ id: b.id, active: !b.active }, { onError })}
            />
          ))}
        {tab === "carriers" &&
          carrierRows.map((c) => (
            <Row
              key={c.id}
              title={c.crew}
              detail={[c.driver, c.helper && `Aux. ${c.helper}`, c.vehicle, c.phone]
                .filter(Boolean)
                .join(" • ")}
              active={c.active}
              onEdit={() => setCarrier(c)}
              onToggle={() => saveCarrier.mutate({ id: c.id, active: !c.active }, { onError })}
            />
          ))}
        {tab === "materials" &&
          materialRows.map((m) => (
            <Row
              key={m.id}
              title={m.name}
              detail={[m.category, m.sku, m.weight_kg && `${m.weight_kg} kg`]
                .filter(Boolean)
                .join(" • ")}
              active={m.active}
              onEdit={() => setMaterial(m)}
              onToggle={() => saveMaterial.mutate({ id: m.id, active: !m.active }, { onError })}
            />
          ))}
        {current && !current.isLoading && !current.isError && count === 0 && (
          <p className="text-muted-foreground">Sin resultados.</p>
        )}
      </div>
      {carrier && <CarrierForm row={carrier} onClose={() => setCarrier(null)} />}
      {category && <CategoryForm row={category} onClose={() => setCategory(null)} />}
      {branch && <BranchForm row={branch} onClose={() => setBranch(null)} />}
      {material && <MaterialForm row={material} onClose={() => setMaterial(null)} />}
    </div>
  );
}

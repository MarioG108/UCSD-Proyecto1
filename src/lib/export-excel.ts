import type { Novelty, Order } from "./db";
import { dashboardData } from "./dashboard-data";

type Value = string | number;

// Una hoja: encabezado en negrita y una fila por registro.
function sheet(header: string[], rows: Value[][]) {
  return {
    data: [
      header.map((value) => ({ value, fontWeight: "bold" as const })),
      ...rows.map((r) =>
        r.map((value) =>
          typeof value === "number" ? { value, type: Number } : { value, type: String },
        ),
      ),
    ],
    columns: header.map((h, i) => ({
      width: Math.min(60, Math.max(h.length, ...rows.map((r) => String(r[i]).length)) + 2),
    })),
  };
}

export async function exportDashboard(
  orders: Order[],
  novelties: Novelty[],
  branch: string,
  otd: number,
) {
  const { default: writeXlsxFile } = await import("write-excel-file");
  const d = dashboardData(orders, novelties);
  const date = (v: string | null) => (v ? new Date(v).toLocaleString("es-DO") : "");
  const series = (rows: { label: string; value: number }[], group: string) =>
    rows.map((r) => [group, r.label, r.value]);

  const sheets = {
    Resumen: sheet(
      ["Grupo", "Indicador", "Valor"],
      [
        ["General", "Sucursal", branch],
        ["General", "Generado", new Date().toLocaleString("es-DO")],
        ["General", "Puntualidad OTD (%, referencial)", otd],
        ["General", "Despachos", orders.length],
        ...series(d.byStatus, "Por estado"),
        ...series(d.byBranch, "Por sucursal"),
        ...series(d.byNovelty, "Novedades abiertas"),
      ],
    ),
    Cuadrillas: sheet(
      ["Cuadrilla", "Entregadas", "Pendientes", "Con novedad"],
      d.byCrew.map((c) => [c.label, c.delivered, c.pending, c.issues]),
    ),
    Despachos: sheet(
      [
        "Orden",
        "Artículo",
        "Categoría",
        "Estado",
        "Cliente",
        "Dirección",
        "Teléfono",
        "Sucursal",
        "Cuadrilla",
        "Chofer",
        "Vehículo",
        "Creado",
        "Entregado",
      ],
      orders.map((o) => [
        o.id,
        o.item,
        o.category,
        o.status,
        o.client,
        o.address,
        o.phone,
        o.branch,
        o.crew,
        o.driver,
        o.vehicle,
        date(o.created_at),
        date(o.delivered_at),
      ]),
    ),
    Novedades: sheet(
      ["Orden", "Tipo", "Descripción", "Resuelta", "Fecha"],
      novelties.map((n) => [
        n.order_id,
        n.type,
        n.description,
        n.resolved ? "Sí" : "No",
        date(n.created_at),
      ]),
    ),
  };

  const list = Object.values(sheets);
  await writeXlsxFile(
    list.map((s) => s.data),
    {
      sheets: Object.keys(sheets),
      columns: list.map((s) => s.columns),
      fileName: `indicadores-${new Date().toISOString().slice(0, 10)}.xlsx`,
    },
  );
}

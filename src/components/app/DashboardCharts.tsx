import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import type { Novelty, Order } from "@/lib/db";
import { dashboardData } from "@/lib/dashboard-data";
import { exportDashboard } from "@/lib/export-excel";
import { Card, Icon, btnPrimary } from "./shared";

// Paleta categórica validada (daltonismo) sobre el fondo de las tarjetas.
const SERIES = [
  { key: "delivered", label: "Entregadas", color: "#2a78d6" },
  { key: "pending", label: "Pendientes", color: "#1baf7a" },
  { key: "issues", label: "Con novedad", color: "#eda100" },
] as const;

function ChartCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="flex flex-col gap-3 p-5">
      <h2 className="text-base font-semibold">{title}</h2>
      {children}
    </Card>
  );
}

function Row({ label, total, children }: { label: string; total: string; children: ReactNode }) {
  return (
    <li className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-3 text-[13px]">
      <span className="truncate" title={label}>
        {label}
      </span>
      <span className="flex h-3 gap-0.5">{children}</span>
      <span className="font-mono text-[11px] tabular-nums text-muted-foreground">{total}</span>
    </li>
  );
}

/** Barras horizontales de una sola serie, con el valor escrito junto a cada una. */
function Bars({ data }: { data: { label: string; value: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <ul className="flex flex-col gap-2">
      {data.map((d) => (
        <Row key={d.label} label={d.label} total={String(d.value)}>
          <span
            title={`${d.label}: ${d.value}`}
            className="h-full rounded-r bg-primary hover:brightness-110"
            style={{ width: `${(d.value / max) * 100}%` }}
          />
        </Row>
      ))}
    </ul>
  );
}

function CrewBars({ data }: { data: ReturnType<typeof dashboardData>["byCrew"] }) {
  const max = Math.max(1, ...data.map((d) => d.delivered + d.pending + d.issues));
  return (
    <>
      <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground">
        {SERIES.map((s) => (
          <span key={s.key} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
            {s.label}
          </span>
        ))}
      </div>
      <ul className="flex flex-col gap-2">
        {data.map((d) => (
          <Row key={d.label} label={d.label} total={`${d.delivered} · ${d.pending} · ${d.issues}`}>
            {SERIES.filter((s) => d[s.key] > 0).map((s) => (
              <span
                key={s.key}
                title={`${d.label} · ${s.label}: ${d[s.key]}`}
                className="h-full last:rounded-r hover:brightness-110"
                style={{ width: `${(d[s.key] / max) * 100}%`, background: s.color }}
              />
            ))}
          </Row>
        ))}
      </ul>
    </>
  );
}

export function DashboardCharts({
  orders,
  novelties,
  branch,
  otd,
}: {
  orders: Order[];
  novelties: Novelty[];
  branch: string;
  otd: number;
}) {
  const [busy, setBusy] = useState(false);
  const data = dashboardData(orders, novelties);
  const download = async () => {
    setBusy(true);
    try {
      await exportDashboard(orders, novelties, branch, otd);
      toast.success("Excel descargado");
    } catch {
      toast.error("No se pudo generar el Excel");
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <div className="flex justify-end">
        <button onClick={download} disabled={busy} className={btnPrimary}>
          <Icon name="download" className="text-[16px]" />
          Exportar a Excel
        </button>
      </div>
      <section data-tour="charts" className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        <ChartCard title="Despachos por estado">
          <Bars data={data.byStatus} />
        </ChartCard>
        <ChartCard title="Despachos por sucursal">
          <Bars data={data.byBranch} />
        </ChartCard>
        <ChartCard title="Carga por cuadrilla">
          <CrewBars data={data.byCrew} />
        </ChartCard>
        <ChartCard title="Novedades abiertas por tipo">
          <Bars data={data.byNovelty} />
        </ChartCard>
      </section>
    </>
  );
}

import { NOVELTY_TYPES, STATUSES, type Novelty, type Order } from "./db";

const count = <T>(rows: T[], test: (r: T) => boolean) => rows.filter(test).length;

/** Series de los gráficos del Dashboard (las mismas que se exportan a Excel). */
export function dashboardData(orders: Order[], novelties: Novelty[]) {
  const open = novelties.filter((n) => !n.resolved);
  const unique = (values: string[]) => [...new Set(values)].sort();
  return {
    byStatus: STATUSES.map((s) => ({ label: s, value: count(orders, (o) => o.status === s) })),
    byBranch: unique(orders.map((o) => o.branch)).map((b) => ({
      label: b,
      value: count(orders, (o) => o.branch === b),
    })),
    byNovelty: NOVELTY_TYPES.map((t) => ({ label: t, value: count(open, (n) => n.type === t) })),
    byCrew: unique(orders.map((o) => o.crew)).map((crew) => {
      const mine = orders.filter((o) => o.crew === crew);
      const delivered = count(mine, (o) => o.status === "Entregado conforme");
      const issues = count(mine, (o) => o.status === "Novedad en ruta");
      return { label: crew, delivered, pending: mine.length - delivered - issues, issues };
    }),
  };
}

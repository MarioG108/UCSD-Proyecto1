import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "./supabase";

export type Settings = { company_name: string; subtitle: string; logo_url: string };

// Valores neutros mientras carga o si la base no responde.
const FALLBACK: Settings = { company_name: "", subtitle: "Control de Despachos", logo_url: "" };

export async function fetchSettings(): Promise<Settings> {
  const { data, error } = await supabase
    .from("app_settings")
    .select("company_name, subtitle, logo_url")
    .single();
  if (error) throw error;
  return data as Settings;
}

export function useSettings() {
  const q = useQuery({ queryKey: ["settings"], queryFn: fetchSettings });
  return { settings: q.data ?? FALLBACK, loaded: Boolean(q.data) };
}

export function useSaveSettings(token: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (s: Settings) => {
      const { error } = await supabase.rpc("app_save_settings", {
        p_token: token,
        p_company: s.company_name,
        p_subtitle: s.subtitle,
        p_logo: s.logo_url,
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["settings"] }),
  });
}

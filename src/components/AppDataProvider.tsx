"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type {
  CrmStore,
  DashboardKpis,
  EntityFilter,
  EntityPerformance,
} from "@/lib/types";

type PipelineStage = { stage: string; count: number; valueMyr: number };

type Bootstrap = {
  store: CrmStore;
  kpis: DashboardKpis;
  entities: EntityPerformance[];
  pipelineByStage: PipelineStage[];
};

type AppDataContextValue = {
  entity: EntityFilter;
  setEntity: (entity: EntityFilter) => void;
  data: Bootstrap | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
};

const AppDataContext = createContext<AppDataContextValue | null>(null);

export function AppDataProvider({ children }: { children: React.ReactNode }) {
  const [entity, setEntityState] = useState<EntityFilter>("all");
  const [data, setData] = useState<Bootstrap | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const saved = window.localStorage.getItem("hg-entity-filter") as EntityFilter | null;
    if (saved) setEntityState(saved);
  }, []);

  const setEntity = useCallback((next: EntityFilter) => {
    setEntityState(next);
    window.localStorage.setItem("hg-entity-filter", next);
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/bootstrap?entity=${entity}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Unable to load operations data");
      const json = (await response.json()) as Bootstrap;
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load data");
    } finally {
      setLoading(false);
    }
  }, [entity]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const value = useMemo(
    () => ({ entity, setEntity, data, loading, error, refresh }),
    [entity, setEntity, data, loading, error, refresh],
  );

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error("useAppData must be used within AppDataProvider");
  return ctx;
}

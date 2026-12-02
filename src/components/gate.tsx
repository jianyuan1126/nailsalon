"use client";

import { createContext, startTransition, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, api, loginPath, needsLogin } from "@/lib/api-client";

type GateValue = {
  locked: boolean;
  setLocked: (locked: boolean) => void;
};

const GateContext = createContext<GateValue | null>(null);

export function GateProvider({ children }: { children: React.ReactNode }) {
  const [locked, setLocked] = useState(false);
  return <GateContext.Provider value={{ locked, setLocked }}>{children}</GateContext.Provider>;
}

export function useGate(): GateValue {
  const value = useContext(GateContext);
  if (!value) throw new Error("useGate must be used inside GateProvider");
  return value;
}

type QueryState<T> = {
  path: string;
  data: T | null;
  error: string | null;
  loading: boolean;
};

export function useQuery<T>(path: string) {
  const { setLocked } = useGate();
  const router = useRouter();
  const [state, setState] = useState<QueryState<T>>({
    path,
    data: null,
    error: null,
    loading: true,
  });

  const shown = state.path === path ? state : { path, data: null, error: null, loading: true };

  const reload = useCallback(async () => {
    startTransition(() => {
      setState((current) => ({ ...current, path, loading: true, error: null }));
    });
    try {
      const next = await api<T>(path);
      startTransition(() => {
        setState({ path, data: next, error: null, loading: false });
      });
    } catch (err) {
      if (needsLogin(err)) {
        router.push(loginPath());
        return;
      }
      startTransition(() => {
        if (err instanceof ApiError && err.status === 401) {
          setLocked(true);
          setState((current) => ({ ...current, path, loading: false }));
          return;
        }
        setState({
          path,
          data: null,
          loading: false,
          error: err instanceof ApiError ? err.message : "网络不太稳，请再试一次",
        });
      });
    }
  }, [path, router, setLocked]);

  useEffect(() => {
    let cancelled = false;
    api<T>(path)
      .then((next) => {
        if (cancelled) return;
        startTransition(() => {
          setState({ path, data: next, error: null, loading: false });
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (needsLogin(err)) {
          router.push(loginPath());
          return;
        }
        startTransition(() => {
          if (err instanceof ApiError && err.status === 401) {
            setLocked(true);
            setState((current) => ({ ...current, path, loading: false }));
            return;
          }
          setState({
            path,
            data: null,
            loading: false,
            error: err instanceof ApiError ? err.message : "网络不太稳，请再试一次",
          });
        });
      });
    return () => {
      cancelled = true;
    };
  }, [path, router, setLocked]);

  return { data: shown.data, error: shown.error, loading: shown.loading, reload };
}

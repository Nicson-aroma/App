"use client";

import { useEffect, useState } from "react";
import { fetchAdminJson } from "../../lib/admin-api";
import { useAdminAuth } from "./admin-auth-provider";

export function useAdminQuery<T>(path: string) {
  const { getToken } = useAdminAuth();
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    async function run() {
      try {
        setLoading(true);
        setError(null);
        const token = await getToken();
        const result = await fetchAdminJson<T>(path, { token });
        if (mounted) {
          setData(result);
        }
      } catch (queryError) {
        if (mounted) {
          setError(
            queryError instanceof Error
              ? queryError.message
              : "Request failed.",
          );
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    run();
    return () => {
      mounted = false;
    };
  }, [getToken, path]);

  return { data, loading, error, setData };
}


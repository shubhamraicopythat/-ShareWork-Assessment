"use client";

import { useEffect } from "react";
import { refreshSession } from "@/lib/auth";

/** Mount once in the app layout to hydrate the client session store. */
export function SessionRefresh() {
  useEffect(() => {
    void refreshSession();

    const onStorage = (e: StorageEvent) => {
      if (e.key === "sw_access_token") {
        void refreshSession();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  return null;
}
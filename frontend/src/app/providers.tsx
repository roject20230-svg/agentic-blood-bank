/**
 * App-wide providers that do not depend on the URL: data fetching (TanStack
 * Query) and animation settings. Language-dependent providers (i18n, toasts)
 * live in LangRoute because the language comes from the URL.
 */
import { QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { MotionProvider } from "@/design-system";
import { createQueryClient } from "@/lib/query-client";

export function AppProviders({ children }: { children: ReactNode }) {
  // useState so the client is created once per app, not on every render.
  const [queryClient] = useState(createQueryClient);
  return (
    <QueryClientProvider client={queryClient}>
      <MotionProvider>{children}</MotionProvider>
    </QueryClientProvider>
  );
}

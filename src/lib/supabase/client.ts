import { createBrowserClient } from "@supabase/ssr";
import { requireSupabasePublicEnvironment } from "./env";

export function createClient() {
  const { url, publishableKey } = requireSupabasePublicEnvironment();

  return createBrowserClient(url, publishableKey);
}

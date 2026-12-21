export type SupabasePublicEnvironment = {
  url: string;
  publishableKey: string;
};

export function getSupabasePublicEnvironment(): SupabasePublicEnvironment | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !publishableKey) return null;

  return { url, publishableKey };
}

export function hasSupabasePublicEnvironment(): boolean {
  return getSupabasePublicEnvironment() !== null;
}

export function requireSupabasePublicEnvironment(): SupabasePublicEnvironment {
  const environment = getSupabasePublicEnvironment();

  if (!environment) {
    throw new Error(
      "Supabase is not configured. Copy .env.example to .env.local and add your project URL and publishable key."
    );
  }

  return environment;
}

import { createClient } from "./client";

/**
 * Creates a lightweight Supabase anonymous identity for a host or participant.
 * Anonymous sign-ins must be enabled in the Supabase Auth project settings.
 */
export async function ensureAnonymousSession(): Promise<string> {
  const supabase = createClient();

  const {
    data: { session },
    error: sessionError
  } = await supabase.auth.getSession();

  if (sessionError) throw sessionError;
  if (session?.user) return session.user.id;

  const { data, error } = await supabase.auth.signInAnonymously();

  if (error) throw error;
  if (!data.user) {
    throw new Error("Supabase did not return an anonymous user.");
  }

  return data.user.id;
}

import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { requireSupabasePublicEnvironment } from "./env";

export async function updateSession(request: NextRequest) {
  const { url, publishableKey } = requireSupabasePublicEnvironment();

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });

        supabaseResponse = NextResponse.next({ request });

        cookiesToSet.forEach(({ name, value, options }) => {
          supabaseResponse.cookies.set(name, value, options);
        });

        Object.entries(headers).forEach(([name, value]) => {
          supabaseResponse.headers.set(name, value);
        });
      }
    }
  });

  // Refresh/verify the cookie session. Never use getSession() as server-side
  // proof of identity; getClaims() validates the token signature.
  await supabase.auth.getClaims();

  return supabaseResponse;
}

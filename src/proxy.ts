import { NextResponse, type NextRequest } from "next/server";
import { hasSupabasePublicEnvironment } from "@/lib/supabase/env";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  // The repository remains runnable before a Supabase project is configured.
  if (!hasSupabasePublicEnvironment()) {
    return NextResponse.next({ request });
  }

  return updateSession(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"
  ]
};

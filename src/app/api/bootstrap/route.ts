import { NextResponse } from "next/server";
import { getRotaSnapshot } from "@/lib/supabase-rest";

function errorResponse(error: unknown) {
  const message = error instanceof Error ? error.message : "Supabase is unavailable.";
  const status = message.includes("not configured") ? 503 : 502;
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET() {
  try {
    const result = await getRotaSnapshot();
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}

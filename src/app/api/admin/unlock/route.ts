import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

const sessionCookie = "myrota_admin";
const cookieOptions = {
  httpOnly: true,
  sameSite: "strict" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60,
};

function matches(left: string, right: string) {
  const leftHash = createHash("sha256").update(left).digest();
  const rightHash = createHash("sha256").update(right).digest();
  return timingSafeEqual(leftHash, rightHash);
}

function sessionToken(password: string) {
  return createHmac("sha256", password).update("myrota-admin-session-v1").digest("hex");
}

function missingConfiguration() {
  return NextResponse.json({ authorized: false, error: "Admin access is not configured." }, { status: 503, headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: NextRequest) {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return missingConfiguration();
  const token = request.cookies.get(sessionCookie)?.value ?? "";
  return NextResponse.json({ authorized: matches(token, sessionToken(password)) }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return missingConfiguration();

  let suppliedPassword = "";
  try {
    const body: unknown = await request.json();
    if (body && typeof body === "object" && "password" in body && typeof body.password === "string") suppliedPassword = body.password;
  } catch {
    return NextResponse.json({ authorized: false }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  if (!matches(suppliedPassword, password)) {
    return NextResponse.json({ authorized: false }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }

  const response = NextResponse.json({ authorized: true }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set(sessionCookie, sessionToken(password), cookieOptions);
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ authorized: false }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set(sessionCookie, "", { ...cookieOptions, maxAge: 0 });
  return response;
}

import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { callRotaSheet } from "@/lib/google-sheets";

const shiftCodes = new Set(["A", "B", "C", "PL", "RH", "CH", "HD", "WS", "W"]);
const maxEmployeeId = 999;
const keyPattern = /^(\d{4}-\d{2}-\d{2})_(\d{1,3})$/;

function isAdmin(request: NextRequest) {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return false;
  const expected = createHmac("sha256", password).update("myrota-admin-session-v1").digest("hex");
  const token = request.cookies.get("myrota_admin")?.value ?? "";
  const expectedHash = createHash("sha256").update(expected).digest();
  const tokenHash = createHash("sha256").update(token).digest();
  return timingSafeEqual(expectedHash, tokenHash);
}

function errorResponse(error: unknown) {
  const message = error instanceof Error ? error.message : "Google Sheets is unavailable.";
  const status = message.includes("not configured") ? 503 : 502;
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

function validAssignments(value: unknown): value is Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return Object.entries(value).every(([key, code]) => {
    const match = keyPattern.exec(key);
    return Boolean(match && Number(match[2]) >= 1 && Number(match[2]) <= maxEmployeeId && typeof code === "string" && shiftCodes.has(code));
  });
}

export async function GET() {
  try {
    const result = await callRotaSheet({ action: "read" });
    return NextResponse.json({ assignments: result.assignments ?? {}, screenShares: result.screenShares ?? {}, initialized: Object.keys(result.assignments ?? {}).length > 0 }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  if (!isAdmin(request)) return NextResponse.json({ error: "Admin access required." }, { status: 401 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON." }, { status: 400 }); }
  if (!body || typeof body !== "object" || !("assignments" in body) || !validAssignments(body.assignments)) {
    return NextResponse.json({ error: "Invalid rota data." }, { status: 400 });
  }
  const people = "people" in body && Array.isArray(body.people) ? body.people as Array<{ id: number; name: string; team: "Support" | "Development" }> : [];
  try {
    await callRotaSheet({ action: "initialize", assignments: body.assignments, people });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: NextRequest) {
  if (!isAdmin(request)) return NextResponse.json({ error: "Admin access required." }, { status: 401 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON." }, { status: 400 }); }
  if (!body || typeof body !== "object" || !("key" in body) || typeof body.key !== "string" || !("shiftCode" in body) || typeof body.shiftCode !== "string") {
    return NextResponse.json({ error: "Invalid shift update." }, { status: 400 });
  }
  const match = keyPattern.exec(body.key);
  if (!match || Number(match[2]) < 1 || Number(match[2]) > maxEmployeeId || !shiftCodes.has(body.shiftCode)) {
    return NextResponse.json({ error: "Invalid team member, date, or shift." }, { status: 400 });
  }
  const personName = "name" in body && typeof body.name === "string" ? body.name.slice(0, 80) : "";
  const team = "team" in body && (body.team === "Support" || body.team === "Development") ? body.team : undefined;
  try {
    await callRotaSheet({ action: "set", key: body.key, shiftCode: body.shiftCode, name: personName, team });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: NextRequest) {
  if (!isAdmin(request)) return NextResponse.json({ error: "Admin access required." }, { status: 401 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON." }, { status: 400 }); }
  if (!body || typeof body !== "object" || !("assignments" in body) || !validAssignments(body.assignments) || Object.keys(body.assignments).length === 0 || Object.keys(body.assignments).length > maxEmployeeId * 31) {
    return NextResponse.json({ error: "Invalid bulk rota data." }, { status: 400 });
  }
  const people = "people" in body && Array.isArray(body.people)
    ? body.people.filter((person): person is { id: number; name: string; team: "Support" | "Development" } => Boolean(
      person && typeof person === "object" && "id" in person && Number.isInteger(person.id) && "name" in person && typeof person.name === "string" && "team" in person && (person.team === "Support" || person.team === "Development"),
    )).map((person) => ({ ...person, name: person.name.slice(0, 80) }))
    : [];
  try {
    await callRotaSheet({ action: "batch", assignments: body.assignments, people });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: NextRequest) {
  if (!isAdmin(request)) return NextResponse.json({ error: "Admin access required." }, { status: 401 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON." }, { status: 400 }); }
  if (!body || typeof body !== "object" || !("confirm" in body)) {
    return NextResponse.json({ error: "Invalid clear request." }, { status: 400 });
  }

  if (body.confirm === "clear-all") {
    if ("keys" in body) return NextResponse.json({ error: "Clear all does not accept selected keys." }, { status: 400 });
    try {
      const result = await callRotaSheet({ action: "clear", confirm: "clear-all" });
      return NextResponse.json({ ok: true, assignments: result.assignments ?? {} }, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
      return errorResponse(error);
    }
  }

  if (body.confirm !== "clear-selected" || !("keys" in body) || !Array.isArray(body.keys) || body.keys.length > maxEmployeeId * 31) {
    return NextResponse.json({ error: "Invalid selected clear request." }, { status: 400 });
  }
  const keys = body.keys;
  if (!keys.every((key) => {
    if (typeof key !== "string") return false;
    const match = keyPattern.exec(key);
    return Boolean(match && Number(match[2]) >= 1 && Number(match[2]) <= maxEmployeeId);
  })) {
    return NextResponse.json({ error: "Invalid rota key." }, { status: 400 });
  }
  try {
    const result = await callRotaSheet({ action: "clear", confirm: "clear-selected", keys: [...new Set(keys as string[])] });
    return NextResponse.json({ ok: true, assignments: result.assignments ?? {} }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}

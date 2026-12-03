import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getTeamState, saveTeamRoster, setRotaAssignmentMap, type TeamMember } from "@/lib/supabase-rest";

const maxEmployeeId = 999;
const keyPattern = /^(\d{4}-\d{2}-\d{2})_(\d{1,3})$/;
const shiftCodes = new Set(["A", "B", "C", "PL", "RH", "CH", "HD", "WS", "W"]);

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
  const message = error instanceof Error ? error.message : "Supabase is unavailable.";
  const status = message.includes("not configured") ? 503 : 502;
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

function validMembers(value: unknown): value is TeamMember[] {
  if (!Array.isArray(value) || value.length > maxEmployeeId) return false;
  const ids = new Set<number>();
  const names = new Set<string>();
  return value.every((item) => {
    if (!item || typeof item !== "object" || !("id" in item) || !Number.isInteger(item.id) || Number(item.id) < 1 || Number(item.id) > maxEmployeeId || !("name" in item) || typeof item.name !== "string" || !("team" in item) || (item.team !== "Support" && item.team !== "Development")) return false;
    const name = item.name.trim();
    const normalizedName = name.toLocaleLowerCase();
    if (!name || name.length > 80 || ids.has(Number(item.id)) || names.has(normalizedName)) return false;
    ids.add(Number(item.id));
    names.add(normalizedName);
    return true;
  });
}

function validNextId(value: unknown, members: TeamMember[]) {
  const largestId = Math.max(21, ...members.map(({ id }) => id));
  return Number.isInteger(value) && Number(value) >= largestId + 1 && Number(value) <= maxEmployeeId + 1;
}

function validAssignments(value: unknown): value is Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return Object.entries(value).every(([key, code]) => {
    const match = keyPattern.exec(key);
    return Boolean(match && Number(match[2]) > 21 && Number(match[2]) <= maxEmployeeId && typeof code === "string" && shiftCodes.has(code));
  });
}

export async function GET() {
  try {
    const result = await getTeamState();
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  if (!isAdmin(request)) return NextResponse.json({ error: "Admin access required." }, { status: 401 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON." }, { status: 400 }); }
  if (!body || typeof body !== "object" || !("members" in body) || !validMembers(body.members) || !("nextId" in body) || !validNextId(body.nextId, body.members)) {
    return NextResponse.json({ error: "Invalid team roster." }, { status: 400 });
  }
  const assignmentsValue: unknown = "assignments" in body && body.assignments !== undefined ? body.assignments : {};
  if (!validAssignments(assignmentsValue)) {
    return NextResponse.json({ error: "Invalid imported team shifts." }, { status: 400 });
  }
  const assignments = assignmentsValue as Record<string, string>;
  if (Object.keys(assignments).length > maxEmployeeId * 31) {
    return NextResponse.json({ error: "Invalid imported team shifts." }, { status: 400 });
  }
  try {
    const current = await getTeamState();
    if (current.initialized) {
      return NextResponse.json({ ok: true, ...current, created: false }, { headers: { "Cache-Control": "no-store" } });
    }
    await saveTeamRoster(body.members, Number(body.nextId), true);
    if (Object.keys(assignments).length) await setRotaAssignmentMap(assignments, body.members);
    return NextResponse.json({ ok: true, members: body.members, nextId: Number(body.nextId), initialized: true, created: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: NextRequest) {
  if (!isAdmin(request)) return NextResponse.json({ error: "Admin access required." }, { status: 401 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON." }, { status: 400 }); }
  if (!body || typeof body !== "object" || !("members" in body) || !validMembers(body.members) || !("nextId" in body) || !validNextId(body.nextId, body.members)) {
    return NextResponse.json({ error: "Invalid team roster." }, { status: 400 });
  }
  try {
    const current = await getTeamState();
    const largestId = body.members.reduce((largest, member) => Math.max(largest, member.id), 21);
    const nextId = Math.max(Number(body.nextId), current.nextId, largestId + 1);
    await saveTeamRoster(body.members, nextId, true);
    return NextResponse.json({ ok: true, members: body.members, nextId, initialized: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}

type TeamName = "Support" | "Development";
export type TeamMember = { id: number; name: string; team: TeamName };
type AssignmentRow = { work_date: string; employee_id: number; shift_code: string; member_name?: string | null; team?: TeamName | null };
type ScreenShareRow = { work_date: string; presenter: string };
type RotaSettingsRow = { id: number; team_initialized: boolean; next_employee_id: number };

const pageSize = 1000;

function config() {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Supabase server credentials are not configured.");
  return { url, key };
}

function headers(extra: Record<string, string> = {}) {
  const { key } = config();
  const result: Record<string, string> = { apikey: key, "Content-Type": "application/json", ...extra };
  if (!key.startsWith("sb_secret_")) result.Authorization = `Bearer ${key}`;
  return result;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { url } = config();
  const response = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: headers(init.headers as Record<string, string> | undefined),
    cache: "no-store",
  });
  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(`Supabase request failed (${response.status}): ${details.slice(0, 400)}`);
  }
  if (response.status === 204) return undefined as T;
  const responseBody = await response.text();
  if (!responseBody.trim()) return undefined as T;
  return JSON.parse(responseBody) as T;
}

async function readAllRows<T>(table: string, columns: string, order: string): Promise<T[]> {
  const rows: T[] = [];
  for (let start = 0; ; start += pageSize) {
    const page = await request<T[]>(`${table}?select=${columns}&order=${order}`, {
      method: "GET",
      headers: { Range: `${start}-${start + pageSize - 1}`, "Range-Unit": "items" },
    });
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

async function upsertRows(table: string, rows: unknown[], conflict: string) {
  for (let offset = 0; offset < rows.length; offset += 500) {
    const batch = rows.slice(offset, offset + 500);
    await request(`${table}?on_conflict=${encodeURIComponent(conflict)}`, {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify(batch),
    });
  }
}

async function deleteWithFilter(table: string, filter: string) {
  const params = new URLSearchParams(filter);
  await request(`${table}?${params}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
}

export async function getRotaSnapshot() {
  const [members, assignmentRows, screenShareRows, settings] = await Promise.all([
    readAllRows<TeamMember>("team_members", "id,name,team", "id.asc"),
    readAllRows<AssignmentRow>("rota_assignments", "work_date,employee_id,shift_code", "work_date.asc,employee_id.asc"),
    readAllRows<ScreenShareRow>("screen_share_assignments", "work_date,presenter", "work_date.asc"),
    request<RotaSettingsRow[]>("rota_settings?select=id,team_initialized,next_employee_id&id=eq.1"),
  ]);
  const assignmentMap: Record<string, string> = {};
  assignmentRows.forEach((row) => { assignmentMap[`${row.work_date}_${row.employee_id}`] = row.shift_code; });
  const screenShares: Record<string, string> = {};
  screenShareRows.forEach((row) => { screenShares[row.work_date] = row.presenter; });
  const setting = settings[0];
  return {
    members,
    nextId: setting?.next_employee_id ?? 22,
    initialized: Boolean(setting?.team_initialized || members.length),
    assignments: assignmentMap,
    screenShares,
  };
}

export async function getTeamState() {
  const [members, settings] = await Promise.all([
    readAllRows<TeamMember>("team_members", "id,name,team", "id.asc"),
    request<RotaSettingsRow[]>("rota_settings?select=id,team_initialized,next_employee_id&id=eq.1"),
  ]);
  const setting = settings[0];
  return { members, nextId: setting?.next_employee_id ?? 22, initialized: Boolean(setting?.team_initialized || members.length) };
}

export async function upsertRotaAssignments(rows: AssignmentRow[]) {
  await upsertRows("rota_assignments", rows, "work_date,employee_id");
}

function assignmentRowsFromMap(assignments: Record<string, string>, members: TeamMember[], existing: AssignmentRow[] = []): AssignmentRow[] {
  const memberById = new Map(members.map((member) => [member.id, member]));
  const existingByKey = new Map(existing.map((row) => [`${row.work_date}_${row.employee_id}`, row]));
  return Object.entries(assignments).map(([key, shift_code]) => {
    const match = /^(\d{4}-\d{2}-\d{2})_(\d{1,3})$/.exec(key);
    if (!match) throw new Error("Invalid rota assignment key.");
    const work_date = match[1];
    const employee_id = Number(match[2]);
    const member = memberById.get(employee_id);
    const previous = existingByKey.get(key);
    return {
      work_date,
      employee_id,
      shift_code,
      member_name: member?.name ?? previous?.member_name ?? null,
      team: member?.team ?? previous?.team ?? null,
    };
  });
}

export async function initializeRotaIfEmpty(assignments: Record<string, string>, members: TeamMember[]) {
  const existing = await request<Array<{ employee_id: number }>>("rota_assignments?select=employee_id&limit=1");
  if (existing.length) return;
  await upsertRotaAssignments(assignmentRowsFromMap(assignments, members));
}

export async function setRotaAssignment(key: string, shiftCode: string, name: string, team?: TeamName) {
  const match = /^(\d{4}-\d{2}-\d{2})_(\d{1,3})$/.exec(key);
  if (!match) throw new Error("Invalid rota assignment key.");
  await upsertRotaAssignments([{
    work_date: match[1],
    employee_id: Number(match[2]),
    shift_code: shiftCode,
    member_name: name || null,
    team: team ?? null,
  }]);
}

export async function setRotaAssignmentMap(assignments: Record<string, string>, members: TeamMember[]) {
  const existing = await readAllRows<AssignmentRow>("rota_assignments", "work_date,employee_id,shift_code,member_name,team", "work_date.asc,employee_id.asc");
  await upsertRotaAssignments(assignmentRowsFromMap(assignments, members, existing));
}

export async function clearRotaAssignments(keys?: Array<{ date: string; employeeId: number }>) {
  if (!keys) {
    await deleteWithFilter("rota_assignments", "work_date=gte.0001-01-01");
    return;
  }
  for (let offset = 0; offset < keys.length; offset += 50) {
    const predicates = keys.slice(offset, offset + 50).map(({ date, employeeId }) => `and(work_date.eq.${date},employee_id.eq.${employeeId})`);
    await deleteWithFilter("rota_assignments", `or=(${predicates.join(",")})`);
  }
}

export async function saveTeamRoster(members: TeamMember[], nextId: number, initialized = true) {
  await upsertRows("team_members", members, "id");
  await upsertRows("rota_settings", [{ id: 1, team_initialized: initialized, next_employee_id: nextId }], "id");
  await Promise.all(members.map((member) => request(
    `rota_assignments?employee_id=eq.${member.id}`,
    { method: "PATCH", body: JSON.stringify({ member_name: member.name, team: member.team }), headers: { Prefer: "return=minimal" } },
  )));
  if (members.length) {
    const ids = members.map(({ id }) => id).join(",");
    await deleteWithFilter("team_members", `id=not.in.(${ids})`);
  } else {
    await deleteWithFilter("team_members", "id=gt.0");
  }
}

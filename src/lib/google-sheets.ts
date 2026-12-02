type RotaSheetAction = "read" | "initialize" | "set" | "batch" | "clear" | "team-read" | "team-initialize" | "team-save";

export type TeamMember = { id: number; name: string; team: "Support" | "Development" };

export type RotaSheetResponse = {
  ok: boolean;
  assignments?: Record<string, string>;
  screenShares?: Record<string, string>;
  members?: TeamMember[];
  nextId?: number;
  initialized?: boolean;
  created?: boolean;
  error?: string;
};

export async function callRotaSheet(payload: {
  action: RotaSheetAction;
  assignments?: Record<string, string>;
  people?: TeamMember[];
  members?: TeamMember[];
  nextId?: number;
  keys?: string[];
  confirm?: "clear-all" | "clear-selected";
  key?: string;
  shiftCode?: string;
  name?: string;
  team?: "Support" | "Development";
}): Promise<RotaSheetResponse> {
  const url = process.env.GOOGLE_SHEETS_WEB_APP_URL;
  const secret = process.env.GOOGLE_SHEETS_API_SECRET;
  if (!url || !secret) throw new Error("Google Sheets is not configured.");

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...payload, secret }),
    cache: "no-store",
    redirect: "follow",
  });

  let result: RotaSheetResponse;
  try {
    result = await response.json() as RotaSheetResponse;
  } catch {
    throw new Error("Google Sheets returned an unreadable response.");
  }

  if (!response.ok || !result.ok) {
    throw new Error(result.error || "Google Sheets request failed.");
  }
  return result;
}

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

  const body = JSON.stringify({ ...payload, secret });
  for (let attempt = 0; attempt < 2; attempt += 1) {
    let response: Response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        cache: "no-store",
        redirect: "follow",
      });
    } catch (error) {
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 300));
        continue;
      }
      throw error;
    }

    let result: RotaSheetResponse;
    try {
      result = await response.json() as RotaSheetResponse;
    } catch {
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 300));
        continue;
      }
      throw new Error("Google Sheets returned an unreadable response.");
    }

    if (!response.ok || !result.ok) {
      const message = result.error || "Google Sheets request failed.";
      const transient = response.status === 429 || response.status >= 500 || /timeout|time out|timed out|temporar|try again|too many|internal error|service unavailable/i.test(message);
      if (attempt === 0 && transient) {
        await new Promise((resolve) => setTimeout(resolve, 300));
        continue;
      }
      throw new Error(message);
    }

    return result;
  }

  throw new Error("Google Sheets request failed.");
}

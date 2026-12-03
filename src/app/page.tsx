"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";

type TeamName = "Support" | "Development";
type ShiftCode = "A" | "B" | "C" | "PL" | "RH" | "CH" | "HD" | "WS" | "W";
type Section = "Dashboard" | TeamName | "On Call" | "Team" | "Activity";
type Employee = { id: number; name: string; initials: string; team: TeamName };
type LogEntry = { id: number; summary: string; detail: string; time: string };
type BootstrapData = {
  members: Array<{ id: number; name: string; team: TeamName }>;
  nextId: number;
  initialized: boolean;
  assignments: Record<string, ShiftCode>;
  screenShares: Record<string, string>;
};

const bootstrapCacheKey = "myrota.bootstrap.v1";
let bootstrapRequest: Promise<BootstrapData> | null = null;

function readBootstrapSnapshot(): BootstrapData | null {
  try {
    const value = JSON.parse(window.sessionStorage.getItem(bootstrapCacheKey) ?? "null") as Partial<BootstrapData> | null;
    if (!value || !Array.isArray(value.members) || typeof value.nextId !== "number" || typeof value.initialized !== "boolean" || !value.assignments || typeof value.assignments !== "object" || Array.isArray(value.assignments) || !value.screenShares || typeof value.screenShares !== "object" || Array.isArray(value.screenShares)) return null;
    return value as BootstrapData;
  } catch {
    return null;
  }
}

function saveBootstrapSnapshot(value: BootstrapData) {
  try {
    window.sessionStorage.setItem(bootstrapCacheKey, JSON.stringify(value));
  } catch {
    // The live database response remains authoritative if session storage is unavailable.
  }
}

function loadBootstrapData(): Promise<BootstrapData> {
  if (bootstrapRequest) return bootstrapRequest;

  let request: Promise<BootstrapData>;
  request = fetch("/api/bootstrap", { cache: "no-store" })
    .then(async (response) => {
      const result = await response.json().catch(() => ({})) as Partial<BootstrapData> & { error?: string };
      if (!response.ok) {
        const kind = response.status === 503 ? "preview" : "offline";
        throw new Error(`${kind}:${result.error || "Could not load the Supabase data."}`);
      }
      return {
        members: result.members ?? [],
        nextId: result.nextId ?? 22,
        initialized: result.initialized ?? false,
        assignments: result.assignments ?? {},
        screenShares: result.screenShares ?? {},
      };
    })
    .then((result) => {
      window.setTimeout(() => {
        if (bootstrapRequest === request) bootstrapRequest = null;
      }, 1000);
      return result;
    })
    .catch((error: unknown) => {
      if (bootstrapRequest === request) bootstrapRequest = null;
      throw error;
    });
  bootstrapRequest = request;
  return request;
}

const maxEmployeeId = 999;

const shifts: { code: ShiftCode; label: string; kind: "work" | "leave" | "off" }[] = [
  { code: "A", label: "Morning · 5am–12pm", kind: "work" },
  { code: "B", label: "Normal shift · 12pm–9pm", kind: "work" },
  { code: "C", label: "Night shift · 10pm–5am", kind: "work" },
  { code: "PL", label: "Personal leave", kind: "leave" },
  { code: "RH", label: "Restricted holiday", kind: "leave" },
  { code: "CH", label: "Company holiday", kind: "leave" },
  { code: "HD", label: "Half day", kind: "work" },
  { code: "WS", label: "Weekend shift", kind: "work" },
  { code: "W", label: "Weekend off", kind: "off" },
];
const leaveCodes: ShiftCode[] = ["PL", "RH", "CH"];
const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const yearOptions = [2026, 2027, 2028];
const sectionIcons: Record<Section, string> = { Dashboard: "dashboard", Support: "team", Development: "code", "On Call": "call", Team: "people", Activity: "activity" };
const navSections: Exclude<Section, "Activity">[] = ["Dashboard", "Support", "Development", "On Call", "Team"];

function Icon({ name, size = 18 }: { name: string; size?: number }) {
  const paths: Record<string, ReactNode> = {
    dashboard: <><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="5" rx="1.5"/><rect x="13" y="10" width="8" height="11" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/></>,
    rota: <><rect x="3.5" y="5" width="17" height="16" rx="2"/><path d="M7.5 3v4M16.5 3v4M3.5 9.5h17"/></>,
    team: <><path d="M16 20v-1.5a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4V20"/><circle cx="9.5" cy="7.5" r="3.5"/><path d="M17 11a3.5 3.5 0 1 0-1-6.85M21 20v-1.5a4 4 0 0 0-3-3.87"/></>,
    code: <><path d="m8 8-4 4 4 4M16 8l4 4-4 4M14 5l-4 14"/></>,
    call: <><path d="M22 16.9v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72l.45 2.7a2 2 0 0 1-.57 1.73L7.7 9.44a16 16 0 0 0 6 6l1.29-1.29a2 2 0 0 1 1.73-.57l2.7.45a2 2 0 0 1 1.72 1.87Z"/></>,
    people: <><circle cx="9" cy="8" r="3.5"/><circle cx="17" cy="9" r="2.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M15 15.5a5 5 0 0 1 6.5 4.5"/></>,
    activity: <><path d="M3 12h4l3-8 4 16 3-8h4"/></>,
    left: <path d="m15 18-6-6 6-6"/>, right: <path d="m9 18 6-6-6-6"/>,
    chevron: <path d="m9 18 6-6-6-6"/>, clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></>,
    check: <path d="m5 12 4 4L19 6"/>,
    sunrise: <><path d="M12 2v3M4.93 4.93l2.12 2.12M2 12h3M19 12h3M16.95 7.05l2.12-2.12"/><path d="M5 19h14M7 16a5 5 0 0 1 10 0"/></>,
    sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></>,
    moon: <path d="M20.9 13A8.5 8.5 0 0 1 11 3.1 8.5 8.5 0 1 0 20.9 13Z"/>,
    person: <><circle cx="12" cy="8" r="3.5"/><path d="M5 21v-1.2a7 7 0 0 1 14 0V21"/></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] ?? paths.dashboard}</svg>;
}

function todayInIndia() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const date = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return new Date(Number(date.year), Number(date.month) - 1, Number(date.day), 12);
}

function timeZoneShortName(date: Date, timeZone: string, fallback: string) {
  return new Intl.DateTimeFormat("en-GB", { timeZone, timeZoneName: "short" }).formatToParts(date).find((part) => part.type === "timeZoneName")?.value ?? fallback;
}

function dateKey(date: Date, employeeId: number) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}_${employeeId}`;
}

function initialsFor(name: string) {
  return name.trim().split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
}

function screenSharePresenterFor(date: Date, screenShares: Record<string, string>) {
  const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  return screenShares[key] ?? null;
}

function mondayOf(date: Date) {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  result.setDate(result.getDate() - ((result.getDay() + 6) % 7));
  return result;
}

function monthWeeks(year: number, month: number) {
  const first = mondayOf(new Date(year, month, 1));
  const lastDay = new Date(year, month + 1, 0, 12);
  const weeks: Date[] = [];
  for (const cursor = new Date(first); cursor <= lastDay; cursor.setDate(cursor.getDate() + 7)) weeks.push(new Date(cursor));
  return weeks;
}

function defaultCode(date: Date): ShiftCode {
  return date.getDay() === 0 || date.getDay() === 6 ? "W" : "B";
}

function assignedCode(assignments: Record<string, ShiftCode>, date: Date, person: Employee): ShiftCode | null {
  return assignments[dateKey(date, person.id)] ?? null;
}

function codeLabel(code: ShiftCode) {
  return shifts.find((shift) => shift.code === code)?.label ?? code;
}

function weekRange(start: Date) {
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  const left = start.toLocaleDateString("en", { month: "short", day: "numeric" });
  const right = end.toLocaleDateString("en", { month: start.getMonth() === end.getMonth() ? undefined : "short", day: "numeric" });
  return `${left} – ${right}`;
}

function dateTitle(date: Date) {
  return date.toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
}

function Avatar({ person }: { person: Employee }) {
  return <span className={`avatar team-${person.team.toLowerCase()}`} aria-hidden="true"><Icon name="person" size={15} /></span>;
}

function CalendarControls({ year, month, weekStart, weeks, onMonth, onWeek, onNavigateWeek, showWeek = true }: {
  year: number; month: number; weekStart: Date; weeks: Date[];
  onMonth: (year: number, month: number) => void; onWeek: (date: Date) => void;
  onNavigateWeek: (date: Date) => void;
  showWeek?: boolean;
}) {
  const currentDate = todayInIndia();
  const previousWeek = new Date(weekStart);
  previousWeek.setDate(previousWeek.getDate() - 7);
  const nextWeek = new Date(weekStart);
  nextWeek.setDate(nextWeek.getDate() + 7);
  const earliestWeek = mondayOf(new Date(currentDate.getFullYear(), currentDate.getMonth(), 1, 12));
  const latestYear = Math.max(...yearOptions);
  const availableMonths = months.map((name, index) => ({ name, index })).filter(({ index }) => year > currentDate.getFullYear() || (year === currentDate.getFullYear() && index >= currentDate.getMonth()));
  const availableYears = yearOptions.filter((item) => item >= currentDate.getFullYear());
  return <div className="calendar-controls">
    <label className="select-wrap month-select"><span className="sr-only">Month</span><select value={month} onChange={(event) => onMonth(year, Number(event.target.value))}>{availableMonths.map(({ name, index }) => <option key={name} value={index}>{name}</option>)}</select><span className="select-arrow"><Icon name="chevron" size={13} /></span></label>
    <label className="select-wrap year-select"><span className="sr-only">Year</span><select value={year} onChange={(event) => { const nextYear = Number(event.target.value); onMonth(nextYear, nextYear === currentDate.getFullYear() ? Math.max(month, currentDate.getMonth()) : month); }}>{availableYears.map((item) => <option key={item} value={item}>{item}</option>)}</select><span className="select-arrow"><Icon name="chevron" size={13} /></span></label>
    {showWeek && <><span className="control-divider" />
      <button className="week-arrow" aria-label="Previous week" disabled={previousWeek < earliestWeek} onClick={() => onNavigateWeek(previousWeek)}><Icon name="left" size={16} /></button>
      <label className="select-wrap week-select"><span className="sr-only">Week</span><select value={weekStart.toDateString()} onChange={(event) => onWeek(weeks.find((week) => week.toDateString() === event.target.value) ?? weekStart)}>{weeks.map((week, index) => <option key={week.toISOString()} value={week.toDateString()}>{`Week ${index + 1} · ${weekRange(week)}`}</option>)}</select><span className="select-arrow"><Icon name="chevron" size={13} /></span></label>
      <button className="week-arrow" aria-label="Next week" disabled={nextWeek.getFullYear() > latestYear} onClick={() => onNavigateWeek(nextWeek)}><Icon name="right" size={16} /></button>
    </>}
  </div>;
}

export default function Home() {
  const [today] = useState(todayInIndia);
  const [clockNow, setClockNow] = useState<Date | null>(null);
  const [section, setSection] = useState<Section>("Dashboard");
  const [rotaActionTeam, setRotaActionTeam] = useState<TeamName>("Support");
  const [viewMode, setViewMode] = useState<"admin" | "viewer">("viewer");
  const [unlockOpen, setUnlockOpen] = useState(false);
  const [unlockPassword, setUnlockPassword] = useState("");
  const [unlockError, setUnlockError] = useState("");
  const [unlocking, setUnlocking] = useState(false);
  const [copyLastMonthOpen, setCopyLastMonthOpen] = useState(false);
  const [copyingLastMonth, setCopyingLastMonth] = useState(false);
  const [resetWeekOpen, setResetWeekOpen] = useState(false);
  const [resettingWeek, setResettingWeek] = useState(false);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [nextEmployeeId, setNextEmployeeId] = useState(22);
  const [teamLoaded, setTeamLoaded] = useState(false);
  const [teamInitialized, setTeamInitialized] = useState<boolean | null>(null);
  const [savingTeamChanges, setSavingTeamChanges] = useState(false);
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [newMemberName, setNewMemberName] = useState("");
  const [newMemberTeam, setNewMemberTeam] = useState<TeamName>("Support");
  const [addMemberError, setAddMemberError] = useState("");
  const [memberToDelete, setMemberToDelete] = useState<Employee | null>(null);
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [weekStart, setWeekStart] = useState(() => mondayOf(today));
  const [assignments, setAssignments] = useState<Record<string, ShiftCode>>({});
  const shiftWriteQueues = useRef(new Map<string, Promise<void>>());
  const [screenShares, setScreenShares] = useState<Record<string, string>>({});
  const [databaseState, setDatabaseState] = useState<"checking" | "connected" | "preview" | "offline">("checking");
  const [dataInitialized, setDataInitialized] = useState<boolean | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [toast, setToast] = useState("");

  useEffect(() => {
    const updateClock = () => setClockNow(new Date());
    updateClock();
    const timer = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const sections = Array.from(document.querySelectorAll<HTMLElement>("[data-app-section]"));
    let animationFrame = 0;
    const getActiveLine = () => {
      const headerBottom = document.querySelector(".app-header")?.getBoundingClientRect().bottom ?? 0;
      return headerBottom + Math.max(0, window.innerHeight - headerBottom) * 0.5;
    };
    const updateActiveSection = () => {
      animationFrame = 0;
      const activeLine = getActiveLine();
      const sectionStarts = sections.map((candidate) => candidate.getBoundingClientRect().top + window.scrollY);
      const sectionNames = sections.map((candidate) => candidate.dataset.appSection as Exclude<Section, "Activity">);
      const markerPosition = window.scrollY + activeLine;
      let currentIndex = 0;
      while (currentIndex < sections.length - 1 && markerPosition >= sectionStarts[currentIndex + 1]) currentIndex += 1;
      const activeSection = sectionNames[currentIndex] ?? "Dashboard";
      setSection(activeSection);
    };
    const scheduleUpdate = () => {
      if (!animationFrame) animationFrame = window.requestAnimationFrame(updateActiveSection);
    };
    let observer: IntersectionObserver | null = null;
    const observeSections = () => {
      observer?.disconnect();
      const activeLine = getActiveLine();
      const topInset = Math.max(0, activeLine - 1);
      const bottomInset = Math.max(0, window.innerHeight - activeLine - 1);
      observer = new IntersectionObserver(scheduleUpdate, {
        rootMargin: `-${topInset}px 0px -${bottomInset}px 0px`,
        threshold: 0,
      });
      sections.forEach((candidate) => observer?.observe(candidate));
    };
    const handleResize = () => {
      observeSections();
      scheduleUpdate();
    };
    scheduleUpdate();
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    document.addEventListener("scroll", scheduleUpdate, true);
    window.addEventListener("resize", handleResize);
    observeSections();
    return () => {
      window.removeEventListener("scroll", scheduleUpdate);
      document.removeEventListener("scroll", scheduleUpdate, true);
      window.removeEventListener("resize", handleResize);
      observer?.disconnect();
      if (animationFrame) window.cancelAnimationFrame(animationFrame);
    };
  }, []);

  const weeks = useMemo(() => monthWeeks(year, month), [year, month]);
  const weekIndex = weeks.findIndex((week) => week.toDateString() === weekStart.toDateString());
  const days = useMemo(() => Array.from({ length: 7 }, (_, index) => {
    const date = new Date(weekStart);
    date.setDate(date.getDate() + index);
    return date;
  }), [weekStart]);
  const todayLabel = dateTitle(today);
  const isAdmin = viewMode === "admin";
  const bootstrapDataReady = teamLoaded;
  const visibleEmployees = bootstrapDataReady ? employees : [];
  const visibleAssignments = bootstrapDataReady ? assignments : {};
  const visibleScreenShares = bootstrapDataReady ? screenShares : {};
  const previousRotaMonth = new Date(year, month - 1, 1, 12);
  const previousRotaMonthLabel = `${months[previousRotaMonth.getMonth()]} ${previousRotaMonth.getFullYear()}`;
  const selectedWeekNumber = Math.max(1, weekIndex + 1);
  const previousRotaWeeks = monthWeeks(previousRotaMonth.getFullYear(), previousRotaMonth.getMonth());
  const previousRotaWeekIndex = Math.min(selectedWeekNumber - 1, previousRotaWeeks.length - 1);
  const previousRotaWeekNumber = previousRotaWeekIndex + 1;
  const previousRotaWeekStart = previousRotaWeeks[previousRotaWeekIndex] ?? mondayOf(previousRotaMonth);
  useEffect(() => {
    let active = true;
    try {
      window.localStorage.removeItem("myrota.roster.v1");
      window.localStorage.removeItem("myrota.local-member-assignments.v1");
    } catch {
      // The app reads from Supabase.
    }
    const cached = readBootstrapSnapshot();
    if (cached) {
      setEmployees(cached.initialized ? cached.members.map((person) => ({ ...person, initials: initialsFor(person.name) })) : []);
      setNextEmployeeId(cached.nextId);
      setTeamInitialized(cached.initialized);
      setAssignments(cached.assignments);
      setScreenShares(cached.screenShares);
      setTeamLoaded(true);
    }
    loadBootstrapData()
      .then((result) => {
        if (!active) return;
        saveBootstrapSnapshot(result);
        setEmployees(result.initialized ? result.members.map((person) => ({ ...person, initials: initialsFor(person.name) })) : []);
        setNextEmployeeId(result.nextId);
        setTeamInitialized(result.initialized);
        setAssignments(result.assignments);
        setScreenShares(result.screenShares);
        setDataInitialized(true);
        setDatabaseState("connected");
        setTeamLoaded(true);
      })
      .catch((error: unknown) => {
        if (!active) return;
        const message = error instanceof Error ? error.message : "Could not load the Supabase data.";
        const preview = message.startsWith("preview:");
        setTeamLoaded(true);
        setTeamInitialized(null);
        setDataInitialized(false);
        setDatabaseState(preview ? "preview" : "offline");
        setToast(message.replace(/^(preview|offline):/, ""));
      });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    let active = true;
    fetch("/api/admin/unlock", { cache: "no-store" })
      .then(async (response) => response.ok ? response.json() as Promise<{ authorized: boolean }> : null)
      .then((session) => { if (active && session?.authorized) setViewMode("admin"); })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!isAdmin || !teamLoaded || teamInitialized !== false || databaseState !== "connected") return;
    setTeamInitialized(null);
    fetch("/api/team", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        members: employees.map(({ id, name, team }) => ({ id, name, team })),
        nextId: nextEmployeeId,
      }),
    }).then(async (response) => {
      const result = await response.json().catch(() => ({})) as { error?: string; members?: Array<{ id: number; name: string; team: TeamName }>; nextId?: number; initialized?: boolean };
      if (!response.ok) throw new Error(result.error || "Could not initialize the Supabase team roster.");
      if (result.members) setEmployees(result.members.map((person) => ({ ...person, initials: initialsFor(person.name) })));
      if (result.nextId) setNextEmployeeId(result.nextId);
      setTeamInitialized(result.initialized ?? true);
    }).catch((error: unknown) => {
      setTeamInitialized(null);
      setToast(error instanceof Error ? error.message : "Could not initialize the Supabase team roster.");
    });
  }, [isAdmin, teamLoaded, teamInitialized, databaseState, employees, nextEmployeeId]);
  const todayAssignments = visibleEmployees.map((person) => ({ person, code: assignedCode(visibleAssignments, today, person) }));
  const supportTimeOff = todayAssignments.filter((item): item is { person: Employee; code: ShiftCode } => item.person.team === "Support" && item.code !== null && (leaveCodes.includes(item.code) || item.code === "HD"));
  const developmentTimeOff = todayAssignments.filter((item): item is { person: Employee; code: ShiftCode } => item.person.team === "Development" && item.code !== null && (leaveCodes.includes(item.code) || item.code === "HD"));
  const standupPresenter = screenSharePresenterFor(today, visibleScreenShares);
  const nextScreenShareDays: Date[] = [];
  const screenShareCursor = new Date(today);
  screenShareCursor.setDate(screenShareCursor.getDate() + 1);
  while (nextScreenShareDays.length < 4) {
    if (screenShareCursor.getDay() !== 0 && screenShareCursor.getDay() !== 6) nextScreenShareDays.push(new Date(screenShareCursor));
    screenShareCursor.setDate(screenShareCursor.getDate() + 1);
  }
  const upcomingScreenShareDays = nextScreenShareDays;
  const upcomingScreenShareEntries = upcomingScreenShareDays
    .map((date) => ({ date, presenter: screenSharePresenterFor(date, visibleScreenShares) }))
    .filter((entry): entry is { date: Date; presenter: string } => Boolean(entry.presenter));
  const showScreenSharePanel = Boolean(standupPresenter || upcomingScreenShareEntries.length);
  const upcomingDays: { date: Date; assigned: { person: Employee; code: ShiftCode }[] }[] = [];
  const leavePlanCursor = new Date(today);
  while (upcomingDays.length < 6) {
    const weekday = leavePlanCursor.getDay();
    if (weekday !== 0 && weekday !== 6) {
      const date = new Date(leavePlanCursor);
    const assigned = visibleEmployees.map((person) => ({ person, code: assignedCode(visibleAssignments, date, person) }))
      .filter((item): item is { person: Employee; code: ShiftCode } => item.code !== null && (leaveCodes.includes(item.code) || item.code === "HD"));
      upcomingDays.push({ date, assigned });
    }
    leavePlanCursor.setDate(leavePlanCursor.getDate() + 1);
  }
  function onCallForDay(date: Date) {
    const weekend = date.getDay() === 0 || date.getDay() === 6;
    const code = weekend ? "WS" : "C";
    return {
      date,
      weekend,
      assigned: visibleEmployees.map((person) => ({ person, code: assignedCode(visibleAssignments, date, person) }))
        .filter((item) => item.code === code),
    };
  }
  const onCallDays = days.map(onCallForDay);
  const monthlyOnCallDays = Array.from({ length: new Date(year, month + 1, 0).getDate() }, (_, index) =>
    onCallForDay(new Date(year, month, index + 1, 12)),
  );

  async function copyOnCallToExcel() {
    const rows = [
      ["Date", "Shift", "Names"],
      ...monthlyOnCallDays.map(({ date, weekend, assigned }) => [
        `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`,
        weekend ? "WS" : "C",
        assigned.map(({ person }) => `${person.name} (${person.team})`).join(", "),
      ]),
    ];

    try {
      await navigator.clipboard.writeText(rows.map((row) => row.join("\t")).join("\n"));
      setToast(`${months[month]} on-call list copied for Excel.`);
    } catch {
      setToast("Could not copy the on-call list. Check clipboard permissions.");
    }
  }

  function changeMonth(nextYear: number, nextMonth: number) {
    const nextWeeks = monthWeeks(nextYear, nextMonth);
    setYear(nextYear);
    setMonth(nextMonth);
    setWeekStart(nextWeeks[0] ?? mondayOf(new Date(nextYear, nextMonth, 1, 12)));
  }

  function navigateWeek(nextWeek: Date) {
    const start = mondayOf(nextWeek);
    setWeekStart(start);
    setYear(start.getFullYear());
    setMonth(start.getMonth());
  }

  function updateShift(person: Employee, date: Date, code: ShiftCode | null) {
    if (!isAdmin || savingTeamChanges || databaseState !== "connected" || dataInitialized !== true || teamInitialized !== true) {
      setToast("Connect to Supabase before editing shifts.");
      return;
    }
    const key = dateKey(date, person.id);
    const previous = assignedCode(assignments, date, person);
    if (previous === code) return;
    setAssignments((current) => {
      const next = { ...current };
      if (code) next[key] = code;
      else delete next[key];
      return next;
    });
    setToast(code ? "Saving shift to Supabase..." : "Clearing shift from Supabase...");
    const previousWrite = shiftWriteQueues.current.get(key) ?? Promise.resolve();
    const currentWrite = previousWrite.catch(() => undefined).then(async () => {
      const response = code
        ? await fetch("/api/rota", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ key, shiftCode: code, name: person.name, team: person.team }),
        })
        : await fetch("/api/rota", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ confirm: "clear-selected", keys: [key] }),
        });
      const result = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(result.error || "Could not save shift.");
    });
    shiftWriteQueues.current.set(key, currentWrite);
    void currentWrite.then(() => {
      if (shiftWriteQueues.current.get(key) !== currentWrite) return;
      setDatabaseState("connected");
      setLogs((current) => [{
        id: Date.now(), summary: `${person.name}: ${previous ?? "-"} -> ${code ?? "-"}`,
        detail: `${date.toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric", year: "numeric" })} - ${code ? codeLabel(code) : "Unassigned"}`,
        time: new Date().toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" }),
      }, ...current]);
      setToast(`${person.name} - ${date.toLocaleDateString("en", { month: "short", day: "numeric" })} ${code ? "updated" : "cleared"}`);
    }).catch((error: unknown) => {
      if (shiftWriteQueues.current.get(key) !== currentWrite) return;
      setAssignments((current) => {
        if (current[key] !== code) return current;
        const next = { ...current };
        if (previous) next[key] = previous;
        else delete next[key];
        return next;
      });
      setDatabaseState("offline");
      const reason = error instanceof Error ? ` ${error.message}` : "";
      setToast(`Supabase save failed; the previous shift was restored.${reason}`);
    }).finally(() => {
      if (shiftWriteQueues.current.get(key) === currentWrite) shiftWriteQueues.current.delete(key);
    });
  }
  async function copyLastMonthIntoSelectedMonth() {
    const people = employees.filter((person) => person.team === rotaActionTeam);
    const copiedAssignments: Record<string, ShiftCode> = {};
    const deleteKeys: string[] = [];

    for (let dayOffset = 0; dayOffset < 7; dayOffset += 1) {
      const sourceDate = new Date(previousRotaWeekStart);
      sourceDate.setDate(sourceDate.getDate() + dayOffset);
      const targetDate = new Date(weekStart);
      targetDate.setDate(targetDate.getDate() + dayOffset);
      people.forEach((person) => {
        const key = dateKey(targetDate, person.id);
        const code = assignedCode(assignments, sourceDate, person);
        if (code) copiedAssignments[key] = code;
        else deleteKeys.push(key);
      });
    }

    const bulkAssignments = copiedAssignments;

    setCopyingLastMonth(true);
    try {
      if (deleteKeys.length) {
        const clearResponse = await fetch("/api/rota", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ confirm: "clear-selected", keys: deleteKeys }),
        });
        const clearResult = await clearResponse.json().catch(() => ({})) as { error?: string };
        if (!clearResponse.ok) throw new Error(clearResult.error || "Could not clear shifts missing from the source week.");
      }
      if (Object.keys(bulkAssignments).length) {
        const response = await fetch("/api/rota", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            assignments: bulkAssignments,
            people: people.map(({ id, name, team }) => ({ id, name, team })),
          }),
        });
        const result = await response.json().catch(() => ({})) as { error?: string };
        if (!response.ok) throw new Error(result.error || "Could not copy the previous month's rota.");
      }

      setAssignments((current) => {
        const next = { ...current };
        deleteKeys.forEach((key) => { delete next[key]; });
        return { ...next, ...copiedAssignments };
      });
      setLogs((current) => [{
        id: Date.now(), summary: `${rotaActionTeam}: copied Week ${previousRotaWeekNumber} from last month`,
        detail: `Week ${previousRotaWeekNumber} (${weekRange(previousRotaWeekStart)}) -> Week ${selectedWeekNumber} (${weekRange(weekStart)})`,
        time: new Date().toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" }),
      }, ...current]);
      setDatabaseState("connected");
      setDataInitialized(true);
      setCopyLastMonthOpen(false);
      setToast(`${rotaActionTeam} Week ${selectedWeekNumber} copied from Week ${previousRotaWeekNumber} of ${previousRotaMonthLabel}.`);
    } catch (error) {
      setCopyLastMonthOpen(false);
      setToast(error instanceof Error ? error.message : "Could not copy the previous month's rota.");
    } finally {
      setCopyingLastMonth(false);
    }
  }

  async function resetVisibleWeek() {
    const people = employees.filter((person) => person.team === rotaActionTeam);
    const resetAssignments: Record<string, ShiftCode> = {};
    days.forEach((date) => people.forEach((person) => {
      resetAssignments[dateKey(date, person.id)] = defaultCode(date);
    }));
    const bulkAssignments = resetAssignments;

    setResettingWeek(true);
    try {
      if (Object.keys(bulkAssignments).length) {
        const response = await fetch("/api/rota", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            assignments: bulkAssignments,
            people: people.map(({ id, name, team }) => ({ id, name, team })),
          }),
        });
        const result = await response.json().catch(() => ({})) as { error?: string };
        if (!response.ok) throw new Error(result.error || "Could not reset the selected week.");
      }

      setAssignments((current) => ({ ...current, ...resetAssignments }));
      setLogs((current) => [{
        id: Date.now(), summary: `${rotaActionTeam}: reset week`,
        detail: `Week ${selectedWeekNumber} (${weekRange(weekStart)}) set to B weekdays / W weekends`,
        time: new Date().toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" }),
      }, ...current]);
      if (Object.keys(bulkAssignments).length) {
        setDatabaseState("connected");
        setDataInitialized(true);
      }
      setResetWeekOpen(false);
      setToast(`${rotaActionTeam} Week ${selectedWeekNumber} reset: B weekdays, W weekends.`);
    } catch (error) {
      setResetWeekOpen(false);
      setToast(error instanceof Error ? error.message : "Could not reset the selected week.");
    } finally {
      setResettingWeek(false);
    }
  }

  async function saveTeamRoster(members: Employee[], nextId: number) {
    const response = await fetch("/api/team", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ members: members.map(({ id, name, team }) => ({ id, name, team })), nextId }),
    });
    const result = await response.json().catch(() => ({})) as { error?: string; members?: Array<{ id: number; name: string; team: TeamName }>; nextId?: number };
    if (!response.ok) throw new Error(result.error || "Could not save the team roster to Supabase.");
    return {
      members: (result.members ?? members).map((person) => ({ ...person, initials: initialsFor(person.name) })),
      nextId: result.nextId ?? nextId,
    };
  }

  async function addTeamMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newMemberName.trim().slice(0, 80);
    if (!name) {
      setAddMemberError("Enter a team member name.");
      return;
    }
    if (employees.some((person) => person.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      setAddMemberError("That name is already in the team roster.");
      return;
    }
    if (nextEmployeeId > maxEmployeeId) {
      setAddMemberError("The team has reached the member limit.");
      return;
    }
    if (databaseState !== "connected" || teamInitialized !== true) {
      setAddMemberError("Connect to Supabase before changing the team roster.");
      return;
    }
    const member: Employee = { id: nextEmployeeId, name, initials: initialsFor(name), team: newMemberTeam };
    setSavingTeamChanges(true);
    try {
      const result = await saveTeamRoster([...employees, member], nextEmployeeId + 1);
      setEmployees(result.members);
      setNextEmployeeId(result.nextId);
      setNewMemberName("");
      setNewMemberTeam("Support");
      setAddMemberError("");
      setAddMemberOpen(false);
      setToast(`${name} added to ${newMemberTeam} in Supabase.`);
    } catch (error) {
      setAddMemberError(error instanceof Error ? error.message : "Could not save the new team member.");
    } finally {
      setSavingTeamChanges(false);
    }
  }

  async function changeMemberTeam(employeeId: number, team: TeamName) {
    const member = employees.find((person) => person.id === employeeId);
    if (!member || member.team === team) return;
    if (savingTeamChanges || databaseState !== "connected" || teamInitialized !== true) {
      setToast("Connect to Supabase before changing the team roster.");
      return;
    }
    setSavingTeamChanges(true);
    try {
      const result = await saveTeamRoster(employees.map((person) => person.id === employeeId ? { ...person, team } : person), nextEmployeeId);
      setEmployees(result.members);
      setNextEmployeeId(result.nextId);
      setToast(`${member.name} moved to ${team} in Supabase.`);
    } catch (error) {
      setToast(error instanceof Error ? error.message : "Could not save the team change.");
    } finally {
      setSavingTeamChanges(false);
    }
  }

  async function deleteTeamMember() {
    if (!memberToDelete) return;
    const deleted = memberToDelete;
    if (savingTeamChanges || databaseState !== "connected" || teamInitialized !== true) {
      setToast("Connect to Supabase before changing the team roster.");
      return;
    }
    setSavingTeamChanges(true);
    try {
      const result = await saveTeamRoster(employees.filter((person) => person.id !== deleted.id), nextEmployeeId);
      setEmployees(result.members);
      setNextEmployeeId(result.nextId);
      const suffix = `_${deleted.id}`;
      setAssignments((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !key.endsWith(suffix))));
      setMemberToDelete(null);
      setToast(`${deleted.name} removed from the shared roster. Historical shift rows remain in Supabase.`);
    } catch (error) {
      setToast(error instanceof Error ? error.message : "Could not remove the team member.");
    } finally {
      setSavingTeamChanges(false);
    }
  }
  function scrollToAppSection(target: Exclude<Section, "Activity">) {
    const sectionId = `${target.toLowerCase().replace(/\s+/g, "-")}-section`;
    document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function toggleViewMode() {
    if (isAdmin) {
      setViewMode("viewer");
      setToast("Viewer mode · rota is read-only");
      fetch("/api/admin/unlock", { method: "DELETE" }).catch(() => undefined);
      return;
    }
    setUnlockPassword("");
    setUnlockError("");
    setUnlockOpen(true);
  }

  async function unlockAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setUnlocking(true);
    setUnlockError("");
    try {
      const response = await fetch("/api/admin/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: unlockPassword }),
      });
      if (!response.ok) {
        setUnlockError(response.status === 401 ? "That password is incorrect." : "Admin access could not be verified.");
        return;
      }
      setViewMode("admin");
      setUnlockOpen(false);
      setUnlockPassword("");
      setToast("Admin mode · rota editing enabled");
    } catch {
      setUnlockError("Could not reach the app server. Try again.");
    } finally {
      setUnlocking(false);
    }
  }

  const heading: Record<Section, { title: string; subtitle: string }> = {
    Dashboard: { title: "Team Dashboard", subtitle: "" },
    Support: { title: "Support rota", subtitle: "Weekly shifts for the Support team." },
    Development: { title: "Development rota", subtitle: "Weekly shifts for the Development team." },
    "On Call": { title: "On call", subtitle: "Night shift cover on weekdays · WS cover on weekends." },
    Team: { title: "Team directory", subtitle: "" },
    Activity: { title: "Rota activity", subtitle: "A record of admin edits made to the rota in this session." },
  };

  return <div className="app-shell dashboard-shell">
    <header className="app-header">
      <a className="brand" href="#dashboard-section" onClick={(event) => { event.preventDefault(); scrollToAppSection("Dashboard"); }} onDoubleClick={(event) => { event.preventDefault(); toggleViewMode(); }} aria-label={`myrota+ dashboard. Double-click to switch to ${isAdmin ? "viewer" : "admin"} mode`} title="Click for Dashboard · double-click to switch Admin / Viewer mode">
        <span className="brand-mark brand-mark-image" aria-hidden="true"><img src="/rota-logo.svg" alt="" /></span><span className="brand-name">myrota<span>+</span></span>
      </a>
      <nav className="top-nav" aria-label="Main navigation">
        {navSections.map((item) => <button key={item} className={`nav-item${section === item ? " active" : ""}`} aria-label={item} aria-current={section === item ? "location" : undefined} title={item} onClick={() => scrollToAppSection(item)}>
          <Icon name={sectionIcons[item]} size={18} /><span>{item}</span>
        </button>)}
      </nav>
    </header>
    <main className="main-area">
      <div className="page-content">
        {!teamLoaded && <div className="data-connection-status" role="status" aria-live="polite" aria-busy="true">
          <span className="data-connection-spinner" aria-hidden="true" />
          <span>Connecting to Supabase…</span>
        </div>}
        <section id="dashboard-section" className="app-section dashboard-page-section" data-app-section="Dashboard">
          <div className="page-heading"><div><h1>{heading.Dashboard.title}</h1></div></div>
          {showScreenSharePanel && <section className="panel standup-panel standup-top-banner">
            <div className="section-heading">
              <div><h2>Standup Screen Share Today</h2></div>
              <span className="rotation-status"><i /> AUTO</span>
            </div>
            <div className="standup-content">
              <div className="standup-current-card">
                <span className="standup-current-initials" aria-hidden="true">{standupPresenter ? standupPresenter.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase() : "\u2014"}</span>
                <div className="standup-current-info">
                  <span className="standup-current-label">SHARING TODAY</span>
                  <strong>{standupPresenter ?? "No screen share today"}</strong>
                  <time>{today.toLocaleDateString("en", { weekday: "long", month: "short", day: "numeric" })}</time>
                </div>
                <b className="standup-current-badge">{standupPresenter ? "TODAY" : "OFF"}</b>
              </div>
              <div className="standup-upcoming">
                <div className="standup-upcoming-list">{upcomingScreenShareEntries.map(({ date, presenter }) => <div className="standup-upcoming-row" key={date.toISOString()}><time>{date.toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" })}</time><strong>{presenter}</strong></div>)}</div>
              </div>
              <div className="standup-clock-card standup-clock-ist" aria-label="Current time in India">
                <div className="standup-clock-heading"><span className="standup-clock-icon"><Icon name="clock" size={15} /></span><span>INDIA TIME</span></div>
                <time dateTime={clockNow?.toISOString()}>{clockNow ? clockNow.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: true }) : "--:--"}</time>
                {clockNow && <small>{clockNow.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", month: "short", day: "numeric" })}</small>}
                <span className="standup-clock-zone">IST · Asia/Kolkata</span>
              </div>
              <div className="standup-clock-card standup-clock-cet" aria-label="Current Central European time">
                <div className="standup-clock-heading"><span className="standup-clock-icon"><Icon name="clock" size={15} /></span><span>CENTRAL EUROPE</span></div>
                <time dateTime={clockNow?.toISOString()}>{clockNow ? clockNow.toLocaleTimeString("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit", hour12: false }) : "--:--"}</time>
                {clockNow && <small>{clockNow.toLocaleDateString("en-GB", { timeZone: "Europe/Paris", weekday: "long", month: "short", day: "numeric" })}</small>}
                <span className="standup-clock-zone">{clockNow ? timeZoneShortName(clockNow, "Europe/Paris", "CET") : "CET"} · Europe/Paris</span>
              </div>
            </div>
          </section>}
          <div className="dashboard-stats">
            <ShiftAssignmentCard code="A" members={todayAssignments.filter((item) => item.code === "A").map((item) => item.person)} />
            <ShiftAssignmentCard code="C" members={todayAssignments.filter((item) => item.code === "C").map((item) => item.person)} />
            <TeamTimeOffCard team="Support" entries={supportTimeOff} />
            <TeamTimeOffCard team="Development" entries={developmentTimeOff} />
          </div>
          <section className="panel leave-plan-panel dashboard-leave-plan"><div className="section-heading"><div><div className="panel-kicker">ADMIN-ASSIGNED LEAVE</div><h2>Next 6 weekdays</h2></div><span className="leave-plan-count">{upcomingDays.reduce((total, day) => total + day.assigned.length, 0)} entries</span></div>
            <div className="leave-plan-list"><div className="leave-plan-columns" aria-hidden="true"><span>DAY</span><span>LEAVE / PARTIAL DAY</span></div>{upcomingDays.map(({ date, assigned }) => <article className={`leave-plan-day${assigned.length ? " has-leave" : ""}`} key={date.toISOString()}><div className="leave-day-date"><strong>{date.toLocaleDateString("en", { weekday: "short" })}</strong><span>{date.toLocaleDateString("en", { month: "short", day: "numeric" })}</span></div><div className="leave-day-people">{assigned.length ? assigned.map(({ person, code }) => <span className="leave-plan-person" key={person.id}><b className={`tiny-code code-${code}`}>{code}</b>{person.name}</span>) : <span className="no-leave">No leave or half-days</span>}</div></article>)}</div>
          </section>

          <section className="panel on-call-preview"><div className="section-heading"><div><h2>On call this week</h2></div><button className="text-link" onClick={() => scrollToAppSection("On Call")}>Open on call <Icon name="right" size={14} /></button></div><div className="on-call-strip">{onCallDays.map((day) => <div className={`on-call-day${day.weekend ? " on-call-weekend" : ""}${day.date.toDateString() === today.toDateString() ? " on-call-today" : ""}`} key={day.date.toISOString()}><span>{day.date.toLocaleDateString("en", { weekday: "short" })}</span><strong>{day.date.getDate()}</strong><b className={`tiny-code code-${day.weekend ? "WS" : "C"}`}>{day.weekend ? "WS" : "C"}</b><small>{day.assigned.length ? day.assigned.map(({ person }, index) => <span key={person.id}><strong>{person.name}</strong> ({person.team}){index < day.assigned.length - 1 ? ", " : ""}</span>) : "Unassigned"}</small></div>)}</div></section>
        </section>

        {(["Support", "Development"] as TeamName[]).map((team) => <section id={`${team.toLowerCase()}-section`} className="app-section rota-page-section" data-app-section={team} key={team}>
          <div className="page-heading"><div><h1>{heading[team].title}</h1><p>{heading[team].subtitle}</p></div></div>
          <section className="rota-toolbar">
            <CalendarControls year={year} month={month} weekStart={weekStart} weeks={weeks} onMonth={changeMonth} onWeek={setWeekStart} onNavigateWeek={navigateWeek} />
            <div className="rota-toolbar-tools">
              <div className="toolbar-note"><span className={`team-pill team-pill-${team.toLowerCase()}`}>{team}</span><span>{visibleEmployees.filter((person) => person.team === team).length} people</span></div>
              {isAdmin && <button className="reset-week-button" type="button" onClick={() => { setRotaActionTeam(team); setResetWeekOpen(true); }} disabled={databaseState !== "connected" || dataInitialized !== true || teamInitialized !== true || savingTeamChanges || resettingWeek || copyingLastMonth || !employees.some((person) => person.team === team)} title={databaseState !== "connected" ? "Connect to Supabase before resetting shifts" : undefined}>{resettingWeek ? "Resetting…" : "Reset week"}</button>}
              {isAdmin && <button className="copy-month-button" type="button" onClick={() => { setRotaActionTeam(team); setCopyLastMonthOpen(true); }} disabled={databaseState !== "connected" || dataInitialized !== true || teamInitialized !== true || savingTeamChanges || copyingLastMonth || resettingWeek} title={databaseState !== "connected" ? "Connect to Supabase before copying shifts" : undefined}>{copyingLastMonth ? "Copying…" : "Copy week from last month"}</button>}
            </div>
          </section>
          <RotaTable people={visibleEmployees.filter((person) => person.team === team)} days={days} assignments={visibleAssignments} onUpdate={updateShift} canEdit={isAdmin && !savingTeamChanges && databaseState === "connected" && dataInitialized === true && teamInitialized === true} />
        </section>)}

        <section id="on-call-section" className="app-section on-call-page-section" data-app-section="On Call">
          <div className="page-heading"><div><h1>{heading["On Call"].title}</h1><p>{heading["On Call"].subtitle}</p></div></div>
          <section className="rota-toolbar"><CalendarControls year={year} month={month} weekStart={weekStart} weeks={weeks} onMonth={changeMonth} onWeek={setWeekStart} onNavigateWeek={navigateWeek} showWeek={false} /><div className="toolbar-note"><span className="tiny-code code-C">C</span><span>Night shift · weekdays</span><span className="toolbar-separator">·</span><span className="tiny-code code-WS">WS</span><span>Weekend shift</span></div></section>
          <section className="panel on-call-panel">
            <div className="section-heading">
              <div><div className="panel-kicker">MONTHLY ON-CALL COVERAGE</div><h2>{months[month]} {year}</h2></div>
              <div className="on-call-actions">
                <span className="final-tag"><i /> C = Night Shift · WS = Weekend Shift</span>
                <button className="copy-excel-button" type="button" onClick={copyOnCallToExcel}>Copy for Excel</button>
              </div>
            </div>
            <div className="on-call-list">
              {monthlyOnCallDays.map((day) => <article className={`on-call-row${day.weekend ? " on-call-weekend" : ""}`} key={day.date.toISOString()}>
                <div className="on-call-date"><span>{day.date.toLocaleDateString("en", { weekday: "short" })}</span><strong>{day.date.toLocaleDateString("en", { month: "short", day: "numeric" })}</strong>{day.date.toDateString() === today.toDateString() && <i>Today</i>}</div>
                <span className={`tiny-code code-${day.weekend ? "WS" : "C"}`}>{day.weekend ? "WS" : "C"}</span>
                <div className="on-call-members">
                  {day.assigned.length ? <span className="on-call-names">{day.assigned.map(({ person }) => `${person.name} (${person.team})`).join(", ")}</span> : <span className="unassigned-call">No {day.weekend ? "weekend shift (WS)" : "night shift (C)"} assigned</span>}
                </div>
                <span className="coverage-label">{day.weekend ? "Weekend shift" : "Night shift"}</span>
              </article>)}
            </div>
            <div className="on-call-foot"><Icon name="check" size={15} /> Night shifts (C) on weekdays and weekend shifts (WS) on weekends.</div>
          </section>
        </section>

        <section id="team-section" className="app-section team-page-section" data-app-section="Team">
          <div className="page-heading"><div><h1>{heading.Team.title}</h1></div>{isAdmin && <button className="roster-add-button" type="button" onClick={() => { setAddMemberError(""); setAddMemberOpen(true); }} disabled={savingTeamChanges || databaseState !== "connected" || teamInitialized !== true}>Add team member</button>}</div>
          <div className="team-directory-grid">{(["Support", "Development"] as TeamName[]).map((team) => {
            const members = visibleEmployees.filter((person) => person.team === team);
            return <section className="panel directory-panel" key={team}><div className="section-heading"><div><h2>{team}</h2></div><span className={`team-pill team-pill-${team.toLowerCase()}`}>{members.length} members</span></div><div className="directory-list">{members.map((person) => <div className="directory-person" key={person.id}><Avatar person={person} /><span className="directory-person-name">{person.name}</span>{isAdmin ? <><label className="directory-team-select"><span className="sr-only">Team for {person.name}</span><select value={person.team} onChange={(event) => changeMemberTeam(person.id, event.target.value as TeamName)} disabled={savingTeamChanges || databaseState !== "connected" || teamInitialized !== true}><option value="Support">Support</option><option value="Development">Development</option></select></label><button className="directory-remove-button" type="button" aria-label={`Remove ${person.name}`} onClick={() => setMemberToDelete(person)} disabled={savingTeamChanges || databaseState !== "connected" || teamInitialized !== true}>Remove</button></> : <span className="member-team-label">{person.team}</span>}</div>)}</div></section>;
          })}</div>
        </section>

        {section === "Activity" && <section className="panel activity-panel"><div className="section-heading"><div><div className="panel-kicker">AUDIT TRAIL</div><h2>Recent rota edits <span className="count-badge">{logs.length}</span></h2></div><span className="final-tag"><i /> Admin changes</span></div>{logs.length ? <div className="activity-list">{logs.map((entry) => <article className="activity-row" key={entry.id}><span className="activity-icon"><Icon name="check" size={15} /></span><div><strong>{entry.summary}</strong><p>{entry.detail}</p></div><time>{entry.time}</time></article>)}</div> : <div className="empty-state"><span className="activity-empty-icon"><Icon name="activity" size={21} /></span><strong>No rota edits yet</strong><p>Shift changes made from Support and Development will appear here.</p></div>}</section>}

        {isAdmin && <footer className="page-footer">
          <div className="footer-summary"><span>myrota+ | shared admin rota</span><span>Support + Development | {visibleEmployees.length} people</span></div>
          <div className="footer-access">
            <span className="footer-mode"><i />Admin editing enabled</span>
            <div className="footer-status" aria-label="Rota and access status"><span className={`data-pill data-pill-${databaseState}`}><i />{databaseState === "connected" ? "Supabase" : databaseState === "checking" ? "Connecting..." : databaseState === "offline" ? "Database offline" : "Preview data"}</span><span className="admin-pill">ADMIN</span></div>
          </div>
        </footer>}
      </div>
    </main>
    {addMemberOpen && <div className="unlock-backdrop"><section className="unlock-dialog roster-dialog" role="dialog" aria-modal="true" aria-labelledby="add-member-title"><span className="unlock-icon"><Icon name="people" size={18} /></span><h2 id="add-member-title">Add team member</h2><p>This member will be added to the shared roster in Supabase.</p><form onSubmit={addTeamMember}><label htmlFor="new-member-name">Name</label><input id="new-member-name" autoFocus maxLength={80} value={newMemberName} onChange={(event) => setNewMemberName(event.target.value)} aria-invalid={Boolean(addMemberError)} aria-describedby={addMemberError ? "add-member-error" : undefined} /><label htmlFor="new-member-team">Team</label><select id="new-member-team" className="roster-team-select" value={newMemberTeam} onChange={(event) => setNewMemberTeam(event.target.value as TeamName)}><option value="Support">Support</option><option value="Development">Development</option></select>{addMemberError && <span id="add-member-error" className="unlock-error" role="alert">{addMemberError}</span>}<div className="unlock-actions"><button type="button" className="unlock-cancel" onClick={() => { setAddMemberOpen(false); setNewMemberName(""); setAddMemberError(""); }}>Cancel</button><button type="submit" className="unlock-submit" disabled={savingTeamChanges || databaseState !== "connected" || teamInitialized !== true}>{savingTeamChanges ? "Saving…" : "Add member"}</button></div></form></section></div>}
    {memberToDelete && <div className="unlock-backdrop"><section className="unlock-dialog roster-dialog" role="dialog" aria-modal="true" aria-labelledby="delete-member-title" aria-describedby="delete-member-description"><span className="unlock-icon"><Icon name="people" size={18} /></span><h2 id="delete-member-title">Remove {memberToDelete.name}?</h2><p id="delete-member-description">This removes the member from the shared roster. Historical shift rows remain in Supabase.</p><div className="unlock-actions"><button type="button" className="unlock-cancel" onClick={() => setMemberToDelete(null)}>Cancel</button><button type="button" className="unlock-submit" onClick={deleteTeamMember} disabled={savingTeamChanges}>{savingTeamChanges ? "Saving…" : "Remove member"}</button></div></section></div>}
    {resetWeekOpen && <div className="unlock-backdrop"><section className="unlock-dialog copy-month-dialog" role="dialog" aria-modal="true" aria-labelledby="reset-week-title" aria-describedby="reset-week-description"><span className="unlock-icon"><Icon name="rota" size={18} /></span><h2 id="reset-week-title">Reset Week {selectedWeekNumber}?</h2><p id="reset-week-description">Set every {rotaActionTeam} shift in Week {selectedWeekNumber} ({weekRange(weekStart)}) to B on weekdays and W on weekends. This replaces current shifts for everyone shown on this team calendar. Changes are saved in Supabase.</p><div className="unlock-actions"><button type="button" className="unlock-cancel" onClick={() => setResetWeekOpen(false)} disabled={resettingWeek}>Cancel</button><button type="button" className="unlock-submit" onClick={resetVisibleWeek} disabled={resettingWeek}>{resettingWeek ? "Resetting…" : "Reset week"}</button></div></section></div>}
    {copyLastMonthOpen && <div className="unlock-backdrop"><section className="unlock-dialog copy-month-dialog" role="dialog" aria-modal="true" aria-labelledby="copy-month-title" aria-describedby="copy-month-description"><span className="unlock-icon"><Icon name="rota" size={18} /></span><h2 id="copy-month-title">Copy a week from last month?</h2><p id="copy-month-description">Copy {rotaActionTeam} shifts from Week {previousRotaWeekNumber} ({weekRange(previousRotaWeekStart)}) to Week {selectedWeekNumber} ({weekRange(weekStart)}). This replaces shifts for everyone shown on this team calendar. If last month has fewer weeks, its final week is reused. All member shifts are saved in Supabase.</p><div className="unlock-actions"><button type="button" className="unlock-cancel" onClick={() => setCopyLastMonthOpen(false)} disabled={copyingLastMonth}>Cancel</button><button type="button" className="unlock-submit" onClick={copyLastMonthIntoSelectedMonth} disabled={copyingLastMonth}>{copyingLastMonth ? "Copying…" : "Copy week"}</button></div></section></div>}
    {unlockOpen && <div className="unlock-backdrop"><section className="unlock-dialog" role="dialog" aria-modal="true" aria-labelledby="unlock-title" aria-describedby="unlock-description"><span className="unlock-icon"><Icon name="team" size={18} /></span><h2 id="unlock-title">Admin access</h2><p id="unlock-description">Enter the admin password to edit the rota.</p><form onSubmit={unlockAdmin}><label htmlFor="admin-password">Password</label><input id="admin-password" type="password" autoFocus autoComplete="current-password" value={unlockPassword} onChange={(event) => setUnlockPassword(event.target.value)} aria-invalid={Boolean(unlockError)} aria-describedby={unlockError ? "unlock-error" : undefined} />{unlockError && <span id="unlock-error" className="unlock-error" role="alert">{unlockError}</span>}<div className="unlock-actions"><button type="button" className="unlock-cancel" onClick={() => { setUnlockOpen(false); setUnlockPassword(""); setUnlockError(""); }}>Cancel</button><button type="submit" className="unlock-submit" disabled={unlocking || !unlockPassword}>{unlocking ? "Checking…" : "Unlock admin"}</button></div></form></section></div>}
    {toast && <div className="toast" role="status"><span className="toast-check"><Icon name="check" size={13} /></span>{toast}<button aria-label="Dismiss" onClick={() => setToast("")}>×</button></div>}
  </div>;
}

function StatCard({ label, value, detail, tone }: { label: string; value: number | string; detail: string; tone: string }) {
  return <article className="stat-card"><div className="stat-card-top"><span className={`stat-icon ${tone}`}><i /></span><span>{label}</span></div><strong>{value}</strong><small>{detail}</small></article>;
}

function ShiftAssignmentCard({ code, members }: { code: "A" | "C"; members: Employee[] }) {
  const isMorning = code === "A";
  const shiftName = isMorning ? "the morning shift" : "the night shift";
  return <article className="stat-card shift-assignee-card"><div className="stat-card-top"><span className={`stat-icon ${isMorning ? "stat-a" : "stat-c"}`}><Icon name={isMorning ? "sunrise" : "moon"} size={13} /></span><span>{isMorning ? "MORNING SHIFT TODAY" : "NIGHT SHIFT TODAY"}</span></div>{members.length ? <div className="shift-assignee-list">{members.map((person) => <div className="shift-assignee-row" key={person.id}><Avatar person={person} /><strong>{person.name} · {person.team}</strong></div>)}</div> : <p className="shift-assignee-empty">No one assigned to {shiftName} today.</p>}</article>;
}

function TeamTimeOffCard({ team, entries }: { team: TeamName; entries: { person: Employee; code: ShiftCode }[] }) {
  return <article className="stat-card timeoff-stat-card"><div className="stat-card-top"><span className={`stat-icon timeoff-stat-icon timeoff-stat-icon-${team.toLowerCase()}`}><i /></span><span>{team.toUpperCase()} · LEAVE</span></div>{entries.length ? <div className="timeoff-stat-list">{entries.map(({ person, code }) => <div className="timeoff-stat-row" key={person.id}><strong>{person.name}</strong><small>{codeLabel(code)}</small><b className={`tiny-code code-${code}`}>{code}</b></div>)}</div> : <p className="timeoff-stat-empty">No one on leave today</p>}</article>;
}

function PeopleChips({ people, emptyLabel }: { people: Employee[]; emptyLabel: string }) {
  if (!people.length) return <div className="empty-people">{emptyLabel}</div>;
  return <div className="people-chip-list">{people.map((person) => <span className="people-chip" key={person.id}><Avatar person={person} />{person.name}<small>{person.team}</small></span>)}</div>;
}

function RotaTable({ people, days, assignments, onUpdate, canEdit }: {
  people: Employee[]; days: Date[]; assignments: Record<string, ShiftCode>;
  onUpdate: (person: Employee, date: Date, code: ShiftCode | null) => void;
  canEdit: boolean;
}) {
  const availableShifts = shifts;
  return <section className="panel rota-table-panel"><div className="rota-table-scroll"><table className="rota-table"><thead><tr><th className="person-column">TEAM MEMBER</th>{days.map((date) => <th className="rota-day-heading" key={date.toISOString()}><span>{date.toLocaleDateString("en", { weekday: "short" })}</span><strong>{String(date.getDate()).padStart(2, "0")}</strong>{date.toDateString() === todayInIndia().toDateString() && <i>Today</i>}</th>)}</tr></thead><tbody>{people.map((person) => {
    return <tr key={person.id}><td className="person-column"><div className="employee-cell"><Avatar person={person} /><span><strong>{person.name}</strong><small>{person.team}</small></span></div></td>{days.map((date) => {
      const code = assignedCode(assignments, date, person) ?? defaultCode(date);
      return <td className="shift-cell" key={date.toISOString()}>{canEdit ? <label className={`shift-select-shell code-${code}`}><span className="sr-only">{person.name}, {dateTitle(date)}</span><select aria-label={`${person.name}, ${dateTitle(date)}`} title={codeLabel(code)} value={code} onChange={(event) => onUpdate(person, date, event.target.value ? event.target.value as ShiftCode : null)}><option value="">-</option>{availableShifts.map((shift) => <option key={shift.code} value={shift.code}>{shift.code}</option>)}</select><span className="shift-caret"><Icon name="chevron" size={11} /></span></label> : <span className={`shift-select-shell shift-readonly code-${code}`} title={codeLabel(code)} aria-label={`${person.name}: ${codeLabel(code)}`}>{code}</span>}</td>;
    })}</tr>;
  })}</tbody></table></div>
    <div className="rota-table-bottom"><div className="shift-legend">{availableShifts.map((shift) => { const icon = shift.code === "A" ? "sunrise" : shift.code === "B" ? "sun" : shift.code === "C" ? "moon" : null; return <span key={shift.code}><b className={`legend-code code-${shift.code}`}>{icon ? <Icon name={icon} size={11} /> : shift.code}</b><small>{shift.label.split(" · ")[0]}</small></span>; })}</div></div>
  </section>;
}

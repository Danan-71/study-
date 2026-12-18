import type { McqQuestion, SavedSessionRecord } from "../types/mcq";

const SESSIONS_KEY = "druto_mcq_saved_sessions_v1";
const THEME_KEY = "druto_mcq_theme_v1";
const SOUND_KEY = "druto_mcq_sound_v1";

export function loadSavedSessions(): SavedSessionRecord[] {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedSessionRecord =>
        Boolean(item && typeof item.id === "string" && Array.isArray(item.questions))
    );
  } catch {
    return [];
  }
}

export function saveSessionsList(sessions: SavedSessionRecord[]): void {
  try {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
  } catch {
    // Ignore storage quota issues gracefully
  }
}

export function loadThemePreference(): "light" | "dark" {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === "dark" || saved === "light") return saved;
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches) {
      return "dark";
    }
  } catch {
    // fallback
  }
  return "light";
}

export function saveThemePreference(theme: "light" | "dark"): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // ignore
  }
}

export function loadSoundPreference(): boolean {
  try {
    const saved = localStorage.getItem(SOUND_KEY);
    return saved !== "false";
  } catch {
    return true;
  }
}

export function saveSoundPreference(enabled: boolean): void {
  try {
    localStorage.setItem(SOUND_KEY, enabled ? "true" : "false");
  } catch {
    // ignore
  }
}

export function exportSessionsToJson(sessions: SavedSessionRecord[], filename = "druto-mcq-sessions.json"): void {
  const payload = {
    app: "Druto MCQ Studio",
    exportedAt: new Date().toISOString(),
    sessions,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function sanitizeImportedQuestions(rawQuestions: unknown[]): McqQuestion[] {
  const seen = new Set<string>();
  const result: McqQuestion[] = [];

  for (const item of rawQuestions) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const question = typeof obj.question === "string" ? obj.question.trim() : "";
    const options = Array.isArray(obj.options)
      ? obj.options.map((o) => String(o ?? "").trim()).filter(Boolean)
      : [];
    if (!question || options.length < 2) continue;

    const dedupKey = `${question.toLowerCase()}::${options.join("|").toLowerCase()}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);

    let correctIndex = typeof obj.correctIndex === "number" ? Math.floor(obj.correctIndex) : 0;
    if (correctIndex < 0 || correctIndex >= options.length) correctIndex = 0;

    result.push({
      id: typeof obj.id === "string" && obj.id ? obj.id : `imp_${Date.now()}_${result.length}`,
      question,
      options,
      correctIndex,
      explanation: typeof obj.explanation === "string" ? obj.explanation.trim() : "",
      sourceImageIndex: typeof obj.sourceImageIndex === "number" ? obj.sourceImageIndex : 0,
    });
  }

  return result;
}

export function parseImportedJson(rawJson: string): SavedSessionRecord[] {
  const data = JSON.parse(rawJson) as unknown;

  // Format 1: { sessions: SavedSessionRecord[] }
  if (data && typeof data === "object" && !Array.isArray(data) && Array.isArray((data as Record<string, unknown>).sessions)) {
    const rawSessions = (data as { sessions: unknown[] }).sessions;
    return rawSessions
      .map((s, idx): SavedSessionRecord | null => {
        if (!s || typeof s !== "object") return null;
        const rec = s as Record<string, unknown>;
        if (!Array.isArray(rec.questions)) return null;
        const questions = sanitizeImportedQuestions(rec.questions);
        if (questions.length === 0) return null;
        return {
          id: typeof rec.id === "string" && rec.id ? rec.id : `sess_${Date.now()}_${idx}`,
          title: typeof rec.title === "string" && rec.title.trim() ? rec.title.trim() : `Imported Set ${idx + 1}`,
          createdAt: typeof rec.createdAt === "string" ? rec.createdAt : new Date().toISOString(),
          questions,
          lastResult: rec.lastResult as SavedSessionRecord["lastResult"],
        };
      })
      .filter((s): s is SavedSessionRecord => s !== null);
  }

  // Format 2: Raw array of McqQuestion
  if (Array.isArray(data)) {
    // Check if it's an array of sessions or an array of questions
    if (data.length > 0 && data[0] && typeof data[0] === "object" && Array.isArray((data[0] as Record<string, unknown>).questions)) {
      return parseImportedJson(JSON.stringify({ sessions: data }));
    }
    const questions = sanitizeImportedQuestions(data);
    if (questions.length === 0) {
      throw new Error("No valid MCQ questions found in the JSON file.");
    }
    return [
      {
        id: `sess_${Date.now()}`,
        title: `Imported MCQ Set (${questions.length} Qs)`,
        createdAt: new Date().toISOString(),
        questions,
      },
    ];
  }

  throw new Error("Unrecognized JSON structure. Expected exported Druto MCQ Studio sessions or a question array.");
}

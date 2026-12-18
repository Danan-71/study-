import { useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Download,
  Play,
  RotateCcw,
  Trash2,
  Upload,
} from "lucide-react";
import type { McqQuestion, SavedSessionRecord } from "../types/mcq";
import { exportSessionsToJson, parseImportedJson } from "../utils/storage";

interface SavedSessionsViewProps {
  sessions: SavedSessionRecord[];
  onImportSessions: (imported: SavedSessionRecord[]) => void;
  onDeleteSession: (id: string) => void;
  onPracticeSession: (session: SavedSessionRecord, mistakesOnly: boolean) => void;
  onLoadIntoEditor: (session: SavedSessionRecord) => void;
}

export function SavedSessionsView({
  sessions,
  onImportSessions,
  onDeleteSession,
  onPracticeSession,
  onLoadIntoEditor,
}: SavedSessionsViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);

  const handleImportFile = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setImportError(null);
    setImportSuccess(null);

    try {
      const text = await files[0].text();
      const imported = parseImportedJson(text);
      if (imported.length === 0) {
        setImportError("No valid MCQ sessions found in the selected file.");
        return;
      }
      onImportSessions(imported);
      setImportSuccess(
        `Imported ${imported.length} session${imported.length > 1 ? "s" : ""} cleanly.`
      );
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : "Could not read JSON file."
      );
    }
  };

  const getMistakeQuestions = (session: SavedSessionRecord): McqQuestion[] => {
    if (!session.lastResult) return [];
    const missedIds = new Set(
      session.lastResult.attempts
        .filter((a) => !a.isCorrect)
        .map((a) => a.questionId)
    );
    return session.questions.filter((q) => missedIds.has(q.id));
  };

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Saved Sessions & JSON Library
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Stored locally in your browser. Export sets to back up or share with study partners.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              void handleImportFile(e.target.files);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 flex items-center gap-2 whitespace-nowrap transition-colors"
          >
            <Upload className="w-4 h-4" />
            <span>Import JSON</span>
          </button>

          <button
            type="button"
            disabled={sessions.length === 0}
            onClick={() => exportSessionsToJson(sessions)}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 disabled:opacity-40 text-white text-xs sm:text-sm font-medium flex items-center gap-2 whitespace-nowrap transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>Export All</span>
          </button>
        </div>
      </div>

      {importError && (
        <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200 text-sm flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
          <span>{importError}</span>
        </div>
      )}

      {importSuccess && (
        <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200 text-sm flex items-center gap-2.5">
          <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{importSuccess}</span>
        </div>
      )}

      {sessions.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center">
          <p className="text-base font-medium text-slate-800 dark:text-slate-200">
            No saved practice sessions yet
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 max-w-md mx-auto">
            Complete a Druto Practice set and click &ldquo;Save Session to History&rdquo;, or import a previously exported JSON file.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sessions.map((session) => {
            const mistakes = getMistakeQuestions(session);
            const dateStr = new Date(session.createdAt).toLocaleDateString(undefined, {
              month: "short",
              day: "numeric",
              year: "numeric",
            });

            return (
              <article
                key={session.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                      {session.title}
                    </h2>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          exportSessionsToJson(
                            [session],
                            `${session.title.toLowerCase().replace(/[^a-z0-9]+/gi, "-") || "mcq-set"}.json`
                          )
                        }
                        title="Export this set as JSON"
                        aria-label={`Export ${session.title}`}
                        className="min-h-[36px] min-w-[36px] rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSession(session.id)}
                        title="Delete saved session"
                        aria-label={`Delete ${session.title}`}
                        className="min-h-[36px] min-w-[36px] rounded-lg text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2 tabular-nums">
                    <span>{session.questions.length} questions</span>
                    <span aria-hidden="true">·</span>
                    <span>{dateStr}</span>
                    {session.lastResult && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                          {session.lastResult.accuracyPercent}% accuracy
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => onPracticeSession(session, false)}
                    className="flex-1 min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Practice</span>
                  </button>

                  {mistakes.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onPracticeSession(session, true)}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Mistakes ({mistakes.length})</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onLoadIntoEditor(session)}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium whitespace-nowrap transition-colors"
                  >
                    Edit Set
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}

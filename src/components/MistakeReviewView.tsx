import { useState } from "react";
import {
  ArrowLeft,
  BookmarkCheck,
  BookmarkPlus,
  CheckCircle2,
  Eye,
  RotateCcw,
  SkipForward,
  XCircle,
} from "lucide-react";
import type {
  McqQuestion,
  PageImage,
  PracticeSessionResult,
} from "../types/mcq";

const OPTION_LETTERS = ["A", "B", "C", "D", "E"];

function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

interface MistakeReviewViewProps {
  title: string;
  questions: McqQuestion[];
  result: PracticeSessionResult;
  pages: PageImage[];
  onPracticeMistakes: (mistakeQuestions: McqQuestion[]) => void;
  onRetryFullSet: () => void;
  onSaveSession: () => void;
  onBackToStudio: () => void;
  onPeekImage: (index: number) => void;
}

export function MistakeReviewView({
  title,
  questions,
  result,
  pages,
  onPracticeMistakes,
  onRetryFullSet,
  onSaveSession,
  onBackToStudio,
  onPeekImage,
}: MistakeReviewViewProps) {
  const [hasSaved, setHasSaved] = useState(false);

  const questionMap = new Map<string, McqQuestion>(
    questions.map((q) => [q.id, q])
  );

  const missedItems = result.attempts
    .filter((a) => !a.isCorrect)
    .map((attempt) => ({
      attempt,
      question: questionMap.get(attempt.questionId),
    }))
    .filter(
      (entry): entry is { attempt: typeof entry.attempt; question: McqQuestion } =>
        Boolean(entry.question)
    );

  const mistakeQuestions = missedItems.map((m) => m.question);

  const handleSave = () => {
    onSaveSession();
    setHasSaved(true);
  };

  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      {/* Top Back Navigation */}
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBackToStudio}
          className="min-h-[40px] -ml-2 px-2.5 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Studio</span>
        </button>

        <span className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate max-w-[220px] sm:max-w-md">
          {title || "Practice Session"}
        </span>
      </div>

      {/* Performance Summary Card */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 pb-6 border-b border-slate-200 dark:border-slate-800">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {result.isMistakeRetry ? "Mistake Retry Complete" : "Session Complete"}
            </p>
            <div className="mt-1 flex items-baseline gap-3">
              <span className="text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-slate-50 tabular-nums">
                {result.accuracyPercent}%
              </span>
              <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                Accuracy
              </span>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-4 sm:gap-7 text-left sm:text-right">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Right</p>
              <p className="text-lg sm:text-xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {result.correctCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Wrong</p>
              <p className="text-lg sm:text-xl font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                {result.wrongCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Skipped</p>
              <p className="text-lg sm:text-xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                {result.skippedCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Time</p>
              <p className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums font-mono">
                {formatDuration(result.totalTimeMs)}
              </p>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="pt-6 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          {mistakeQuestions.length > 0 && (
            <button
              type="button"
              onClick={() => onPracticeMistakes(mistakeQuestions)}
              className="flex-1 min-h-[48px] px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Practice Wrong Questions Again ({mistakeQuestions.length})</span>
            </button>
          )}

          <button
            type="button"
            onClick={onRetryFullSet}
            className={`min-h-[48px] px-5 py-3 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
              mistakeQuestions.length === 0
                ? "flex-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                : "border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100"
            }`}
          >
            <RotateCcw className="w-4 h-4" />
            <span>Retry Full Set</span>
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={hasSaved}
            className={`min-h-[48px] px-5 py-3 rounded-xl border font-semibold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
              hasSaved
                ? "border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300"
                : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100"
            }`}
          >
            {hasSaved ? (
              <>
                <BookmarkCheck className="w-4 h-4" />
                <span>Saved to History</span>
              </>
            ) : (
              <>
                <BookmarkPlus className="w-4 h-4" />
                <span>Save Session to History</span>
              </>
            )}
          </button>
        </div>
      </section>

      {/* Mistake Review List (ONLY Wrong or Skipped) */}
      {missedItems.length === 0 ? (
        <section className="bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900/60 rounded-2xl p-8 text-center">
          <CheckCircle2 className="w-10 h-10 text-emerald-600 dark:text-emerald-400 mx-auto mb-3" />
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
            All questions cleared with 100% accuracy
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Zero wrong or skipped items to review in this run.
          </p>
        </section>
      ) : (
        <section className="space-y-4">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Mistakes & Skipped Review ({missedItems.length})
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Showing only wrong or skipped questions
            </span>
          </div>

          <div className="space-y-4">
            {missedItems.map(({ attempt, question }, idx) => {
              const isSkipped = attempt.selectedIndex === null;
              const chosenLetter =
                attempt.selectedIndex !== null
                  ? OPTION_LETTERS[attempt.selectedIndex] || String(attempt.selectedIndex + 1)
                  : null;
              const chosenText =
                attempt.selectedIndex !== null
                  ? question.options[attempt.selectedIndex]
                  : null;
              const correctLetter =
                OPTION_LETTERS[question.correctIndex] || String(question.correctIndex + 1);
              const correctText = question.options[question.correctIndex];

              return (
                <article
                  key={question.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs font-semibold">
                      {isSkipped ? (
                        <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                          <SkipForward className="w-4 h-4" />
                          <span>{attempt.timedOut ? "Timed Out" : "Skipped"}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-rose-700 dark:text-rose-400">
                          <XCircle className="w-4 h-4" />
                          <span>Wrong Answer</span>
                        </span>
                      )}
                      <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                        Item {idx + 1}
                      </span>
                    </div>

                    {pages.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onPeekImage(question.sourceImageIndex)}
                        className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Peek Page {question.sourceImageIndex + 1}</span>
                      </button>
                    )}
                  </div>

                  <p className="text-base font-semibold text-slate-900 dark:text-slate-100 leading-relaxed whitespace-pre-line">
                    {question.question}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/70 dark:bg-rose-950/30">
                      <p className="text-xs font-semibold text-rose-700 dark:text-rose-400 mb-1">
                        Your choice
                      </p>
                      <p className="text-sm text-rose-950 dark:text-rose-100 font-medium">
                        {isSkipped
                          ? attempt.timedOut
                            ? "No option chosen (timed out)"
                            : "Skipped"
                          : `${chosenLetter}. ${chosenText}`}
                      </p>
                    </div>

                    <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/30">
                      <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 mb-1">
                        Correct option
                      </p>
                      <p className="text-sm text-emerald-950 dark:text-emerald-100 font-medium">
                        {correctLetter}. {correctText}
                      </p>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      Why it&apos;s right
                    </p>
                    <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      {question.explanation || `Option ${correctLetter} is the verified answer.`}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </main>
  );
}

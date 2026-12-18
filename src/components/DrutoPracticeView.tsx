import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  Flame,
  Moon,
  SkipForward,
  Sun,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from "lucide-react";
import type {
  McqQuestion,
  PageImage,
  PracticeConfig,
  PracticeSessionResult,
  QuestionAttempt,
} from "../types/mcq";
import { playAnswerSound } from "../utils/soundFeedback";

const OPTION_LETTERS = ["A", "B", "C", "D", "E"];

interface DrutoPracticeViewProps {
  questions: McqQuestion[];
  config: PracticeConfig;
  pages: PageImage[];
  isMistakeRetry: boolean;
  soundEnabled: boolean;
  onToggleSound: () => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  onPeekImage: (index: number) => void;
  isPeeking: boolean;
  onExit: () => void;
  onComplete: (result: PracticeSessionResult) => void;
}

export function DrutoPracticeView({
  questions,
  config,
  pages,
  isMistakeRetry,
  soundEnabled,
  onToggleSound,
  theme,
  onToggleTheme,
  onPeekImage,
  isPeeking,
  onExit,
  onComplete,
}: DrutoPracticeViewProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [hasAnswered, setHasAnswered] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [attempts, setAttempts] = useState<QuestionAttempt[]>([]);
  const [secondsLeft, setSecondsLeft] = useState<number>(config.timerSeconds);

  const sessionStartRef = useRef<number>(Date.now());
  const questionStartRef = useRef<number>(Date.now());

  const currentQuestion = questions[currentIndex];
  const isLastQuestion = currentIndex === questions.length - 1;

  // Reset per-question timer when advancing
  useEffect(() => {
    setSecondsLeft(config.timerSeconds);
    questionStartRef.current = Date.now();
  }, [currentIndex, config.timerSeconds]);

  const recordAnswer = useCallback(
    (optionIndex: number | null, isTimeout = false) => {
      if (hasAnswered || !currentQuestion) return;

      const isCorrect =
        optionIndex !== null && optionIndex === currentQuestion.correctIndex;
      const elapsed = Date.now() - questionStartRef.current;

      setSelectedOption(optionIndex);
      setTimedOut(isTimeout);
      setHasAnswered(true);

      if (isCorrect) {
        setScore((s) => s + 1);
        setStreak((st) => st + 1);
        playAnswerSound(true, soundEnabled);
      } else {
        setStreak(0);
        if (optionIndex !== null) {
          playAnswerSound(false, soundEnabled);
        }
      }

      setAttempts((prev) => [
        ...prev,
        {
          questionId: currentQuestion.id,
          selectedIndex: optionIndex,
          isCorrect,
          timedOut: isTimeout,
          timeSpentMs: elapsed,
        },
      ]);
    },
    [hasAnswered, currentQuestion, soundEnabled]
  );

  // Per-question countdown timer (pauses when answered or when peeking original image)
  useEffect(() => {
    if (config.timerSeconds <= 0 || hasAnswered || isPeeking) return;

    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          recordAnswer(null, true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [config.timerSeconds, hasAnswered, isPeeking, recordAnswer]);

  const handleNext = useCallback(() => {
    if (!hasAnswered) return;

    if (isLastQuestion) {
      const totalTimeMs = Date.now() - sessionStartRef.current;
      const correctCount = attempts.filter((a) => a.isCorrect).length;
      const skippedCount = attempts.filter((a) => a.selectedIndex === null).length;
      const wrongCount = attempts.length - correctCount - skippedCount;
      const accuracyPercent =
        questions.length > 0
          ? Math.round((correctCount / questions.length) * 100)
          : 0;

      onComplete({
        totalQuestions: questions.length,
        correctCount,
        wrongCount,
        skippedCount,
        accuracyPercent,
        totalTimeMs,
        attempts,
        isMistakeRetry,
      });
      return;
    }

    setCurrentIndex((i) => i + 1);
    setSelectedOption(null);
    setHasAnswered(false);
    setTimedOut(false);
  }, [hasAnswered, isLastQuestion, attempts, questions.length, onComplete, isMistakeRetry]);

  const handleSkip = useCallback(() => {
    if (hasAnswered || !currentQuestion) return;
    const elapsed = Date.now() - questionStartRef.current;
    const nextAttempt: QuestionAttempt = {
      questionId: currentQuestion.id,
      selectedIndex: null,
      isCorrect: false,
      timedOut: false,
      timeSpentMs: elapsed,
    };
    const nextAttempts = [...attempts, nextAttempt];
    setStreak(0);

    if (isLastQuestion) {
      const totalTimeMs = Date.now() - sessionStartRef.current;
      const correctCount = nextAttempts.filter((a) => a.isCorrect).length;
      const skippedCount = nextAttempts.filter((a) => a.selectedIndex === null).length;
      const wrongCount = nextAttempts.length - correctCount - skippedCount;
      const accuracyPercent =
        questions.length > 0
          ? Math.round((correctCount / questions.length) * 100)
          : 0;

      onComplete({
        totalQuestions: questions.length,
        correctCount,
        wrongCount,
        skippedCount,
        accuracyPercent,
        totalTimeMs,
        attempts: nextAttempts,
        isMistakeRetry,
      });
      return;
    }

    setAttempts(nextAttempts);
    setCurrentIndex((i) => i + 1);
    setSelectedOption(null);
    setHasAnswered(false);
    setTimedOut(false);
  }, [hasAnswered, currentQuestion, attempts, isLastQuestion, questions.length, onComplete, isMistakeRetry]);

  // Keyboard shortcuts: A-E / 1-5 to answer, Enter/Space for next, S to skip
  useEffect(() => {
    if (!currentQuestion || isPeeking) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) {
        return;
      }

      const key = e.key.toLowerCase();

      if (!hasAnswered) {
        const letterIdx = ["a", "b", "c", "d", "e"].indexOf(key);
        const numIdx = ["1", "2", "3", "4", "5"].indexOf(key);
        const chosenIdx = letterIdx >= 0 ? letterIdx : numIdx;

        if (chosenIdx >= 0 && chosenIdx < currentQuestion.options.length) {
          e.preventDefault();
          recordAnswer(chosenIdx, false);
          return;
        }

        if (key === "s") {
          e.preventDefault();
          handleSkip();
        }
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        handleNext();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentQuestion, hasAnswered, isPeeking, recordAnswer, handleSkip, handleNext]);

  if (!currentQuestion) return null;

  const progressPct = Math.round(((currentIndex + (hasAnswered ? 1 : 0)) / questions.length) * 100);
  const timerPct =
    config.timerSeconds > 0
      ? Math.max(0, Math.round((secondsLeft / config.timerSeconds) * 100))
      : 0;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#0B0F17]">
      {/* Minimal Focused Practice Header */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#0B0F17]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onExit}
            className="min-h-[40px] px-2.5 -ml-2 rounded-lg text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
            <span>Exit</span>
          </button>

          {/* Center live unboxed stats */}
          <div className="flex items-center gap-3 sm:gap-5 text-xs sm:text-sm font-semibold tabular-nums text-slate-800 dark:text-slate-200">
            <span>
              {currentIndex + 1} / {questions.length}
            </span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
              ·
            </span>
            <span className="text-emerald-700 dark:text-emerald-400">
              Score {score}
            </span>
            {streak > 0 && (
              <>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                  ·
                </span>
                <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                  <Flame className="w-3.5 h-3.5 fill-current" />
                  <span>{streak}</span>
                </span>
              </>
            )}
          </div>

          {/* Right utility icons */}
          <div className="flex items-center gap-1 shrink-0">
            {pages.length > 0 && (
              <button
                type="button"
                onClick={() => onPeekImage(currentQuestion.sourceImageIndex)}
                aria-label="Peek original guidebook photo"
                title="Peek original crop"
                className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Eye className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span className="hidden sm:inline">Peek Crop</span>
              </button>
            )}
            <button
              type="button"
              onClick={onToggleSound}
              aria-label={soundEnabled ? "Mute sound effects" : "Enable sound effects"}
              className="min-h-[40px] min-w-[40px] rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-400" />
              )}
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle theme"
              className="min-h-[40px] min-w-[40px] rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
            >
              {theme === "dark" ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* Hairline Progress Bar */}
        <div className="h-1 w-full bg-slate-200 dark:bg-slate-800">
          <div
            className="h-full bg-emerald-600 dark:bg-emerald-500 transition-[width] duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      {/* Main Centered Practice Stage */}
      <main className="flex-1 flex flex-col justify-between max-w-3xl w-full mx-auto px-4 py-5 sm:py-8">
        <div>
          {/* Metadata kicker & optional timer */}
          <div className="flex items-center justify-between gap-4 mb-3">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-2 tabular-nums">
              {isMistakeRetry && (
                <>
                  <span className="text-amber-700 dark:text-amber-400 font-semibold">
                    Mistake Retry
                  </span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span>Question {currentIndex + 1}</span>
              {pages.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Page {currentQuestion.sourceImageIndex + 1}</span>
                </>
              )}
            </div>

            {config.timerSeconds > 0 && (
              <div className="flex items-center gap-2.5">
                <div className="w-20 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-[width] duration-300 ${
                      secondsLeft <= 5 ? "bg-rose-500" : "bg-emerald-500"
                    }`}
                    style={{ width: `${timerPct}%` }}
                  />
                </div>
                <span
                  className={`text-xs font-mono font-semibold tabular-nums ${
                    secondsLeft <= 5
                      ? "text-rose-600 dark:text-rose-400"
                      : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {secondsLeft}s
                </span>
              </div>
            )}
          </div>

          {/* Focused Question Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-7">
            <h2 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-slate-50 leading-relaxed whitespace-pre-line">
              {currentQuestion.question}
            </h2>

            {/* Options List (supports 3, 4, or 5 options) */}
            <div className="mt-5 sm:mt-6 space-y-2.5">
              {currentQuestion.options.map((opt, optIdx) => {
                const isSelected = selectedOption === optIdx;
                const isCorrectOption = optIdx === currentQuestion.correctIndex;
                const letter = OPTION_LETTERS[optIdx] || String(optIdx + 1);

                let cardStyle =
                  "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-400 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-900 dark:text-slate-100";
                let keycapStyle =
                  "border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300";

                if (hasAnswered) {
                  if (isCorrectOption) {
                    cardStyle =
                      "border-emerald-500 dark:border-emerald-500 bg-emerald-50 dark:bg-emerald-950/45 text-emerald-950 dark:text-emerald-100";
                    keycapStyle =
                      "border-emerald-600 bg-emerald-600 text-white";
                  } else if (isSelected && !isCorrectOption) {
                    cardStyle =
                      "border-rose-500 dark:border-rose-500 bg-rose-50 dark:bg-rose-950/45 text-rose-950 dark:text-rose-100";
                    keycapStyle =
                      "border-rose-600 bg-rose-600 text-white";
                  } else {
                    cardStyle =
                      "border-slate-200/70 dark:border-slate-800/70 bg-slate-50/50 dark:bg-slate-900/50 text-slate-400 dark:text-slate-500";
                    keycapStyle =
                      "border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/60 text-slate-400 dark:text-slate-500";
                  }
                }

                return (
                  <button
                    key={optIdx}
                    type="button"
                    disabled={hasAnswered}
                    onClick={() => recordAnswer(optIdx, false)}
                    className={`w-full min-h-[52px] px-4 py-3 rounded-xl border text-left flex items-center gap-3.5 transition-all duration-150 active:scale-[0.99] disabled:cursor-default ${cardStyle}`}
                  >
                    <span
                      className={`w-8 h-8 rounded-lg border text-xs font-bold flex items-center justify-center shrink-0 transition-colors ${keycapStyle}`}
                    >
                      {letter}
                    </span>

                    <span className="flex-1 text-sm sm:text-base font-medium leading-snug">
                      {opt}
                    </span>

                    {hasAnswered && isCorrectOption && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Correct</span>
                      </span>
                    )}

                    {hasAnswered && isSelected && !isCorrectOption && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 dark:text-rose-400 shrink-0">
                        <XCircle className="w-4 h-4" />
                        <span>Incorrect</span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Immediate Concise Explanation */}
            {hasAnswered && (
              <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {timedOut
                      ? "Time's up — Correct answer highlighted above"
                      : selectedOption === currentQuestion.correctIndex
                        ? "Well done"
                        : "Explanation"}
                  </span>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {currentQuestion.explanation ||
                    `The correct option is ${OPTION_LETTERS[currentQuestion.correctIndex]}.`}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Thumb-Friendly Action Bar */}
        <div className="mt-5 pt-3 flex flex-col gap-3">
          <div className="flex items-center gap-3">
            {!hasAnswered ? (
              <button
                type="button"
                onClick={handleSkip}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <SkipForward className="w-4 h-4" />
                <span>Skip Question</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleNext}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 text-white font-semibold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors"
              >
                <span>{isLastQuestion ? "Finish & Review Mistakes" : "Next Question"}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>

          <p className="hidden sm:block text-center text-xs text-slate-500 dark:text-slate-400">
            Shortcuts: A–D or 1–4 to answer · S to skip · Enter or Space for next
          </p>
        </div>
      </main>
    </div>
  );
}

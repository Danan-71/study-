import { useEffect, useState } from "react";
import { DrutoPracticeView } from "./components/DrutoPracticeView";
import { MistakeReviewView } from "./components/MistakeReviewView";
import { PeekImageModal } from "./components/PeekImageModal";
import { SavedSessionsView } from "./components/SavedSessionsView";
import { TopBar } from "./components/TopBar";
import { UploadExtractView } from "./components/UploadExtractView";
import type {
  McqQuestion,
  PageImage,
  PracticeConfig,
  PracticeSessionResult,
  SavedSessionRecord,
} from "./types/mcq";
import {
  loadSavedSessions,
  loadSoundPreference,
  loadThemePreference,
  saveSessionsList,
  saveSoundPreference,
  saveThemePreference,
} from "./utils/storage";

type Screen = "upload" | "practice" | "review" | "history";

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function App() {
  const [theme, setTheme] = useState<"light" | "dark">(() => loadThemePreference());
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => loadSoundPreference());
  const [screen, setScreen] = useState<Screen>("upload");

  const [pages, setPages] = useState<PageImage[]>([]);
  const [answerKeyImage, setAnswerKeyImage] = useState<PageImage | null>(null);
  const [letAiDetermineAnswers, setLetAiDetermineAnswers] = useState<boolean>(true);
  const [questions, setQuestions] = useState<McqQuestion[]>([]);
  const [config, setConfig] = useState<PracticeConfig>({
    title: "Guidebook Practice Set",
    shuffle: false,
    timerSeconds: 0,
  });

  const [activeRunQuestions, setActiveRunQuestions] = useState<McqQuestion[]>([]);
  const [isMistakeRetry, setIsMistakeRetry] = useState<boolean>(false);
  const [practiceRunId, setPracticeRunId] = useState<number>(1);
  const [lastResult, setLastResult] = useState<PracticeSessionResult | null>(null);

  const [savedSessions, setSavedSessions] = useState<SavedSessionRecord[]>(() =>
    loadSavedSessions()
  );

  const [peekState, setPeekState] = useState<{ open: boolean; index: number }>({
    open: false,
    index: 0,
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    saveThemePreference(theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  };

  const toggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      saveSoundPreference(next);
      return next;
    });
  };

  const launchPractice = (
    sourceQuestions: McqQuestion[],
    mistakeRetry: boolean,
    respectShuffle = true
  ) => {
    if (sourceQuestions.length === 0) return;
    const ordered =
      respectShuffle && config.shuffle ? shuffleArray(sourceQuestions) : [...sourceQuestions];
    setActiveRunQuestions(ordered);
    setIsMistakeRetry(mistakeRetry);
    setPracticeRunId((n) => n + 1);
    setScreen("practice");
  };

  const handleSaveCurrentSession = () => {
    const record: SavedSessionRecord = {
      id: `sess_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: config.title.trim() || `Practice Set (${questions.length} Qs)`,
      createdAt: new Date().toISOString(),
      questions: [...questions],
      lastResult: lastResult || undefined,
    };
    const next = [record, ...savedSessions];
    setSavedSessions(next);
    saveSessionsList(next);
  };

  const handleImportSessions = (imported: SavedSessionRecord[]) => {
    const existingIds = new Set(savedSessions.map((s) => s.id));
    const merged = [
      ...imported.map((item) =>
        existingIds.has(item.id)
          ? { ...item, id: `${item.id}_${Math.random().toString(36).slice(2, 5)}` }
          : item
      ),
      ...savedSessions,
    ];
    setSavedSessions(merged);
    saveSessionsList(merged);
  };

  const handleDeleteSession = (id: string) => {
    const next = savedSessions.filter((s) => s.id !== id);
    setSavedSessions(next);
    saveSessionsList(next);
  };

  const handlePracticeSavedSession = (
    session: SavedSessionRecord,
    mistakesOnly: boolean
  ) => {
    setQuestions(session.questions);
    setConfig((prev) => ({ ...prev, title: session.title }));
    if (mistakesOnly && session.lastResult) {
      const missedIds = new Set(
        session.lastResult.attempts.filter((a) => !a.isCorrect).map((a) => a.questionId)
      );
      const missed = session.questions.filter((q) => missedIds.has(q.id));
      if (missed.length > 0) {
        launchPractice(missed, true);
        return;
      }
    }
    launchPractice(session.questions, false);
  };

  const handleLoadIntoEditor = (session: SavedSessionRecord) => {
    setQuestions(session.questions);
    setConfig((prev) => ({ ...prev, title: session.title }));
    setScreen("upload");
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100">
      {screen !== "practice" && (
        <TopBar
          activeTab={screen === "history" ? "history" : "studio"}
          onSelectTab={(tab) => setScreen(tab === "history" ? "history" : "upload")}
          savedCount={savedSessions.length}
          theme={theme}
          onToggleTheme={toggleTheme}
        />
      )}

      {screen === "upload" && (
        <UploadExtractView
          pages={pages}
          onPagesChange={setPages}
          answerKeyImage={answerKeyImage}
          onAnswerKeyChange={setAnswerKeyImage}
          letAiDetermineAnswers={letAiDetermineAnswers}
          onLetAiDetermineChange={setLetAiDetermineAnswers}
          questions={questions}
          onQuestionsChange={setQuestions}
          config={config}
          onConfigChange={setConfig}
          onStartPractice={() => launchPractice(questions, false)}
          onPeekImage={(idx) => setPeekState({ open: true, index: idx })}
        />
      )}

      {screen === "practice" && (
        <DrutoPracticeView
          key={practiceRunId}
          questions={activeRunQuestions}
          config={config}
          pages={pages}
          isMistakeRetry={isMistakeRetry}
          soundEnabled={soundEnabled}
          onToggleSound={toggleSound}
          theme={theme}
          onToggleTheme={toggleTheme}
          onPeekImage={(idx) => setPeekState({ open: true, index: idx })}
          isPeeking={peekState.open}
          onExit={() => setScreen("upload")}
          onComplete={(res) => {
            setLastResult(res);
            setScreen("review");
          }}
        />
      )}

      {screen === "review" && lastResult && (
        <MistakeReviewView
          title={config.title}
          questions={activeRunQuestions}
          result={lastResult}
          pages={pages}
          onPracticeMistakes={(mistakeQs) => launchPractice(mistakeQs, true)}
          onRetryFullSet={() => launchPractice(questions, false)}
          onSaveSession={handleSaveCurrentSession}
          onBackToStudio={() => setScreen("upload")}
          onPeekImage={(idx) => setPeekState({ open: true, index: idx })}
        />
      )}

      {screen === "history" && (
        <SavedSessionsView
          sessions={savedSessions}
          onImportSessions={handleImportSessions}
          onDeleteSession={handleDeleteSession}
          onPracticeSession={handlePracticeSavedSession}
          onLoadIntoEditor={handleLoadIntoEditor}
        />
      )}

      <PeekImageModal
        images={pages}
        initialIndex={peekState.index}
        isOpen={peekState.open}
        onClose={() => setPeekState((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}

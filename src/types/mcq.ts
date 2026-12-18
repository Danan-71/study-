export interface PageImage {
  id: string;
  name: string;
  dataUrl: string;
  base64: string;
  mimeType: string;
  width: number;
  height: number;
}

export interface McqQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  sourceImageIndex: number;
}

export interface PracticeConfig {
  title: string;
  shuffle: boolean;
  timerSeconds: 0 | 15 | 30 | 45;
}

export interface QuestionAttempt {
  questionId: string;
  selectedIndex: number | null; // null when skipped or timed out
  isCorrect: boolean;
  timedOut: boolean;
  timeSpentMs: number;
}

export interface PracticeSessionResult {
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  accuracyPercent: number;
  totalTimeMs: number;
  attempts: QuestionAttempt[];
  isMistakeRetry: boolean;
}

export interface SavedSessionRecord {
  id: string;
  title: string;
  createdAt: string;
  questions: McqQuestion[];
  lastResult?: PracticeSessionResult;
}

export interface ExtractionResponse {
  status: "ok" | "no_mcqs_found" | "blurry_unreadable";
  message: string;
  questions: McqQuestion[];
  duplicatesRemoved: number;
}

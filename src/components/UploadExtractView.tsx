import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Eye,
  FileKey2,
  ImagePlus,
  Loader2,
  Pencil,
  Play,
  Plus,
  Shuffle,
  Timer,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type {
  ExtractionResponse,
  McqQuestion,
  PageImage,
  PracticeConfig,
} from "../types/mcq";
import { processImageFile } from "../utils/imageProcessor";

const OPTION_LETTERS = ["A", "B", "C", "D", "E"];

interface UploadExtractViewProps {
  pages: PageImage[];
  onPagesChange: (pages: PageImage[]) => void;
  answerKeyImage: PageImage | null;
  onAnswerKeyChange: (img: PageImage | null) => void;
  letAiDetermineAnswers: boolean;
  onLetAiDetermineChange: (val: boolean) => void;
  questions: McqQuestion[];
  onQuestionsChange: (qs: McqQuestion[]) => void;
  config: PracticeConfig;
  onConfigChange: (cfg: PracticeConfig) => void;
  onStartPractice: () => void;
  onPeekImage: (index: number) => void;
}

export function UploadExtractView({
  pages,
  onPagesChange,
  answerKeyImage,
  onAnswerKeyChange,
  letAiDetermineAnswers,
  onLetAiDetermineChange,
  questions,
  onQuestionsChange,
  config,
  onConfigChange,
  onStartPractice,
  onPeekImage,
}: UploadExtractViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const answerKeyInputRef = useRef<HTMLInputElement>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [isProcessingImages, setIsProcessingImages] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  const handleFilesAdded = async (files: FileList | File[]) => {
    const fileArray = Array.from(files);
    if (fileArray.length === 0) return;

    setErrorMsg(null);
    setStatusNotice(null);
    setIsProcessingImages(true);

    try {
      const remainingSlots = Math.max(0, 10 - pages.length);
      if (remainingSlots === 0) {
        setErrorMsg("Maximum 10 guidebook pages per batch. Remove a page to add more.");
        return;
      }

      const slice = fileArray.slice(0, remainingSlots);
      const processed: PageImage[] = [];
      for (const file of slice) {
        const item = await processImageFile(file);
        processed.push(item);
      }

      onPagesChange([...pages, ...processed]);
      if (fileArray.length > remainingSlots) {
        setStatusNotice(`Added ${processed.length} page(s). Batch limit is 10 pages.`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not process one of the selected images.");
    } finally {
      setIsProcessingImages(false);
    }
  };

  const handleAnswerKeyFile = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setErrorMsg(null);
    setIsProcessingImages(true);
    try {
      const processed = await processImageFile(files[0]);
      onAnswerKeyChange(processed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not process answer key image.");
    } finally {
      setIsProcessingImages(false);
    }
  };

  // Support Ctrl+V image paste from clipboard on desktop
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;

      const items = e.clipboardData?.items;
      if (!items) return;
      const imageFiles: File[] = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) imageFiles.push(file);
        }
      }
      if (imageFiles.length > 0) {
        e.preventDefault();
        void handleFilesAdded(imageFiles);
      }
    };
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  });

  const handleExtract = async () => {
    if (pages.length === 0) {
      setErrorMsg("Upload at least one guidebook MCQ page photo first.");
      return;
    }

    setErrorMsg(null);
    setStatusNotice(null);
    setIsExtracting(true);
    setEditingId(null);

    try {
      const response = await fetch("/api/extract-mcqs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          images: pages.map((p) => ({ base64: p.base64, mimeType: p.mimeType })),
          answerKeyImage: answerKeyImage
            ? { base64: answerKeyImage.base64, mimeType: answerKeyImage.mimeType }
            : null,
          letAiDetermineAnswers,
        }),
      });

      const payload = (await response.json()) as ExtractionResponse & { error?: string };

      if (!response.ok) {
        throw new Error(payload.error || "Extraction failed. Please try again.");
      }

      if (payload.status === "blurry_unreadable" || payload.status === "no_mcqs_found") {
        setErrorMsg(payload.message);
        return;
      }

      onQuestionsChange(payload.questions);
      const dedupNote =
        payload.duplicatesRemoved > 0
          ? ` (${payload.duplicatesRemoved} duplicate${payload.duplicatesRemoved > 1 ? "s" : ""} removed)`
          : "";
      setStatusNotice(`Extracted ${payload.questions.length} MCQs cleanly${dedupNote}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to extract MCQs.");
    } finally {
      setIsExtracting(false);
    }
  };

  const updateQuestion = (id: string, patch: Partial<McqQuestion>) => {
    onQuestionsChange(
      questions.map((q) => (q.id === id ? { ...q, ...patch } : q))
    );
  };

  const deleteQuestion = (id: string) => {
    onQuestionsChange(questions.filter((q) => q.id !== id));
    if (editingId === id) setEditingId(null);
  };

  const addOptionToQuestion = (q: McqQuestion) => {
    if (q.options.length >= 5) return;
    updateQuestion(q.id, { options: [...q.options, `Option ${OPTION_LETTERS[q.options.length]}`] });
  };

  const removeOptionFromQuestion = (q: McqQuestion, optIdx: number) => {
    if (q.options.length <= 2) return;
    const nextOptions = q.options.filter((_, i) => i !== optIdx);
    let nextCorrect = q.correctIndex;
    if (optIdx === q.correctIndex) nextCorrect = 0;
    else if (optIdx < q.correctIndex) nextCorrect = Math.max(0, q.correctIndex - 1);
    updateQuestion(q.id, { options: nextOptions, correctIndex: nextCorrect });
  };

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <div className="mb-6 sm:mb-8">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 text-balance">
          Turn guidebook pages into rapid MCQ practice
        </h1>
        <p className="mt-1.5 text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-2xl">
          Upload photos of Bangla or English MCQ pages, verify the extracted questions, and run a zero-clutter Druto drill.
        </p>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="mb-6 p-4 rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200 flex items-start gap-3"
        >
          <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          <div className="flex-1 text-sm leading-relaxed">{errorMsg}</div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            aria-label="Dismiss error"
            className="text-rose-600 dark:text-rose-400 hover:opacity-75 p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {statusNotice && !errorMsg && (
        <div
          role="status"
          className="mb-6 p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200 flex items-center gap-3 text-sm"
        >
          <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span className="flex-1">{statusNotice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* LEFT COLUMN: Upload & Answer Key Controls */}
        <section className="lg:col-span-5 space-y-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6">
            <div className="flex items-center justify-between gap-4 mb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  1. Guidebook MCQ Pages
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  JPG, PNG, or WebP · Bangla, English, & Math · Paste with Ctrl+V
                </p>
              </div>
              {pages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onPagesChange([]);
                    setStatusNotice(null);
                  }}
                  className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors whitespace-nowrap"
                >
                  Clear all
                </button>
              )}
            </div>

            {/* Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                if (e.dataTransfer.files?.length) {
                  void handleFilesAdded(e.dataTransfer.files);
                }
              }}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`cursor-pointer rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                isDragging
                  ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30"
                  : "border-slate-300 dark:border-slate-700 hover:border-emerald-500/70 dark:hover:border-emerald-500/60 bg-slate-50/60 dark:bg-slate-950/40"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) void handleFilesAdded(e.target.files);
                  e.target.value = "";
                }}
              />
              <div className="mx-auto w-11 h-11 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center mb-3">
                {isProcessingImages ? (
                  <Loader2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 animate-spin" />
                ) : (
                  <Upload className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                )}
              </div>
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                Drop guidebook photos or click to browse
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Up to 10 pages per batch ({pages.length}/10 added)
              </p>
            </div>

            {/* Page Thumbnails */}
            {pages.length > 0 && (
              <div className="mt-4 grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                {pages.map((page, index) => (
                  <div
                    key={page.id}
                    className="group relative rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 aspect-[3/4]"
                  >
                    <button
                      type="button"
                      onClick={() => onPeekImage(index)}
                      className="w-full h-full block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                      title={`View Page ${index + 1}`}
                    >
                      <img
                        src={page.dataUrl}
                        alt={`Guidebook page ${index + 1}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-2 py-1 flex items-center justify-between text-[11px] font-medium text-white">
                      <span className="tabular-nums">Page {index + 1}</span>
                      <Eye className="w-3 h-3 opacity-80" />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onPagesChange(pages.filter((item) => item.id !== page.id))
                      }
                      aria-label={`Remove page ${index + 1}`}
                      className="absolute top-1.5 right-1.5 w-6 h-6 rounded-md bg-slate-900/75 text-white hover:bg-rose-600 flex items-center justify-center transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Answer Key Section */}
            <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <FileKey2 className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    2. Answer Key (Optional)
                  </span>
                </div>
                {answerKeyImage && (
                  <button
                    type="button"
                    onClick={() => onAnswerKeyChange(null)}
                    className="text-xs text-rose-600 dark:text-rose-400 hover:underline font-medium"
                  >
                    Remove key
                  </button>
                )}
              </div>

              <input
                ref={answerKeyInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => {
                  void handleAnswerKeyFile(e.target.files);
                  e.target.value = "";
                }}
              />

              {answerKeyImage ? (
                <div className="flex items-center gap-3 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50">
                  <img
                    src={answerKeyImage.dataUrl}
                    alt="Uploaded answer key"
                    referrerPolicy="no-referrer"
                    className="w-12 h-14 object-cover rounded-lg border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                      {answerKeyImage.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Will cross-check extracted MCQs
                    </p>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => answerKeyInputRef.current?.click()}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 flex items-center justify-center gap-2 transition-colors"
                >
                  <ImagePlus className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                  <span>Upload Separate Answer Key Photo</span>
                </button>
              )}

              <label className="flex items-start gap-3 cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={letAiDetermineAnswers}
                  onChange={(e) => onLetAiDetermineChange(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-emerald-600 focus:ring-emerald-500"
                />
                <span className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-snug">
                  Let AI determine the correct answer if no key photo is provided
                </span>
              </label>
            </div>

            {/* Extract CTA */}
            <button
              type="button"
              onClick={handleExtract}
              disabled={pages.length === 0 || isExtracting || isProcessingImages}
              className="mt-6 w-full min-h-[48px] px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-sm sm:text-base flex items-center justify-center gap-2.5 transition-all"
            >
              {isExtracting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Extracting MCQs from {pages.length} page{pages.length > 1 ? "s" : ""}…</span>
                </>
              ) : (
                <span>
                  {questions.length > 0 ? "Re-extract MCQs" : "Extract MCQs"}
                </span>
              )}
            </button>
          </div>
        </section>

        {/* RIGHT COLUMN: Extracted Questions Preview & Practice Setup */}
        <section className="lg:col-span-7 space-y-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Extracted Questions Preview
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {questions.length === 0
                    ? "No questions loaded yet"
                    : `${questions.length} question${questions.length === 1 ? "" : "s"} ready · Click pencil to fix any OCR typo`}
                </p>
              </div>

              {questions.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const newQ: McqQuestion = {
                      id: `manual_${Date.now()}`,
                      question: "New question",
                      options: ["Option A", "Option B", "Option C", "Option D"],
                      correctIndex: 0,
                      explanation: "",
                      sourceImageIndex: 0,
                    };
                    onQuestionsChange([...questions, newQ]);
                    setEditingId(newQ.id);
                  }}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add question</span>
                </button>
              )}
            </div>

            {questions.length === 0 ? (
              <div className="py-12 px-4 text-center">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  Upload guidebook photos on the left and extract MCQs
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 max-w-md mx-auto leading-relaxed">
                  Supports Bangla & English printed pages, multi-statement (i, ii, iii) questions, 3 to 5 options, and science/math notation. Or import a saved JSON set in Saved Sessions.
                </p>
              </div>
            ) : (
              <>
                {/* Practice Options Bar */}
                <div className="py-4 border-b border-slate-200 dark:border-slate-800 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="set-title"
                        className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                      >
                        Practice Set Title
                      </label>
                      <input
                        id="set-title"
                        type="text"
                        value={config.title}
                        onChange={(e) =>
                          onConfigChange({ ...config, title: e.target.value })
                        }
                        placeholder="e.g., Physics Ch. 3 Motion"
                        className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>

                    <div className="flex items-end gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onConfigChange({ ...config, shuffle: !config.shuffle })
                        }
                        className={`flex-1 min-h-[40px] px-3 py-2 rounded-lg border text-xs sm:text-sm font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                          config.shuffle
                            ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300"
                            : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                        }`}
                      >
                        <Shuffle className="w-4 h-4 shrink-0" />
                        <span>Shuffle: {config.shuffle ? "On" : "Off"}</span>
                      </button>
                    </div>
                  </div>

                  {/* Per-question timer segmented control */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
                      <Timer className="w-4 h-4" />
                      <span>Per-question timer</span>
                    </div>
                    <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                      {([0, 15, 30, 45] as const).map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() =>
                            onConfigChange({ ...config, timerSeconds: sec })
                          }
                          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors tabular-nums whitespace-nowrap ${
                            config.timerSeconds === sec
                              ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-sm"
                              : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                          }`}
                        >
                          {sec === 0 ? "Off" : `${sec}s`}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onStartPractice}
                    className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 text-white font-semibold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Start Druto Practice ({questions.length} MCQs)</span>
                  </button>
                </div>

                {/* Compact Question List */}
                <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[560px] overflow-y-auto pr-1">
                  {questions.map((q, idx) => {
                    const isEditing = editingId === q.id;
                    return (
                      <div key={q.id} className="py-4">
                        {isEditing ? (
                          <div className="space-y-3 bg-slate-50 dark:bg-slate-950/60 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 tabular-nums">
                                Editing Q{idx + 1}
                              </span>
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700"
                              >
                                Done
                              </button>
                            </div>

                            <textarea
                              value={q.question}
                              onChange={(e) =>
                                updateQuestion(q.id, { question: e.target.value })
                              }
                              rows={2}
                              className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                              placeholder="Question stem"
                            />

                            <div className="space-y-2">
                              {q.options.map((opt, optIdx) => (
                                <div key={optIdx} className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateQuestion(q.id, { correctIndex: optIdx })
                                    }
                                    title="Mark as correct option"
                                    className={`w-8 h-9 rounded-lg text-xs font-bold shrink-0 border transition-colors ${
                                      q.correctIndex === optIdx
                                        ? "bg-emerald-600 border-emerald-600 text-white"
                                        : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                                    }`}
                                  >
                                    {OPTION_LETTERS[optIdx] || optIdx + 1}
                                  </button>
                                  <input
                                    type="text"
                                    value={opt}
                                    onChange={(e) => {
                                      const next = [...q.options];
                                      next[optIdx] = e.target.value;
                                      updateQuestion(q.id, { options: next });
                                    }}
                                    className="flex-1 min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                  />
                                  {q.options.length > 2 && (
                                    <button
                                      type="button"
                                      onClick={() => removeOptionFromQuestion(q, optIdx)}
                                      aria-label="Remove option"
                                      className="p-1.5 text-slate-400 hover:text-rose-600"
                                    >
                                      <X className="w-4 h-4" />
                                    </button>
                                  )}
                                </div>
                              ))}
                              {q.options.length < 5 && (
                                <button
                                  type="button"
                                  onClick={() => addOptionToQuestion(q)}
                                  className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Add option</span>
                                </button>
                              )}
                            </div>

                            <input
                              type="text"
                              value={q.explanation}
                              onChange={(e) =>
                                updateQuestion(q.id, { explanation: e.target.value })
                              }
                              placeholder="Concise 1–2 line explanation"
                              className="w-full min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            />
                          </div>
                        ) : (
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="text-xs text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-2 tabular-nums">
                                <span className="font-semibold text-slate-700 dark:text-slate-300">
                                  Q{idx + 1}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  Answer: {OPTION_LETTERS[q.correctIndex] || q.correctIndex + 1}
                                </span>
                                {pages.length > 0 && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <button
                                      type="button"
                                      onClick={() => onPeekImage(q.sourceImageIndex)}
                                      className="text-emerald-700 dark:text-emerald-400 hover:underline font-medium"
                                    >
                                      Page {q.sourceImageIndex + 1}
                                    </button>
                                  </>
                                )}
                              </div>

                              <p className="text-sm font-medium text-slate-900 dark:text-slate-100 whitespace-pre-line leading-relaxed">
                                {q.question}
                              </p>

                              <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                {q.options.map((opt, optIdx) => (
                                  <div
                                    key={optIdx}
                                    className={`text-xs px-2.5 py-1.5 rounded-lg border ${
                                      optIdx === q.correctIndex
                                        ? "border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200 font-medium"
                                        : "border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-400"
                                    }`}
                                  >
                                    <span className="font-semibold mr-1.5">
                                      {OPTION_LETTERS[optIdx] || optIdx + 1}.
                                    </span>
                                    <span>{opt}</span>
                                  </div>
                                ))}
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => setEditingId(q.id)}
                                aria-label={`Edit question ${idx + 1}`}
                                className="min-h-[36px] min-w-[36px] rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteQuestion(q.id)}
                                aria-label={`Delete question ${idx + 1}`}
                                className="min-h-[36px] min-w-[36px] rounded-lg text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

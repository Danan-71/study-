import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = "gemini-4-hydrogen";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

interface IncomingImage {
  base64: string;
  mimeType: string;
}

interface RawExtractedMcq {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  sourceImageIndex: number;
}

interface GeminiExtractionPayload {
  status: "ok" | "no_mcqs_found" | "blurry_unreadable";
  message: string;
  questions: RawExtractedMcq[];
}

function cleanOptionText(raw: string): string {
  // Remove leading option markers like "A.", "(A)", "a)", "ক.", "(ক)", "১.", "1)"
  return raw
    .replace(/^\s*(?:\(?[A-Ea-eকখগঘঙ০-৯0-9]{1,2}\)?[.):\-]\s*)/u, "")
    .trim();
}

function normalizeForDedup(text: string): string {
  return text
    .replace(/^\s*(?:[০-৯0-9]{1,4}[.):\-]\s*)/u, "")
    .toLowerCase()
    .replace(/[\s\u00A0]+/g, " ")
    .replace(/[।.,!?;:'"“”‘’()[\]{}]/g, "")
    .trim();
}

function getFriendlyGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();

  if (lower.includes("api_key_invalid") || lower.includes("permission_denied") || lower.includes("api key")) {
    return {
      status: 401,
      message: "Gemini API key is missing or invalid. Please verify GEMINI_API_KEY in Settings > Secrets.",
    };
  }
  if (lower.includes("resource_exhausted") || lower.includes("429") || lower.includes("quota")) {
    return {
      status: 429,
      message: "API rate limit reached. Please wait a few seconds and try extracting again.",
    };
  }
  if (lower.includes("404") || lower.includes("not_found")) {
    return {
      status: 502,
      message: "The configured Gemini model could not be reached. Please try again shortly.",
    };
  }
  return {
    status: 500,
    message: "Failed to analyze the uploaded pages. Please check that the images are clear and try again.",
  };
}

async function callGeminiWithRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message.toLowerCase() : "";
      const isRetryable =
        msg.includes("503") ||
        msg.includes("500") ||
        msg.includes("429") ||
        msg.includes("timeout") ||
        msg.includes("network");
      if (!isRetryable || attempt === maxAttempts) {
        throw err;
      }
      const delayMs = 600 * Math.pow(2, attempt - 1);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

const extractionSchema = {
  type: "object",
  properties: {
    status: {
      type: "string",
      enum: ["ok", "no_mcqs_found", "blurry_unreadable"],
      description:
        "Use 'ok' if one or more MCQs were extracted, 'blurry_unreadable' if the photo is too blurry/dark/cropped to read, or 'no_mcqs_found' if the image does not contain multiple-choice questions.",
    },
    message: {
      type: "string",
      description:
        "Brief summary when status is 'ok', or a clear user-facing explanation when 'blurry_unreadable' or 'no_mcqs_found'.",
    },
    questions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          question: {
            type: "string",
            description:
              "Complete question stem in its original language (Bangla, English, or mixed), preserving math/science notation cleanly with Unicode symbols (e.g. x², H₂O, √, π, →). Remove leading question numbering like '12.' or '১২.'",
          },
          options: {
            type: "array",
            items: { type: "string" },
            description:
              "Ordered array of all answer choices (typically 4, or 3 or 5 if printed that way) WITHOUT leading option letters like 'A.', 'ক)', '(1)'.",
          },
          correctIndex: {
            type: "integer",
            description:
              "0-based index into options for the correct answer. Determine from the Answer Key image if provided, or printed answer marks, or solve accurately if AI determination is enabled.",
          },
          explanation: {
            type: "string",
            description:
              "Concise 1-2 line explanation of why the correct option is right, written in the same primary language as the question (Bangla or English).",
          },
          sourceImageIndex: {
            type: "integer",
            description: "0-based index of the guidebook page image containing this question.",
          },
        },
        required: ["question", "options", "correctIndex", "explanation", "sourceImageIndex"],
      },
    },
  },
  required: ["status", "message", "questions"],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "40mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.post("/api/extract-mcqs", async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({
          error: "GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.",
        });
      }

      const {
        images,
        answerKeyImage,
        letAiDetermineAnswers = true,
      } = req.body as {
        images?: IncomingImage[];
        answerKeyImage?: IncomingImage | null;
        letAiDetermineAnswers?: boolean;
      };

      if (!Array.isArray(images) || images.length === 0) {
        return res.status(400).json({ error: "Please upload at least one guidebook page image." });
      }

      if (images.length > 10) {
        return res.status(400).json({ error: "Please upload up to 10 pages per extraction batch." });
      }

      for (const img of images) {
        if (!img?.base64 || !img?.mimeType || !img.mimeType.startsWith("image/")) {
          return res.status(400).json({ error: "Invalid image format provided." });
        }
      }

      const inputBlocks: Array<
        | { type: "text"; text: string }
        | { type: "image"; mime_type: string; data: string }
      > = [];

      images.forEach((img, index) => {
        inputBlocks.push({
          type: "text",
          text: `Guidebook MCQ Page ${index + 1} (use sourceImageIndex: ${index}):`,
        });
        inputBlocks.push({
          type: "image",
          mime_type: img.mimeType,
          data: img.base64,
        });
      });

      if (answerKeyImage?.base64 && answerKeyImage?.mimeType) {
        inputBlocks.push({
          type: "text",
          text: "Separate Answer Key Photo (match question numbers from the guidebook pages to this answer key):",
        });
        inputBlocks.push({
          type: "image",
          mime_type: answerKeyImage.mimeType,
          data: answerKeyImage.base64,
        });
      }

      const instructionLines = [
        "Extract EVERY multiple-choice question (MCQ) visible in the guidebook page image(s) above.",
        answerKeyImage
          ? "Use the Separate Answer Key Photo to verify and set correctIndex for each question number."
          : letAiDetermineAnswers
            ? "No separate answer key was uploaded. Determine the scientifically/factually correct option for each question (or use printed tick/highlight marks if visible) and set correctIndex accurately."
            : "Only use printed answer marks/keys visible on the page if present; otherwise select the best verified option and note in the explanation if no printed key was visible.",
        "Preserve Bangla Unicode characters, Bangla numerals (১, ২, ৩...), English text, and math/chemistry notation cleanly.",
        "If an MCQ has 3, 4, or 5 options (e.g., ক/খ/গ/ঘ or A/B/C/D/E), include all printed options in exact order without option letter prefixes.",
        "For combination/multiple-statement Bangla MCQs (e.g. 'নিচের কোনটি সঠিক? i. ... ii. ... iii. ... ক) i ও ii ...'), include the numbered statements (i, ii, iii) cleanly inside the question stem and keep the option choices (i ও ii, ii ও iii, etc.) in options.",
        "Do NOT repeat duplicate questions if consecutive photos overlap.",
        "Keep each explanation concise (1-2 crisp lines) in the same language as the question.",
      ];

      inputBlocks.push({
        type: "text",
        text: instructionLines.join("\n"),
      });

      const interaction = await callGeminiWithRetry(() =>
        ai.interactions.create({
          model: MODEL_NAME,
          system_instruction:
            "You are an expert OCR and academic MCQ parser specializing in Bangladeshi and international guidebooks (Bangla, English, Physics, Chemistry, Biology, Math, ICT, General Knowledge). Always output strict JSON matching the requested schema.",
          input: inputBlocks,
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: extractionSchema,
          },
        })
      );

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        return res.status(502).json({
          error: "Gemini returned an empty response. Please try again with clearer photos.",
        });
      }

      let parsed: GeminiExtractionPayload;
      try {
        parsed = JSON.parse(rawText) as GeminiExtractionPayload;
      } catch {
        return res.status(502).json({
          error: "Could not parse the extracted questions cleanly. Please retry.",
        });
      }

      if (parsed.status === "blurry_unreadable" || parsed.status === "no_mcqs_found") {
        return res.json({
          status: parsed.status,
          message:
            parsed.message ||
            (parsed.status === "blurry_unreadable"
              ? "The uploaded image appears too blurry or low-contrast to read MCQs reliably."
              : "No multiple-choice questions were detected in the uploaded image(s)."),
          questions: [],
          duplicatesRemoved: 0,
        });
      }

      const rawList = Array.isArray(parsed.questions) ? parsed.questions : [];
      const seenStems = new Set<string>();
      const cleanedQuestions: Array<RawExtractedMcq & { id: string }> = [];
      let duplicatesRemoved = 0;

      for (const item of rawList) {
        const stem = (item.question || "")
          .replace(/^\s*(?:[০-৯0-9]{1,4}[.):\-]\s*)/u, "")
          .trim();
        if (!stem) continue;

        const cleanedOptions = (Array.isArray(item.options) ? item.options : [])
          .map((opt) => cleanOptionText(String(opt ?? "")))
          .filter((opt) => opt.length > 0);

        if (cleanedOptions.length < 2) continue;

        const dedupKey = `${normalizeForDedup(stem)}::${cleanedOptions.map(normalizeForDedup).join("|")}`;
        if (seenStems.has(dedupKey)) {
          duplicatesRemoved += 1;
          continue;
        }
        seenStems.add(dedupKey);

        let safeCorrectIndex = Number.isInteger(item.correctIndex) ? item.correctIndex : 0;
        if (safeCorrectIndex < 0 || safeCorrectIndex >= cleanedOptions.length) {
          safeCorrectIndex = 0;
        }

        const safeSourceIndex =
          Number.isInteger(item.sourceImageIndex) &&
          item.sourceImageIndex >= 0 &&
          item.sourceImageIndex < images.length
            ? item.sourceImageIndex
            : 0;

        cleanedQuestions.push({
          id: `q_${Date.now()}_${cleanedQuestions.length + 1}_${Math.random().toString(36).slice(2, 6)}`,
          question: stem,
          options: cleanedOptions,
          correctIndex: safeCorrectIndex,
          explanation: (item.explanation || "").trim() || "Review the concept and correct choice above.",
          sourceImageIndex: safeSourceIndex,
        });
      }

      if (cleanedQuestions.length === 0) {
        return res.json({
          status: "no_mcqs_found",
          message: "No complete MCQs with options could be extracted from these photos.",
          questions: [],
          duplicatesRemoved: 0,
        });
      }

      return res.json({
        status: "ok",
        message: parsed.message || `Extracted ${cleanedQuestions.length} questions.`,
        questions: cleanedQuestions,
        duplicatesRemoved,
      });
    } catch (err) {
      console.error("Extraction error:", err);
      const friendly = getFriendlyGeminiError(err);
      return res.status(friendly.status).json({ error: friendly.message });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Druto MCQ Studio running on http://localhost:${PORT}`);
  });
}

startServer();

import type { PageImage } from "../types/mcq";

const MAX_DIMENSION = 2048;
const JPEG_QUALITY = 0.88;

const SUPPORTED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function processImageFile(file: File): Promise<PageImage> {
  if (!SUPPORTED_TYPES.has(file.type)) {
    throw new Error(`Unsupported format (${file.type || "unknown"}). Please upload JPG, PNG, or WebP images.`);
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`${file.name} appears corrupted or unreadable.`));
    image.src = rawDataUrl;
  });

  let targetWidth = img.naturalWidth;
  let targetHeight = img.naturalHeight;

  if (targetWidth > MAX_DIMENSION || targetHeight > MAX_DIMENSION) {
    const scale = MAX_DIMENSION / Math.max(targetWidth, targetHeight);
    targetWidth = Math.round(targetWidth * scale);
    targetHeight = Math.round(targetHeight * scale);
  }

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    const base64Fallback = rawDataUrl.split(",")[1] || "";
    return {
      id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: file.name,
      dataUrl: rawDataUrl,
      base64: base64Fallback,
      mimeType: file.type,
      width: img.naturalWidth,
      height: img.naturalHeight,
    };
  }

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  const outputMime = file.type === "image/png" && targetWidth * targetHeight < 1_500_000
    ? "image/png"
    : "image/jpeg";

  const processedDataUrl = canvas.toDataURL(outputMime, JPEG_QUALITY);
  const base64 = processedDataUrl.split(",")[1] || "";

  return {
    id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: file.name,
    dataUrl: processedDataUrl,
    base64,
    mimeType: outputMime,
    width: targetWidth,
    height: targetHeight,
  };
}

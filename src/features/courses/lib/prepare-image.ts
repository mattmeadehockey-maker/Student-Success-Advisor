/**
 * Runs in the browser. Shrinks a big screenshot before it is sent (phone screenshots and 4K monitors can top the 5 MB
 * limit and make the upload slow) while keeping the text readable: width up to 1800 px, height up to 6000 px, JPEG at
 * 90%. Small pictures, and any that can't be redrawn, go as they are.
 */

const SMALL_BYTES = 1.5 * 1024 * 1024;
const MAX_W = 1800;
const MAX_H = 6000;

/** The scale to draw at (1 = leave alone). Pure, so it can be tested. */
export function scaleFor(width: number, height: number): number {
  if (!width || !height) return 1;
  return Math.min(1, MAX_W / width, MAX_H / height);
}

export async function prepareImage(file: File): Promise<File> {
  if (typeof createImageBitmap !== "function" || typeof document === "undefined") return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = scaleFor(bitmap.width, bitmap.height);
    if (scale === 1 && file.size <= SMALL_BYTES) {
      bitmap.close();
      return file;
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return file;
    }
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}

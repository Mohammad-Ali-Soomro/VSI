import "server-only";
import { Worker } from "node:worker_threads";
import { join } from "node:path";
import { createHash } from "node:crypto";
export const MAX_FILE_BYTES = 2 * 1024 * 1024;
export const mediaTypes = {
  txt: "text/plain",
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
} as const;
export function fileMetadata(name: string, type: string, size: number) {
  const extension = name
    .split(".")
    .pop()
    ?.toLowerCase() as keyof typeof mediaTypes;
  const expected = mediaTypes[extension];
  if (
    !expected ||
    size < 20 ||
    size > MAX_FILE_BYTES ||
    (type && type !== expected && type !== "application/octet-stream")
  )
    throw new Error("Use a UTF-8 TXT, PDF or DOCX file up to 2 MB.");
  const filename =
    name
      .replace(/[^a-zA-Z0-9 ._-]/g, "_")
      .replace(/^[^a-zA-Z0-9]+/, "")
      .slice(0, 120) || `source.${extension}`;
  return { filename, media_type: expected };
}
export async function extractText(
  bytes: Uint8Array,
  type: string,
): Promise<string> {
  if (bytes.length > MAX_FILE_BYTES) throw new Error("File exceeds 2 MB.");
  return new Promise((resolve, reject) => {
    const worker = new Worker(join(process.cwd(), "scripts/sop-worker.mjs"), {
      workerData: { bytes, type },
      resourceLimits: {
        maxOldGenerationSizeMb: 128,
        maxYoungGenerationSizeMb: 32,
      },
      stdout: true,
      stderr: true,
    });
    // Drain diagnostics; parser warnings can contain document data and never enter logs.
    worker.stdout?.resume();
    worker.stderr?.resume();
    const stop = () => {
      clearTimeout(timer);
      void worker.terminate();
    };
    const timer = setTimeout(() => {
      stop();
      reject(
        new Error("Extraction timed out. Use a shorter text-only document."),
      );
    }, 10000);
    worker.once("message", (m: { text?: string; error?: string }) => {
      stop();
      if (typeof m.text === "string") resolve(m.text);
      else
        reject(
          new Error(
            "Cannot safely extract this file. Use text-only PDF/DOCX or paste the SOP. Scans, encrypted PDFs, macros and external document links are unsupported.",
          ),
        );
    });
    worker.once("error", () => {
      stop();
      reject(new Error("Document extraction failed. Try a plain text SOP."));
    });
    worker.once("exit", (code) => {
      if (code !== 0) {
        clearTimeout(timer);
        reject(new Error("Document exceeded extraction limits."));
      }
    });
  });
}
export const sourceHash = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");

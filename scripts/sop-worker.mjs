// Isolated, time/memory-bounded text extraction. No rendering, macros or HTML output.
import { parentPort, workerData } from "node:worker_threads";
import { unzipSync } from "fflate";
const bytes = new Uint8Array(workerData.bytes);
const maxText = 50000;
try {
  let text = "";
  if (workerData.type === "text/plain") {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text))
      throw new Error("BINARY_TEXT");
  } else if (workerData.type === "application/pdf") {
    if (new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-")
      throw new Error("BAD_SIGNATURE");
    const pdf = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const task = pdf.getDocument({
      data: bytes,
      isEvalSupported: false,
      disableFontFace: true,
      useSystemFonts: false,
      stopAtErrors: true,
      maxImageSize: 0,
    });
    try {
      const doc = await task.promise;
      if (doc.numPages > 40) throw new Error("PAGE_LIMIT");
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i),
          content = await page.getTextContent();
        text +=
          content.items
            .filter((x) => "str" in x)
            .map((x) => x.str + (x.hasEOL ? "\n" : " "))
            .join("") + "\n";
        if (text.length > maxText) throw new Error("TEXT_LIMIT");
        page.cleanup();
      }
    } finally {
      await task.destroy();
    }
  } else {
    if (bytes[0] !== 80 || bytes[1] !== 75) throw new Error("BAD_SIGNATURE");
    let expanded = 0,
      count = 0;
    const archive = unzipSync(bytes, {
      filter: (f) => {
        count++;
        expanded += f.originalSize;
        if (
          count > 200 ||
          expanded > 8 * 1024 * 1024 ||
          f.originalSize > 4 * 1024 * 1024 ||
          /vbaProject|embeddings\/|activeX\/|\.\.\/|^\//i.test(f.name)
        )
          throw new Error("UNSAFE_ARCHIVE");
        return /\.xml$|\.rels$/.test(f.name);
      },
    });
    if (!archive["word/document.xml"] || !archive["[Content_Types].xml"])
      throw new Error("BAD_DOCX");
    for (const [name, part] of Object.entries(archive)) {
      const xml = new TextDecoder().decode(part);
      if (
        /<!DOCTYPE|<!ENTITY|macroEnabled|TargetMode\s*=\s*["']External|<w:altChunk/i.test(
          xml,
        )
      )
        throw new Error("UNSAFE_DOCUMENT");
      if (name === "word/document.xml" && part.length > 4 * 1024 * 1024)
        throw new Error("TEXT_LIMIT");
    }
    const mammoth = await import("mammoth");
    const result = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
    text = result.value;
  }
  text = text
    .replace(/\r\n?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (text.length < 20 || text.length > maxText) throw new Error("TEXT_LIMIT");
  parentPort.postMessage({ text });
} catch {
  parentPort.postMessage({ error: "EXTRACTION_FAILED" });
}

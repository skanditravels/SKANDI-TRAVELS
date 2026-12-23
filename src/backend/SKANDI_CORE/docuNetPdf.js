// Private backend module. Only DocuNet supplies a short-lived Storage URL.
import * as https from "https";
import { Buffer } from "buffer";
import { createHash } from "crypto";
import { PDFDocument } from "pdf-lib";

const MAX_BYTES = 50 * 1024 * 1024;
const invalid = () => new Error("DOCUNET_PDF_INVALID");
const changed = () => new Error("DOCUNET_STORAGE_CHANGED_REFRESH");
const unreadable = () => new Error("DOCUNET_PDF_SOURCE_FAILED");

async function readPdf(url, size) {
  if (!Number.isSafeInteger(size) || size < 1 || size > MAX_BYTES) throw invalid();
  let target;
  try { target = new URL(url); } catch { throw unreadable(); }
  if (target.protocol !== "https:" || target.username || target.password ||
      !target.pathname.startsWith("/storage/v1/object/sign/docunet-controlled/")) throw unreadable();

  return new Promise((resolve, reject) => {
    // Never follow redirects, return provider errors, or buffer beyond the verified size.
    const fail = () => reject(unreadable());
    const req = https.get(target, res => {
      res.on("error", fail);
      res.on("aborted", fail);
      if (res.statusCode !== 200 || !/^application\/pdf(?:\s*;|$)/i.test(res.headers["content-type"] || "")) {
        fail();
        res.destroy();
        return;
      }
      const chunks = [];
      let length = 0;
      res.on("data", chunk => {
        length += chunk.length;
        if (length > size) {
          reject(changed());
          res.destroy();
          return;
        }
        chunks.push(chunk);
      });
      res.on("end", () => length === size ? resolve(Buffer.concat(chunks, size)) : reject(changed()));
    });
    req.on("error", fail);
    const timer = setTimeout(() => {
      reject(new Error("DOCUNET_PDF_TIMEOUT"));
      req.destroy();
    }, 20000);
    req.on("close", () => clearTimeout(timer));
  });
}

export async function inspectDocuNetPdf({ url, size, checksum }) {
  const bytes = await readPdf(url, size);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  if (checksum != null && checksum !== sha256) throw changed();

  // The parser can recover partial PDFs. Controlled revisions require a complete
  // file, the actual page tree and readable pages, even when a title or MIME type looks valid.
  const header = /^%PDF-(\d\.\d)[\r\n]/.exec(bytes.subarray(0, 16).toString("latin1"));
  const end = /startxref\s+(\d+)\s+%%EOF\s*$/.exec(bytes.subarray(-1024).toString("latin1"));
  if (!header || !end || !(Number(end[1]) > 0 && Number(end[1]) < size)) throw invalid();

  let pdf, pages, count;
  try {
    pdf = await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: true });
    pages = pdf.getPages();
    count = pdf.catalog.Pages().Count().asNumber();
    for (const page of pages) {
      const { width, height } = page.getSize();
      if (!(Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0)) throw invalid();
    }
  } catch {
    throw invalid();
  }
  if (pdf.isEncrypted || !pages.length || pages.length !== count) {
    throw new Error("DOCUNET_STORAGE_PDF_PAGE_COUNT_UNVERIFIED");
  }
  return { pageCount: pages.length, pdfVersion: header[1], sha256 };
}

import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export type SignatureCertificateInput = {
  title: string;
  employeeName: string;
  signerName: string;
  signedAt: string;
  documentSha256: string;
  signatureSha256: string;
  requestId: string;
  organizationName: string;
};

/** The lines printed on the signature page. Kept separate so the wording is testable. */
export function buildSignatureCertificateLines(input: SignatureCertificateInput): string[] {
  return [
    "Electronic signature record",
    "",
    `Letter: ${input.title}`,
    `Organization: ${input.organizationName}`,
    `Employee: ${input.employeeName}`,
    `Signed by (typed name): ${input.signerName}`,
    `Signed at: ${input.signedAt}`,
    `Request ID: ${input.requestId}`,
    "",
    "Signature image SHA-256:",
    input.signatureSha256,
    "",
    "Letter content SHA-256 (before signing):",
    input.documentSha256,
    "",
    "The employee drew the signature above and confirmed they had read the letter.",
  ];
}

/**
 * Append a signature page to the unsigned letter PDF. Only the drawn signature image and the
 * record lines are added; the letter pages are left as they were sent.
 */
export async function appendSignatureCertificate(input: {
  unsignedPdf: Uint8Array;
  signaturePng: Uint8Array;
  lines: string[];
}): Promise<Uint8Array> {
  const doc = await PDFDocument.load(input.unsignedPdf);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const signature = await doc.embedPng(input.signaturePng);

  const page = doc.addPage([595, 842]);
  const { height } = page.getSize();
  let y = height - 60;
  for (const [index, line] of input.lines.entries()) {
    const isHeading = index === 0;
    const safe = toWinAnsi(line, font);
    page.drawText(safe, {
      x: 50,
      y,
      size: isHeading ? 16 : 10.5,
      font: isHeading ? bold : font,
      color: rgb(0.1, 0.12, 0.1),
    });
    y -= isHeading ? 26 : 16;
  }

  const boxWidth = 300;
  const boxHeight = 110;
  const scale = Math.min(boxWidth / signature.width, boxHeight / signature.height, 1);
  page.drawRectangle({
    x: 50,
    y: y - boxHeight,
    width: boxWidth,
    height: boxHeight,
    borderColor: rgb(0.75, 0.78, 0.75),
    borderWidth: 0.75,
  });
  page.drawImage(signature, {
    x: 58,
    y: y - boxHeight + 8,
    width: signature.width * scale,
    height: signature.height * scale,
  });

  return doc.save();
}

/** Helvetica only supports WinAnsi; replace anything else so drawing never throws. */
function toWinAnsi(line: string, font: { getCharacterSet(): number[] }): string {
  const supported = new Set(font.getCharacterSet());
  let out = "";
  for (const char of line) {
    out += supported.has(char.codePointAt(0) ?? 0) ? char : "?";
  }
  return out;
}

/** Page count for a PDF. Used to check that a signed copy keeps every letter page plus the signature page. */
export async function pdfPageCount(bytes: Uint8Array): Promise<number> {
  return (await PDFDocument.load(bytes)).getPageCount();
}

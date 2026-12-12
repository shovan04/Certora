import type { PdfReadError } from "@certora/shared";
import { HttpException } from "./http.exception";

/** Maps template upload failures to clear 4xx responses (PRD F3). */
export function toTemplateUploadException(error: PdfReadError): HttpException {
  switch (error.reason) {
    case "encrypted":
      return HttpException.unprocessable("Password-protected PDFs are not supported");
    case "empty":
      return HttpException.unprocessable("The PDF has no pages");
    case "corrupt":
      return HttpException.unprocessable("The file is damaged or is not a valid PDF");
  }
}

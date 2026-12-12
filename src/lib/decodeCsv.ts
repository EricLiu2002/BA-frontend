/**
 * Turns a chosen CSV file into text. Files are UTF-8 (a byte-order mark is dropped) or,
 * when they are not valid UTF-8, GB18030 — what Excel writes for "CSV" on Chinese Windows.
 */

/** 5,000 rows are far below this; anything bigger is almost certainly the wrong file. */
export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;

export type CsvEncoding = 'UTF-8' | 'GB18030';

export type DecodeResult = { ok: true; text: string; encoding: CsvEncoding } | { ok: false; error: string };

export function decodeCsvBytes(bytes: Uint8Array): { text: string; encoding: CsvEncoding } {
  try {
    // ignoreBOM defaults to false, which strips a leading BOM.
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), encoding: 'UTF-8' };
  } catch {
    return { text: new TextDecoder('gb18030').decode(bytes), encoding: 'GB18030' };
  }
}

export async function decodeCsvFile(file: Blob): Promise<DecodeResult> {
  if (file.size > MAX_IMPORT_BYTES) {
    return { ok: false, error: 'The file is larger than 2 MB. Split it into smaller files and import each one.' };
  }
  try {
    return { ok: true, ...decodeCsvBytes(new Uint8Array(await readBytes(file))) };
  } catch {
    return { ok: false, error: 'The file could not be read.' };
  }
}

/** FileReader rather than Blob.arrayBuffer(), which older browsers and jsdom lack. */
function readBytes(file: Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(file);
  });
}

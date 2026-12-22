// The match as a file of this device: handed to the browser to save, and read from one that the
// operator chose (PRD, FR-18 and FR-19).
import { type CsvResult, csvFileName, MAX_CSV_BYTES, readCsv, separatorFor, toCsv } from '@/csv/csv'
import type { Match } from '@/match/model'
import { newId } from '@/store/store'

export function saveMatchFile(match: Match) {
  const text = toCsv(match, separatorFor((1.5).toLocaleString(navigator.language)))
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  link.download = csvFileName(match, new Date())
  link.click()
  // The browser has to have read it first.
  setTimeout(URL.revokeObjectURL, 60_000, link.getAttribute('href'))
}

/** Only as much of the file is read as it takes to know that it is too large. */
export async function readMatchFile(file: Blob): Promise<CsvResult> {
  try {
    const bytes = new Uint8Array(await file.slice(0, MAX_CSV_BYTES + 1).arrayBuffer())
    return readCsv(bytes, newId)
  } catch {
    return { ok: false, errors: [{ row: null, message: 'The file could not be opened.' }] }
  }
}

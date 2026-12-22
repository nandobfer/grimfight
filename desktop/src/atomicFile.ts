import { closeSync, fsyncSync, openSync, renameSync, rmSync, writeFileSync } from "node:fs"

/** Antivirus and cloud sync may hold a file for a moment on Windows. */
const busy = new Set(["EPERM", "EACCES", "EBUSY"])

export function whenFree<T>(action: () => T): T {
    for (let attempt = 1; ; attempt++) {
        try {
            return action()
        } catch (error) {
            if (attempt === 5 || !busy.has((error as NodeJS.ErrnoException).code ?? "")) throw error
            Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10 * attempt)
        }
    }
}

export const replaceFile = (from: string, to: string): void => whenFree(() => renameSync(from, to))

/** Writes and flushes `path + ".tmp"`. A failure (full disk) leaves nothing behind. */
export function writeTemporary(path: string, data: string | Uint8Array): string {
    const temporary = path + ".tmp"
    try {
        const file = openSync(temporary, "w")
        try {
            writeFileSync(file, data)
            fsyncSync(file)
        } finally {
            closeSync(file)
        }
    } catch (error) {
        rmSync(temporary, { force: true })
        throw error
    }
    return temporary
}

/** Whole new content or the old one, never half a file. */
export function writeAtomic(path: string, data: string | Uint8Array): void {
    const temporary = writeTemporary(path, data)
    try {
        replaceFile(temporary, path)
    } catch (error) {
        rmSync(temporary, { force: true })
        throw error
    }
}

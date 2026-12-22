import { createHash } from "node:crypto"
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync } from "node:fs"
import { join } from "node:path"
import { MIGRATED_KEY, MOVING_KEY } from "../../src/platform/desktop.ts"
import { replaceFile, whenFree, writeTemporary } from "./atomicFile.ts"

const EXTENSION = ".save"
const HEADER = "grimfight-save 1 "
const KEPT_BACKUPS = 3
/** Preferences of this machine: outside `saves/`, the folder a cloud may sync. */
const SETTINGS = new Set(["graphics-preset", MIGRATED_KEY, MOVING_KEY])
/** Device names Windows refuses with any extension. */
const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)$/i

const escape = (char: string) => "%" + char.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")

/** Reversible file name for a storage key, valid on Windows and Linux and unable to leave its folder. */
export function fileName(key: string): string {
    if (!key || key.length > 180) throw Error("Invalid storage key")
    const name = encodeURIComponent(key).replace(/[.!'()*~]/g, escape)
    return (RESERVED.test(name) ? escape(name[0]) + name.slice(1) : name) + EXTENSION
}

const digest = (value: string) => createHash("sha256").update(value).digest("hex")

const encode = (value: string) => `${HEADER}${digest(value)}\n${value}`

/** The saved value, or undefined when the file is missing, cut short or altered. */
function read(path: string): string | undefined {
    if (!existsSync(path)) return
    const data = readFileSync(path, "utf8")
    const line = data.indexOf("\n")
    const value = data.slice(line + 1)
    if (line > 0 && data.slice(0, line) === HEADER + digest(value)) return value
}

/** Same, but a file that exists and can't be opened (locked, no permission) comes as `error`. */
function tryRead(path: string): { value?: string; error?: unknown } {
    try {
        return { value: whenFree(() => read(path)) }
    } catch (error) {
        return { error }
    }
}

/** Free name beside `path` for an original that could not be read: earlier ones are never replaced. */
function unreadPath(path: string): string {
    let free = path + ".unread"
    for (let i = 2; existsSync(free); i++) free = `${path}.unread-${i}`
    return free
}

/**
 * Saves in files, one per storage key, with the synchronous contract of `localStorage`: `set` only
 * returns after the value reached the disk and throws when it can't.
 *
 * Each write replaces the file in one step and keeps the previous one as `.bak`, used when the main
 * file is damaged. Removing a key removes the `.bak` first, so a finished run never comes back.
 *
 * A main file that could not be read may be newer than what the game got instead: it is never
 * overwritten or removed, only set aside as `.unread` (then `.unread-2`...) when the key changes.
 */
export class FileStorage {
    private readonly values = new Map<string, string>()
    /** Keys whose main file is readable: only those may replace the `.bak`. */
    private readonly intact = new Set<string>()
    /** Keys whose main file exists but could not be read. */
    private readonly unread = new Set<string>()

    constructor(
        private readonly root: string,
        private readonly report: (message: string) => void,
    ) {
        for (const folder of ["saves", "settings"]) this.load(join(root, folder))
    }

    entries(): [string, string][] {
        return [...this.values]
    }

    set(key: string, value: string): void {
        if (this.values.get(key) === value && this.intact.has(key)) return
        const path = this.path(key)
        const temporary = writeTemporary(path, encode(value))
        const previous = this.intact.has(key) ? path + ".bak" : this.isUnread(key) ? unreadPath(path) : undefined
        try {
            if (previous) replaceFile(path, previous)
            replaceFile(temporary, path)
        } catch (error) {
            if (previous && !existsSync(path)) renameSync(previous, path)
            rmSync(temporary, { force: true })
            throw error
        }
        this.values.set(key, value)
        this.intact.add(key)
        this.unread.delete(key)
    }

    remove(key: string): void {
        const path = this.path(key)
        if (this.isUnread(key)) replaceFile(path, unreadPath(path))
        rmSync(path + ".bak", { force: true })
        rmSync(path, { force: true })
        this.values.delete(key)
        this.intact.delete(key)
        this.unread.delete(key)
    }

    /** Copies `saves/` before other content touches it; only the latest copies are kept. */
    backup(label: string): void {
        const saves = join(this.root, "saves")
        const backups = join(this.root, "backups")
        if (!readdirSync(saves).length) return
        const stamp = new Date().toISOString().replace(/[:.]/g, "-")
        cpSync(saves, join(backups, `${stamp}_${label}`), { recursive: true })
        for (const old of readdirSync(backups).sort().slice(0, -KEPT_BACKUPS)) rmSync(join(backups, old), { recursive: true, force: true })
    }

    private isUnread(key: string): boolean {
        return this.unread.has(key) && existsSync(this.path(key))
    }

    private path(key: string): string {
        return join(this.root, SETTINGS.has(key) ? "settings" : "saves", fileName(key))
    }

    private load(folder: string): void {
        mkdirSync(folder, { recursive: true })
        const files = readdirSync(folder)
        for (const file of files) if (file.endsWith(EXTENSION + ".tmp")) rmSync(join(folder, file), { force: true })
        const names = new Set(files.map((file) => file.replace(/\.bak$/, "")).filter((file) => file.endsWith(EXTENSION)))
        for (const name of names) {
            const path = join(folder, name)
            let key: string
            try {
                key = decodeURIComponent(name.slice(0, -EXTENSION.length))
            } catch {
                continue
            }
            const main = tryRead(path)
            const value = main.value ?? tryRead(path + ".bak").value
            if (main.value !== undefined) this.intact.add(key)
            else {
                if (main.error) this.unread.add(key)
                const problem = main.error ? `could not be read (${main.error})` : "is damaged or missing"
                this.report(`Save ${name} ${problem}: ${value === undefined ? "no readable copy left" : "using the previous copy"}.`)
            }
            if (value !== undefined) this.values.set(key, value)
        }
    }
}

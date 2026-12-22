import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { join } from "node:path"
import { SHELL_VERSION } from "./channel.ts"
import { writeAtomic } from "./atomicFile.ts"
import { age, isNewer, matches, parseRelease, type GameFile, type Release } from "./release.ts"

/** What happened to downloaded releases, across launches. */
interface Trials {
    /** Launched but still without a menu. Found at startup: that launch failed. */
    tried?: string
    confirmed?: string
    bad: string[]
    /** Release of the previous launch, to back up the saves when it changes. */
    last?: string
}

/**
 * Game content on disk: the packaged release, never changed, and downloaded ones, which only store
 * what differs from it (files named by hash). Runs the newest one that works.
 */
export class ContentStore {
    private readonly packaged: Release
    private readonly packagedPaths: Map<string, string>
    private trials: Trials = { bad: [] }
    private urls = new Map<string, GameFile>()
    private release: Release

    constructor(
        packagedFolder: string,
        private readonly folder: string,
        private readonly updates: boolean,
        private readonly report: (message: string) => void,
    ) {
        this.packaged = parseRelease(JSON.parse(readFileSync(join(packagedFolder, "offline.json"), "utf8")))
        this.packagedPaths = new Map(this.packaged.files.map((file) => [file.hash, join(packagedFolder, file.file)]))
        this.release = this.packaged
        try {
            for (const name of ["files", "releases"]) mkdirSync(join(folder, name), { recursive: true })
            this.trials = this.readTrials()
        } catch (error) {
            this.report(`Downloaded content is unavailable, using the packaged one: ${error}`)
        }
        if (this.trials.tried) this.reject(this.trials.tried)
        this.choose()
        this.clean()
    }

    get version(): string {
        return this.release.version
    }

    /** Whether this release has never reached the menu and can still be undone. */
    get onTrial(): boolean {
        return this.trials.tried === this.version
    }

    /** Release of the previous launch when it is not the current one. */
    get replaced(): string | undefined {
        return this.trials.last === this.version ? undefined : this.trials.last
    }

    /** Whether `version` is worth downloading: newer than everything here and not known to fail. */
    wants(version: string): boolean {
        return !this.trials.bad.includes(version) && [this.version, ...this.downloaded()].every((known) => isNewer(version, known))
    }

    /** Runs the newest usable release. Called at startup, on an update and after a failure. */
    choose(): void {
        this.release = this.newest() ?? this.packaged
        this.urls = new Map(this.release.files.map((file) => [file.url, file]))
        // Asset addresses carry the build version; the bare path is the same file.
        for (const file of this.release.files) this.urls.set("/" + file.file, file)
        const proven = this.release === this.packaged || this.trials.confirmed === this.version
        this.trials.tried = proven ? undefined : this.version
    }

    /** Remembers this launch. Separate from `choose` so the saves are copied before `replaced` is lost. */
    launch(): void {
        this.trials.last = this.version
        this.writeTrials()
    }

    /** The menu showed up: this release works and older ones are no longer needed. */
    confirm(): void {
        if (!this.onTrial) return
        this.trials.confirmed = this.version
        this.trials.tried = undefined
        this.writeTrials()
        this.clean()
    }

    /** This release never reached the menu: go back to the one before it, for good. */
    fail(): void {
        this.reject(this.version)
        this.choose()
    }

    find(url: string): GameFile | undefined {
        return this.urls.get(url) ?? this.urls.get(url.split("?")[0])
    }

    path(file: GameFile): string {
        return this.packagedPaths.get(file.hash) ?? join(this.folder, "files", file.hash)
    }

    /** Files of `release` that neither the package nor earlier downloads have intact. */
    missing(release: Release): GameFile[] {
        const unique = new Map(release.files.map((file) => [file.hash, file]))
        return [...unique.values()].filter((file) => !this.packagedPaths.has(file.hash) && !this.intact(file))
    }

    /** Keeps the files of an interrupted download until it is resumed or replaced. */
    begin(release: Release): void {
        writeAtomic(this.pending, JSON.stringify(release))
    }

    save(file: GameFile, data: Uint8Array): void {
        writeAtomic(join(this.folder, "files", file.hash), data)
    }

    /** Makes a complete release available to the next `choose`. */
    stage(release: Release): void {
        if (this.missing(release).length) throw Error("Incomplete content release")
        writeAtomic(this.manifest(release.version), JSON.stringify(release))
        rmSync(this.pending, { force: true })
    }

    private newest(): Release | undefined {
        if (!this.updates) return
        for (const version of this.downloaded().sort((a, b) => age(b) - age(a))) {
            if (this.trials.bad.includes(version) || !isNewer(version, this.packaged.version)) continue
            const release = this.read(this.manifest(version))
            if (release?.version === version && release.shell <= SHELL_VERSION && !this.missing(release).length) return release
            // Out of the way, so the updater can fetch it again.
            this.report(`Downloaded content ${version} is damaged and was removed.`)
            rmSync(this.manifest(version), { force: true })
        }
    }

    private intact(file: GameFile): boolean {
        const path = join(this.folder, "files", file.hash)
        return existsSync(path) && matches(readFileSync(path), file)
    }

    private downloaded(): string[] {
        const folder = join(this.folder, "releases")
        if (!existsSync(folder)) return []
        return readdirSync(folder).flatMap((name) => /^([a-z0-9]{1,12})\.json$/.exec(name)?.[1] ?? [])
    }

    private get pending(): string {
        return join(this.folder, "pending.json")
    }

    private manifest(version: string): string {
        return join(this.folder, "releases", version + ".json")
    }

    private reject(version: string): void {
        this.report(`Content ${version} did not reach the menu and will not be used again.`)
        this.trials.bad = [...this.trials.bad, version].slice(-20)
        this.trials.tried = undefined
        this.writeTrials()
    }

    /** Drops releases that will never run again and files no remaining or pending release uses. */
    private clean(): void {
        try {
            const kept = new Set([this.version, this.trials.confirmed])
            const usable = ({ version }: Release) =>
                this.updates && isNewer(version, this.packaged.version) && !this.trials.bad.includes(version)
            const used = new Set<string>()
            const keep = (release: Release) => release.files.forEach((file) => used.add(file.hash))
            for (const version of this.downloaded()) {
                const release = this.read(this.manifest(version))
                if (release && usable(release) && (kept.has(version) || isNewer(version, this.version))) keep(release)
                else rmSync(this.manifest(version), { force: true })
            }
            const pending = this.read(this.pending)
            if (pending && usable(pending) && isNewer(pending.version, this.version)) keep(pending)
            else rmSync(this.pending, { force: true })
            for (const name of readdirSync(join(this.folder, "files"))) if (!used.has(name)) rmSync(join(this.folder, "files", name), { force: true })
        } catch (error) {
            this.report(`Old content could not be removed: ${error}`)
        }
    }

    private read(path: string): Release | undefined {
        try {
            return parseRelease(JSON.parse(readFileSync(path, "utf8")))
        } catch {
            return
        }
    }

    private readTrials(): Trials {
        const path = join(this.folder, "trials.json")
        if (!existsSync(path)) return { bad: [] }
        try {
            const data = JSON.parse(readFileSync(path, "utf8")) as Partial<Trials>
            const text = (value: unknown) => (typeof value === "string" ? value : undefined)
            return {
                tried: text(data.tried),
                confirmed: text(data.confirmed),
                last: text(data.last),
                bad: Array.isArray(data.bad) ? data.bad.filter((version) => typeof version === "string") : [],
            }
        } catch {
            return { bad: [] }
        }
    }

    private writeTrials(): void {
        try {
            writeAtomic(join(this.folder, "trials.json"), JSON.stringify(this.trials))
        } catch (error) {
            this.report(`Content state could not be saved: ${error}`)
        }
    }
}

import { createHash } from "node:crypto"

export interface GameFile {
    /** Path and query requested by the game. */
    url: string
    file: string
    type: string
    size: number
    hash: string
}

/** `offline.json`, written by `vite/pwaInventory.mjs`: every file one build of the game needs. */
export interface Release {
    version: string
    shell: number
    files: GameFile[]
}

/** Versions are build timestamps in base 36. */
export const age = (version: string) => parseInt(version, 36)
export const isNewer = (a: string, b: string) => age(a) > age(b)

export function parseRelease(data: unknown): Release {
    // Without `shell` the build predates the desktop app and would save outside the files.
    const { version, shell, files } = (data ?? {}) as Partial<Release>
    if (typeof version !== "string" || !/^[a-z0-9]{1,12}$/.test(version) || !Number.isSafeInteger(shell) || !shell || !Array.isArray(files))
        throw Error("Invalid content inventory")
    for (const file of files) {
        if (
            typeof file?.url !== "string" ||
            !/^\/[^/\\]/.test(file.url) ||
            typeof file.file !== "string" ||
            typeof file.type !== "string" ||
            !/^[a-z]+\/[a-z0-9.+-]+$/.test(file.type) ||
            !Number.isSafeInteger(file.size) ||
            file.size < 1 ||
            typeof file.hash !== "string" ||
            !/^[a-f0-9]{64}$/.test(file.hash)
        )
            throw Error("Invalid file in the content inventory")
    }
    if (!files.some((file) => file.url === "/index.html")) throw Error("Content inventory without a page")
    return { version, shell, files }
}

export const matches = (data: Uint8Array, file: GameFile) =>
    data.byteLength === file.size && createHash("sha256").update(data).digest("hex") === file.hash

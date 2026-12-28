import { createHash } from "node:crypto"
import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import type { Release } from "../../desktop/src/release"

export type Files = Record<string, string>
const types: Record<string, string> = { html: "text/html", js: "text/javascript", png: "image/png", mp3:"audio/mpeg" }
const hash = (text: string) => createHash("sha256").update(text).digest("hex")

export function release(version: string, files: Files, shell = 1): Release {
    return {
        version,
        shell,
        files: Object.entries(files).map(([file, text]) => ({
            url: /\.(png|mp3)$/.test(file) ? `/${file}?v=${version}` : "/" + file,
            file,
            type: types[file.split(".").pop()!],
            size: Buffer.byteLength(text),
            hash: hash(text),
        })),
    }
}

/** Writes a packaged game folder. */
export function pack(folder: string, version: string, files: Files) {
    for (const [file, text] of Object.entries(files)) {
        mkdirSync(dirname(join(folder, file)), { recursive: true })
        writeFileSync(join(folder, file), text)
    }
    writeFileSync(join(folder, "offline.json"), JSON.stringify(release(version, files)))
}

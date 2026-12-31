import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdirSync, writeFileSync } from "node:fs"
import { poisonSounds } from "../../../../src/game/systems/Audio/PoisonAudioCatalog.ts"

// Original procedural Foley. No recordings or sample libraries.
export function forge(dest: string, source: string) {
    mkdirSync(dest, { recursive: true })
    const hashes: Record<string, { mp3: string }> = {},
        mp3: Record<string, unknown> = {}
    for (const key of ["sporePlant", "sporeHarvest", "sporeHeal"] as const) {
        const { duration, files } = poisonSounds[key]
        for (const [v, file] of files.entries()) {
            const rate = 44100,
                pcm = Buffer.alloc(Math.round(rate * duration) * 2)
            let seed = 263 + v,
                air = 0
            for (let i = 0; i < pcm.length / 2; i++) {
                const t = i / rate,
                    u = t / duration
                const noise = (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2147483648 - 1
                air += 0.14 * (noise - air)
                const sine = (hz: number) => Math.sin(2 * Math.PI * t * hz * (1 + v * 0.043))
                const crack = air * (1 + 0.6 * sine(29)) + 0.07 * noise
                const sample =
                    key === "sporePlant"
                        ? (0.48 * sine(480 - 204 * u) + crack) * Math.exp(-7 * u)
                        : key === "sporeHarvest"
                          ? 0.72 * sine(62 + 77 * Math.exp(-18 * t)) * Math.exp(-7 * u) + crack * Math.exp(-3 * u) + air * Math.sin(Math.PI * u)
                          : (0.24 * sine(322 + 201 * u) + 0.16 * sine(331 + 205 * u) + air) * Math.sin(Math.PI * u) * Math.exp(-u)
                pcm.writeInt16LE(Math.round(26000 * Math.tanh(sample) * Math.min(1, t * 450, (1 - u) * 18)), 2 * i)
            }
            const encoder = process.env.FFMPEG ?? "ffmpeg"
            const bytes = execFileSync(
                encoder,
                ["-loglevel", "error", "-f", "s16le", "-ar", String(rate), "-ac", "1", "-i", "-", "-ac", "2", "-b:a", "128k", "-f", "mp3", "-"],
                { input: pcm },
            )
            // Oversample after decoding so peaks include the MP3 filter and intersample overshoot.
            const decoded = execFileSync(encoder, ["-loglevel", "error", "-i", "-", "-ar", String(rate * 4), "-ac", "1", "-f", "f32le", "-"], {
                input: bytes,
            })
            let peak = 0,
                first = -1,
                last = 0
            for (let i = 0; i < decoded.length / 4; i++) {
                const amplitude = Math.abs(decoded.readFloatLE(i * 4))
                peak = Math.max(peak, amplitude)
                if (amplitude > 0.003) {
                    if (first < 0) first = i
                    last = i
                }
            }
            const stem = file.split("/").pop()!.slice(0, -4)
            writeFileSync(`${dest}/${stem}.mp3`, bytes)
            hashes[stem] = { mp3: createHash("sha256").update(bytes).digest("hex") }
            mp3[stem] = {
                duration,
                bytes: bytes.length,
                hz: rate,
                channels: 2,
                dBTP: 20 * Math.log10(peak),
                onset: first / (4 * rate),
                tail: (decoded.length / 4 - last) / (4 * rate),
            }
        }
    }
    writeFileSync(`${source}/sources.json`, JSON.stringify(hashes, null, 2) + "\n")
    writeFileSync(`${source}/conferencia.json`, JSON.stringify({ mp3 }, null, 2) + "\n")
}

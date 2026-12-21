import { useEffect, useRef } from "react"
import { CREATURE_RIG_CATALOG } from "../../game/creature/visual/CreatureRigCatalog"
import { versionRuntimeAsset } from "../../game/creature/visual/runtimeAssetUrl"

export function AdventureHeroPreview({ hero, scale = 1.8 }: { hero: string; scale?: number }) {
    const rig = CREATURE_RIG_CATALOG.find((r) => r.name === hero)!
    const image = useRef<HTMLImageElement>(null)
    useEffect(() => {
        const abort = new AbortController()
        let timer: number | undefined
        const img = image.current!
        fetch(versionRuntimeAsset("/assets/" + rig.atlasPath), { signal: abort.signal })
            .then((r) => r.json())
            .then((atlas) => {
                if (abort.signal.aborted) return
                let i = 0
                const frames: string[] = atlas.animations.idle_down
                const draw = () => {
                    const { frame: f, spriteSourceSize: s } = atlas.frames[frames[i++ % frames.length]]
                    img.style.transform = `translate(${s.x - f.x}px,${s.y - f.y}px)`
                    img.style.clipPath = `xywh(${f.x}px ${f.y}px ${f.w}px ${f.h}px)`
                    img.style.visibility = "visible"
                }
                draw()
                timer = window.setInterval(draw, 1000 / atlas.clips.idle_down.frameRate)
            })
            .catch(() => {
                if (!abort.signal.aborted) {
                    img.src = "/assets/" + rig.portraitPath
                    img.style.width = "64px"
                    img.style.visibility = "visible"
                }
            })
        return () => {
            abort.abort()
            clearInterval(timer)
        }
    }, [rig])
    return (
        <span
            data-testid="hero-preview"
            style={{ display: "block", flexShrink: 0, width: 64, height: 64, margin: (22 * (scale - 1)) / 0.8, transform: `scale(${scale})`, overflow: "hidden", position: "relative" }}
        >
            <img
                alt=""
                ref={image}
                style={{ position: "absolute", top: 0, left: 0, maxWidth: "none", visibility: "hidden" }}
                src={versionRuntimeAsset("/assets/" + rig.texturePath)}
            />
        </span>
    )
}

import { useLayoutEffect, useRef } from "react"
import * as Phaser from "phaser"
import { slimeProceduralVisual } from "../game/creature/visual/SlimeProceduralVisual"
import type { PreviewAsset } from "./previewAssets"
import { compareSources, compareTitle, type CompareSource } from "./previewSources"
import { gameFpsConfig } from "../game/systems/Performance/FramePacing"
import { creaturePreviewAnimations, creaturePreviewDirections, creaturePreviewTotalFramesPerRow, fxPreviewFrameCount } from "./previewAnimations"
import { getJsonAtlasClipFrameRate, type CreatureJsonAtlasAnimationName, type JsonAtlasData } from "../game/creature/visual/JsonAtlasAnimation"
import {
    alignedFrameNumber,
    compareCell,
    compareCounterLabel,
    compareLayout,
    frameCounterLabel,
    isImpactFrame,
    legacyAnimationFrames,
    legacyImpactFrame,
    missingAnimationNotice,
    overlayGeometry,
    previewViewportSize,
    PREVIEW_MAX_CANVAS_SIZE,
    previewFrameRate,
    PREVIEW_CREATURE_ORIGIN,
    selectAnimationFrame,
    spriteAnchor,
    stepAnimationFrame,
    type PreviewCommand,
    type PreviewPlaybackController,
    type PreviewZoom,
} from "./previewCompare"

interface PreviewPhaserCanvasProps {
    asset: PreviewAsset
    /** Present for creatures with a rig atlas (or the pilots view): side-by-side comparison at this zoom. */
    compare?: { zoom: PreviewZoom; controller: PreviewPlaybackController }
}

function comparisonLayout(asset: PreviewAsset, zoom: PreviewZoom) {
    const sources = asset.pilots ?? [asset]
    const margin = Math.max(0, ...sources.map(({ atlas, legacy }) => {
        const attack = asset.pilots ? undefined : legacy?.attack
        if (!attack) return atlas?.drawMargin ?? 0
        const offsetX = attack.frameSize * attack.origin.x - 64 * PREVIEW_CREATURE_ORIGIN.x
        const offsetY = attack.frameSize * attack.origin.y - 64 * PREVIEW_CREATURE_ORIGIN.y
        return Math.ceil(Math.max(atlas?.drawMargin ?? 0, offsetX, offsetY, attack.frameSize - 64 - offsetX, attack.frameSize - 64 - offsetY))
    }))
    return compareLayout(zoom, creaturePreviewDirections.length, creaturePreviewAnimations.length, Math.max(1, compareSources(asset).length), margin)
}

interface ComparedSprite {
    sprite: Phaser.GameObjects.Sprite
    box: { x: number; y: number }
    counter: Phaser.GameObjects.Text
    overlay: Phaser.GameObjects.Graphics
    impactFrame?: number
    label: string
    /** Atlas sprites show their trim rectangle. */
    atlas: boolean
    /** Ground line of the pair (the atlas `meta.feet`). */
    feet?: { x: number; y: number }
}

type FrameData = { spriteSourceSize?: { x: number; y: number; w: number; h: number } }


/**
 * Legacy visual (left) and rig atlas (right) of a creature, or every rig atlas side by side (pilots
 * view), for every action and direction, placed with the creature origin. Playback, frame stepping
 * and overlays follow the React controls through the controller; zoom changes rebuild the game.
 */
class CreatureCompareScene extends Phaser.Scene {
    private readonly compared: ComparedSprite[] = []
    private readonly sources: CompareSource[]

    constructor(
        private readonly asset: PreviewAsset,
        private readonly zoom: PreviewZoom,
        private readonly controller: PreviewPlaybackController,
        /** Scroll of the page over the grid: the camera shows the same region. */
        private readonly scroll: { x: number; y: number }
    ) {
        super(`CreatureCompareScene-${asset.name}-${zoom}`)
        this.sources = compareSources(asset)
    }

    preload(): void {
        for (const source of this.sources) {
            if (source.kind === "legacy") {
                if (source.layout === "procedural") {
                    const visual = slimeProceduralVisual(source.key)
                    visual.preload(this)
                    visual.registerAnimations(this, source.key, (action, count) => previewFrameRate(action, count, count + 1))
                    continue
                }
                this.load.spritesheet(source.key, source.path, { frameWidth: 64, frameHeight: 64 })
                if (source.attack) this.load.spritesheet(`${source.key}-attack`, source.attack.path, { frameWidth: source.attack.frameSize })
            } else {
                this.load.atlas(source.key, source.texture, source.json)
                this.load.json(`${source.key}-data`, source.json)
            }
        }
    }

    create(): void {
        this.cameras.main.setBackgroundColor("#10131c")
        this.cameras.main.setScroll(this.scroll.x, this.scroll.y)
        const atlasData = new Map<string, JsonAtlasData | undefined>(
            this.sources.filter((source) => source.kind === "atlas").map((source) => [source.key, this.cache.json.get(`${source.key}-data`) as JsonAtlasData | undefined])
        )
        const pairFeet = [...atlasData.values()].find((data) => data?.meta?.feet)?.meta?.feet
        const layout = comparisonLayout(this.asset, this.zoom)

        this.add.text(16, 14, compareTitle(this.asset, this.zoom), { color: "#f8fafc", fontFamily: "monospace", fontSize: "16px" }).setDepth(3)
        this.add
            .text(16, 34, "cruz = origem · amarelo = pés · cinza = quadro 64x64 · ciano = recorte", { color: "#94a3b8", fontFamily: "monospace", fontSize: "12px" })
            .setDepth(3)

        for (const [row, animation] of creaturePreviewAnimations.entries()) {
            for (const [column, direction] of creaturePreviewDirections.entries()) {
                const cell = compareCell(layout, row, column)
                this.add.rectangle(cell.x + cell.width / 2, cell.y + cell.height / 2, cell.width - 8, cell.height - 8, 0x171b27, 0.88).setStrokeStyle(1, 0x334155, 0.8)
                this.add
                    .text(cell.x + cell.width / 2, cell.labelY, `${animation.key} ${direction}`, { color: "#cbd5e1", fontFamily: "monospace", fontSize: "12px" })
                    .setOrigin(0.5)
                    .setDepth(3)

                for (const [index, source] of this.sources.entries()) {
                    const box = cell.boxes[index]
                    if (source.kind === "legacy") {
                        const key = `${source.key}-${animation.key}-${direction}`
                        if (source.layout === "procedural") {
                            this.track(box, cell.counterY, this.anims.get(key).frames[0].textureKey, key, {
                                impactFrame: legacyImpactFrame(animation.key, source.layout), label: source.label, atlas: false, feet: pairFeet,
                            })
                            continue
                        }
                        const frames = legacyAnimationFrames(source.layout, animation.key, column, source.attack, source.attacks, source.casting)
                        if (!frames) {
                            this.missing(box, cell.counterY, source.label)
                            continue
                        }
                        const texture = frames.attack ? `${source.key}-attack` : source.key
                        if (!this.anims.exists(key)) {
                            this.anims.create({
                                key,
                                frames: this.anims.generateFrameNumbers(texture, { start: frames.start, end: frames.end }),
                                frameRate: previewFrameRate(animation.key, frames.frameCount, frames.frameRate),
                                repeat: -1,
                            })
                        }
                        this.track(box, cell.counterY, texture, key, { impactFrame: frames.impactFrame, label: source.label, atlas: false, feet: pairFeet }, frames.attack?.origin)
                        continue
                    }

                    const data = atlasData.get(source.key)
                    const atlasName = `${animation.key}_${direction}` as CreatureJsonAtlasAnimationName
                    const atlasFrames = data?.animations?.[atlasName]
                    if (!data || !atlasFrames?.length) {
                        this.missing(box, cell.counterY, source.label)
                        continue
                    }
                    const key = `${source.key}-${animation.key}-${direction}`
                    if (!this.anims.exists(key)) {
                        this.anims.create({
                            key,
                            frames: atlasFrames.map((frame) => ({ key: source.key, frame })),
                            frameRate: previewFrameRate(animation.key, atlasFrames.length, getJsonAtlasClipFrameRate(data, atlasName, 12)),
                            repeat: -1,
                        })
                    }
                    this.track(box, cell.counterY, source.key, key, { impactFrame: data.clips?.[atlasName]?.impactFrame, label: source.label, atlas: true, feet: data.meta?.feet })
                }
            }
        }

        const unsubscribe = this.controller.subscribe((command) => this.apply(command))
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsubscribe)
        this.events.once(Phaser.Scenes.Events.DESTROY, unsubscribe)
        if (!this.controller.playing) this.apply({ type: "pause" })
    }

    /**
     * Empty frame box for an action the visual does not have (LPC sheets have no casting row). The
     * notice is written inside the box, one word per line so it fits the 64 px column at 1x, and the
     * counter row only gets the short source label, like the counters next to it.
     */
    private missing(box: { x: number; y: number }, counterY: number, label: string): void {
        const size = 64 * this.zoom
        const notice = missingAnimationNotice(label)
        this.add.rectangle(box.x + size / 2, box.y + size / 2, size, size).setStrokeStyle(1, 0x475569, 0.6).setDepth(2)
        this.add
            .text(box.x + size / 2, box.y + size / 2, notice.box, { color: "#64748b", fontFamily: "monospace", fontSize: "11px", align: "center" })
            .setOrigin(0.5)
            .setDepth(3)
        this.add
            .text(box.x + size / 2, counterY, notice.counter, { color: "#64748b", fontFamily: "monospace", fontSize: "11px" })
            .setOrigin(0.5)
            .setDepth(3)
    }

    private track(
        box: { x: number; y: number },
        counterY: number,
        texture: string,
        animationKey: string,
        options: { impactFrame?: number; label: string; atlas: boolean; feet?: { x: number; y: number } },
        origin: { x: number; y: number } = PREVIEW_CREATURE_ORIGIN
    ): void {
        const anchor = spriteAnchor(box, this.zoom)
        const sprite = this.add.sprite(anchor.x, anchor.y, texture).setOrigin(origin.x, origin.y).setScale(this.zoom).setDepth(1)
        const counter = this.add
            .text(box.x + (64 * this.zoom) / 2, counterY, "", { color: "#94a3b8", fontFamily: "monospace", fontSize: this.zoom === 1 ? "10px" : "11px", align: "center" })
            .setOrigin(0.5)
            .setDepth(3)
        const overlay = this.add.graphics().setDepth(2).setVisible(this.controller.overlays)
        const entry: ComparedSprite = { sprite, box, counter, overlay, ...options }
        this.compared.push(entry)

        sprite.on(Phaser.Animations.Events.ANIMATION_UPDATE, () => this.refresh(entry))
        sprite.play(animationKey)
        this.refresh(entry)
    }

    private refresh(entry: ComparedSprite): void {
        const current = entry.sprite.anims.currentFrame
        if (!current) return
        const frameNumber = current.index
        const total = entry.sprite.anims.getTotalFrames()
        const impact = isImpactFrame(frameNumber, entry.impactFrame)
        entry.counter.setText(compareCounterLabel(entry.label, frameCounterLabel(frameNumber, total, entry.impactFrame), this.zoom))
        entry.counter.setColor(impact ? "#f87171" : "#94a3b8")

        const trim = entry.atlas ? (entry.sprite.frame as unknown as { data?: FrameData }).data?.spriteSourceSize : undefined
        const geometry = overlayGeometry(entry.box, this.zoom, entry.feet, trim)
        const graphics = entry.overlay.clear()
        graphics.lineStyle(1, impact ? 0xf87171 : 0x475569, 0.9).strokeRect(geometry.frame.x, geometry.frame.y, geometry.frame.width, geometry.frame.height)
        if (geometry.trim) graphics.lineStyle(1, 0x22d3ee, 0.8).strokeRect(geometry.trim.x, geometry.trim.y, geometry.trim.width, geometry.trim.height)
        if (geometry.feetY !== undefined) {
            graphics.lineStyle(1, 0xfacc15, 0.8).lineBetween(geometry.frame.x, geometry.feetY, geometry.frame.x + geometry.frame.width, geometry.feetY)
        }
        graphics
            .lineStyle(1, 0xf472b6, 1)
            .lineBetween(geometry.origin.x - 4, geometry.origin.y, geometry.origin.x + 4, geometry.origin.y)
            .lineBetween(geometry.origin.x, geometry.origin.y - 4, geometry.origin.x, geometry.origin.y + 4)
    }

    private apply(command: PreviewCommand): void {
        for (const entry of this.compared) {
            if (!entry.sprite.active) continue
            switch (command.type) {
                case "play":
                    entry.sprite.anims.resume()
                    break
                case "pause":
                    entry.sprite.anims.pause()
                    break
                case "step":
                    entry.sprite.anims.pause()
                    stepAnimationFrame(entry.sprite.anims, command.delta)
                    break
                case "align":
                    entry.sprite.anims.pause()
                    selectAnimationFrame(entry.sprite.anims, alignedFrameNumber(command.to, entry.impactFrame))
                    break
                case "overlays":
                    entry.overlay.setVisible(command.visible)
                    break
            }
            this.refresh(entry)
        }
    }
}

class AssetPreviewScene extends Phaser.Scene {
    constructor(private readonly asset: PreviewAsset) {
        super(`AssetPreviewScene-${asset.type}-${asset.name}`)
    }

    preload(): void {
        this.load.spritesheet(this.textureKey, this.asset.path, {
            frameWidth: 64,
            frameHeight: 64,
        })
    }

    create(): void {
        this.cameras.main.setBackgroundColor("#10131c")

        if (this.asset.type === "creature") {
            this.createCreaturePreview()
            return
        }

        this.createFxPreview()
    }

    private get textureKey(): string {
        return `preview-${this.asset.type}-${this.asset.name}`
    }

    private createCreaturePreview(): void {
        const cellWidth = 220
        const cellHeight = 126
        const startX = 150
        const startY = 94

        this.add
            .text(24, 18, `${this.asset.name} creature spritesheet`, {
                color: "#f8fafc",
                fontFamily: "monospace",
                fontSize: "18px",
            })
            .setDepth(2)

        for (const [row, animation] of creaturePreviewAnimations.entries()) {
            for (const [column, direction] of creaturePreviewDirections.entries()) {
                const x = startX + column * cellWidth
                const y = startY + row * cellHeight
                const startingFrame = animation.startingFrame + column * creaturePreviewTotalFramesPerRow
                const animationKey = `${this.textureKey}-${animation.key}-${direction}`

                this.drawCell(x, y, cellWidth - 18, cellHeight - 14)
                this.addLabel(`${animation.key} ${direction}`, x, y - 48)

                if (!this.anims.exists(animationKey)) {
                    this.anims.create({
                        key: animationKey,
                        frames: this.anims.generateFrameNumbers(this.textureKey, {
                            start: startingFrame,
                            end: startingFrame + animation.usedFramesPerRow - 1,
                        }),
                        frameRate: animation.usedFramesPerRow + 1,
                        repeat: -1,
                    })
                }

                this.add.sprite(x, y + 12, this.textureKey).setScale(2).play(animationKey)
            }
        }
    }

    private createFxPreview(): void {
        const animationKey = `${this.textureKey}-loop`
        if (!this.anims.exists(animationKey)) {
            this.anims.create({
                key: animationKey,
                frames: this.anims.generateFrameNumbers(this.textureKey, { start: 0, end: fxPreviewFrameCount - 1 }),
                frameRate: 15,
                repeat: -1,
            })
        }

        this.add
            .text(24, 18, `${this.asset.name} FX spritesheet`, {
                color: "#f8fafc",
                fontFamily: "monospace",
                fontSize: "18px",
            })
            .setDepth(2)
        this.drawCell(360, 260, 260, 220)
        this.addLabel("loop", 360, 168)
        this.add.sprite(360, 280, this.textureKey).setScale(4).play(animationKey)
    }

    private drawCell(centerX: number, centerY: number, width: number, height: number): void {
        this.add.rectangle(centerX, centerY, width, height, 0x171b27, 0.88).setStrokeStyle(1, 0x334155, 0.8)
    }

    private addLabel(label: string, x: number, y: number): void {
        this.add
            .text(x, y, label, {
                color: "#cbd5e1",
                fontFamily: "monospace",
                fontSize: "13px",
            })
            .setOrigin(0.5)
            .setDepth(2)
    }
}

export function PreviewPhaserCanvas({ asset, compare }: PreviewPhaserCanvasProps) {
    const containerRef = useRef<HTMLDivElement | null>(null)
    const viewportRef = useRef<HTMLDivElement | null>(null)
    const spacerRef = useRef<HTMLDivElement | null>(null)
    const zoom = compare?.zoom
    const controller = compare?.controller

    useLayoutEffect(() => {
        const container = containerRef.current
        if (!container) return undefined

        if (zoom && controller) {
            // Real scale: one canvas pixel per CSS pixel and no smoothing, so 1x is the in-game size.
            // The grid can be wider than a WebGL viewport: the canvas only covers the visible region,
            // stays over it while the page scrolls, and its camera scrolls by the same amount.
            const viewport = viewportRef.current
            const spacer = spacerRef.current
            if (!viewport || !spacer) return undefined
            const layout = comparisonLayout(asset, zoom)
            spacer.style.width = `${layout.width}px`
            spacer.style.height = `${layout.height}px`
            const scroll = { x: container.scrollLeft, y: container.scrollTop }
            const size = previewViewportSize(layout, { width: container.clientWidth, height: container.clientHeight })
            const scene = new CreatureCompareScene(asset, zoom, controller, scroll)
            const compareGame = new Phaser.Game({
                type: Phaser.AUTO,
                parent: viewport,
                width: size.width,
                height: size.height,
                transparent: false,
                pixelArt: true,
                scene,
                scale: { mode: Phaser.Scale.NONE },
                fps: gameFpsConfig(),
            })
            const follow = () => {
                scroll.x = container.scrollLeft
                scroll.y = container.scrollTop
                viewport.style.transform = `translate(${scroll.x}px, ${scroll.y}px)`
                scene.cameras?.main?.setScroll(scroll.x, scroll.y)
            }
            const resize = () => {
                const next = previewViewportSize(layout, { width: container.clientWidth, height: container.clientHeight })
                compareGame.scale.resize(next.width, next.height)
                scene.cameras?.main?.setSize(next.width, next.height)
                follow()
            }
            const observer = new ResizeObserver(resize)
            observer.observe(container)
            container.addEventListener("scroll", follow, { passive: true })
            follow()
            return () => {
                observer.disconnect()
                container.removeEventListener("scroll", follow)
                compareGame.destroy(true)
            }
        }

        const game = new Phaser.Game({
            type: Phaser.AUTO,
            parent: container,
            width: asset.type === "creature" ? 960 : 720,
            height: asset.type === "creature" ? 700 : 560,
            transparent: false,
            antialias: true,
            scene: new AssetPreviewScene(asset),
            scale: {
                mode: Phaser.Scale.FIT,
                autoCenter: Phaser.Scale.CENTER_BOTH,
            },
            render: { antialias: true },
            fps: gameFpsConfig(),
        })

        return () => {
            game.destroy(true)
        }
    }, [asset, zoom, controller])

    if (!zoom) return <div ref={containerRef} style={{ width: "100%", height: "100%", minHeight: 360 }} />
    return (
        // The scroll area never exceeds the largest canvas: the canvas always covers it whole, so the
        // camera (which follows the scroll) reaches every edge of the grid. It never grows with the
        // grid either, so the canvas stays inside the window.
        <div
            ref={containerRef}
            data-testid="preview-compare-scroll"
            style={{
                position: "relative",
                width: "100%",
                height: "100%",
                minHeight: 360,
                maxWidth: PREVIEW_MAX_CANVAS_SIZE,
                maxHeight: `min(${PREVIEW_MAX_CANVAS_SIZE}px, 100vh)`,
                overflow: "auto",
            }}
        >
            <div ref={spacerRef} style={{ position: "relative" }}>
                <div ref={viewportRef} data-testid="preview-compare-viewport" style={{ position: "absolute", left: 0, top: 0, lineHeight: 0 }} />
            </div>
        </div>
    )
}

import type { Direction } from "../Creature"
import { ProceduralCreatureVisualDefinition, type ProceduralCreatureFramePainter } from "./ProceduralCreatureVisualDefinition"

export function slimeProceduralVisual(textureKey = "slime") {
    return new ProceduralCreatureVisualDefinition({ textureKey, drawFrame: drawSlimeFrame })
}

function getDirectionalOffset(direction: Direction): { x: number; y: number } {
    if (direction === "left") return { x: -1, y: 0 }
    if (direction === "right") return { x: 1, y: 0 }
    if (direction === "up") return { x: 0, y: -1 }
    return { x: 0, y: 1 }
}

export const drawSlimeFrame: ProceduralCreatureFramePainter = ({ graphics, action, direction, frame, frameCount }) => {
    const progress = frameCount <= 1 ? 0 : frame / (frameCount - 1)
    const wave = Math.sin(progress * Math.PI * 2)
    const impact = action === "attacking1" ? Math.sin(progress * Math.PI) : action === "attacking2" ? Math.sin(progress * Math.PI * 1.4) : 0
    const melt = action === "casting" ? progress : 0
    const dir = getDirectionalOffset(direction)
    const faceX = direction === "left" ? -4 : direction === "right" ? 4 : 0
    const faceY = direction === "up" ? -2 : direction === "down" ? 1 : 0
    const walkSquash = action === "walking" ? wave * 3 : 0
    const idlePulse = action === "idle" ? wave * 1.5 : 0
    const bodyWidth = 33 + walkSquash + idlePulse + (action === "attacking2" ? impact * 7 : 0)
    const bodyHeight = 25 - walkSquash * 0.45 + idlePulse * 0.3 - melt * 14 + (action === "attacking2" ? impact * 3 : 0)
    const bodyY = 39 + Math.abs(wave) * 1.5 + melt * 11

    graphics.fillStyle(0x000000, 0.22)
    graphics.fillEllipse(32, 56, 32 + melt * 12, 8 + melt * 5)

    if (action === "attacking1") {
        graphics.fillStyle(0x3ab9ff, 0.62)
        graphics.fillEllipse(32 + dir.x * (13 + impact * 11), 38 + dir.y * (8 + impact * 7), 13 + impact * 13, 9 + impact * 6)
        graphics.fillStyle(0xa9ecff, 0.45)
        graphics.fillEllipse(32 + dir.x * (17 + impact * 12), 35 + dir.y * (9 + impact * 7), 6 + impact * 5, 4 + impact * 3)
    }

    graphics.fillStyle(0x1379c7, 0.88)
    graphics.fillEllipse(32, bodyY + 3, bodyWidth + 3, Math.max(8, bodyHeight))
    graphics.fillStyle(0x28a8ff, 0.82)
    graphics.fillEllipse(32, bodyY, bodyWidth, Math.max(7, bodyHeight))
    graphics.fillStyle(0x7ddcff, 0.48)
    graphics.fillEllipse(25 + faceX * 0.4, bodyY - 8, 12 + idlePulse, 6)
    graphics.fillStyle(0xc8f6ff, 0.54)
    graphics.fillEllipse(23 + faceX * 0.5, bodyY - 10, 6, 3)

    if (action === "casting") {
        graphics.fillStyle(0x4dc9ff, 0.62)
        graphics.fillEllipse(32, 53, 30 + melt * 20, 7 + melt * 7)
        graphics.fillStyle(0xa9ecff, 0.38)
        graphics.fillCircle(21 + melt * 4, 50 - melt * 8, 2 + melt * 2)
        graphics.fillCircle(42 - melt * 5, 48 - melt * 6, 1.8 + melt * 2)
    }

    if (direction !== "up" && melt < 0.72) {
        graphics.fillStyle(0x06395f, 0.82)
        graphics.fillCircle(27 + faceX, 36 + faceY + melt * 8, 2.1)
        graphics.fillCircle(37 + faceX, 36 + faceY + melt * 8, 2.1)
        graphics.fillStyle(0xc8f6ff, 0.9)
        graphics.fillCircle(26.4 + faceX, 35.3 + faceY + melt * 8, 0.7)
        graphics.fillCircle(36.4 + faceX, 35.3 + faceY + melt * 8, 0.7)
    }
}

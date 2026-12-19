import { emit, type FxLayer, type FxPalette } from "../../../scripts/fx-rig/compose.ts"
import { bubble, gradients, poison } from "./poison.ts"

type Draw = FxLayer["draw"]

export { poison }

const TAU = Math.PI * 2

/** Poison-family gradients plus the ground-layer surfaces of the gas clouds. */
export const gasDefs = (p: FxPalette) => `${gradients(p)}
    <radialGradient id="gasPool" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="${p.deep}" stop-opacity=".17"/>
        <stop offset=".56" stop-color="${p.deep}" stop-opacity=".34"/>
        <stop offset=".82" stop-color="${p.gel}" stop-opacity=".42"/>
        <stop offset=".95" stop-color="${p.acid}" stop-opacity=".34"/>
        <stop offset="1" stop-color="${p.shade}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="gasLobe" cx=".42" cy=".38" r=".68">
        <stop offset="0" stop-color="${p.acid}" stop-opacity=".54"/>
        <stop offset=".34" stop-color="${p.gel}" stop-opacity=".62"/>
        <stop offset=".75" stop-color="${p.deep}" stop-opacity=".46"/>
        <stop offset="1" stop-color="${p.shade}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="gasEdge" cx=".5" cy=".5" r=".5">
        <stop offset=".62" stop-color="${p.shade}" stop-opacity="0"/>
        <stop offset=".82" stop-color="${p.shade}" stop-opacity=".28"/>
        <stop offset=".94" stop-color="${p.deep}" stop-opacity=".34"/>
        <stop offset="1" stop-color="${p.shade}" stop-opacity="0"/>
    </radialGradient>`

const s = (value: number) => value.toFixed(2)
const a = (value: number) => Math.max(0, Math.min(1, value)).toFixed(3)

/**
 * Dark, translucent contaminated patch with an irregular rim and a permeable center. Its
 * outer lobes stay inside the gameplay radius; the runtime border marks the exact union.
 */
export const gasBase = (radius: number): Draw => (t, random) => {
    const rim = Array.from({ length: 9 }, (_, i) => {
        const angle = (i / 9) * TAU + (random() - 0.5) * 0.42 + t * (i % 2 ? 0.04 : -0.04)
        const distance = radius * (0.46 + random() * 0.15)
        const rx = radius * (0.2 + random() * 0.09)
        const ry = rx * (0.72 + random() * 0.3)
        const x = Math.cos(angle) * distance
        const y = Math.sin(angle) * distance * 0.92
        const rotation = (angle * 180) / Math.PI + 90 + (random() - 0.5) * 28
        const opacity = 0.46 + random() * 0.24
        return `<ellipse cx="${s(x)}" cy="${s(y)}" rx="${s(rx)}" ry="${s(ry)}"
            transform="rotate(${s(rotation)} ${s(x)} ${s(y)})" fill="url(#vapor)" opacity="${a(opacity)}"/>`
    }).join("")
    const veil = `<circle r="${s(radius * 0.88)}" fill="url(#gasPool)" opacity=".56"/>
        <circle r="${s(radius * 0.985)}" fill="url(#gasEdge)" opacity=".45"/>`
    return `${rim}${veil}`
}

/**
 * Main vapor volumes: asymmetrical surfaces that drift, rotate and grow inside the contaminated
 * circle. Each lobe leaves at its own moment during the dissipation, fragmenting the mass.
 */
export const gasLobes = (count: number, radius: number): Draw => (t, random) =>
    Array.from({ length: count }, (_, i) => {
        const baseAngle = (i / count) * TAU + random() * 0.65
        const spin = (i % 2 ? 1 : -1) * (0.07 + random() * 0.1) * t * Math.PI
        const angle = baseAngle + spin
        const lane = radius * (0.16 + random() * 0.33) * (0.58 + Math.min(1, t / 0.35) * 0.46)
        const wobble = Math.sin(t * Math.PI * (1.1 + random()) + i * 1.3) * radius * 0.075
        const x = Math.cos(angle) * lane + Math.cos(angle + Math.PI / 2) * wobble
        const y = Math.sin(angle) * lane * 0.93 + Math.sin(angle + Math.PI / 2) * wobble * 0.93
        const grow = 0.82 + 0.26 * Math.sin(Math.min(1, t / 0.82) * (Math.PI / 2))
        const rx = radius * (0.16 + random() * 0.1) * grow
        const ry = rx * (0.68 + random() * 0.3)
        const rotation = (angle * 180) / Math.PI - 90 + (random() - 0.5) * 40
        const leave = 0.78 + random() * 0.15
        const life = t > leave ? Math.max(0, 1 - (t - leave) / Math.max(0.02, 1 - leave)) : 1
        const opacity = (0.58 + random() * 0.3) * Math.min(1, life) * Math.min(1, 0.55 + t * 9)
        if (opacity <= 0.002) return ""
        return `<ellipse cx="${s(x)}" cy="${s(y)}" rx="${s(rx)}" ry="${s(ry)}"
            transform="rotate(${s(rotation)} ${s(x)} ${s(y)})" fill="url(#gasLobe)" opacity="${a(opacity)}"/>`
    }).join("")

/** Thin, pale filaments sliding sideways over the ground layer. */
export const gasWisps = (count: number, radius: number): Draw => (t, random, p) =>
    Array.from({ length: count }, (_, i) => {
        const angle = (i / count) * TAU + random() * 0.9 + t * (i % 2 ? 0.16 : -0.14)
        const distance = radius * (0.22 + random() * 0.4)
        const x = Math.cos(angle) * distance
        const y = Math.sin(angle) * distance * 0.9
        const length = radius * (0.14 + random() * 0.12)
        const thickness = 0.85 + random() * 1.1
        const bend = (random() - 0.5) * 2 * radius * 0.16
        const pulse = 0.3 + 0.5 * (0.5 + 0.5 * Math.sin(t * Math.PI * (2.2 + random()) + i * 1.7))
        const rotation = (random() - 0.5) * 55 + t * (i % 2 ? 16 : -16)
        const path = `M${s(-length)} 0 Q0 ${s(bend)} ${s(length)} 0`
        return `<g transform="translate(${s(x)} ${s(y)}) rotate(${s(rotation)})" opacity="${a(pulse)}">
            <path d="${path}" fill="none" stroke="${p.gel}" stroke-width="${s(thickness)}" stroke-linecap="round"/>
            <path d="${path}" fill="none" stroke="${p.glint}" stroke-width="${s(Math.max(0.5, thickness * 0.36))}" stroke-linecap="round" opacity=".55"/>
        </g>`
    }).join("")

/** Small acid bubbles that surface and pop near the ground inside the cloud. */
export const gasBubbles = (count: number, radius: number): Draw => (t, random, p) =>
    emit({ count, spread: 0.84, life: 0.34 }, t, random, (age, aValue, bValue, i) => {
        const angle = aValue * TAU
        const distance = radius * (0.18 + 0.55 * bValue)
        const x = Math.cos(angle) * distance
        const y = Math.sin(angle) * distance * 0.9
        const size = radius * (0.034 + 0.045 * bValue) * (0.78 + 0.34 * Math.sin(age * Math.PI))
        const pop = bubble(0.62 + (i % 3) * 0.07)
        return `<g transform="translate(${s(x)} ${s(y)}) scale(${s(size)})">${pop(age, random, p)}</g>`
    })

/** Discrete luminous motes; they thin out and vanish during the dissipation. */
export const gasMotes = (count: number, radius: number): Draw => (t, random, p) =>
    Array.from({ length: count }, (_, i) => {
        const direction = random() > 0.5 ? 1 : -1
        const angle = random() * TAU + t * direction * (0.3 + random() * 0.5)
        const distance = radius * (0.2 + random() * 0.58)
        const x = Math.cos(angle) * distance
        const y = Math.sin(angle) * distance * 0.9
        const size = 0.65 + random() * 1.35
        const pulse = 0.3 + 0.7 * Math.pow(0.5 + 0.5 * Math.sin(t * Math.PI * (1.4 + random()) + i * 2.1), 2)
        const fade = t > 0.82 ? Math.max(0, (1 - t) / 0.18) : 1
        const opacity = pulse * fade * Math.min(1, 0.4 + t * 8)
        if (opacity <= 0.002) return ""
        return `<circle cx="${s(x)}" cy="${s(y)}" r="${s(size)}" fill="${i % 3 ? p.glint : p.acid}" opacity="${a(opacity)}"/>`
    }).join("")

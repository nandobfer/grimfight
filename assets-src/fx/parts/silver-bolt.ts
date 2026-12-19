import { emit, type FxLayer } from "../../../scripts/fx-rig/compose.ts"
import { ash } from "./arrow.ts"

type Draw = FxLayer["draw"]
export const silver = { ...ash, ink: "#172343", wood: "#466491", grain: "#faffff", rim: "#96edff", glow: "#365bff" }

export const blade: Draw = (
    t,
    _,
    p,
) => `<path fill="${p.wood}" stroke="${p.ink}" stroke-linejoin="round" d="M-5 0 -1 -2 -5 -6 3 -4 12 0 3 4 -5 6 -1 2Z"/>
    <path fill="white" d="M-4 0 1 -2 -3 -5 3 -3.5 11 0Z"/><path fill="${p.rim}" d="M-3 5 1 2 11 0 3 3Z"/>
    <path fill="${p.glow}" d="M-4 0 0 -1.6 6 0 0 1.6Z"/><path fill="white" d="M-2 0 0 -1 11 0 0 1Z"/>
    <path opacity="${0.55 + 0.45 * Math.cos(t * Math.PI * 4)}" fill="white" d="M0 -8 1 -1 6 0 1 1 0 8 -1 1 -7 0 -1 -1Z"/>`

export const fins: Draw = (_, __, p) => `<path fill="${p.rim}" stroke="${p.ink}" d="M-25 -5 -17 -4 -12 0 -17 4 -25 5 -21 0Z"/>
    <path fill="${p.wood}" d="M-23 -4 -15 -1 -21 -1ZM-23 4 -15 1 -21 1Z"/><path fill="white" d="M-25 0 -18 -1 -3 0 -18 1Z"/>`

export const trail: Draw = (t, random, p) => {
    const wave = Math.cos(2 * Math.PI * t)
    return (
        `<path fill="url(#corona)" d="M-63 0 -19 -9 5 0 -19 9Z"/>
        <path fill="white" d="M${-58 + 4 * wave} 0 -17 -1.6 -14 0 -17 1.6Z"/>` +
        [-1, 1]
            .map(
                (side) =>
                    `<path fill="${p.rim}" transform="scale(1 ${side})" d="M-17 2 Q-34 ${7 + side * wave * 3} -54 3 Q-35 ${9 + side * wave * 3} -19 4Z"/>`,
            )
            .join("") +
        emit(
            { count: 15, life: 0.72, spread: 1, cycles: 2 },
            t,
            random,
            (age, a, b) =>
                `<path fill="${a > 0.4 ? "white" : p.rim}" opacity="${Math.sin(age * Math.PI)}" transform="translate(${-18 - age * 39} ${(b - 0.5) * 18})" d="M-4 0 0 -1 1 0 0 1Z"/>`,
        )
    )
}

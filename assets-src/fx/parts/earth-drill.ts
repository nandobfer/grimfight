import { emit, type FxLayer } from "../../../scripts/fx-rig/compose.ts"
export const mineral = { shadow: "#452138", copper: "#bc5f2d", gold: "#ffbe51", tip: "#fff6cb" }
// Translate a periodic band across the cone and clip it to the faceted rock.
export const flutes: FxLayer["draw"] = (t, _, p) =>
    `<g clip-path="url(#cone)">${Array.from({ length: 8 }, (_, i) => `<g transform="translate(${(i - 2 + t) * 10} 0)"><path d="M-7 -16 Q11 -3 6 16" stroke="${p.shadow}" stroke-width="6" fill="none"/><path d="M-5 -16 Q14 -3 8 16" stroke="url(#ore)" stroke-width="3.5" fill="none"/></g>`).join("")}</g>`
export const rubble: FxLayer["draw"] = (t, r, p) =>
    emit(
        { count: 23, life: 0.97, spread: 1, cycles: 1 },
        t,
        r,
        (age, a, b, i) =>
            `<g opacity="${Math.sin(age * Math.PI)}" transform="translate(${-age * 18} ${(a - 0.5) * 30}) rotate(${age * 400}) scale(${0.4 + 1.1 * b})">${i % 3 ? `<path fill="${p.copper}" stroke="${p.gold}" stroke-width=".6" d="M-2 1L-1 -2L2 0L1 2Z"/>` : `<circle fill="${p.gold}" r="3" opacity=".45"/>`}</g>`,
    )

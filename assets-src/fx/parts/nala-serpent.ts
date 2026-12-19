import type { FxLayer, FxRigDefinition } from '../../../scripts/fx-rig/compose.ts'
import { poison, gradients } from './poison.ts'

export function serpent(part: string, layers: FxLayer[]): FxRigDefinition {
    return {
        id: `nala-serpent-${part}`, seed: 133, width: 22, height: 18, resolution: 3,
        anchor: { x: .5, y: .5 }, orientation: 'right', palette: poison, defs: gradients,
        clip: { count: 12, fps: 30, loop: true, phases: [['glide', 0], ['gleam', .5]] },
        layers: [...layers, {
            id: 'dew',
            draw: (t, random, p) => `<ellipse cx="${random()*2-1}" cy="-1.5" rx="1.2" ry=".55"
                opacity="${glimmer(t+random())}" fill="${p.glint}"/>`,
        }],
    }
}

export const glimmer = (t: number) => .65 + .33 * Math.cos(t * Math.PI * 2)

// Mirrored cheek plates expose the dark mouth and the two ivory fangs.
export const cheeks: FxLayer['draw'] = (t, _, p) => [1, -1].map(side => `
    <g transform="scale(1 ${side})">
      <path d="M-6 1 Q-8 8 -3 6 L5 3 Q8 2 6 0 L-1 0Z" stroke="${p.shade}" stroke-width="1.2" fill="url(#gel)"/>
      <path d="M-5 5 L-2 2 L4 1 L-1 3Z" fill="${p.shade}"/>
      <path d="M-2 4 L4 1.5 Q3 5 -2 4" fill="#ffcf32" stroke="${p.shade}" stroke-width=".65"/>
      <path d="M1 2 L2 4 L.5 3.5Z" fill="${p.shade}"/>
      <path d="M4 2 L7 ${4+glimmer(t)} L6 1Z" fill="${p.glint}" stroke="${p.shade}" stroke-width=".45"/>
    </g>`).join('')

import { glimmer, serpent } from '../parts/nala-serpent.ts'

export const serpentTail = serpent('tail', [
    { id: 'tip', draw: (t, _, p) => `
        <path d="M5 -3 Q-1 -4 -4 0 Q-6 3 -9 ${glimmer(t)} Q-7 5 -3 3 Q0 1 5 3Z"
          fill="url(#gel)" stroke="${p.shade}" stroke-linejoin="round"/>` },
    { id: 'edge', draw: (t, _, p) => `<path d="M3 -2 Q-2 -3 -6 2 Q-2 -1 3 0Z" opacity="${glimmer(t)}" fill="${p.acid}"/>` },
])

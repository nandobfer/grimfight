# Dungeon Rig · Dark Dungeon

Em **Jogar → Aventura**, escolha um tamanho e informe uma seed para repetir uma planta. A geração v1 usa lajes de 64 px. Em **Pausa → Inspecionar planta**, consulte a distância ortogonal até o portão, altere os parâmetros e aplique a seed para reiniciar. O círculo azul marca o herói. As espadas marcam a antessala e a coroa identifica a sala vazia além do portão. O salto de inspeção usa uma posição livre na área escolhida.

## Produção de arte

Edite `assets-src/arenas/dark-dungeon/adventure.ts`. `pnpm atlas:arenas` gera a página `dark-dungeon-adventure` e o inventário de GRI-109. Confira com `pnpm atlas:arenas --check` e `pnpm previews:arenas --check`. O complemento é carregado apenas na Aventura. Os quadros das portas mostram as duas folhas deslizando até os batentes; o sufixo `v` indica passagem no sentido leste-oeste. As máscaras de parede usam os bits norte, leste, sul e oeste em ordem crescente, indicando os lados voltados ao piso.

## Composição

`DungeonRig` desenha blocos de 8 × 8 lajes em duas camadas de 512 px. O alcance fica entre piso e alvenaria. A decoração depende da coordenada global e da seed artística; poeira e portas são sprites separados. A câmera mantém uma margem de antecipação; regiões antigas saem do cache por ordem de uso. As texturas são descartadas no reinício e na saída. O índice físico independe do cache. Veja [contratos](../aicontext/game-dungeon.md) e [evidências](evidence/gri-177/README.md).

# GRI-110 — Torre Infinita

## Seleção

[Menu](menu.jpg) → [Modo](modos.jpg) → [Arena em 1280×720](arenas-1280.jpg). Confira também [1920×1080](arenas-1920.jpg), [390×844](arenas-390.jpg), [360×720](arenas-360.jpg) e [844×390](arenas-844.jpg). Em telas baixas, role o painel para alcançar o fim da lista e voltar.

O teste `MainMenu.browser.test.cjs` percorreu os oito temas em cada tamanho. Conferiu início único, navegação sem escrita, primeira formação, posições, tema da loja, taverna e baú, gravação das ofertas e ausência de demonstração. Na [retomada](retomada.jpg), o personagem permanece na última casa do Retangular, inclusive depois de entrar e sair da demonstração ampliada. O [save legado](legado.jpg) abre na Masmorra clássica.

## Comparação com o jogo

Na coluna da esquerda, miniaturas do Retangular geradas com a seed padrão. À direita, as mesmas arenas em jogo, com HUD e unidades. A iluminação e os efeitos em movimento variam durante a partida.

| Miniatura | Partida |
| --- | --- |
| ![Masmorra](../../../public/assets/arenas/previews/dark-dungeon/rectangular.webp) | ![Masmorra](dark-dungeon-rectangular.jpg) |
| ![Trono Infernal](../../../public/assets/arenas/previews/infernal-throne/rectangular.webp) | ![Trono Infernal](infernal-throne-rectangular.jpg) |
| ![Catedral Congelada](../../../public/assets/arenas/previews/frozen-cathedral/rectangular.webp) | ![Catedral Congelada](frozen-cathedral-rectangular.jpg) |
| ![Floresta Esquecida](../../../public/assets/arenas/previews/forgotten-forest/rectangular.webp) | ![Floresta Esquecida](forgotten-forest-rectangular.jpg) |
| ![Necrópole](../../../public/assets/arenas/previews/necropolis/rectangular.webp) | ![Necrópole](necropolis-rectangular.jpg) |
| ![Templo Celestial](../../../public/assets/arenas/previews/celestial-temple/rectangular.webp) | ![Templo Celestial](celestial-temple-rectangular.jpg) |
| ![Vazio Abissal](../../../public/assets/arenas/previews/abyssal-void/rectangular.webp) | ![Vazio Abissal](abyssal-void-rectangular.jpg) |
| ![Covil do Dragão](../../../public/assets/arenas/previews/dragons-lair/rectangular.webp) | ![Covil do Dragão](dragons-lair-rectangular.jpg) |

Masmorra: [Clássico](dark-dungeon-classic.jpg) · [Ampliado](dark-dungeon-expanded.jpg) · [Retangular](dark-dungeon-rectangular.jpg).

## Encontros e progressão

`Tower.browser.test.cjs` abre saves controlados por **Continuar**. No andar 14, a mesma formação de quatro aliados enfrenta [7 inimigos](limite-7.jpg), [9 inimigos](limite-9.jpg) e [12 inimigos](limite-12.jpg). As casas são distintas e ficam na zona correta. A correção de CR pode descartar o menor candidato; quando o sorteio alcança o teto e há orçamento, o planejamento admite um candidato de reserva antes da correção. A demonstração mantém seu sorteio próprio.

O botão de combate foi usado para validar a [repetição após derrota](derrota.jpg) e a sequência [andar 9](andar-9.jpg) → [chefe](andar-10.jpg) → [andar 11](andar-11.jpg). Tema, tamanho e seed permaneceram no progresso.

## Resultados

- `RIG_PORTRAIT_SAMPLE=dranho pnpm test --maxWorkers=3 --testTimeout=30000`: 5.557 testes passaram, 56 ignorados. O exportador de retratos usou a amostra da CI. A primeira execução apontou testes que ainda simulavam a sessão antiga e um timeout na rasterização de FX. Os testes foram atualizados e a rasterização passou com prazo maior.
- Chromium: 17 casos passaram em execuções separadas. São seis de menu, um de progressão, dois de cache, dois de augment por toque e seis de regressão de arena. Estes cobrem troca de tema, outra aba, combate controlado nos oito temas em Canvas e WebGL no Ampliado, depósitos, toque nos três estabelecimentos e arraste à última casa em cada tamanho. A comparação entre saves com temas e seeds visuais diferentes manteve monstros, escala, CR, casas, itens e os seis próximos sorteios.
- `pnpm exec tsc --noEmit`: 35 diagnósticos de símbolos sem uso e uma importação de `@mui/types` sem resolução em `RarityColors.ts`, todos em arquivos fora da alteração.

## Reprodução

Com Chromium instalado para `playwright-core`, execute `pnpm previews:arenas --check` (24 arquivos verificados). Em outra janela com `pnpm dev-nolog` ativo, defina `PREVIEW_URL` para o endereço do Vite e, para atualizar as capturas, `MENU_SHOTS=docs/evidence/gri-110`.

```sh
pnpm exec node --test --test-concurrency=1 __tests__/ui/MainMenu.browser.test.cjs __tests__/ui/Tower.browser.test.cjs
pnpm exec node --test --test-name-pattern='obsolete dungeon' __tests__/game-arena/Arena.browser.test.cjs
```

Os dois casos de cache antigo passaram em Chromium (Canvas e WebGL). O `Preloader` versiona tanto o PNG quanto o JSON de cada tema via `versionRuntimeAsset`. Com arquivos antigos injetados, a Masmorra abriu e o combate começou sem tela preta ou erro de peça inválida.

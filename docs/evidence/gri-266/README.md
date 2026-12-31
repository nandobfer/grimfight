# GRI-266 · Maximus, o Último Centurião

## Inspeção na prévia

1. Na loja e na seleção da Aventura, compare o [retrato](maximus-portrait-sizes.png) e a [folha de poses](maximus-sheet-1x.png) com as versões ampliadas na pasta. Verifique crista, capa, águia, passos, os dois ataques e a guarda. Compare os valores da descrição antes e depois de equipar AP e de subir de nível.
2. Na Torre, coloque Maximus na frente. Observe o aço da convocação e o primeiro par. Com dano gradual confira 2 → 4 → 6 → 8 sem AP adicional. Repita com quebra direta e com proteção de um aliado. A ordem deve sair mesmo sobrando escudo externo.
3. Compare a [guarda](legion-guard-4.png) com a [égide de Edno](edno-spectral-shield-4.png). Observe a ponta das lanças no impacto, o braço do general, o sentido do avanço, o empurrão, as estrelas contra a parede e a dissolução. Repita com AP alto e no preset Econômico. Confira a leitura dos avisos do chefe.
4. Na Aventura, aponte em direção diferente do alvo automático. Teste um corredor, uma porta fechada e uma aberta. Troque a mira durante a ordem. Confira o HUD, o relatório e uma retomada durante a guarda e outra na marcha.
5. Em Debug → Sons, pesquise `legiao-maximus` e ouça as três variantes de cada fase. Em combate confira a sincronia do metal, reforço, estocada coletiva, ordem, marcha e esmagamento. O aceite artístico e a escuta final em jogo ficam para a prévia humana.

## Verificações locais

Resultado final: 499 testes passaram nos 16 arquivos abaixo. `pnpm atlas:creatures --check` passou após a exportação completa. O Vite avisou sobre a declaração duplicada de `stopFlightSound` em `Projectile.ts`. A execução com rastreamento localizou o aviso de 11 ouvintes de `gamestate` na construção das bolas de fogo de Demonic. Esses caminhos ficaram fora da alteração.

Vitest com caminhos individuais explícitos (todos com sufixo `.test.ts`):

- `__tests__/creature-visual/MaximusRig`
- `__tests__/game-creatures/`: `FallenLegionRules`, `FallenLegionFormation`, `FallenLegionCollision`, `FallenLegionCombatFlow`, `FallenLegionLifecycle`, `MagicShieldCombatFlow`, `PilotsCombatFlow`.
- `__tests__/game-adventure/`: `AdventureCombatFlow`, `AdventureFallenLegion`, `AdventureFallenLegionResume`, `AdventureFallenLegionReplication`.
- `__tests__/game-audio/`: `FallenLegionAudio`, `PilotCombatAudio`.
- `__tests__/game-fx/FallenLegionFx`, `__tests__/fx-rig/FallenLegionVisuals`.

A arena de teste inicializa o mock de Phaser e `Game` antes dos módulos da Aventura. A réplica é conferida em memória, sem sessão entre usuários. O deslocamento é resolvido no contato e o save guarda o conjunto de vítimas para evitar repetição. A condição temporária guarda a origem e o tempo restante.

Os exportadores atualizam `gri-36/inventory.json` e `gri-107/inventory.json`. `pnpm atlas:fx --check`, `pnpm atlas:arenas --check`, `pnpm audio:check legiao-maximus` (24/24), `pnpm audio:check` e `pnpm check:assets` (155 FX, 61 itens, 74 criaturas) passaram. O Chromium solicitado por `pnpm previews:arenas --check` não estava instalado. O mesmo script `scripts/build-arena-previews.cjs --check` conferiu as 24 miniaturas no container descartável `gri266-check-previews`, usando o Chromium 1254 já disponível e o worktree montado somente para leitura.

Suíte completa, TypeScript, build e `pnpm check:assets --dist` ficam para o GitHub Actions. Não foram feitos instalação de navegador, teste de carga ou sessão multiusuário.

## Revisão 1

16 testes passaram em `FallenLegionFormation`, `FallenLegionCombatFlow`, `FallenLegionCollision` e `AdventureFallenLegionReplication`. A formação em área aberta ocupou 112 posições distintas. O corpo que alcança parede e canal simultaneamente recebe esmagamento; o que só alcança canal para sem bônus. Conforme a seção 5 do plano, o alvo congelado perdeu vida apenas pelo contato inicial e permaneceu na posição original, sem atordoamento adicional.

Os testes de impacto usam o fluxo de animação ou o relógio da arena, verificam vida e crédito, registram o texto visível e interceptam a emissão de partículas do esqueleto na posição atingida. No cooperativo, os testes em memória verificam descarte de movimento pendente, retomada da previsão, guarda e estrelas entre pacotes e origem fixa da ordem.

## Plano v2 — visibilidade antes do primeiro movimento

O teste com mana cheia, Maximus parado na frente do tabuleiro clássico e alvo acima registrou profundidade −4,5 para ambos os soldados no quadro inicial (piso em −2). Com alvo à direita, registrou −22,5 e 25,5. O cálculo somava pixels a linhas. Com a conversão por posição dos pés, os dois casos produzem 1,5 para ambos, atrás do general na linha 2 e acima do piso. Na Aventura, com Maximus em y = 64 e mira para cima, a profundidade inicial passou de −5,5 para 0,40625.

Validação unitária: `__tests__/game-fx/FallenLegionFx.test.ts`, `__tests__/game-adventure/AdventureFallenLegion.test.ts` e `__tests__/game-adventure/AdventureFallenLegionReplication.test.ts`. Os testes usam o Phaser simulado e inicializam a cena `Game` via `legionArena` antes dos módulos da Aventura. Cobrem as oito direções nos três tabuleiros, margens, reforços, marcha e dissipação, mira parada, corredor com porta, neblina, previsão, interpolação e reconexão.

### Aceite visual pendente na nova prévia

1. Na Torre, alinhe Maximus na frente com um inimigo logo acima e mana para conjurar antes de andar. Confira o primeiro par desde o golpe de escudo até a guarda estabilizada. Registre a fase e a idade da conjuração nas capturas, conferindo que o relógio de combate avançou entre elas.
2. Repita com alvos laterais e diagonais. Acompanhe a mudança de direção, o primeiro passo, os reforços com AP alto e a investida para cima até a dissipação.
3. Na Aventura, conjure parado sem alvo, gire a mira e confira a formação junto a paredes, portas e no limite da visão.
4. Confira Canvas, WebGL e o preset Econômico em escala de jogo, inclusive com criaturas sobrepostas e avisos de chefe.

# Uriel · GRI-270

## Medição na Torre

Chromium WebGL, execução `gri270-1798760863121`. O cenário controlado usou a cena Game em combate com três esqueletos estacionários de vida aumentada. Uriel atacou automaticamente e recebeu mana por regeneração e contatos. O [registro](report.json) contém o relógio de combate em ms, as dimensões das células, a vida antes e depois de cada golpe, o texto recém-exibido e uma entrada por sprite de efeito criado.

| Conjuração | Mana no gatilho → após consumo | Vida do alvo central antes → depois | Número exibido |
| --- | --- | --- | --- |
| Primeira | 100 → 0 | 99773,79 → 99655,04 | 119 |
| Segunda | 100 → 0 | 99243,22 → 99124,47 | 119 |

As duas ocorrências geraram colunas, ondas e selos distintos. A redução proporcional de 5% resulta em 213,75 / 72,20 / 665 / 133 com 200 AD, 300 AP e 2.000 de vida máxima. A execução [Canvas](canvas-report.json) `gri270-1798760854489` também registrou duas cravadas de 118,75. Em `samples`, `lights` conta todas as luzes dinâmicas da cena, inclusive contatos; `sprites` conta apenas FX solares ativos. Em `after`, após mudar para Econômico e emitir o encerramento da rodada, ambos os contadores ficaram em zero.

## Comparação visual

| Fase | Prévia anterior (Canvas) | Revisão (WebGL) |
| --- | --- | --- |
| Preparação | [Antes](cast.png) | [Agora](charge.webp) |
| Cravada | [Antes](seal.png) | [Agora](slam.webp) |
| Solo | [Antes](ground.png) | [Agora](ground.webp) |

[Repouso](idle.webp) · [Portrait](../../../public/assets/portraits/uriel-rig.webp) · [Movimento](walking.webp) · [Aura vazia](empty.webp) · [Entrada na aura](crowd.webp) · [Primeiro corte entre três inimigos](cut1.webp) · [Segundo corte](cut2.webp) · [Afastamento após a segunda cravada](away.webp) · [Dissolução do primeiro selo](end.webp)

[Econômico](low.webp) · [Canvas na cravada](canvas.webp) · [Aventura solo em WebGL](adventure.webp) (masmorra pequena, seed 42, andar inicial, uma luz de exploração compartilhada).

## Som

Efeitos originais do Grim Fight, por síntese de ruído filtrado e parciais metálicas, sem amostras externas. [Receita e manifestos](../../../assets-src/audio/packages/uriel-01/) · [MP3 para escuta](../../../public/assets/audio/uriel-01/). Conferência técnica: 24 variantes. Os exportadores de criatura e FX também passaram em `--check`.

## Testes individuais

Durante a revisão v2, os arquivos exercitados foram `game-creatures/UrielCombat`, `game-fx/UrielCleaveCombat`, `game-fx/UrielLighting`, `game-fx/UrielEffectsLifecycle`, `game-fx/UrielCelestialWrath`, `game-adventure/AdventureUrielLighting` e `game-adventure/AdventureUrielResume`, todos em `__tests__/` com sufixo `.test.ts`. A lista abaixo mantém as referências da entrega inicial.

Executar `pnpm exec vitest run` com um caminho por vez:

```text
__tests__/game-creatures/UrielCombat.test.ts
__tests__/game-creatures/UrielRigAtlas.test.ts
__tests__/game-creatures/PlayableCharacterContracts.test.ts
__tests__/game-creatures/CharacterDisplayName.test.ts
__tests__/game-fx/UrielCleaveCombat.test.ts
__tests__/game-fx/UrielRadiantHeat.test.ts
__tests__/game-fx/UrielCelestialWrath.test.ts
__tests__/game-fx/UrielEffectsLifecycle.test.ts
__tests__/game-fx/FxContracts.test.ts
__tests__/fx-rig/UrielVisuals.test.ts
__tests__/game-traits/UrielTraits.test.ts
__tests__/game-adventure/AdventureUrielCombat.test.ts
__tests__/game-adventure/AdventureUrielResume.test.ts
__tests__/game-adventure/AdventureUrielReplication.test.ts
__tests__/game-adventure/AdventureA08Catalog.test.ts
__tests__/game-adventure/AdventureA14Roster.test.ts
__tests__/game-audio/UrielAudio.test.ts
__tests__/game-audio/AdventureUrielAudio.test.ts
```

Mutações detectadas na v2: coeficientes antigos, desconto duplicado, atualização antes da física, profundidade ou escala fixa, asas ocultas, descarte de luz removido, orçamento ignorado, clarão antecipado e selo seguindo o herói. As alterações temporárias foram revertidas. Suíte completa, TypeScript e build ficam para o GitHub Actions.

## Conferência na prévia

1. Na Torre, adicione Uriel pelo Debug, equipe Titan’s Resolve e posicione-o de frente para um grupo. Confira a varredura alternada, o brilho das asas e o crescimento da borda. Compare a ficha antes e depois. Confira também compra, fusão, banco, taverna e recarga da preparação.
2. Na Aventura, escolha Uriel ou recrute-o por afinidade Holy ou Incendiary. Ataque nas quatro direções, junto a uma parede e contra um lacaio. Após a cravada, saia do selo e observe os pulsos nas criaturas que permaneceram.
3. Em dois clientes, alterne o controle entre anfitrião, convidado e companheiro. Reconecte durante uma preparação e um solo. Confira que as áreas coincidem, sem repetir o impacto, e somem na troca de andar.
4. Em Debug → Sons → Uriel, compare A/B/C. Em combate, confira o som agrupado do corte, a cravada, os pulsos e o silêncio ao pausar ou silenciar. Compare WebGL e Canvas, inclusive no Econômico.

Permanecem para a prévia os passos manuais completos, a sessão de rede real e o aceite artístico e sonoro.

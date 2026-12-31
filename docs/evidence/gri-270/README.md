# Uriel · GRI-270

## Medição na Torre

Chromium, Canvas, execução `gri270-1798757898479`. O cenário controlado usou a cena Game em combate com três esqueletos estacionários de vida aumentada. Uriel atacou automaticamente e recebeu mana por regeneração e contatos. O [registro](report.json) contém o relógio de combate em ms, as dimensões das células, a vida antes e depois de cada golpe, o texto recém-exibido e uma entrada por sprite de efeito criado.

| Conjuração | Mana no gatilho → após consumo | Vida do alvo central antes → depois | Número exibido |
| --- | --- | --- | --- |
| Primeira | 100 → 0 | 99836,70 → 99711,70 | 125 |
| Segunda | 100 → 0 | 99357,54 → 99232,54 | 125 |

As duas ocorrências geraram colunas, ondas e selos distintos. A captura terminou no último pulso do primeiro solo. O teste de fórmula com atributos de referência diferentes dos iniciais verifica 225 / 76 / 700 / 140.

[Preparação](cast.png) · [Impacto](seal.png) · [Solo](ground.png) · [Portrait](../../../public/assets/portraits/uriel-rig.webp)

## Som

Efeitos originais do Grim Fight, por síntese de ruído filtrado e parciais metálicas, sem amostras externas. [Receita e manifestos](../../../assets-src/audio/packages/uriel-01/) · [MP3 para escuta](../../../public/assets/audio/uriel-01/). Conferência técnica: 24 variantes. Os exportadores de criatura e FX também passaram em `--check`.

## Testes individuais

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

Mutações temporárias detectadas: excluir a borda da aura, zerar o dano sagrado, permitir a execução após a morte e fixar a profundidade da aura. Os quatro testes passaram após restaurar o código. Suíte completa, TypeScript e build ficam para o GitHub Actions.

## Conferência na prévia

1. Na Torre, adicione Uriel pelo Debug, equipe Titan’s Resolve e posicione-o de frente para um grupo. Confira a varredura alternada, o brilho das asas e o crescimento da borda. Compare a ficha antes e depois. Confira também compra, fusão, banco, taverna e recarga da preparação.
2. Na Aventura, escolha Uriel ou recrute-o por afinidade Holy ou Incendiary. Ataque nas quatro direções, junto a uma parede e contra um lacaio. Após a cravada, saia do selo e observe os pulsos nas criaturas que permaneceram.
3. Em dois clientes, alterne o controle entre anfitrião, convidado e companheiro. Reconecte durante uma preparação e um solo. Confira que as áreas coincidem, sem repetir o impacto, e somem na troca de andar.
4. Em Debug → Sons → Uriel, compare A/B/C. Em combate, confira o som agrupado do corte, a cravada, os pulsos e o silêncio ao pausar ou silenciar. Compare WebGL e Canvas, inclusive no Econômico.

Os passos manuais completos, a sessão de rede real, a comparação entre renderizadores e o aceite artístico e sonoro permanecem para a prévia.

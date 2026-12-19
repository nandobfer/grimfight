# Visuais de criaturas

`PreparationCharacterSprite` reproduz a caminhada direcional e o repouso da forma principal. `registerClips` compartilha a definição global com a criatura; só `createAnimations` configura quadros de impacto no combatente. A posição no pátio define a fase visual sem consumir sorteios da partida.

`CreatureRigCatalog.ts` é o catálogo único dos caminhos relativos a `public/assets`. Cada classe registrada exige uma entrada da categoria correta. `CreatureVisualRegistry.registerRig` instala o atlas ou o conjunto de atlas de uma transformação. A Helyna inclui `druid_bear` e `druid_cat`, com animações e impactos por textura. Invocações e clones reutilizam os registros de monstros.

O `Preloader` pede os atlas pelos registros. `JsonAtlasCreatureVisualDefinition` versiona URLs, inicia em `idle_down_0`, valida as referências de quadros e compartilha animações por textura, ação e direção via `ensureCreatureAnimation`. Velocidade de ataque e repetição pertencem ao play da instância. `CreatureAnimator` usa os impactos do JSON. A classe mantém a sua política de variantes: alternância por unidade ou sorteio herdado, sem deslocar o RNG de loot.

O quadro lógico, origem e pés permanecem estáveis inclusive em ataques com `drawArea`. A margem amplia somente o desenho. O `CharacterAvatar` pede `characterPortraitPath` para personagens; formas, monstros e nomes desconhecidos não têm portrait. A hidratação escolhe o rig pelo nome da criatura, sem preferência de armazenamento.

Fontes em `assets-src/creatures`, contrato independente em `scripts/creature-rig/reference.ts`, geração com `pnpm atlas:creatures` e validação com `--check`. Ver [guia de autoria](../docs/creature-rig.md).

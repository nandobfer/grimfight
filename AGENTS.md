# AGENTS.md

Guia normativo para qualquer IA que trabalhe neste repositório.

## 1. Contexto do projeto

Grim Fight é um jogo client-side estilo Teamfight Tactics: um auto battler roguelite com floors infinitos player versus enemy, montagem de esquadrão por drag-and-drop, itens combináveis, augments, traits, combates automáticos e persistência local.

Não há API, backend, banco remoto ou autenticação neste projeto. Toda regra de jogo roda no cliente. A persistência atual usa `localStorage`.

## 2. Ordem obrigatória de leitura

Antes de implementar, leia nesta ordem:

1. `README.md`
2. `package.json`
3. `src/game/main.ts`
4. `src/game/scenes/Game.ts`
5. O contexto específico da tarefa:
   - Personagens jogáveis: `src/game/creature/Creature.ts`, `src/game/creature/components/`, `src/game/creature/character/Character.ts`, `src/game/creature/character/PlayerTeam.ts`, `src/game/creature/CharacterRegistry.ts` e `src/game/creature/classes/`
   - Monstros e encontros: `src/game/creature/Creature.ts`, `src/game/creature/components/`, `src/game/creature/monsters/Monster.ts`, `src/game/creature/monsters/EnemyTeam.ts`, `src/game/creature/monsters/MonsterRegistry.ts` e `src/game/tools/Encounter.ts`
   - Assets visuais de criaturas gerados por IA: `docs/svg-spritesheets.md`, `docs/procedural-creature-visuals.md`, `src/game/creature/visual/SpritesheetCreatureVisualDefinition.ts`, `src/game/creature/visual/ProceduralCreatureVisualDefinition.ts`, `src/game/creature/visual/CreatureVisualDefinition.ts` e `src/game/creature/Creature.ts`
   - Itens e receitas: `src/game/systems/Items/Item.ts`, `src/game/systems/Items/ItemRegistry.ts` e `src/game/systems/Items/`
   - Augments: `src/game/systems/Augment/Augment.ts`, `src/game/systems/Augment/AugmentsRegistry.ts` e `src/game/systems/Augment/`
   - Traits e auras: `src/game/systems/Traits/` e `src/game/systems/Aura/`
   - Projéteis, efeitos e status: `src/game/objects/Projectile/`, `src/game/fx/` e `src/game/objects/StatusEffect/`
   - UI React: `src/ui/`, `src/PhaserGame.tsx` e `src/game/tools/EventBus.ts`

## 3. Regras não negociáveis

- Use TypeScript estrito. Evite `any`; não use `@ts-ignore` sem justificativa explícita.
- O código de jogo deve seguir orientação a objetos. Prefira estender classes existentes e usar polimorfismo antes de criar fluxos paralelos ou estruturas soltas.
- Não crie API, backend, autenticação, banco remoto ou dependência de servidor.
- Não mova regra complexa de combate, progressão, itemização ou balanceamento para componentes React.
- Preserve a separação entre engine/regra de jogo em `src/game` e overlay/interface em `src/ui`.
- Ao criar personagem, monstro, item, augment, trait, aura, projétil, status effect ou FX reutilizável, registre ou conecte a entidade no registry/sistema correspondente.
- Preserve o ciclo `idle`/`fighting`: drag-and-drop, compra, venda, bench, tavern e preparação não devem acontecer durante combate salvo quando a regra explicitamente permitir.
- Mantenha a persistência local consistente. Ao alterar dados salvos em `localStorage`, considere compatibilidade com saves existentes ou explique por que a migração não é necessária.
- Use exclusivamente `pnpm` para dependências, scripts e execução. Não use `npm` ou `yarn`.

## 4. Arquitetura atual

- `src/game/main.ts`: configuração Phaser, escala, render, physics, FPS e cenas.
- `src/game/scenes/Game.ts`: cena principal, integração Phaser/EventBus da run, times, grid e ponte com UI; delega ciclo de rodada, progressão e persistência local aos controladores de `src/game/systems/Run/`.
- `src/game/systems/Run/`: controladores sem Phaser da run (`RoundFlow`, `RunProgression`, `RunPersistence`, `RunSaveSchema`). Toda escrita das chaves da run passa por `RunPersistence`; transições que mudam várias chaves rodam em `batch` (ver `aicontext/game-run-flow.md`).
- `src/game/creature/`: hierarquia de entidades combatentes.
- `src/game/creature/Creature.ts`: classe base para unidades com stats, combate, movimento, itens, status effects, auras e UI interna. Seus métodos públicos são fachadas para os componentes de `src/game/creature/components/`; movimento e recursos (mana, rage, energy) ficam nela.
- `src/game/creature/components/`: componentes da criatura — `CreatureAttributes` (stats, refresh, auras e augments), `CreatureEquipment` (itens e transferências), `CreatureStatus` (status effects), `CreatureTargeting` (time inimigo, alvo, alcance e áreas), `CreatureCombat` (ataque, dano, cura e escudo), `CreatureAnimator` (animações), `CreatureHud` (barras), `CreatureGlow` (brilhos) e as regras puras `CreatureDamage` e `CreatureFacing`. Componentes chamam pela criatura todo passo sobrescrevível; subclasses continuam sobrescrevendo os métodos de `Creature`, nunca os componentes.
- `src/game/creature/character/`: unidades do jogador, bench, store e time do jogador.
- `src/game/creature/classes/`: subclasses concretas de personagens jogáveis.
- `src/game/creature/monsters/`: monstros, time inimigo e registry.
- `src/game/systems/`: sistemas de gameplay como itens, augments, traits, auras, shopkeeper, tavern e records.
- `src/game/objects/`: objetos de gameplay como projéteis e status effects.
- `src/game/fx/`: efeitos visuais Phaser.
- `src/game/tools/`: utilitários de jogo como grid, RNG, encounter, EventBus, CR e textos tokenizados.
- `src/game/ui/`: UI Phaser acoplada a objetos de jogo, como barras, badges e damage numbers.
- `src/ui/`: overlay React/MUI, drawers, modais, HUD, menus e tooltips.
- `src/game/tools/EventBus.ts`: ponte entre Phaser e React. Toda subscription deve ter cleanup.
- `public/assets/`: sprites, spritesheets, imagens e demais assets.

## 5. Orientação a objetos obrigatória

- Para personagem jogável, estenda `Character`.
- Para monstro, estenda `Monster`.
- Atributos base (`base*`) e `abilityName` de personagens e monstros ficam em `static override readonly profile` (`src/game/creature/CreatureProfile.ts`), nunca como campos de instância. Descrições de habilidade são `static describeAbility(sheet)`, para que loja, fusão, CR e encontros consultem definições leves (`CharacterDefinition`, `MonsterDefinition`) sem construir combatentes.
- Para qualquer unidade combatente genérica, use `Creature` como base.
- Para time/grupo, estenda ou reutilize `CreatureGroup`, `PlayerTeam` ou `EnemyTeam`.
- Para item, estenda `Item` e implemente `applyModifier`, `afterApplying` e/ou `cleanup` quando necessário.
- Para augment, estenda `Augment` e implemente `applyModifier` e/ou `onPick`.
- Para aura, siga os padrões em `src/game/systems/Aura/`.
- Para projétil, estenda `Projectile`.
- Para status temporário, estenda `StatusEffect` ou `Condition` conforme o comportamento.
- Para FX animado reutilizável, estenda `FxSprite` quando fizer sentido.
- Evite duplicar lógica por composição ad hoc quando já existe hierarquia apropriada.
- Use overrides explícitos (`override`) quando sobrescrever métodos de classes base.

## 6. Phaser, performance e memory leaks

- Preserve a meta de jogo fluido a 60 FPS.
- Evite alocações pesadas, criação repetida de arrays grandes, buscas globais e instanciamento desnecessário dentro de `update` ou callbacks de alta frequência.
- Prefira cache, registry, reuse, pooling ou cálculo sob demanda quando a lógica for chamada muitas vezes por frame/round.
- Todo `EventBus.on`, `scene.events.on`, listener de input, listener de DOM/window/document, timer, tween, collider, light, particle emitter e objeto auxiliar deve ter cleanup explícito.
- Use `once("destroy")`, `events.once(Phaser.Scenes.Events.SHUTDOWN)`, `AbortController`, `off`, `remove`, `stop`, `destroy` e `removeLight` conforme o recurso criado.
- Projéteis devem destruir colliders, timers, tweens e lights ao terminar.
- FX devem parar tweens, remover listeners de `update`, remover lights/particles e destruir sprites ao completar ou quando a rodada acabar.
- Status effects devem expirar corretamente e remover listeners de `died`/`destroy`.
- Não deixe physics debug, logs ruidosos ou instrumentação pesada ativos por padrão.
- Ao adicionar assets ou animações, evite recriar animações já existentes: verifique `scene.anims.exists` antes de `create`. Animações de criatura passam exclusivamente por `ensureCreatureAnimation` (`src/game/creature/visual/CreatureAnimationLibrary.ts`): uma definição global por visual, ação e direção, com chave própria para cada variante; nunca altere o objeto `Animation` compartilhado (velocidade e repetição por instância vão na configuração do `play`).
- Evite vazamento em hot reload e restart de cena. Se registrar no `create`, remova no shutdown ou destroy.
- Toda regra de combate que integra tempo por quadro (regeneração, duração, pulso periódico, deslocamento manual, recarga) usa o tempo de combate de `scene.combatClock` (`combatDelta`/`combatNow` de `src/game/systems/CombatClock.ts`). Não use o `delta` bruto de ouvintes `update` nem `scene.time.now` em combate, e não multiplique de novo pela velocidade o que o Phaser já escala (timers, física, tweens, animações). Pulsos periódicos usam `consumePeriodicTicks`, que guarda o resto do quadro.

## 7. Gameplay e balanceamento

- Grim Fight é um auto battler roguelite infinito baseado em floors.
- O jogador prepara time, posicionamento e itens no estado `idle`; o combate automático ocorre no estado `fighting`.
- A progressão envolve vidas, gold, floor, loot, augments, inimigos escalonados e recordes locais.
- Encontros devem respeitar o sistema de challenge rating em `src/game/tools/Encounter.ts` e `src/game/tools/ChallengeRating.ts`.
- Itens componentes combinam em itens completos via `ItemRegistry`; não implemente receitas fora do registry.
- Traits, auras, augments e itens devem aplicar e limpar modificadores de forma previsível para não acumular bônus indevidos entre rounds.
- Ao mexer em stats, considere impacto em CR, escalonamento infinito, boss floors, itens inimigos e power spikes do jogador.
- Ao criar habilidade, priorize clareza de telegraph, feedback visual, cleanup e comportamento consistente com alvo, range, mana e estado da unidade.
- Em descrições tokenizadas de habilidades, use `info.main` para mágico/AP, `error.main` para físico/AD, `success.main` para tank/vida e `primary.main` para destaques semânticos como nomes de habilidades, efeitos-chave ou ênfase textual. Inclua os ratios relevantes junto dos valores calculados, seguindo o padrão de `Lizwan.ts`. A descrição da habilidade deve ser imersiva para o jogador, sem expor terminologia técnica de código (como "raw damage before mitigation").
- Se o usuário solicitar criação, alteração, análise ou revisão de balanceamento, leia obrigatoriamente `aicontext/game-balance.md` antes de propor ou editar regras de gameplay.
- Defina fórmulas e valores de balanceamento no código de regra apropriado, preferencialmente em funções puras ou constantes nomeadas próximas da classe/sistema que as usa.
- Ao documentar fórmulas em `aicontext/`, descreva o comportamento de forma generalizada e evite registrar percentuais, durações, thresholds, ratios, valores de stats ou fórmulas exatas que possam mudar por balanceamento.
- Use `aicontext/` para registrar contratos estáveis: quem aplica o efeito, quando acontece, qual tipo de efeito ocorre, qual sistema calcula o resultado e quais integrações/cleanup existem.

## 8. UI React e ponte com Phaser

- React/MUI é overlay de interface, não fonte principal da regra de jogo.
- Use `EventBus` para comunicação entre React e Phaser quando necessário.
- Toda subscription em React deve ser registrada em `useEffect` e removida no cleanup.
- Componentes React devem refletir estado da cena ou emitir intenções simples; decisões complexas ficam em classes/sistemas de jogo.
- Preserve `pointerEvents` intencionalmente: overlays não devem bloquear drag/drop do canvas salvo quando forem interativos.
- Ao criar drawers, modais, HUD ou tooltips, trate loading, estado vazio, pausa e fechamento/cleanup.
- Não use Shadcn, Next.js, rotas ou padrões de API neste projeto.

## 9. Persistência local

- Persistência atual usa `localStorage` para progresso, personagens, bench, store e recordes.
- Centralize alterações de progresso nos métodos existentes da cena e dos sistemas relacionados.
- Não introduza storage remoto, backend ou autenticação.
- Se alterar formato de DTO salvo, considere saves antigos. Quando compatibilidade não for necessária, explique a decisão.
- Evite salvar em loops de alta frequência; salve em eventos relevantes de mudança de estado.

## 10. Stack e ferramentas oficiais

- Engine: Phaser 3.90 com Arcade Physics, Lights, Graphics e Sprites.
- UI: React 19 + MUI 7.
- Bundler: Vite 6.
- Linguagem: TypeScript 5.7 em modo strict.
- Persistência: `localStorage`.
- Gerenciador de pacotes: exclusivamente `pnpm`.
- Desenvolvimento web: `pnpm dev-nolog`.
- Build web: `pnpm build-nolog`.
- Deploy (Docker): `docker compose up -d --build` (build da imagem + sobe o container nginx).
- O nginx do container escuta na porta fixa `8080`; o compose publica em `0.0.0.0:${PORT}` (rede bridge), então produção e prévias respondem direto em IP:porta, sem depender de proxy reverso; o proxy do host continua funcionando via `127.0.0.1:${PORT}`. `PORT` é lido do `.env`. O `container_name` de produção é fixado somente em `docker-compose.deploy.yml`; o compose base não fixa nome, para que prévias usem projeto Compose isolado (`-p`) sem colisão.
- Não use `npm install`, `npm run`, `yarn` ou `yarn.lock` como fonte de verdade.
- Arquivos `package-lock.json` e `yarn.lock`, se presentes, devem ser tratados como legado até a migração completa para `pnpm-lock.yaml`.

### Spritesheets SVG geradas por IA

- Se o usuário solicitar criação, alteração ou integração de spritesheet, asset visual de criatura, personagem ou monstro usando IA, leia obrigatoriamente `docs/svg-spritesheets.md` antes de escrever qualquer SVG ou código relacionado.
- Para spritesheets SVG de criaturas, use exclusivamente o padrão documentado em `docs/svg-spritesheets.md`: frames `64x64`, grid `9x20`, `viewBox="0 0 576 1280"`, fundo transparente e estilo geométrico minimalista.
- Toda spritesheet SVG padrão deve conter `idle`, `walking`, `attacking1`, `attacking2` e `casting`, sempre nas quatro direções `up`, `left`, `down`, `right`.
- Não gere pixel art literal com milhares de retângulos `1x1`; use partes modulares em `<defs>` e instâncias por frame com `<use>` e `transform`.
- Preserve a compatibilidade futura com `SpritesheetCreatureVisualDefinition`: o SVG deve permitir extração por frame indexado, com `frameWidth: 64`, `frameHeight: 64` e `totalFramesPerRow: 9`.

### Rig 2D e atlas de criaturas

- Se o usuário solicitar criação, alteração ou exportação de criatura animada por rig, pose ou atlas PNG + JSON de criatura, leia obrigatoriamente `docs/creature-rig.md`.
- As fontes ficam em `assets-src/creatures/` e o motor em `scripts/creature-rig/`; gere o atlas com `pnpm atlas:creatures` (confira com `--check`) e nunca edite o PNG/JSON gerado à mão.
- O atlas deve manter quadros 64x64, o pivô dos pés, a duração dos loops e o momento de impacto do visual substituído; o jogo só reproduz quadros pré-renderizados.
- Para ataques que extrapolam o quadro lógico de 64x64, use a margem de desenho por ação descrita em `docs/creature-rig.md`; o recorte pode transbordar, mas origem, pivô e corpo Arcade continuam no quadro lógico.
- Criatura cujo visual legado ataca a partir de uma folha própria maior que 64x64 (Arthas, Lalatina, e depois Statikk, Freud etc.) migra obrigatoriamente pelo padrão da GRI-57: folha descrita em `LegacyAttackSheets.ts`, classe só sobrescreve o getter `legacyAttackSheet`, folha fora do `Preloader`, entrada com `lpcCharacterPaths(nome, folha)` e `drawMargins` nos dois ataques (`docs/creature-rig.md`, "Standard for legacy attack sheets larger than the frame").
- O portrait de personagem com rig é exportado do mesmo rig (`docs/creature-rig.md`, seção "Portraits"). Migrar um personagem para o atlas inclui renovar o portrait.

### Creature visuals procedurais com Phaser Graphics

- Se o usuário solicitar criação, alteração ou integração de criatura, personagem ou monstro usando Phaser Graphics, textura procedural ou visual procedural, leia obrigatoriamente `docs/procedural-creature-visuals.md`.
- Use `Phaser.Graphics` para gerar texturas runtime em `preload`, não como objeto persistente da criatura, salvo autorização explícita.
- Preserve o contrato de animações de `Creature`: `idle`, `walking`, `attacking1`, `attacking2` e `casting`, sempre nas quatro direções `up`, `left`, `down`, `right`.
- Não desenhe frames em `update`; gere e reutilize texturas compartilhadas.

### Spritesheets SVG de FX e Projéteis gerados por IA

- Para efeitos em atlas PNG + JSON do FX Rig, siga `docs/fx-rig.md`: edite `assets-src/fx/`, gere com `pnpm atlas:fx`, confira com `pnpm atlas:fx --check` e mantenha colisão e janela de dano independentes da arte. O padrão linear abaixo vale para spritesheets SVG.

- Se o usuário solicitar criação, alteração ou integração de spritesheet para projéteis (classes estendendo `Projectile`) ou efeitos visuais (classes estendendo `FxSprite`), leia obrigatoriamente `docs/svg-fx.md`.
- Para FX e projéteis, use o padrão linear documentado: uma única linha com 10 frames de `64x64`, totalizando `640x64` (`viewBox="0 0 640 64"`).
- Projéteis e efeitos com direção devem SEMPRE ser desenhados apontando para a direita (0 graus no Phaser).

### Portraits SVG gerados por IA

- Se o usuário solicitar a criação de um portrait, leia obrigatoriamente `docs/svg-portraits.md` antes de gerar o retrato.
- Exceção: personagem com rig 2D não recebe portrait SVG desenhado nem gerado por modelo de imagem (Codex CLI ou outro). O portrait sai do rig (`docs/creature-rig.md`, seção "Portraits").
- Portraits devem seguir o padrão geométrico de `docs/svg-portraits.md`, focando do torso para cima e ocupando bem o quadro com o mínimo possível de espaço vazio.
- A dimensão do retrato SVG deve ser estritamente `64x64` (`viewBox="0 0 64 64"`).
- É responsabilidade da IA gerar o SVG, convertê-lo automaticamente para o formato `.webp` (via `ffmpeg`, utilitário Node, etc.) e colocar o arquivo final em `public/assets/portraits/`, garantindo que o SVG temporário seja removido após o processo.

## 11. Padrão de testes e verificação

- Quando criar testes, prefira cobrir regras de negócio de jogo: combate, itens, receitas, augments, traits, CR, persistência e estados de round.
- Foque em comportamento e casos-limite, não em detalhes internos frágeis.
- Testes de gameplay não devem fixar números de balanceamento mutáveis como percentuais, durações, thresholds, ratios, valores de stats ou fórmulas exatas, salvo quando o objetivo explícito for travar um contrato de balanceamento pedido pelo usuário.
- Para fórmulas de dano, cura, escudo, ganho de atributo e timers, prefira testar invariantes estáveis: resultado finito, não negativo quando aplicável, proporcionalidade entre entrada e multiplicador, split/distribuição correta, cleanup, estado `idle`/`fighting`, registro de timers e valores derivados da própria configuração atual.
- Quando um teste precisar interagir com stages, delays ou multiplicadores, derive a expectativa das estruturas registradas no sistema sob teste, em vez de duplicar números literais no teste.
- Não rode build automaticamente após toda edição. Use `pnpm build-nolog` apenas quando o usuário pedir, quando a mudança afetar configuração/bundling/tipos amplos, ou quando houver risco concreto que justifique a validação completa.

## 12. Checklist mínimo antes de encerrar

1. Li o contexto correto do projeto e da área alterada.
2. Não criei API, backend, autenticação ou dependência de servidor.
3. Usei `pnpm` nos comandos e não gerei lockfiles de `npm`/`yarn`.
4. Mantive TypeScript strict e evitei `any` desnecessário.
5. Respeitei a hierarquia OO existente e usei `override` quando aplicável.
6. Registrei novas entidades nos registries/sistemas corretos.
7. Mantive regra de jogo em `src/game` e UI/overlay em `src/ui`.
8. Preservei o ciclo `idle`/`fighting` e a progressão por floors.
9. Limpei listeners, timers, tweens, colliders, lights, particles e sprites criados.
10. Evitei trabalho pesado em `update` e callbacks de alta frequência.
11. Mantive persistência local consistente e considerei saves existentes.
12. Atualizei documentação quando a mudança alterou comportamento, fluxo, contrato ou regra de jogo.
13. Documentei fórmulas e efeitos em `aicontext/` de forma generalizada, sem cristalizar valores de balanceamento mutáveis.
14. Mantive testes de gameplay desacoplados de números de balanceamento, salvo quando o usuário pediu explicitamente para travar esses valores.

## 13. Versionamento e commits automáticos

- Antes de efetivar qualquer commit, incremente o campo `version` do `package.json`, seguindo SemVer (`MAJOR.MINOR.PATCH`).
- Classifique o incremento pelo conjunto de mudanças do commit: MAJOR para alterações incompatíveis; MINOR para novas funcionalidades; PATCH para correções, refatorações, documentação e ajustes internos.
- Em commits com mudanças de tipos diferentes, aplique o maior incremento necessário; ao subir MAJOR ou MINOR, zere os campos inferiores.
- Inclua o `package.json` atualizado no mesmo commit da mudança; não crie um commit dedicado apenas ao incremento de versão.
- Não incremente a versão quando o commit não for efetivado e nunca reduza a versão abaixo do valor vigente.
- Trate esta seção apenas como política de versionamento: ela não autoriza commits por si só.

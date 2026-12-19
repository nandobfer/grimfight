# FX Rig 2D

`pnpm atlas:fx` rasteriza as fontes de `assets-src/fx` com Sharp. Versione PNG, JSON e `docs/evidence/gri-107/inventory.json` juntos. `pnpm atlas:fx --check` compara metadados e pixels decodificados sem reescrever os atlas. Para iterar: `pnpm atlas:fx --only fireball --sheet /tmp/opencode/grimfight-fx` (folhas 1× e 4×). Finalize com a geração completa para atualizar o inventário.

## Luz sagrada (GRI-117)

`Game.onHitFx` despacha `holy` para `holyVisuals.hit` (`holy-hit` → `fx-holyhit`, `contact`). A estrela de quatro pontas aparece no primeiro quadro e se desfaz em dez quadros a 40 FPS. Anel, filetes e centelhas radiais usam as partes de `parts/holy.ts`. A âncora fica no ponto de contato. O pulso dourado usa o orçamento de `FxSprite` e pode perder a vaga para a luz do próprio projétil, ainda vivo no instante do contato. O atlas funciona sozinho nesse caso.

`holyVisuals` mantém as texturas `holybolt` e `holy_beam`. O disparo usa oito quadros a 15 FPS com `yoyo` configurado por `Holybolt`; a bênção usa onze a 15 FPS uma única vez. Em `parts/holy.ts`, o emissor com subida zero cintila em posição fixa para não inverter o fluxo no retorno do projétil. Na cura, as partículas sobem pelas laterais e a escala de cada consumidor multiplica a compensação de densidade. A posição do aliado é amostrada somente ao criar o efeito.

`HolyCombatGeometry` reduz o quadro do Holybolt para 40 × 20 px após compensar a resolução do atlas. O Arcade arredonda a meia largura do círculo de 1,4 px para zero; o centro acompanha a âncora do sprite em todas as direções. A ponta gira com a velocidade e não controla o contato. O disparo de Melo só acerta a criatura selecionada no lançamento, mesmo em grupos sobrepostos. Veja [comparação em combate](evidence/gri-117/README.md).

Quando há vaga no orçamento WebGL, `Holybolt` ilumina o piso com uma luz dourada pulsante. Ele usa o listener de `Projectile` no evento `postupdate`, depois que o Arcade aplica o deslocamento do sprite e antes da renderização. A revogação ou o descarte libera luz, tween e listener. No Canvas, no Econômico ou sem vaga, permanece o halo do atlas.

## Criar um efeito

1. Crie `assets-src/fx/<id>/<id>.fx.ts` exportando `FxRigDefinition`. Veja `firehit` para um único impacto, `fireball` para loop direcional e `explosion` para fases sobrepostas. `width` e `height` são pixels do mundo; `resolution` multiplica a densidade do atlas. A âncora normalizada é o ponto colocado em `(x,y)` e a origem local dos desenhos. Oriente projéteis para a direita.
2. Declare `clip.count`, `fps`, `loop` e fases `[nome,início]` crescentes desde zero. A amostra `i` usa `i/count`, sem repetir a ponta do ciclo. Fases nomeiam marcos; as curvas de cada camada controlam sua entrada e saída. Use escala, posição, rotação em graus e opacidade constantes ou `[tempo,valor,interpolação?]` (linear, `smooth` ou `out` no destino). `sy` herda `sx`.
3. Defina cores, gradientes em `defs` e camadas na ordem de pintura. `draw(t,random,palette)` retorna fragmentos SVG locais. Deforme os contornos com `t`; varie cores pelo tempo de vida. Cada camada tem fluxo aleatório reiniciado pela semente e pelo id em cada amostra. Em `emit`, `spread` distribui nascimentos, `life` limita a duração e `cycles` inteiro dá emissão periódica. Nunca use aleatoriedade global. Deixe folga transparente nas quatro bordas.
4. Inclua a definição em `scripts/fx-rig/effects.ts`. O exportador usa supersampling 3×, recorte por alfa, deduplicação por dimensões e bytes, padding transparente e página única por efeito. Os nomes da sequência são preservados mesmo quando dois recortes ocupam o mesmo espaço. `sourceSize` e `spriteSourceSize` reconstituem o quadro antes do recorte. O inventário contabiliza páginas RGBA inteiras, incluindo a tocha ativa.
5. Registre `new JsonAtlasEffectVisualDefinition(id, textureKey, finalidade)` em `EffectVisualRegistry`. O Preloader carrega uma vez, e `Texture.customData` fornece `meta`, `clips.play` e `animations.play`. O primeiro frame é `<id>-0`. Uma chave global por textura e finalidade só pode ser compartilhada com sequência e opções idênticas. Use `FxSprite` ou `Projectile` com `autoPlayVisual: true, flipX: false`. Não importe o motor no jogo.
6. Configure o corpo após a escala visual. `applyCombatBounds` em `CombatGeometry` converte limites do mundo para medidas locais incluindo a origem do sprite. A Explosion usa `ExplosionDamageWindow` em `preUpdate` com tempo de combate; libera overlaps antes de terminar a fumaça, ou oculta o sprite se a arte terminar primeiro. Interrupção e fim da rodada liberam ambos. Para efeitos com dois pontos móveis mantenha o posicionamento no jogo e pré-renderize apenas as partes independentes da trajetória.
7. Rode `pnpm atlas:fx --check`, os testes de `__tests__/fx-rig` e `__tests__/game-fx` e confira em movimento, na arena e sem luzes. Veja [evidências dos pilotos](evidence/gri-107/README.md).

## Flecha física direcional

O atlas fornece a cor do material. Em WebGL, mantenha o `Light2D` herdado de `Projectile` para que a iluminação ambiente, as tochas e os efeitos próximos atinjam cada flecha, inclusive no repouso. `resetPipeline()` remove essa resposta. Receber luz não exige criar uma luz por disparo. Em Canvas, confira a legibilidade da textura sem a contribuição do shader.

`arrow` usa a mesma página nas duas escalas e na parede. O primeiro quadro mantém a silhueta e apaga as camadas de ar pela curva `wake`. A haste aponta para a direita; a rotação segue o vetor físico. `configureArrow` recebe o sprite já ancorado pelo atlas, aplica o multiplicador da variante uma vez e converte diâmetro e posição de mundo para `setCircle`. A origem do Arcade não gira com a arte. Compare sempre com o primeiro passo real de física, incluindo o arredondamento do raio. Veja a [comparação no tabuleiro](evidence/gri-115/README.md).

## Eletricidade: cadeia e contato

`ChainLightningFx` recebe as posições congeladas de `ChainLightning`. O canal aditivo do Rodolfo liga todos os pontos no primeiro desenho. Só a geometria de dois pontos é dinâmica: traço em três camadas, subdivisões por distância e oscilação perpendicular determinística. O mesmo buffer de pontos serve a todas as camadas e quadros. O contador de progresso acompanha a velocidade dos tweens da cena.

O atlas `chainlightning` reproduz pulso e filamentos nas âncoras. `FxLifecycle` vincula os sprites ao Graphics em `perRoundFx`, inclusive na interrupção. O atlas `lightninghit` é o contato independente emitido por `Game.onHitFx`. Ambos usam `assets-src/fx/parts/lightning.ts`. Compare os dois personagens na [referência da GRI-113 v2](evidence/gri-113/v2/README.md).

## Proteção mágica

`magic-shield` reúne membrana, reflexos, arcos de fechamento e centelhas de `parts/shield.ts`. O clipe marca a ativação, inclusive quando o escudo quebra antes da dissipação. A borda é luminosa na própria textura. Mantenha o centro translúcido também na sobreposição de ativações. `MagicShieldFx` multiplica a escala já corrigida pela resolução pelo fator recebido da habilidade; a âncora fica no ponto do evento, mesmo com recortes diferentes. [Comparação na arena e reprodução](evidence/gri-116/README.md).

## Gelo

`parts/ice.ts` fornece cristais facetados, reflexos, gradientes e fragmentos. O estilhaço aponta para a direita e gira com a velocidade. O impacto de frio se dissipa; a prisão mantém o último quadro até a última condição expirar. A tempestade usa um perímetro quadrado, com folga transparente fora da área física. `IceCombatGeometry` distingue o estilhaço comum deslocado, o ampliado centralizado e a área proporcional da tempestade. Confira as [comparações em movimento](evidence/gri-112/README.md).

## Veneno: aplicação e contato

`assets-src/fx/parts/poison.ts` reúne os gradientes e as fábricas de gota, filete, bolha, respingo e vapor. `poison-attack` combina filetes verticais e gotas que se desprendem; `poison-hit` rompe uma bolha menor, sem luz própria. As partículas são amostradas pelo `emit` na exportação. Preserve a diferença de silhueta: o primeiro pulso pode coincidir com a aplicação. Ambos são clipes únicos no ponto do evento, sem área de dano. [Comparação na arena](evidence/gri-114/README.md).

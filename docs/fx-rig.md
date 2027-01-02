# FX Rig 2D

`assets-src/fx/remulo/` define o orbe, o impacto e o vórtice. O orbe também representa a essência em trânsito. A duração da captura pertence ao relógio do combate; o clipe do atlas só determina a aparência.

`assets-src/fx/uriel/uriel.fx.ts` define os sete atlas solares. `UrielEffects` amostra a fase da simulação após a física. O rastro usa o progresso da varredura compartilhada com Helyna. Veja [as capturas da Torre](evidence/gri-270/README.md).

`UrielLighting` compartilha a luz pessoal entre asas, aura e preparação. A luz do corte acompanha o sprite da varredura. A cravada cria uma fonte fixa por selo; o mesmo sprite toca a dissolução e libera a fonte ao terminar. Os atlas preservam os reflexos, as estrelas e as chamas mesmo sem orçamento de luz. A Aventura usa a luz de exploração existente para o herói e delega corte e solo ao `DungeonLighting` com oclusão. O evento `adventure-postphysics` ocorre em `syncIndicators`, depois da física e antes da coleta de luzes.

**Fervor Divino (GRI-268).** `divine-fervor` reúne a entrada do feixe e o ciclo da auréola. `DivineFervorFx.seek` posiciona o efeito pelo relógio do status, inclusive após retomar a partida. A espada e os rastros ficam no Creature Rig e o contato usa `HolyHit`. [Gravações](evidence/gri-268/README.md).

### Últimos Ritos

`assets-src/fx/parts/last-rites.ts` reúne os seis atlas de Cássio. O virote e a marca têm loop; a marca segue a vítima no `postupdate` e o último descarte remove o listener da cena. A cruz se forma no ponto do golpe. A fragmentação parte desse ponto mesmo se o alvo já caiu. A simulação determina a transição entre fases independentemente dos quadros do atlas.

### Covil do Dragão

`parts/dragon.ts` usa a linha do tempo do selo `boss-dragon` para sopro, estocada, varredura e explosão. Os atlas levam as cores para Canvas e WebGL. `BossStrikeEffects` orienta e recorta a arte pela geometria já anunciada. O disparo do dano cabe ao controlador do combate. Para conferir no jogo, use as seeds `108` e `133` do Covil pequeno.

`boss-solar` e `boss-abyss` fornecem os selos e pulsos usados por `BossStrikeEffects`. `StrikeWarning` compõe todas as faixas no mesmo quadro e recorta as regiões conforme a cobertura. A máscara e o clarão usam a geometria do golpe; a duração do atlas só controla a apresentação.

`parts/adventure-boss.ts` compõe os selos do Rei, do Guardião e do Ent. `bossVisuals` declara os atlas. `AdventureBossEffects` amostra a preparação pelo tempo restante no aviso e a ruptura pelo relógio de combate. O recorte e a distribuição das imagens seguem `AdventureStrike`. Cada cliente compõe suas imagens localmente; elas ficam fora da replicação genérica de sprites e são descartadas ao terminar, cancelar ou sair da expedição.

`assets-src/fx/parts/woodland.ts` define `silk-snare` e `wild-roots`. `WoodlandBind` acompanha o alvo com o atlas de contato; `AdventureStrike` define o alcance dos avisos e golpes. A dispersão visual usa a seed do exportador.

Na Aventura, `adventureLootVisuals` agrupa a pilha de moedas e os feixes prateado (componente) e dourado (completo). `DungeonObject` usa o pivô e a resolução do atlas no chão. O ciclo de desenho compartilhado seleciona os quadros em loop e controla a névoa e o destaque; o retângulo de interação permanece na base. Cada coleta destrói as duas camadas. Reflexos, partículas e pulso são gerados no exportador.

## Golpes dos chefes das masmorras na Torre (GRI-227)

Rei Esqueleto, Guardião Glacial e Ent Ancestral reutilizam na Torre os atlas `fx-boss-royal`, `fx-boss-glacial` e `fx-boss-ancient`, escolhidos pela espécie (`BOSS_SPECIES`), nunca pela arena. `BossStrikeEffects` (`src/game/systems/MonsterAttacks/StrikeEffects.ts`) recorta o atlas pela máscara do aviso (`StrikeWarning.drawStrike`) e avança preparação, impacto e dissipação pelo tempo de combate. A arte é só apresentação: o acerto vem da geometria anunciada. Nenhum atlas foi regenerado.

## Artefatos (GRI-152 e GRI-198)

O setor da Hydra dobrou de área mantendo a abertura e o recuo. O desenho usa o raio fracionário do combate; apenas as dimensões do quadro recebem arredondamento para cima. O pivô continua no vértice do setor.

`artifactVisuals` registra `fx-ludens-tempest` (burst, 14 quadros) e `fx-titanic-hydra` (cleave, 10 quadros). Ambos rodam uma vez a 40 fps, com alcance visível no quadro zero. Os materiais em `parts/artifact-impact.ts` são compostos offline. A pré-carga é exclusiva do registro. Para regenerar, use `pnpm atlas:fx` e `pnpm atlas:fx --check`.

O círculo de mana tem origem central. `LudensTempestFx` ajusta o raio da arte ao recebido do item depois da compensação de resolução. O corte de cobre aponta à direita: a composição deriva abertura, recorte e raio de um `TitanicHydraCone` horizontal. `TitanicHydraFx` aplica o vértice e o ângulo já resolvidos no impacto. Nas duas composições a âncora pertence ao quadro inteiro, mesmo quando o atlas remove transparência.

Os sprites ficam imóveis e usam a velocidade global. Conclusão, interrupção, destruição e shutdown liberam recursos. O descarte de rodada e `idle` encerram os efeitos comuns. Quando o bônus da Hydra já encerrou a luta, o cone nasce fora do grupo da rodada e ignora novos `idle`, com limite de segurança pelo relógio da cena. [Comparação em combate e reprodução](evidence/gri-152/README.md).

## Traits (GRI-151)

`necromancyVisuals.skull` reproduz `death-skull` uma vez no ponto da morte. Death Eater e Cleric compartilham `necromancyVisuals.souls` com Skeleton Drainer. `feralThreatVisual` registra o loop `feral-threat`; `FeralThreatFx` acompanha a criatura entre os eventos de entrada e saída da ameaça. A arte de `parts/trait-effects.ts` usa a paleta espectral de `vital-drain` e emissores determinísticos do exportador. [Comparações e medições](evidence/gri-151/README.md).

## Impactos físicos (GRI-150)

`physicalImpactVisuals` fornece `blood-drop` e `bone-shard` como variantes independentes. O emissor escolhe o quadro no sorteio de textura do Phaser e orienta a arte pela velocidade inicial. `parts/physical-impact.ts` compartilha material e gotas entre o impacto e `blood-pool`; as lascas usam faces de fratura e o fragmento de `parts/necromancy.ts`. As cores estão na arte para funcionar também em Canvas.

`BloodPoolFx` acompanha o tween de entrada e mantém o último quadro até a limpeza da rodada. `Skeleton` e suas subclasses só emitem lascas. A proteção por limiar usa `physicalImpactVisuals.smoke` com variantes azul-acinzentadas de `threshold-smoke`. O emissor controla a dissipação, com escala compensada pela resolução do atlas. [Evidências](evidence/gri-200/README.md).

## Slime — divisão (GRI-149)

`slimeVisuals.splitSplash` registra `slime-split-splash`. `parts/slime.ts` compõe lábios de gel e filetes que se rompem na trajetória das gotas. A fábrica `drop` e os gradientes de `parts/poison.ts` recebem a paleta do Slime. As gotas achatam na linha da âncora e recuperam parte do volume. A iluminação e as variações por semente são exportadas na textura.

`SlimeSplitSplashFx` fixa um sprite por metade em `(x, groundY())` depois da divisão, atrás da fileira determinada pela posição de cada unidade. A escala da metade multiplica a compensação da resolução do atlas. O clipe é compartilhado, sem física ou luz própria. `FxLifecycle` e `perRoundFx` cuidam do descarte; o timer de divisão é independente. [Comparação e reprodução](evidence/gri-149/README.md).

## Esqueletos — Deathbolt, drenagem e almas (GRI-147)

`necromancyVisuals` fornece cinco atlas. `deathbolt` aponta para a direita, com pivô no núcleo e reprodução em ida e volta. `VitalDrainChannel` posiciona `vital-drain-source` na vítima e `vital-drain-receiver` no conjurador. O traço é reconstruído em `postupdate` com os pontos de `VitalDrainGeometry`; `vital-drain-pulse` percorre a mesma curva pela tangente, no tempo de combate. Os presets reduzem os fios e pulsos visíveis. `soul-particles` toca uma vez no destinatário, em escala definida pelo consumidor. [Comparação em Canvas e WebGL](evidence/gri-147/README.md).

## Skeleton Pyromancer — Explosive Pumpkin (GRI-148)

`fireVisuals.pumpkin` carrega o atlas radial `explosive-pumpkin`. O clipe divide a entrada, a carga e a antecipação da casca das fases de ruptura, frente de fogo e dispersão. `parts/pumpkin.ts` desenha a casca, as faces cortadas dos fragmentos e as labaredas; o exportador gera todas as partículas offline.

`ExplosivePumpkinFx` mantém a animação compartilhada com avanço automático desativado na instância. `ExplosivePumpkinTiming` avança `LegacyFrameWindow` no `preUpdate`. Ao entrar no antigo quadro 24, o efeito enfileira uma chamada de atraso zero em `FxLifecycle`. Só no despacho ele seleciona `rupture`, dobra a escala, aciona o tremor e chama a resolução do monstro. O restante do clipe acompanha o relógio de combate. A posição e o raio da habilidade independem das dimensões do atlas. [Comparação e reprodução](evidence/gri-148/README.md).

Se a mesma atualização atravessar o quadro 24 e o fim do clipe antigo, a abóbora é descartada sem detonar. Esse limite deixa de valer depois do despacho, preservando a duração da dispersão do novo atlas.

## Rodolfo — Fate Sorcery (GRI-146)

`rodolfoVisuals` registra sete atlas. Os três voos apontam para a direita. As camadas de `parts/water.ts` distinguem a esfera básica das cristas e da hélice da conjuração. `parts/earth-drill.ts` desloca os sulcos por uma volta dentro do recorte da rocha. O Arcade mantém o corpo alinhado aos eixos; `RodolfoCombatGeometry` converte as dimensões de origem e compensa o pivô da água em função do ângulo.

O respingo tem frente de raio 63 no quadro lógico de 144. O pulso elétrico segue cada contato de `ChainLightningFx`; o traço, os ramos e os pontos intermediários dependem das posições no tabuleiro. A primeira geometria vem da captura anterior ao dano. Só a apresentação de Rodolfo acompanha os contatos ativos durante a dissipação.

`RodolfoNukeFx` mantém o centro da conjuração. Uma zona sem física pertence a `perRoundFx` e encerra o contador mesmo em limpeza direta. O sprite amostra ignição e explosão conforme o valor interpolado do contador. O anel principal se expande até o raio lógico 80 no quadro de 192. [Comparações e reprodução](evidence/gri-146/README.md).

## Robilton — Estrela de Nêutrons (GRI-145)

`robiltonVisuals` registra oito atlas. `parts/gravity.ts` produz a lente escura, o horizonte e as partículas convergentes. A flecha aponta para +X e tem a ponta centrada no corpo Arcade. Flecha e estrela acompanham as respectivas zonas em `postupdate`. O anel se sobrepõe ao núcleo durante carga e voo. O rastro amostra posições anteriores em um conjunto limitado de sprites; a idade escolhe o quadro. Cada marca ganha um sprite orbital próprio.

Na detonação, o primeiro quadro do clarão já cobre a área de dano. O vórtice nasce no mesmo passo e contrai com o tempo da atração. O perfil gráfico ajusta a quantidade de rastros e a espiral secundária. Os brilhos vêm das texturas, em composição normal inclusive no Canvas. `RobiltonFx` agrupa o descarte dos sprites com `FxLifecycle` e `perRoundFx`; destruir o visual deixa a resolução do disparo e a atração com o personagem. [Comparações, custos e reprodução](evidence/gri-145/README.md).

## Rokmora — Círculo das Estrelas (GRI-144)

`rokmoraVisuals` reúne nove atlas. As estrelas têm paletas pré-renderizadas em violeta, âmbar e esmeralda para Canvas e WebGL. A carga mantém o anel violeta até a soltura, inclusive durante a troca de fase. As figuras de `parts/celestial.ts` ficam à esquerda do centro da órbita para deixar o rosto e o indicador de nível visíveis. A troca mistura duas figuras pelo progresso da transição e espalha estrelas reutilizáveis conforme o preset. Os segmentos entre astros orbitais são recalculados juntos. O desenho interno de cada figura tem coordenadas locais e partículas semeadas offline.

`rokmora-star-flight` aponta para a direita; a origem fica no núcleo, com folga para a cauda à esquerda. A `Zone` mantém a física, e `postupdate` alinha sprite e luz. Em `rokmora-chalice-wave` a frente fica a 50 unidades do centro no quadro lógico de 120. `RokmoraChaliceWaveFx` converte esse raio pela resolução e amostra os quadros pelo contador de expansão. [Comparações e reprodução](evidence/gri-144/README.md).

## Silvia — Correntes da Matriarca (GRI-142)

`silviaVisuals` reúne cinco atlas. A emissão (`source`) e o gancho (`hook`) acompanham as tangentes nas extremidades. O clipe `link` alterna as vistas frontal e de perfil **por índice do elo**, contando a partir do gancho. O comprimento acumulado da Bézier em `SilviaChainGeometry` determina quantos elos cabem e onde girar cada um. O selo da mão cobre a sobra. A trajetória muda a cada quadro; o metal conserva a escala.

`SilviaChainsFx` compõe o par. No primeiro acerto, um clarão radial (`contact`) marca o engate e os ganchos se fecham. O progresso do tween do alvo reduz a curvatura, recolhe os elos e envia `pulse` em direção às mãos. O preset Alto acrescenta um segundo pulso. O brilho está nos atlas. `Lifetime` libera todas as peças de uma conjuração em conjunto. [Comparações na arena, reprodução e orçamento](evidence/gri-142/README.md).

## Arcane Communion (GRI-143)

`dranhoVisuals` compartilha os materiais de `parts/arcane.ts`. O glifo e o receptor acompanham as extremidades do canal. Os cristais seguem dos aliados para Dranho e as lanças de plasma percorrem os fios ofensivos na direção oposta. Desenhe ambos para a direita: `ArcanePath.sample` orienta as peças pela tangente da mesma curva quadrática usada no traço. O brilho está no atlas. `DranhoArcaneChannelFx` lê o tempo simulado entregue por `CreatureGroup`, acompanha a física em `postupdate` e libera o conjunto com `FxLifecycle` e `perRoundFx`. A duração dos loops é independente do dano. [Comparações e reprodução](evidence/gri-143/README.md).

## Sorita — Loaded Dice (GRI-140)

`parts/sorita-dice.ts` projeta as posições de `soritaDicePips` sobre a tampa isométrica. Cada entrada de `soritaVisuals` corresponde à face `índice + 1`, com um clipe de 26 quadros em 1.060 ms, pivô central e resolução 2×. A estrela, facetas e pulso pertencem ao seis. Corpo, sombra, reflexos e centelhas são locais ao atlas. `SoritaDiceFx` seleciona o quadro pelo mesmo tween que move o contêiner e seu número. O ponto e o impacto continuam sob controle da conjuração. [Comparações, memória e reprodução](evidence/gri-140/README.md).

## Antonio — Enxame Devorador (GRI-141)

`antonioVisuals` registra `antonio-egg` (incubação), `antonio-hatch` (ruptura única) e `antonio-antling` (marcha à direita). As peças de `parts/antonio.ts` usam os gradientes de veneno e gotas semeadas na exportação. A posição dos ovos acompanha o hospedeiro em `postupdate`. A eclosão conserva as coordenadas do consumo e mostra uma formiga saindo da casca, desenhada no próprio atlas com as patas e a quitina da marcha. O enxame parte de Antonio. O perfil gráfico escala o limite de rupturas por ninhada via `particles.quantityScale`, inclusive durante a reprodução. Aumentar a qualidade só afeta as próximas rupturas. Os loops têm fases por índice e seguem a velocidade global das animações. [Reprodução e medições](evidence/gri-141/README.md).

## Edno — Spectral Aegis (GRI-139)

`ednoVisuals.shield` reproduz `edno-spectral-shield` em loop, um sprite por ponto do dado. A face convexa aponta para +X no atlas; `EdnoSpectralShieldFx` aplica a rotação da conjuração, ordena os planos e distribui as fases iniciais pelo clipe compartilhado. O relógio da cena escala as animações. A zona única de `EdnoSpectralShield` usa somente as dimensões de `EdnoAegis`, inclusive nos cantos transparentes.

`parts/spectral.ts` traça o arco frontal com Bézier quadrática. `spectralContact` avalia a mesma parábola na ordenada transversal limitada às pontas, escolhe o arco mais próximo e gira `ednoVisuals.impact` segundo a normal local. O contato sagrado usa a posição de entrada do ricochete. O clarão `edno-spectral-impact` vive em `perRoundFx` até completar, ser interrompido ou a rodada terminar. Veja [capturas, reprodução e orçamento](evidence/gri-139/README.md).

## Mordred — Shadow Step (GRI-136)

`shadowStepVisuals.departure` recolhe a sombra e `shadowStepVisuals.arrival` abre o centro para o golpe. Os dois atlas radiais usam `parts/shadow-smoke.ts` e sementes locais. `ShadowStepSmokeFx` fixa cada sprite na posição de emissão, logo abaixo da fileira da unidade. O par é admitido junto pelo orçamento de fumaça; cada clipe termina por conta própria. Se o golpe encerra a rodada, o evento `render` encerra o par após o quadro do impacto. [Capturas e reprodução](evidence/gri-136/README.md).

## Maricuri — Acid Flask e Alchemical Detonation (GRI-135)

`maricuriVisuals` registra dois frascos (`throw`), duas rupturas (`burst`) e um gás periódico (`flow`). Os clipes são compartilhados; `MaricuriFlaskFx` amostra voo e preparação pelo marco `prime`, depois troca a textura no mesmo sprite. A ruptura tem resolução própria. A posição no mundo vem do lançamento, inclusive durante a preparação. O Phaser restaura o deslocamento dos quadros recortados.

`MaricuriGasCloudFx` amostra o vapor pela idade da área com defasagem determinística por posição. `GAS_RADIUS_RATIO` referencia o alcance nominal na largura original, escalado pelo raio real. A densidade cai nas pontas irregulares do vapor. Como no gás do Saulo, a turbulência é aplicada durante a exportação; o jogo usa um sprite por nuvem, sem marcador de área. Os brilhos estão nos atlas. [Comparação, custos e reprodução](evidence/gri-135/README.md).

## Saulo — Poison Gas (GRI-134)

`poisonVisuals.gas` (`saulo-poison-gas`) fica acima da atmosfera e abaixo das criaturas. `poisonVisuals.gasFront` (`saulo-poison-gas-front`) sobe das pernas à cintura, acima da última fileira alcançada pelo raio inclusivo. Os dois planos usam a paleta `poison`. A orientação do fundo e a largura, altura, intensidade, deriva e reflexão horizontal da frente variam deterministicamente. A frente mantém o eixo vertical. O Phaser recompõe as origens pelos metadados de recorte. A escala usa a resolução de cada atlas.

O Econômico desenha todas as massas posteriores e até duas frentes por região de meio raio de lado e mesma profundidade. Novas frentes aguardam uma vaga sem interromper as duas visíveis. A troca de preset vale na próxima sincronização, inclusive para nuvens existentes. Frentes ocultas pulam `setFrame` e retomam pela idade lógica assim que ganham uma vaga, mesmo quando liberada por outro emissor. A frente promovida começa a atenuar as vizinhas gradualmente à medida que sua idade avança, respeitando a dissipação do quadro atual.

A vizinhança entre emissores da cena é calculada na criação; só frentes visíveis atenuam as vizinhas. Essa influência decresce com os quadros de dissipação do atlas até zerar no último quadro. Se um passo longo pular esse quadro, a frente sobrevivente recupera a opacidade gradualmente conforme sua própria idade avança. A expiração remove imediatamente os dois sprites e os vínculos da nuvem nos dois sentidos.

A idade lógica seleciona os quadros dos dois planos em todos os presets. Fragmentos com densidades diferentes sugerem o limite do campo. Turbulência e desfoque são aplicados na exportação. Ambos os sprites ficam no ponto de emissão com composição normal e descarte por rodada. [Comparações, custos e reprodução](evidence/gri-134/README.md).

## Steel Tempest de Iago (GRI-137)

`iago-whirlwind` (`storm`) combina as lâminas de `ki.ts` com duas faces de uma hélice projetada em `parts/steel-tempest.ts`. A face distante passa atrás do funil, a próxima recebe um fio branco. Base, crista, reflexos e lascas são locais e periódicos. O eixo fica vertical em qualquer direção. A cadência deriva da rotação procedural de referência; não há quadro de impacto.

`IagoWhirlwindFx` posiciona um único sprite sem corpo físico e a luz opcional. O registro aplica a âncora e a resolução ao criar a animação compartilhada. O controlador mantém a amostragem discreta do centro, inclusive na origem e no passo de saída, e o conjunto de vítimas por disparo. A revogação da luz mantém o voo. Ver [capturas e reprodução](evidence/gri-137/README.md).

## Lucio — Poison Bubble e Poison Nova (GRI-132)

`poisonVisuals.bubble` anima a película em loop; o ângulo de disparo seleciona a fase inicial. O mesmo clipe atende a Nova. `poisonVisuals.trail` fornece gotas independentes, amostradas por distância depois do passo Arcade. `poisonVisuals.burst` rompe a película em uma única reprodução, sem collider. A textura física continua invisível e separada da arte. `poisonVisuals.hit` continua responsável pelo contato de veneno. [Comparações e reprodução](evidence/gri-132/README.md).

`pnpm atlas:fx` rasteriza as fontes de `assets-src/fx` com Sharp. Versione PNG, JSON e `docs/evidence/gri-107/inventory.json` juntos. `pnpm atlas:fx --check` compara metadados e pixels decodificados sem reescrever os atlas. Para iterar: `pnpm atlas:fx --only fireball --sheet /tmp/opencode/grimfight-fx` (folhas 1× e 4×). Finalize com a geração completa para atualizar o inventário.

## Fire Ray da Yue (GRI-129)

`fire-ray-source`, `fire-ray-segment` e `fire-ray-tip` fazem parte de `fireVisuals`. `FireRayGeometry` calcula os dois pontos móveis e a extensão de cada trecho. O núcleo do trecho ocupa 64 unidades lógicas centrais, com margens transparentes e sobreposição só nas emendas internas. Ao mudar a arte, mantenha `RAY_CORE` e o teste de continuidade alinhados.

`FireRayFx` amostra os três atlas pelo contador de `Yue.drawFireRay`: o valor interpolado guia a distância e o progresso temporal escolhe os quadros. Só a conclusão válida usa o último quadro da ponta. Nesse instante, a composição sai de `perRoundFx` e fica sob responsabilidade de `postrender` e do encerramento da cena, inclusive quando o golpe encerra a rodada. [Comparações e reprodução](evidence/gri-129/README.md).

## Serpent Volley (GRI-133)

`nalaVisuals` registra três loops orientados à direita e um respingo de contato. A cabeça fica no centro da `Zone` após a física. `NalaSerpentGeometry` amostra o percurso por distância, desloca os segmentos na normal local e orienta cada um pela tangente. O índice na salva defasa a onda. Para ajustar a silhueta, confira a sobreposição do pescoço e da cauda em curvas e a leitura da mandíbula em 1×. Preserve a âncora central e a geometria Arcade.

`NalaSerpentSplashFx` usa os filetes e gotas de `parts/poison.ts`. Ele permanece no ponto da colisão, com o corpo desativado. O contato compartilhado `PoisonHit` continua no alvo pelo fluxo de dano. [Comparação e reprodução](evidence/gri-133/README.md).

## Fire Empowerment (GRI-128)

`melisandre-fire-aura` combina os materiais de `parts/fire.ts` com arcos abertos, chamas laterais e brasas de `parts/fire-aura.ts`. Todos os movimentos locais são periódicos e pré-renderizados. O centro aberto deixa o aliado visível durante impactos. O brilho está no PNG, sem uso de luz dinâmica.

O registro `fireVisuals.empowerment` usa a pré-carga comum. `MelisandreFireAura` compartilha a definição global, mas escolhe o quadro pelo tempo de `FireEmpowerment`, sem `play` autônomo. A escala inicial já compensa a resolução. A transformação do aliado é sincronizada no `postupdate`; o descarte pelo status, pela rodada ou pela cena libera o acompanhamento uma única vez. [Comparações no tabuleiro](evidence/gri-128/README.md).

## Flame Slash de Fandral (GRI-130)

`fireVisuals.flameSlash` usa uma página horizontal com âncora central. Os dois conjuntos de garras, a luz de contato e as brasas são compostos offline com os materiais de `parts/fire.ts`. O contra-arco cruza a mesma faixa transversal. `FlameSlashFx` gira essa faixa nas quatro direções e dimensiona os dois eixos pelo quadro lógico, antes do recorte transparente. O deslocamento acompanha `getFandralFlameSlashVisualSweepDistance`; a margem adicional de acerto fica exclusivamente no combate.

O contador de `drawFlameSlash` alimenta `sample` com o valor interpolado. O primeiro avanço até ou além do limiar exibe o início da fase `contact`, mesmo se pular quadros. O sprite usa `setFrame`, sem rodar outro relógio. A preparação começa após o salto e a dissipação termina junto com a conjuração. [Comparação na arena e reprodução](evidence/gri-130/README.md).

## Lava de Ragnaros (GRI-131)

`ragnarosVisuals` registra `ragnaros-lava` (loop da criatura) e `ragnaros-lava-cone` (retaliação). `parts/lava.ts` reúne a crosta, as gotas e o gradiente de magma sobre a paleta de `parts/fire.ts`. A exportação recorta os jatos e as partículas pelo setor circular definido em `RagnarosLavaRetaliation.ts`. O pivô fica no vértice e a abertura aparece no primeiro quadro. A escala do registro converte a resolução para pixels do mundo. O runtime gira o jato na direção resolvida e acompanha apenas a lava corporal em `postupdate`. Os dois sprites dispensam física e luz própria. [Combate e reprodução](evidence/gri-131/README.md).

## Ki Clone (GRI-126)

`parts/ki.ts` fornece folhas, fitas, arcos e núcleos de energia. `chichiVisuals` reúne `ki-clone-arrival`, `ki-clone-departure`, `wind-razor`, `wind-breeze` e `renewing-mist-{source,pulse,receiver}`. Os realces estão na arte. Só o orbe pede luz dinâmica; a atualização acompanha o sprite depois da física. O canal mantém as curvas e a posição dos pulsos em runtime.

O exportador contabiliza todas as páginas pré-carregadas em `runtimeRgba`, sem limitar a soma global de FX ao orçamento específico dos atlas de fogo. A tocha histórica fica fora da pré-carga e da soma. `--check` continua conferindo o inventário completo, as dimensões, os pixels e os metadados. [Comparação na arena](evidence/gri-126/README.md).

## Magia natural (GRI-125)

`parts/nature.ts` reúne gradientes, folhas, pólen determinístico e peças dos golpes. `druid-mist`, `nature-heal` e `rake-bite` usam a animação única do `FxSprite`. O registro compensa a resolução na criação. `bear-cleave` usa a largura lógica para o eixo transversal do golpe e a altura para a profundidade. O contador em Helyna fornece a posição na varredura e o índice proporcional na sequência de quadros; o sprite não executa `play`. [Comparações no tabuleiro](evidence/gri-125/README.md).

## Lalatina (GRI-124)

`paladinVisuals` registra `holy-shield` (`holy_shield`, voo) e três anúncios independentes: `holy-shield-aura` (`fx-holy-shield-aura`), `holy-swords` (`holy_swords`) e `holy-cross` (`holy_cross`). As peças em `parts/paladin.ts` compartilham gradientes e centelhas com `parts/holy.ts`. As sementes pertencem ao compositor offline.

O voo completa uma volta em 16 quadros a 30 FPS, sem yoyo, com a duração dos oito intervalos do pingue-pongue original. A âncora assimétrica mantém a placa no ponto de lançamento e reserva espaço atrás para o rastro. `Projectile.fireAtAngle` aponta cada trecho; `HolyShield.preUpdate` acompanha desvios. A luz opcional segue o deslocamento no `postupdate`. O retângulo de 5,44 px por lado usa o centro geométrico; a meia largura inteira do Arcade é 2 px. Não use `body.center` para recalcular esse offset.

Os anúncios preservam 16, 16 e 10 quadros a 15 FPS, respectivamente, sem repetição. A escala do consumidor multiplica a compensação do atlas. Veja [capturas e medições](evidence/gri-124/README.md).

## Luz sagrada (GRI-117)

`Game.onHitFx` despacha `holy` para `holyVisuals.hit` (`holy-hit` → `fx-holyhit`, `contact`). A estrela de quatro pontas aparece no primeiro quadro e se desfaz em dez quadros a 40 FPS. Anel, filetes e centelhas radiais usam as partes de `parts/holy.ts`. A âncora fica no ponto de contato. O pulso dourado usa o orçamento de `FxSprite` e pode perder a vaga para a luz do próprio projétil, ainda vivo no instante do contato. O atlas funciona sozinho nesse caso.

`holyVisuals` mantém as texturas `holybolt` e `holy_beam`. O disparo usa oito quadros a 15 FPS com `yoyo` configurado por `Holybolt`; a bênção usa onze a 15 FPS uma única vez. Em `parts/holy.ts`, o emissor com subida zero cintila em posição fixa para não inverter o fluxo no retorno do projétil. Na cura, as partículas sobem pelas laterais e a escala de cada consumidor multiplica a compensação de densidade. A posição do aliado é amostrada somente ao criar o efeito.

`HolyCombatGeometry` reduz o quadro do Holybolt para 40 × 20 px após compensar a resolução do atlas. O Arcade arredonda a meia largura do círculo de 1,4 px para zero; o centro acompanha a âncora do sprite em todas as direções. A ponta gira com a velocidade e não controla o contato. O disparo de Melo só acerta a criatura selecionada no lançamento, mesmo em grupos sobrepostos. Veja [comparação em combate](evidence/gri-117/README.md).

Quando há vaga no orçamento WebGL, `Holybolt` ilumina o piso com uma luz dourada pulsante. Ele usa o listener de `Projectile` no evento `postupdate`, depois que o Arcade aplica o deslocamento do sprite e antes da renderização. A revogação ou o descarte libera luz, tween e listener. No Canvas, no Econômico ou sem vaga, permanece o halo do atlas.

## Besta da Vania (GRI-122)

`vaniaVisuals` registra `crossbow-flash`, `silver-bolt-flash` e `silver-bolt` com prefixo `fx-`. `CrossbowMuzzleFlash` reproduz sete quadros a 50 FPS na ponta da besta, sem colisão, tween ou luz. Os clarões usam o mesmo pivô, com estalo dourado no disparo comum e estrela prateada com arcos no especial. `FxLifecycle` trata conclusão, interrupção e troca de estado; `perRoundFx` cobre a limpeza do andar.

O projétil reutiliza a haste de `parts/arrow.ts` com paleta metálica e peças próprias de `parts/silver-bolt.ts`. A cauda se retrai até as aletas no fim do ciclo. O primeiro quadro também serve para a parede. O recorte muda o offset em pixels da textura; `configureArrow` conserva o corpo em coordenadas do mundo. [Comparação em combate e medições](evidence/gri-122/README.md).

## Lâmina psíquica de Freud (GRI-123)

`soulKnifeVisual` registra `soul-knife` como `fx-soul-knife` para voo. A adaga aponta para a direita e ocupa um quadro lógico de 56 × 20 a 2×, com âncora (0,75; 0,5). O ciclo de 16 quadros a 30 FPS combina facetas, fio, núcleo pulsante e rastro semeado em `parts/psychic.ts`. O quadro zero também é a pose cravada, sem rastro. A rotação segue a velocidade e o círculo de contato permanece no eixo do mundo, independente da arte e de `fx-arrow`. [Comparações e reprodução](evidence/gri-123/README.md).

## Onda de Clover (GRI-138)

`assets-src/fx/dark-cleave/dark-cleave.fx.ts` compõe `parts/dark-cleave.ts` com a paleta e as lascas de `parts/necromancy.ts`. O gume convexo aponta para a direita em todos os quadros. O movimento percorre o gume e a face interna; as lascas e a esteira local dissipam para trás. A âncora assimétrica acompanha o quadro lógico inteiro, inclusive ao trocar de recorte.

`necromancyVisuals.cleave` carrega `clover-dark-cleave` e compartilha a animação de voo. A duração do loop independe do alcance. `DarkCleave` continua orientando e movendo o sprite, varrendo os segmentos e encerrando o voo na primeira parede. O círculo Arcade para interceptação externa conserva o deslocamento medido no procedural. Ver [medição e comparações](evidence/gri-138/README.md).

## Necromancia (GRI-118)

`necromancyVisuals` registra `dark-slash` (`dark_slash`, contato) e `magic-circle` (`magic_circle2`, invocação). Os dois usam peças de `assets-src/fx/parts/necromancy.ts`, variações semeadas offline, quadro lógico de 192 × 192 e reprodução única a 15 FPS. [Capturas e medições](evidence/gri-118/README.md).

- O corte começa no contato, atravessa o alvo e se divide em lascas ao longo de sete quadros. A origem é (0,5; 0,75) e a escala aparente é 0,4. Só a posição acompanha o alvo, via `FxSprite`.
- O selo mantém origem central, escala aparente 0,5 e ponto fixo por 17 quadros. Gire os traços dentro da projeção elíptica e concentre o brilho nos anéis: o sprite mantém a profundidade de FX, acima da fileira. A iluminação opcional complementa o contraste do atlas.

## Jacrost (GRI-121)

`parts/snow.ts` combina pó emitido em ciclos inteiros com curvas de vento e os cristais de `parts/ice.ts`. No atlas `snowball`, o núcleo gira sob o reflexo e a esteira aponta para trás. O sprite auxiliar segue a velocidade em `postupdate`; a textura `snowball-projectile-hitbox` continua independente, inclusive o deslocamento original do círculo Arcade.

`protective-frost` é uma rajada em loop. `ProtectiveFrostFx` distribui as fases pela arena; a primeira faixa pertence a `perRoundFx` e o descarte de qualquer faixa encerra o conjunto. Jacrost mantém o tween, o impacto global e a interrupção. O fim do clipe não aplica estados. Contato, proteção e prisão continuam em `ColdHit`, `MagicShieldFx` e `Frozen`. [Comparação e reprodução](evidence/gri-121/README.md).

## Criar um efeito

1. Crie `assets-src/fx/<id>/<id>.fx.ts` exportando `FxRigDefinition`. Veja `firehit` para um único impacto, `fireball` para loop direcional e `explosion` para fases sobrepostas. `width` e `height` são pixels do mundo; `resolution` multiplica a densidade do atlas. A âncora normalizada é o ponto colocado em `(x,y)` e a origem local dos desenhos. Oriente projéteis para a direita.
2. Declare `clip.count`, `fps`, `loop` e fases `[nome,início]` crescentes desde zero. A amostra `i` usa `i/count`, sem repetir a ponta do ciclo. Fases nomeiam marcos; as curvas de cada camada controlam sua entrada e saída. Use escala, posição, rotação em graus e opacidade constantes ou `[tempo,valor,interpolação?]` (linear, `smooth` ou `out` no destino). `sy` herda `sx`.
3. Defina cores, gradientes em `defs` e camadas na ordem de pintura. `draw(t,random,palette)` retorna fragmentos SVG locais. Deforme os contornos com `t`; varie cores pelo tempo de vida. Cada camada tem fluxo aleatório reiniciado pela semente e pelo id em cada amostra. Em `emit`, `spread` distribui nascimentos, `life` limita a duração e `cycles` inteiro dá emissão periódica. Nunca use aleatoriedade global. Deixe folga transparente nas quatro bordas.
4. Inclua a definição em `scripts/fx-rig/effects.ts`. O exportador usa supersampling 3×, recorte por alfa, deduplicação por dimensões e bytes, padding transparente e página única por efeito. Os nomes da sequência são preservados mesmo quando dois recortes ocupam o mesmo espaço. `sourceSize` e `spriteSourceSize` reconstituem o quadro antes do recorte. O campo `runtimeRgba` do inventário soma as páginas RGBA inteiras do catálogo pré-carregado.
5. Registre `new JsonAtlasEffectVisualDefinition(id, textureKey, finalidade)` em `EffectVisualRegistry`. O Preloader carrega uma vez, e `Texture.customData` fornece `meta`, `clips.play` e `animations.play`. O primeiro frame é `<id>-0`. Uma chave global por textura e finalidade só pode ser compartilhada com sequência e opções idênticas. Use `FxSprite` ou `Projectile` com `autoPlayVisual: true, flipX: false`. Não importe o motor no jogo.
6. Configure o corpo após a escala visual. `applyCombatBounds` em `CombatGeometry` converte limites do mundo para medidas locais incluindo a origem do sprite. A Explosion usa `ExplosionDamageWindow` em `preUpdate` com tempo de combate; libera overlaps antes de terminar a fumaça, ou oculta o sprite se a arte terminar primeiro. Interrupção e fim da rodada liberam ambos. Para efeitos com dois pontos móveis mantenha o posicionamento no jogo e pré-renderize apenas as partes independentes da trajetória.
7. Rode `pnpm atlas:fx --check`, os testes de `__tests__/fx-rig` e `__tests__/game-fx` e confira em movimento, na arena e sem luzes. Veja [evidências dos pilotos](evidence/gri-107/README.md).

## Flaming Orbs (GRI-127)

O Banguela exibe a Fireball a 65% nos dois disparos, mantendo a preparação em escala integral. O básico usa `basicAttackHitFx` para exibir `FireHit` com dano normal; Flaming Orbs já produz `FireHit` pelo tipo de dano. A cena cria o impacto uma vez por acerto, após a mitigação.

`fireVisuals.flamingOrb` registra `flaming-orb` como `fx-flaming-orb` para `preparation`. O ciclo radial de 24 quadros a 30 FPS combina duas camadas de chamas tangenciais, núcleo e brasas semeadas. `FlamingOrbFx.form()` expande o sprite uma vez, preservando a escala do atlas. A luz opcional pertence à Fireball. O timer de cada preparação transfere o voo ao projétil na âncora central, independentemente do quadro. [Comparação e reprodução](evidence/gri-127/README.md).

## Flecha física direcional

O atlas fornece a cor do material. Em WebGL, mantenha o `Light2D` herdado de `Projectile` para que a iluminação ambiente e os efeitos próximos atinjam cada flecha, inclusive no repouso. `resetPipeline()` remove essa resposta. Receber luz não exige criar uma luz por disparo. Em Canvas, confira a legibilidade da textura sem a contribuição do shader.

`arrow` usa a mesma página nas duas escalas e na parede. O primeiro quadro mantém a silhueta e apaga as camadas de ar pela curva `wake`. A haste aponta para a direita; a rotação segue o vetor físico. `configureArrow` recebe o sprite já ancorado pelo atlas, aplica o multiplicador da variante uma vez e converte diâmetro e posição de mundo para `setCircle`. A origem do Arcade não gira com a arte. Compare sempre com o primeiro passo real de física, incluindo o arredondamento do raio. Veja a [comparação no tabuleiro](evidence/gri-115/README.md).

## Eletricidade: cadeia e contato

`ChainLightningFx` recebe as posições congeladas de `ChainLightning`. O canal aditivo do Rodolfo liga todos os pontos no primeiro desenho. Só a geometria de dois pontos é dinâmica: traço em três camadas, subdivisões por distância e oscilação perpendicular determinística. O mesmo buffer de pontos serve a todas as camadas e quadros. O contador de progresso acompanha a velocidade dos tweens da cena.

O atlas `chainlightning` reproduz pulso e filamentos nas âncoras. `FxLifecycle` vincula os sprites ao Graphics em `perRoundFx`, inclusive na interrupção. O atlas `lightninghit` é o contato independente emitido por `Game.onHitFx`. Ambos usam `assets-src/fx/parts/lightning.ts`. Compare os dois personagens na [referência da GRI-113 v2](evidence/gri-113/v2/README.md).

## Proteção mágica

`magic-shield` reúne membrana, reflexos, arcos de fechamento e centelhas de `parts/shield.ts`. O clipe marca a ativação, inclusive quando o escudo quebra antes da dissipação. A borda é luminosa na própria textura. Mantenha o centro translúcido também na sobreposição de ativações. `MagicShieldFx` multiplica a escala já corrigida pela resolução pelo fator recebido da habilidade; a âncora fica no ponto do evento, mesmo com recortes diferentes. [Comparação na arena e reprodução](evidence/gri-116/README.md).

## Gelo

`parts/ice.ts` fornece cristais facetados, reflexos, gradientes e fragmentos. O estilhaço aponta para a direita e gira com a velocidade. O impacto de frio se dissipa; a prisão mantém o último quadro até a última condição expirar. A tempestade usa um perímetro quadrado, com folga transparente fora da área física. `IceCombatGeometry` distingue o estilhaço comum deslocado, o ampliado centralizado e a área proporcional da tempestade. Confira as [comparações em movimento](evidence/gri-112/README.md).

### Reno — Frozen Fingers (GRI-197)

`iceVisuals` reúne `reno-frost-charge`, `reno-frost-release`, `reno-frost-lance` e `reno-frost-impact`. `parts/reno-frost.ts` combina a paleta e os cristais de `parts/ice.ts` com a convergência da carga, as duas fitas do rastro e a ruptura. A carga acompanha o corpo em `postupdate`; a soltura recebe a posição absoluta de `Reno.shotOrigin()` e o ângulo do disparo. A lança aponta para a direita, com ponta a 15 px lógicos da âncora antes da ampliação. Mantenha essa distância alinhada a `IceShard.enlarge` ao editar a silhueta.

Cada contato aceito gera um clarão independente. Se o golpe encerrar a rodada, o evento `render` libera a ruptura após a apresentação do quadro letal. [Comparação e reprodução](evidence/gri-197/README.md).

### Arthas

`froststrike` e `froststrike-wide` compartilham o corte de `parts/froststrike.ts`. A segunda composição acrescenta um contra-arco e fraturas mais densas. A lâmina gira e o sprite auxiliar `froststrike-rim` permanece alinhado aos eixos até o descarte do corte amplo. Ele sinaliza os quatro lados sem corpo físico ou luz adicional. `applyCombatBounds` fixa o quadrado de mundo no ponto da conjuração, depois da correção de resolução. O relógio dos overlaps reproduz os passos do clipe antigo, inclusive nas entradas tardias. Cada instância mantém seu próprio conjunto de atingidos, compartilhado pelos dois grupos.

`icespike` aponta para a direita na fonte e gira para cima em `IceSpike`. Dimensione pelos dois eixos do alvo antes da rotação. O dano continua na conjuração, inclusive em sorteios repetidos. [Reprodução e comparação no tabuleiro](evidence/gri-119/README.md).

### Onda radial de Ymir

`freezing-nova` mantém a frente luminosa em `NOVA_FRONT_RATIO` da largura original. `FreezingNovaFx` usa a largura lógica multiplicada pela resolução, antes do recorte. O valor interpolado do contador de combate determina o raio; o progresso temporal seleciona o quadro de formação e fragmentação. `createAnimation` valida e registra o clipe, mas o sprite é amostrado diretamente, sem reprodução autônoma. O atlas inclui geada e estilhaços; o contato reutiliza `ColdHit`. Veja a [comparação no tabuleiro](evidence/gri-120/README.md).

## Veneno: aplicação e contato

`assets-src/fx/parts/poison.ts` reúne os gradientes e as fábricas de gota, filete, bolha, respingo e vapor. `poison-attack` combina filetes verticais e gotas que se desprendem; `poison-hit` rompe uma bolha menor, sem luz própria. As partículas são amostradas pelo `emit` na exportação. Preserve a diferença de silhueta: o primeiro pulso pode coincidir com a aplicação. Ambos são clipes únicos no ponto do evento, sem área de dano. [Comparação na arena](evidence/gri-114/README.md).


## Trono Infernal e Necrópole · GRI-187

As famílias `boss-infernal` e `boss-funerary` usam `assets-src/fx/parts/adventure-boss.ts`. Os quadros dão cor e movimento aos avisos. A geometria do golpe, o deslocamento e a resolução de acertos continuam nos sistemas de combate.

## Luna

As oito chaves usam a seed de camada do compositor para variar reflexos, órbitas e símbolos. O tempo do clipe move esses detalhes; efeitos transitórios atingem um pico e dissipam. A variação fica no atlas, com núcleo, âncora e colisão independentes dos brilhos.

A família luna em assets-src/fx/parts/luna.ts produz os disparos, o impacto, o Eclipse, a Bênção e a proteção. LunarCombatGeometry centraliza o contato.

`luna-eclipse` mostra todo o gume frontal no primeiro quadro, pois o acerto ocorre ao conjurar. Os dois reflexos partem do centro do arco e se afastam em direção às pontas. A seed visual mantém os fragmentos coerentes entre quadros. Preserve a âncora central, a orientação à direita e o raio de referência usado na escala em `Luna.ts`. Para conferir a abertura junto aos rastros das armas, veja `docs/evidence/gri-265/eclipse.gif`.

## Silvano (GRI-264)

`assets-src/fx/silvano/silvano.fx.ts` define `nature-bolt`, `pack-call`, `pack-fury`, `wild-grief` e `raven-dive`. Patada e Rake reutilizam os efeitos da Helyna. Os loops de fúria são independentes.

## Neryssa — Maré da Vida (GRI-262)

`assets-src/fx/parts/neryssa.ts` registra a esfera, as duas cores de voo, as lascas de gelo, a bolha e o pulso na pérola. O rastro usa amostras da posição da corrente. Os clipes não decidem acerto, dano ou duração da viagem.

## Colheita Macabra

`assets-src/fx/parts/bolor.ts` define os clipes de cogumelo, ruptura, filamento e pulso. Só o cogumelo fica em loop. O filamento é orientado para a direita e ajustado entre os pontos visíveis no instante da colheita. A contagem e a cura pertencem ao personagem. Os sprites entram em `perRoundFx` para a captura cooperativa.

### Abel

`assets-src/fx/parts/abel.ts` gera fragmentos de cura, barreira, sacrifício, retorno, impacto e brilhos persistentes. `AbelFx` usa posições, ângulos e comprimentos exportados por quadro do Creature Rig. A vida perdida acende o tronco, a venda visível e as correntes dos braços, peito e mangual. Apenas a consagração acende a esfera. A explosão tem margem para o contorno e usa o raio de Absolvição, sem colisão própria.

## Legião dos Caídos (GRI-266)

`assets-src/fx/legion-guard/legion.fx.ts` declara os quatro atlas da Legião. `legion-spear` aponta para a direita e sua escala acompanha o segmento livre. `legion-dust` usa o fluxo determinístico do exportador para materialização e dissolução. A animação das estrelas segue o tempo de atordoamento.

### Kirido — GRI-272

A família em `assets-src/fx/kirido/` contém `awakening`, `eclipse-slash`, `aurora-slash`, `dodge`, `parry` e `dual-parry` com prefixo `kirido-`. `KiridoFx` orienta os efeitos pelo contato, desenha a reação em uma camada independente e usa deslocamento fixo nos textos defensivos para preservar a sequência aleatória de combate.

### Filomena (GRI-275)

As camadas de seda ficam em `assets-src/fx/filomena/filomena.fx.ts`. O dardo e o cuspe apontam à direita. Os fios dependem das posições da cena e são desenhados após a física em `FilomenaWebFx`; marcas e raízes acompanham os corpos pelo atualizador compartilhado de `FilomenaFx`.

## Serginho

Os efeitos em `assets-src/fx/serginho/` são reproduzidos por `SerginhoFx`. A sucção acompanha o destino visual por tween; `ShadowAssimilation` controla a duração do efeito de jogo independentemente da animação.

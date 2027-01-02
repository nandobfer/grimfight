# Confronto individual na Aventura

Remulo liga o repertório à atividade individual de `AdventureCombatState`. `disengaged` limpa a fila, os bônus e Belzebu. As ações opcionais `memory` e `replays` guardam parcelas, ordem, fase e ações específicas por doador. `AdventureFloorSnapshot` recompõe primeiro os atributos e depois retoma os efeitos com as referências das entidades disponíveis. Saves sem esses campos continuam válidos.

`CombatThreatRegistry.joinAllyFight` consulta o grupo hostil do aliado antes da limpeza da morte. Um participante local desse grupo pode estabelecer o primeiro contato de Remulo, respeitando um vínculo vigente com outro confronto. O companheiro Remulo sem líder ativo usa a própria posição para determinar o alcance local. A apresentação das essências não renova o combate.

Uriel pode conjurar além do alcance do ataque básico. O controlador consulta `canStartAbility` e mantém as restrições da partida. A aura consulta a posição atual; impacto e solo testam a linha livre a partir do centro capturado. `AdventurePendingCombat` guarda o progresso da aura, a preparação, as ocorrências de solo e os cortes pendentes. A presença de um solo significa que o impacto já ocorreu. Saves anteriores podem omitir `solar`.

No Covil, `AdventureSpeciesAbility` usa a direção inicial da estocada e do sopro e o centro inicial da carga. A retomada restaura o aviso e a fase do clipe pelo tempo restante. O controlador cancela a preparação na morte ou congelamento. `ExpeditionRuntime` descarta as imagens das áreas encerradas e libera as máscaras ao sair da cena.

`StrikePreparation` acompanha o aviso na Torre e na Aventura. A Égide registra o escudo efetivamente concedido, desconta a absorção e retira o restante no cancelamento ou impacto. O Colapso atrai em passos limitados pelo corpo e pelo caminho livre, preserva a velocidade voluntária e cessa antes do impacto. O controlador de combate fornece o delta de simulação.

`AdventureBoss.decide` persegue a vítima e usa `startAttack` entre preparações. `beginAttack` captura o alvo; o quadro de contato revalida alcance, cobertura e elegibilidade. `AdventurePendingCombat` preserva a animação e só restaura o acerto quando há vítima pendente. O chefe recebe mana, veta conjurações herdadas e consome a barra cheia ao resolver o especial. `CreatureCombat` registra dano efetivo por fonte no `RecountLedger` do chefe, separado do grupo.

[Heróis A09](game-adventure-heroes-a09.md): os disparos com Zone usam `sweepZone` no passo da física. O alcance de Sniper e a vizinhança de Freud usam as lajes da masmorra.

Para os [kits A10](game-adventure-heroes-a10.md), a elegibilidade local inclui cobertura antes de consumir recurso. O humano controla o percurso de Saulo. Como companheiro, `AdventureCompanion` mantém alvo e destino da travessia até Saulo alcançar ou ultrapassar o ponto além da vítima (`crossingOngoing`, mesma regra de chegada da Torre). A faixa da travessia e o contato usam o corpo da vítima (limitado a uma fração do raio da névoa, para que as nuvens soltas no caminho a cubram): se ela sai dessa faixa antes de Saulo passar, ele mantém o alvo e refaz a travessia pela posição nova, e ela só conta como atravessada quando o percurso de Saulo passa pelo corpo dela. Esse contato e a folga além da vítima são gravados com a travessia no combate pendente (opcionais, para aceitar saves antigos), de modo que retomar entre o contato e a chegada mantém a mesma próxima escolha; depois ele corre para o inimigo mais distante que não acabou de atravessar, ou volta pela mesma vítima quando ela é a única. O companheiro não foge do perseguidor: o campo `fleeing` da travessia salva existe só por compatibilidade, e travessias antigas de fuga são recalculadas. O ponto final prefere passar direto pela vítima, encurta o passo e, se nem o menor passo cabe (parede logo atrás), busca o maior avanço livre além dela, por menor que seja a folga, antes de contorná-la; como as paredes não detêm Saulo e o Arcade integra a velocidade em passos fixos (que podem gastar tempo acumulado de quadros anteriores), perto do ponto final ele desacelera para que o quadro mais o saldo de tempo pendente no Arcade (preservado mesmo quando a frequência da física muda) não o ultrapasse, sempre andando, sem teleporte e com a lentidão da teia valendo também no último passo; a tolerância de chegada nunca passa da metade dessa folga, para que Saulo chegue só depois de passar pela vítima, e nunca recua para o lado de onde Saulo veio; sem ponto livre, ele segue a aproximação comum e precisa ficar dentro da guia do líder, com linha livre de paredes e sem cruzar o aviso de chefe; dentro do aviso, a esquiva tem prioridade. Dranho interrompe o canal ao se deslocar ou perder o alvo.

O [ataque automático](game-adventure.md#ataque-automático) usa o mesmo `startAttack`/`beginAttack`: a vítima automática é capturada no início e o contato a revalida pela mesma regra que a escolheu, sem transferir o golpe a outro alvo. A virada para a vítima usa `faceCurrentDirection`, sem reiniciar a animação nem mudar o quadro de impacto. `canCast` aceita o alvo automático apenas dentro do alcance básico; cadência, dano e custos não mudam.

A [evolução por abate](game-adventure-experience.md) preserva a janela individual, o progresso de cada cópia equipada e a fração de vida. A morte de um aliado mantém a participação na XP sem reanimação automática ao evoluir.

`AdventureEquipment.rebuild` associa um `AdventureCombatState` a cada humano e companheiro na autoridade. `AdventureScene` avança esses estados em `preupdate` após o relógio da cena. `AdventureCombat.beginAttack` registra a execução validada. `CreatureCombat.takeDamage` registra o dano hostil positivo resolvido, incluindo absorção, antes da morte e independentemente da emissão de passivas. A equipe da origem efetiva determina a hostilidade. Invocações não transferem atividade ao mestre.

O prazo é exclusivo. A expiração precede a próxima ação e recompõe somente o portador afetado. A pausa da simulação congela o relógio. Unidades caídas deixam de ganhar tempo, mas podem expirar. Caminhar, mirar, mudar de sala e consultar painéis não alteram o prazo. Uma nova cena começa sem progresso.

`AdventureCombatProgress` pertence à aplicação contínua de uma cópia equipada. [Itens acumulativos](game-adventure-items.md) usam os gatilhos originais e o pulso `adventure-combat-time`. Titan sinaliza ganhos de armadura para as conversões de Quicksilver e Striker’s Flail. A recomposição ordena as fontes e reaplica as conversões uma vez. Arcanist guarda o progresso no personagem enquanto elegível. A comparação recebe o AP da trait e as cargas por cópia. Os escopos de listeners são renováveis independentemente dos contadores.

O conjunto de consumos acompanha a cópia durante o andar, incluindo temporários identificados pela luva e posição. No andar materializado, `AdventureFloorSnapshot` guarda os consumos junto do resultado aplicado, dos acúmulos, da janela de combate e dos recursos. `AdventurePendingCombat` reconstrói os vínculos por identidade, a fase da animação, disparos, queimaduras, congelamentos e preparações. O ataque guarda o alvo do impacto somente até o disparo; após esse ponto continua a animação sem repetir o ataque. A descida inicia novas cargas.

O [debug](ui-debug-menu.md) usa `debug`, `spawn` e `close` no protocolo econômico. A sessão valida a tentativa; a economia valida andar, participante, sequência, estado do painel, catálogo e espaço. IDs descendentes separam as cópias gratuitas da sequência usada por loot e luvas. O bloqueio individual invalida ataques pendentes, limpa a entrada e deixa a simulação e os projéteis em andamento.

## Nevasca do Criomante

O Skeleton Cryomancer inimigo conjura a Nevasca por mana, pela mesma implementação da Torre ([monstros](game-monsters.md#skeletoncryomancer)). `AdventureEnemy` não monta nem resolve a área: só decide quando ela é permitida e aplica a mana própria do modo (`adventureCryomancerMana` em `CryomancerBlizzardBalance`), com regeneração calibrada para conjurações regulares em combate contínuo e sem mana por ataque. Não existe cooldown paralelo.

- Andar novo: a `AdventureScene` enche a barra depois do último `refreshStats()` da criação, só na autoridade e só fora da retomada. A primeira Nevasca sai assim que o herói é percebido e elegível, antes do primeiro ataque básico.
- `canGainMana` do controle bloqueia regeneração e ganhos por contato fora do estado de combate (patrulha, busca, retorno, grupo distante ou encontro parado). A mana acumulada é mantida ao perder o herói.
- `canCast` exige o herói local percebido, com linha livre e dentro do alcance próprio da Nevasca (um pouco além do ataque básico, verificado separadamente dele), o Criomante fora do retorno e de um deslocamento forçado (`moveLocked`, como o puxão de Silvia, que o move por tween) e nenhuma outra área anunciada no grupo; a barra cheia espera o fim do deslocamento. A Nevasca anunciada também bloqueia Bote, Teia e Ruptura do grupo, que mantêm seus tempos fixos.
- Durante o aviso, `decide` mantém o Criomante parado, com alvo e pose; o grupo se afastar ou o encontro parar cancela a área. Cobertura e paredes protegem a vítima no impacto.
- O aviso é exposto em `control.warning` (o mesmo objeto, com o tempo restante) e desenhado por `ExpeditionRuntime`; o executor não cria um segundo gráfico. Invocações sem esse controle desenham o próprio aviso; no cooperativo `AdventureA10Events` transporta o aviso das invocações junto da apresentação dos minions.

## Silvano (GRI-264)

Contato das feras envolve Silvano no combate. Urso usa a área frontal da Helyna, lobo aplica sangramento por origem e corvo alterna voo protegido e rasante vulnerável. `AdventureSummons` registra recurso, fúrias, fase e tempo de voo por posição do vínculo.

## Bolor na Aventura

Se o checkpoint ocorrer durante a pose da Colheita, `actions.harvestPose` conserva o quadro e seu progresso. A retomada mantém a trava até o fim da animação sem repetir conjuração, dano, cura ou áudio. Saves anteriores sem o campo continuam válidos.

Bolor usa o básico corpo a corpo também como companheiro. Enquanto houver hospedeiro vivo no andar a colheita pode alcançar até quem saiu da visão. A apresentação respeita a visibilidade do observador. O estado opcional `actions.spores` liga cada Bolor aos identificadores hostis do andar. A retomada recompõe os vínculos sem emitir contato ou gastar mana. Ausência do campo indica nenhuma infecção; o andar seguinte começa limpo.

## Legião dos Caídos (GRI-266)

A ordem da Legião fixa origem e direção e impede novos ataques. Imobilização antes da saída suspende a ordem. Depois da saída a marcha é autônoma. A varredura consulta os obstáculos atuais e todos os grupos hostis. O empurrão é atômico no contato: não existe deslocamento pendente entre quadros. Portas fechadas e canais de abismo bloqueiam sem esmagamento.

### Filomena (GRI-275)

A raiz de seda interrompe a velocidade no impacto. `AdventureEnemy` bloqueia deslocamentos durante o enraizamento, inclusive recuo e perseguição, mantendo ataques em alcance.

A trama da Catedral ocupa a sala ou o trecho conectado do corredor da conjuração. `AdventureFilomenaCathedral` recorta a arte pela visão atual do piso, excluindo portas fechadas. A origem opcional em `actions.silk.web` preserva a ancoragem após caminhar; saves anteriores usam a posição restaurada da Rainha.

A evolução de Filomena acompanha o relógio individual de combate. O desengajamento encerra rede e seda, remove as contribuições e preserva a fração de vida. O estado opcional `actions.silk` guarda pontos e rede; raízes, pulsos e voos voltam pelas ações pendentes. A Catedral valida a cobertura do alvo principal e alcança os demais inimigos vulneráveis do mesmo `groupOf`, inclusive atrás de obstáculos.

## Serginho e a Guarda Real (GRI-273)

Durante a forma assimilada, herói e companheiro descartam os ganhos de mana. As sombras retomam a navegação a partir de suas posições de combate anteriores, com a vida que tinham na absorção, mesmo que o dono tenha se deslocado.

Herói e companheiro podem assimilar a sombra própria assim que houver combate. A navegação e a evasão das sombras usam o mínimo de caminhada do vínculo com Serginho, preservando a compensação de distância, a teia e os bloqueios de movimento.

A autoridade acompanha os contatos hostis do dono e das sombras. A seleção da Guarda aguarda a saída de combate do conjunto, inclusive durante Assimilação, espera de ressurreição e batalha de chefe. As sombras seguem o dono por AdventureCompanion.

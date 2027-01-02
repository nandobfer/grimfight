# Game Traits

Cleric inclui Remulo e tem um terceiro patamar. O efeito de morte informa a Remulo a contribuição de vida, AD e AP antes dos multiplicadores finais. O Grande Assimilador acrescenta sua parcela depois dos ouvintes da equipe, usando a melhor rolagem de Destiny. Sorcerer não reinicia a sequência.

Uriel participa de Holy e Incendiary. A preparação aceita publica o evento de conjuração comum. O acerto do corte, o impacto sagrado e os pulsos das áreas não repetem a cura nem a ignição da conjuração.

`TraitAudioMap` deve cobrir cada entrada de `TraitsRegistry`. A composição só soa quando o estágio consolidado muda. Feral comunica entrada, sustentação e recuperação; Sniper usa o consumo da própria proteção; Cleric agrupa beneficiários pela morte sem mestre. Deatheater compartilha a ocorrência entre marca e retorno. O retorno atribui a vida diretamente; os demais revives mantêm a confirmação usual. Zairon anuncia apenas a criação beneficiada. Holy depende de cura positiva, Sorcerer da reconjuração confirmada (Megumin conserva a preparação própria) e Incendiary da instalação da queimadura. Winter e Noble usam os fluxos de congelamento e ouro. Os demais bônus numéricos ficam silenciosos. Ver [contrato de áudio](game-audio.md).

Na [Aventura](game-adventure-party.md), `AdventureTraits` projeta e aplica os estágios do registro por nome distinto, incluindo integrantes caídos. O escopo de cada fonte é liberado na recomposição. Noble credita todos os humanos via cena.

`WinterTrait` usa o mesmo `Freeze` das habilidades. `SorcererTrait` consulta `frozen` no instante da repetição: se o portador estiver congelado, descarta a conjuração extra sem reagendá-la. Tempestades já criadas seguem seu ciclo independente.

## Features

### Arcanist
 Arcanist é uma trait jogável registrada como `Arcanist`, composta por personagens arcanos como `freud`, `yue`, `zairon`, `dranho` e `robilton`. A trait aparece para personagens da composição, mas só fica ativa quando o time possui personagens únicos suficientes para alcançar seus estágios.

Quando a trait alcança seus estágios ativos, cada unidade Arcanist ganha AP durante o combate. Na Torre o ganho usa timer por unidade, varia conforme o estágio ativo e só acumula enquanto a cena está no estado `fighting`. Na Aventura, segue o [confronto individual](game-adventure-combat.md) e preserva a fração do intervalo ao trocar de estágio.

### Incendiary
Incendiary é uma trait jogável registrada como `Incendiary`, composta por personagens de fogo como `banguela`, `megumin`, `yue`, `fandral`, `melisandre` e `ragnaros`. Ao alcançar estágio ativo, personagens Incendiary aplicam queimadura ao alvo atual quando castam suas habilidades, usando dano baseado no estágio, floor atual e mana máxima do caster. O alvo é capturado no momento do gatilho e precisa continuar ativo e alvo válido para receber a queimadura.

### Trait

Na Torre, os itens são aplicados antes das traits naturais e concedidas. A armadura de Colossi entra depois da conversão de Quicksilver. A ficha inclui o retrato do portador na lista local de integrantes do trait concedido, sem alterar o catálogo ou a contagem da equipe.

`TraitMembership` une a composição natural e as concessões de itens equipados por unidade. O patamar conta nomes distintos. Cada portador recebe o efeito individualmente, mesmo quando há outra unidade de mesmo nome. A remoção preserva fontes coincidentes. O conjunto anterior de integrantes permite desfazer os efeitos de quem perdeu a última fonte. Druid conta unidades elegíveis e Holy escolhe seus aliados entre elas.

`Trait` é a base de sinergias de composição. Ela mantém composição válida, stages, composição ativa e stage ativo. `startApplying` calcula personagens ativos da composição, `tryApply` executa `removeFrom` (cleanup e liberação do escopo) antes de aplicar modificador e `getActiveStage` escolhe o stage disponível pela composição atual.

Listeners, timers e efeitos visuais de uma trait são registrados pelo escopo devolvido por `modifierScope`, chamado uma vez no início de `applyModifier`. A chave do escopo é o nome da trait (`trait:<nome>` em `Creature.resourceScopes`), não a instância: a instância reconstruída por `PlayerTeam.resetTraits` substitui tudo o que a anterior deixou, inclusive efeitos que só a instância antiga conhecia. Antes de reconstruir as traits, `resetTraits` chama `removeFrom` das instâncias anteriores em cada personagem da composição, então uma trait que saiu da composição deixa de agir. A destruição do personagem também remove as traits ativas dele. `cleanup` reverte apenas estado fora do escopo.

### TraitsRegistry
`TraitsRegistry` registra traits por nome e composição, cria instâncias, restaura dados serializados, lista entries e calcula traits aplicáveis a uma composição de personagens únicos.

### Attacker
Attacker é uma trait de personagens ofensivos. Quando ativa, aplica bônus de ataque conforme stage atual.

### Assassin
Assassin é uma trait de personagens assassinos. Quando ativa, aumenta a eficiência crítica dos personagens da composição e registra comportamento em dano causado para punir alvos feridos com dano adicional de execução. O dano adicional não deve reemitir o próprio evento de dano para evitar recursão, e o listener deve ser limpo ao reaplicar ou destruir a criatura.

### Cleric
Cleric é uma trait de suporte composta por personagens como `melo`, `jacrost`, `melisandre`, `dranho` e `saulo`. Quando ativa, escuta mortes no time para acionar cura. O listener é registrado no próprio emissor do time pelo escopo, então é removido desse mesmo time mesmo que o personagem mude de time depois.

### Colossi
Colossi é uma trait de personagens resistentes, incluindo `ragnaros`. Quando ativa, aplica bônus defensivos conforme stage atual.

### Deatheater
Os patamares contam nomes distintos, incluindo concessões por Sinergizer. A primeira morte consome a oportunidade da batalha ou andar. Após a espera, o personagem retorna com vida mínima e recebe o bônus baseado nos atributos do nível antes do escudo. Em Abel, Martírio e Proteção Divina já consideram esse bônus. A morte seguinte retira o bônus e a reconstrução de equipamento preserva o consumo.

Deatheater é uma trait de personagens ligados a morte e revive. Quando ativa, escuta morte da criatura e executa revive condicional em combate. O revive agendado fica num escopo próprio da trait, que sobrevive a um recálculo de atributos durante a espera, mas é cancelado quando a trait sai da composição ou o personagem é destruído.

### Destiny
Destiny é uma trait de personagens ligados ao destino, ativada a partir de duas unidades distintas. Quando ativa, qualquer efeito do personagem que role o destino passa a rolar múltiplas vezes e a usar o maior valor obtido. Cada estágio eleva o número de rolagens. A trait expõe a contagem de rolagens ao personagem e a limpa ao reaplicar, sair da composição ou destruir a criatura.

### Druid
Druid é uma trait de personagens druídicos. Quando ativa, aplica bônus de stats conforme composição atual.

### Feral
Feral aumenta atributos ofensivos e vida máxima. A aplicação, o dano, a cura e a morte reavaliam a ameaça. A trait controla os bônus condicionais e `Creature.traitScale`, preservando o crescimento em combate e as mudanças de forma de Helyna. `FeralThreatFx` acompanha a escala efetiva em `postupdate`. A remoção da trait libera o marcador e desfaz apenas sua contribuição de escala. Interromper o sprite não altera a criatura.

### Efeitos de morte e retorno
Death Eater fixa `DeathSkullFx` no ponto da morte. O agendamento de rodada pertence à trait e sobrevive ao fim da animação. No retorno, `SoulParticles` aparece no mesmo ponto, inclusive em esqueletos elegíveis de Zairon. Cada Cleric usa o mesmo atlas sobre si na morte de um aliado sem mestre. Os bônus são independentes da duração das almas.

### Holy
Holy reúne Melo, Lalatrina (`lalatina`) e Godric. Na Torre, Sinergizer permite chegar aos patamares superiores. O maior patamar elegível substitui o anterior, inclusive ao perder integrantes. Cada portador recebe regeneração de mana e, ao conjurar, cura parte da vida faltante do aliado Holy vivo com menor proporção de vida, podendo escolher a si mesmo. O escopo do modificador remove o ouvinte na recomposição. Acertos de Fervor não disparam cura.

### Noble
Noble é uma trait de personagens nobres. Quando ativa, escuta kills para conceder bônus temporários e remove listener no cleanup.

### Poisoner
Poisoner é uma trait de personagens venenosos. Quando ativa, escuta dano causado por personagens da composição e só reage quando o dano resolvido é venenoso, aplicando dano verdadeiro adicional no mesmo alvo como choque no sistema nervoso. O dano adicional não reemite o próprio evento de dano para evitar recursão, aparece no chart com fonte própria e o listener é removido no cleanup.

### Sniper
Sniper é uma trait de personagens de longo alcance. Quando ativa, escuta dano causado por personagens da composição e aplica dano adicional conforme a distância em células entre o sniper e o alvo no momento do dano. O dano adicional não reemite o evento para evitar recursão. Snipers também reutilizam a proteção de sobrevivência por limiar que remove foco inimigo e torna o usuário temporariamente inalvejável, com cleanup do listener e da proteção ao reaplicar ou destruir a criatura.

### Winter
Winter é uma trait de personagens de gelo. Quando ativa, escuta dano causado para aplicar freeze ou efeito frio conforme stage atual. O bônus de crítico contra alvos congelados envolve `tryCrit` guardando a própria função anterior (sem cópia ligada), então o cleanup devolve exatamente a função original e reaplicações não acumulam camadas.

### Sorcerer
Sorcerer é uma trait de conjuradores. Quando ativa, escuta casts para agendar uma conjuração adicional. O agendamento pertence ao escopo da aplicação que o criou: remover a trait (reset, troca de composição, destruição) cancela a conjuração pendente, e um agendamento que já disparou é esquecido.

Uma conjuração adicional bem-sucedida emite `sorcerer-recast` para armar Lich Bane. Ela não republica `cast`, evitando outro agendamento e preservando os demais ouvintes.

### Swift
Swift é uma trait de personagens rápidos, incluindo `robilton`. Quando ativa, aplica bônus de velocidade ou attack speed conforme stage atual.

## Fixes

## Luna

Luna mantém Druid, Cleric e Arcanist em todos os aspectos. O poder acumulado altera as próximas salvas.

## Silvano

`Trait` consulta o mestre de cada fera de Silvano ao decidir a participação. Só personagens permanentes determinam o estágio. Druid usa a composição real e Feral avalia a vida de cada beneficiário.

## Neryssa — Maré da Vida

Neryssa integra Druid, Sorcerer e Winter. O eco de Sorcerer lança uma corrente independente, com o multiplicador aplicado à potência de cada chegada. Os impactos de gelo disparam os eventos normais de dano de Winter. Jacrost compartilha Winter; Jadis compartilha Winter e Sorcerer.

### Kirido

Kirido integra Swift e Destiny. `Character.rollDestiny` compara tentativas completas. Na defesa com ambas as armas cada tentativa soma seus próprios dados antes de disputar o melhor resultado. A esquiva tem rolagem independente e dispensa aparar quando bem-sucedida.

### Filomena

Filomena pertence a Destiny e Poisoner. Destiny compara tentativas completas, inclusive somas de dados; a composição conta espécies distintas. O choque de Poisoner herda a origem do veneno: o choque direto alimenta a teia e o de uma transmissão permanece bloqueado por `DamageLinks`.

## Serginho e a Guarda Real

Destiny inclui Rodolfo, Sorita, Iago, Edno, Kirido, Serginho e Filomena. Cada etapa compara tentativas completas, incluindo a soma de cada par de dados de Kirido. Deatheater informa a espera ao exército de Serginho e recupera as sombras caídas no retorno confirmado do herói. Uma morte definitiva dissipa as unidades em campo.

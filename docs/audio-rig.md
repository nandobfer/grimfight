# Audio Rig · efeitos do Grim Fight

**Uriel.** Em Debug → Sons → Uriel, confira as três variantes de cada fase. `assets-src/audio/packages/uriel-01/forja.py` sintetiza os efeitos originais sem gravações externas. `pnpm audio:check uriel-01` confere os arquivos contra o manifesto.

**Godric · GRI-268.** `pnpm audio:import godric-01` executa a síntese offline de `assets-src/audio/packages/godric-01/forja.py` no ambiente do Audio Rig. Sino grave, parciais metálicos e coro sintetizado, sem amostras externas. Confira `sources.json` e `conferencia.json`. Em Debug → Sons → Godric, compare A/B/C e depois ouça a oração [em combate](evidence/gri-268/README.md).

**S26 · música e avisos.** `BossStrikeAudio` mantém a música atenuada durante o preparo audível do Arquidemônio, Serafim e Dragão Ancião, inclusive nos intervalos entre o aviso e a camada contínua. A prioridade das vozes e os preparos ativos usam uma única redução em `AudioMixer`. Cada aviso libera sua participação ao sair de vista, ser interrompido ou resolver. [Roteiro do Sopro](evidence/gri-261/README.md).

**S17 · Exploração da Aventura.** Em Debug → Sons, procure `exploracao-17` para ouvir as variantes A/B/C. As sequências **Exploração · Sala comum**, **Exploração · Tesouro** e **Exploração · Expedição** incluem as referências do piloto. [Produção offline, leitura de `audio / explorar` e roteiro em jogo](evidence/gri-258/README.md).

**S16 · Covil do Dragão.** Em **Debug → Sons**, filtre por `covil-16`, espécie ou habilidade. Compare A/B/C, repita as camadas da câmara e use **Ouvir fases** nos sete golpes. A partida ajusta a preparação pelo relógio de combate e confirma o impacto na execução da área. [Mapa de eventos, autoria, medições e escuta](evidence/gri-257/README.md).

Após `pnpm audio:generate covil-16`, aponte `SFX_LAIR` para a pasta gerada e rode `pnpm audio:import covil-16`. A importação atualiza também `TailSweepSamples.ts` a partir da variante A da Varredura. Versione o módulo gerado junto com o pacote.

## S08 · Técnicas físicas

Em **Debug → Sons**, busque `tecnicas-fisicas-08`, a habilidade, o personagem ou a arma. Os atalhos filtram os sons para comparar na mesma lista. Use A/B/C para ouvir cada tomada. O [roteiro de escuta](evidence/gri-247/README.md) inclui os testes em grupo e na Aventura.

`PhysicalHeroAudioCatalog` associa os sete heróis às armas da S02 e às fases de cada técnica. `AudioCatalog.audioPaths` inclui o pacote na distribuição offline. A presença do herói antecipa uma variante por efeito. As demais entram sob demanda no cache compartilhado.

Para reproduzir a revisão 01 com o cache offline do `uv` preparado:

```sh
export PATH="$HOME/.local/bin:$PATH"
export SFX_SOURCE="$HOME/grimfight-maddox/sfx-piloto"
export SFX_VSCO="$HOME/dndicas-maddox/acervo-dnd-105-v2/fontes/vsco.zip"
pnpm audio:generate tecnicas-fisicas-08
# Use o caminho externo impresso pelo comando acima.
SFX_PHYSICAL="$diretorio_gerado" pnpm audio:import tecnicas-fisicas-08
```

`scripts/audio-rig/rig.ts` fixa as versões e executa a receita com `uv run --offline --no-project`. A medição confere a procedência CC0, as matrizes, o pico interpolado, a duração e as emendas dos MP3 decodificados. A importação copia os arquivos finais e os dois manifestos. Guarde os WAV e bancos fora do repositório.

**S15 · Templo Celestial e Vazio Abissal.** Pesquise `templo-abismo-15`, uma espécie ou um golpe em **Debug → Sons**. Use A/B/C para as variantes, **Repetir** para as camadas e **Ouvir fases** para comparar os quatro arquivos de um golpe. Na partida, o relógio de combate determina o trecho de preparação e a execução confirma o impacto. [Mapa de sons, produção offline e escuta](evidence/gri-256/README.md).

## Itens, artefatos e aprimoramentos · S12

`ArtifactAudioCatalog` relaciona os registros às manifestações de combate, escolhas de preparação e silêncios intencionais. A ordem de `gear` define os índices de som no protocolo de Aventura `actions-10`. Ao mudar essa ordem, atualize a compatibilidade da sala. A seleção de variante é local.

Com as fontes do piloto V1 e cache offline, use `pnpm audio:generate artefatos-12` para comparar as matrizes e os MP3 com os hashes versionados. `pnpm audio:import artefatos-12` produz o pacote para distribuição. Consulte o [mapa, medições e roteiro de escuta](evidence/gri-251/README.md).

Na Aventura, `AudioDirector` entrega ataques e contatos visíveis com vítima ao [Music Rig](music-rig.md) antes do filtro do canal Combate. A música respeita a atenuação do mixer para os avisos do chefe. Em derrota a última morte continua sendo a única voz de resultado.

**S09 · Proteção, cura e necromancia.** Em Debug → Sons, escolha **Heróis S09** ou pesquise `herois-09`. Os filtros **Curas**, **Proteções**, **Formas**, **Correntes**, **Caçada e drenagem** e **Invocações** isolam as comparações. [Receita, medições, telemetria e roteiro de escuta](evidence/gri-248/README.md).

## S11 · Sinergias

`TraitSounds.ts` registra `sinergias-11` no catálogo compartilhado. O diretor prepara as frases de composição e as manifestações dos estágios presentes. A rotação só confirma o arquivo iniciado pelo mixer e reavalia a escolha depois da decodificação concorrente. A respiração usa a margem declarada no clipe; o fim da ameaça libera a voz mesmo com carga pendente.

Para reproduzir o pacote, siga o [guia da receita](../assets-src/audio/packages/sinergias-11/guia.txt). A [evidência da GRI-250](evidence/gri-250/README.md) inclui medições e roteiro de escuta.

### Leitura de `play_summary` · áudio / sinergia

Compare janelas de deploy no mesmo modo e com a mesma retenção da fonte. Informe a quantidade de resumos e `audio_synergy_samples` (amostras com atividade). Some `audio_synergy_played` e `audio_synergy_dropped` para conferir `audio_synergy_eligible`. Divida o total iniciado pelo total elegível apenas quando houver denominador. Descartes incluem silêncio e contexto indisponível. `grouped` conta transições adicionais agrupadas, `recompute` conta recomposições sem mudança e `duplicate` conta reinícios da mesma confirmação. Esses sufixos usam o prefixo `audio_synergy_`.

Compare `combat` (inícios), `peak` (máximo simultâneo, inclusive Interface) e a distribuição de `fps` por faixa. Separe `unknown` e janelas com `overflow`. O resumo reúne até doze amostras de cinco segundos ativos e fecha a fração restante ao sair. Aplicam-se os filtros de produção web, privacidade e disponibilidade do rastreador. Não há identificadores de criaturas nem envio por efeito. Solicitações de assets no nginx não demonstram reprodução.

## Audição do piloto

O pacote `piloto-01` distribui o material do acervo `sfx-piloto` V1. Para ouvir, entre na Torre ou na Aventura e abra **Debug → Sons**. Busque por habilidade, personagem, nome, chave ou pacote. Use A/B/C, **Comparar**, **Repetir** e **Parar**. A comparação reproduz o arquivo integral e respeita o canal e o silêncio geral. A aba mostra as vozes, o estado do contexto e o carregamento por variante. Toque novamente para repetir um download que falhou.

**Áudio** está no menu inicial e nos menus das duas partidas. O [Music Rig](music-rig.md) usa o canal de música e o mesmo mixer dos efeitos. O navegador pode exigir outro toque após uma interrupção.

## S07 · veneno, alquimia e criaturas

Em **Debug → Sons**, busque `veneno-alquimia-07`, o herói ou a habilidade. Compare as três variantes e repita uma variante individual para ouvir as emendas de rastro, gás ácido, serpentes, Nova e enxame. Todas usam o canal de combate. [Roteiro de escuta e evidências](evidence/gri-246/README.md).

Com as fontes abaixo e o ambiente offline, rode `pnpm audio:generate veneno-alquimia-07`. Aponte `SFX_POISON` para a pasta impressa antes de `pnpm audio:import veneno-alquimia-07`. O importador confere pares, licenças, sementes, hashes, nível e emendas antes de copiar os arquivos. [Receita e créditos](../assets-src/audio/packages/veneno-alquimia-07/).

## Reprodução offline

Para [Magia arcana e destino · S10](evidence/gri-249/README.md), use `pnpm audio:generate arcano-10` para reproduzir e conferir o pacote ou `pnpm audio:import arcano-10` para publicar uma nova composição no diretório local. A [receita](../assets-src/audio/packages/arcano-10/forja.py) verifica as amostras contra o piloto. Os limites de repetição em segundos excluem as margens do arquivo; `seam` mede a diferença entre amostras na junção interna após decodificação. Procure `arcano-10` em **Debug → Sons** para comparar fases e variantes.
Para [Fogo e lava](evidence/gri-245/README.md), configure `SFX_SOURCE` e `SFX_VSCO` como abaixo. Rode `pnpm audio:generate fogo-lava-01` duas vezes e compare as pastas temporárias. Aponte `SFX_FIRE` para a pasta verificada e rode `pnpm audio:import fogo-lava-01`. O importador confere os hashes de áudio, as medições e os insumos antes de copiar os MP3. Os pontos de emenda usam a margem `loopMargin` do catálogo em cada ponta.

Para [Gelo e eletricidade · S05](evidence/gri-244/README.md), `pnpm audio:generate gelo-eletricidade-05` recompõe as variantes do catálogo em um diretório temporário. `pnpm audio:import gelo-eletricidade-05` grava os manifestos e copia os MP3 verificados. A [receita e os créditos](../assets-src/audio/packages/gelo-eletricidade-05/guia.txt) usam as fontes CC0 da V1. O campo `seam` mede a maior diferença absoluta entre primeira e última amostras decodificadas por canal. `lead` e `tail` contam amostras nas extremidades abaixo do limiar de atividade.

Para o [Bestiário 04](evidence/gri-243/README.md), `pnpm audio:generate bestiario-04` recria as matrizes e confere os hashes. `pnpm audio:import bestiario-04` produz, mede e copia os MP3 e manifestos da edição local. Use as variáveis abaixo e o `uv` em cache. No debug, procure `bestiario-04`, a espécie (`skeleton_archer`), a habilidade (`Piercing Shot`) ou o material (`fluido`).

`pnpm audio:check` compara cada pacote com `assets-src/audio/packages/<pacote>/sources.json` e `conferencia.json`. Para isolar a V1, use `pnpm audio:check piloto-01`. Só precisa de Node com suporte nativo a TypeScript. `pnpm check:assets` verifica o inventário geral. O catálogo alimenta também `runtimePaths`, com URLs versionadas no `offline.json` usado pela PWA e pelo desktop.

Para [Comércio 18](evidence/gri-238/README.md), use os mesmos bancos e variáveis abaixo. `pnpm audio:generate comercio-18` recria as matrizes em pasta temporária e verifica os hashes existentes. `pnpm audio:import comercio-18` gera, mede e atualiza os manifestos e MP3 do pacote. Sem argumento, geração e importação continuam selecionando o piloto.

Para produzir, use o acervo autorizado com `amostras/` e o ZIP original do VSCO. A importação exige também `masters/`. Prepare `uv` no PATH, com as versões de `scripts/audio-rig/rig.ts` disponíveis em cache. A geração usa `uv run --offline`, um processo separado e uma pasta temporária nova.

```sh
export SFX_SOURCE="$HOME/grimfight-maddox/sfx-piloto"
export SFX_VSCO="$HOME/dndicas-maddox/acervo-dnd-105-v2/fontes/vsco.zip"
pnpm audio:generate
pnpm audio:import
pnpm audio:check
```

`audio:generate` imprime o caminho das matrizes e dos MP3 regenerados. `audio:import` verifica o acervo antes de copiar os MP3 sem recodificação. Ambos conferem os arquivos contra os hashes individuais, as amostras contra `conferencia.json` e executam `measure.py` para canais, taxa, duração, sinal, extremos e pico interpolado. A verificação rejeita outras revisões. Preserve as matrizes, bancos, ZIPs e montagens fora do repositório.

### Navegação 01

Com as variáveis acima e `PATH="$HOME/.local/bin:$PATH"`, execute `pnpm audio:generate navegacao-01`. Use o diretório de matrizes impresso como `SFX_MASTERS` em `pnpm audio:import navegacao-01`. A conferência isolada é `pnpm audio:check navegacao-01`. Sem argumento, geração e importação continuam selecionando o piloto; a conferência cobre todos os pacotes.

Somente para autoria deliberada de novas referências, `pnpm audio:generate navegacao-01 --author` mede os resultados e substitui os manifestos desse pacote. Revise as diferenças antes da importação. [Créditos e materiais](../assets-src/audio/packages/navegacao-01/guia.txt) · [Roteiro de escuta](evidence/gri-239/README.md).

## Combate universal 01

Com as mesmas variáveis e o `uv` no PATH, execute `pnpm audio:generate combate-universal-01`. Guarde a pasta impressa, com matrizes, MP3 e medições. Para publicar uma revisão local, aponte `SFX_COMBAT` para essa pasta e execute `pnpm audio:import combate-universal-01`. A importação lê novamente os pares WAV/MP3 e confere as medições, amostras e hashes antes da cópia. A geração sem argumento continua dedicada ao piloto.

`CombatAudioCatalog` define os movimentos, contatos e respostas; as durações alimentam também a receita. Em **Debug → Sons**, procure a chave, o material, a arma ou o nome interno do combatente. A busca inclui famílias compatíveis. A manifestação concreta pode substituir uma família, como nos projéteis de fogo. Veja o [roteiro de escuta S02](evidence/gri-237/README.md).

## Trono Infernal e Necrópole · S14

`inferno-necropole-14` contém 70 famílias com versões A/B/C. O [roteiro de escuta](evidence/gri-255/README.md) reúne os resultados da produção e os cenários para aprovação. Créditos, licença das amostras, receita, hashes e medições ficam em [assets-src](../assets-src/audio/packages/inferno-necropole-14/).

```sh
export PATH="$HOME/.local/bin:$PATH"
export SFX_SOURCE="$HOME/grimfight-maddox/sfx-piloto"
export SFX_VSCO="$HOME/dndicas-maddox/acervo-dnd-105-v2/fontes/vsco.zip"
pnpm audio:generate inferno-necropole-14
pnpm audio:generate inferno-necropole-14
```

Use um `UV_CACHE_DIR` local completo. Compare os dois diretórios indicados com `diff -qr`. Se forem idênticos, defina `SFX_UNDERWORLD` com o caminho absoluto do primeiro e execute `pnpm audio:import inferno-necropole-14`. O rig copia os MP3 sem recodificar. Mantenha as matrizes fora do repositório. Na validação global, execute `pnpm audio:check` e `pnpm check:assets`.

O fundo, a fonte espacial e a pressão de cada tema repetem o trecho entre as margens indicadas no catálogo. Use **Debug → Sons** para comparar as emendas e percorrer as fases pelo nome do golpe. Essa sequência serve para identificar timbres; a duração da preparação em partida acompanha o relógio do combate.

## Dark Dungeon 01

Com os mesmos insumos e o ambiente offline acima, rode `pnpm audio:generate dark-dungeon-01`. Aponte `SFX_DUNGEON` para a pasta impressa e rode `pnpm audio:import dark-dungeon-01`. As receitas usam a duração de `DungeonAudioCatalog`, uma seed por variante e amostras verificadas do piloto. A importação confere as matrizes e copia somente os MP3 e os manifestos.

Vento, pressão e fogo têm uma sobreposição de potência constante e margens para a codificação. O mixer repete o intervalo de 0,1 s até 0,1 s antes do fim. `measure.py` verifica a diferença entre as amostras da emenda após decodificar o MP3, comparando-a às diferenças internas do trecho. Em **Debug → Sons**, pesquise `dark-dungeon-01`, marque **Repetir** e escolha uma variante individual para ouvir a emenda. **Comparar** percorre os arquivos inteiros. Veja o [roteiro com as seeds do Rei](evidence/gri-242/README.md).

## Catedral Congelada e Floresta Esquecida · S13

`gelo-mata-13` (revisão 01) acrescenta 76 famílias com variantes A/B/C. `DungeonAudioProfiles` associa os temas ao fundo, fonte próxima, pressão de combate, passos, aproximação e dois detalhes esparsos. Na Catedral ouve-se vento ressonante, corrente fria, fissuras e ecos. Na Floresta, copas, folhagem, galhos e fauna. O confronto reduz o fundo e substitui a fonte próxima; ao terminar, a pressão recua gradualmente.

`FrostForestAudioCatalog` registra movimento, ataque, reação e morte do Elemental de Gelo, Guardião Glacial, Lobo, Aranha e Ent. Ruptura, Bote e Teia têm preparação e resolução; a resolução do Bote exige pouso confirmado. Teia e raiz usam aplicação e dissipação universais e camada própria durante o controle. Fúria segue a espécie do portador. A Nevasca continua no bestiário compartilhado.

Cada golpe tem aviso, preparação sincronizada, impacto e dissipação. O Guardião fornece Martelo Glacial, Galerias de Gelo, Prisão Cristalina e Sentença Invernal; o Ent fornece Esmagamento, Raízes Rastejantes, Emaranhado e Ira da Floresta. A rotação procedural pode misturar os dois grupos. Em Debug → Sons, selecione Catedral, Floresta, Chefes ou Bestiário, ou procure `gelo-mata-13`. Use **Ouvir fases** para a sequência e os controles de variante para comparar timbres.

[Produção offline, medidas, créditos e roteiro de escuta](evidence/gri-254/README.md).

## Autoria

1. Crie um pacote próprio sob `assets-src/audio/packages/`. Registre autoria, revisão, licença e SHA-256 de cada fonte. Consulte o [guia V1](../assets-src/audio/packages/piloto-01/guia.txt) para as seis origens CC0. A licença das amostras não constitui licença sobre o jogo.
2. Na receita de referência `forja.py`, `sample`, `filt`, `fade`, `speed`, `noise`, `osc` e `hall` formam as camadas. `render` inicia o gerador local por família e variante. `save` exporta o MP3 e mede o pico. Preserve a semente e a ordem das camadas ao reproduzir um pacote. Versione novos timbres em outro pacote, mantendo `sources.json` V1 intacto.
3. Declare o efeito em `src/game/systems/Audio/AudioCatalog.ts` ou em um catálogo incorporado a ele, com arquivos, título, canal, duração, posição, marcador de impacto em segundos, ganho, prioridade, intervalo de agrupamento, limite e modo. Registre a receita ou a conferência do novo pacote em `scripts/audio-rig/rig.ts` antes de importar. Cada pacote fornece a própria `forja.py` e os dois manifestos. O inventário e a aba usam o catálogo comum.
4. Emita o acontecimento após confirmação da regra. Para combate, use `audioDirector?.emit` com posição e ator; para uma confirmação já replicada use `play`. Não use nomes de arquivos no combate. Teste silêncio, duplicatas, interrupção, visibilidade e restauração. Valide o balanço com outros sons tocando.

Veja [contratos e mapa](../aicontext/game-audio.md) e [evidências e roteiro de escuta](evidence/gri-236/README.md).

## Progressão · S20

Com as variáveis acima, rode `pnpm audio:generate progressao-20`. Use o caminho absoluto de `masters` impresso como `SFX_MASTERS` em `pnpm audio:import progressao-20`. Sem argumento, os dois comandos continuam selecionando o piloto. Sem `SFX_MASTERS`, a importação usa `$SFX_SOURCE/masters`. O importador valida os dois formatos antes de copiar os MP3.

A receita da S20 importa os componentes de `piloto-01/forja.py`. Ao criar uma revisão, produza em pasta externa vazia, revise os manifestos gerados ao lado de `masters` e as gravações CC0 antes de incorporar os manifestos. A geração regular compara as saídas com os hashes versionados. [Créditos](../assets-src/audio/packages/progressao-20/guia.txt) · [Escuta e medições](evidence/gri-240/README.md).

## Silvano (GRI-264)

O pacote `alcateia-264` registra disparo, impacto, Chamado por espécie, Luto, patada, mordida e rasante. A fonte procedural está em `assets-src/audio/packages/alcateia-264/forja.py`.

## Bolor · efeitos sintetizados

`pnpm audio:generate bolor-263` sintetiza o contato, a eclosão e o retorno de cura em `assets-src/audio/packages/bolor-263/forja.ts`. O gerador usa o executável `ffmpeg` do PATH ou `FFMPEG` (exportação inicial: binário Linux x64 do pacote `@ffmpeg-installer/linux-x64` 4.1.0). Não requer acervo externo. Mede pico com sobreamostragem, início e cauda após decodificar. Confira arquivos e hashes com `pnpm audio:check bolor-263`.

## Legião dos Caídos (GRI-266)

A receita `legiao-maximus/forja.py` usa as amostras CC0 conferidas do piloto e as variáveis `SFX_SOURCE` e `SFX_VSCO`. `pnpm audio:import legiao-maximus` renderiza o catálogo e `pnpm audio:check legiao-maximus` confere os arquivos. Os impactos sobrepostos da ordem são misturados antes da codificação.

# Audio Rig · efeitos do Grim Fight

O pacote `piloto-01` distribui o material do acervo `sfx-piloto` V1. Para ouvir, entre na Torre ou na Aventura e abra **Debug → Sons**. Busque por habilidade, personagem, nome, chave ou pacote. Use A/B/C, **Comparar**, **Repetir** e **Parar**. A comparação reproduz o arquivo integral e respeita o canal e o silêncio geral. A aba mostra as vozes, o estado do contexto e o carregamento por variante. Toque novamente para repetir um download que falhou.

**Áudio** está no menu inicial e nos menus das duas partidas. O canal de música fica reservado; o piloto só contém efeitos. O navegador pode exigir outro toque após uma interrupção.

## Reprodução offline

`pnpm audio:check` compara as saídas públicas com o `sources.json` de cada pacote. Só precisa de Node com suporte nativo a TypeScript. `pnpm check:assets` verifica o inventário geral. O catálogo alimenta também `runtimePaths`, com URLs versionadas no `offline.json` usado pela PWA e pelo desktop.

Para produzir, use o acervo autorizado com `amostras/` e o ZIP original do VSCO. A importação exige também `masters/`. Prepare `uv` no PATH, com as versões de `scripts/audio-rig/rig.ts` disponíveis em cache. A geração usa `uv run --offline`, um processo separado e uma pasta temporária nova.

```sh
export SFX_SOURCE="$HOME/grimfight-maddox/sfx-piloto"
export SFX_VSCO="$HOME/dndicas-maddox/acervo-dnd-105-v2/fontes/vsco.zip"
pnpm audio:generate
pnpm audio:import
pnpm audio:check
```

`audio:generate` imprime o caminho das matrizes e dos MP3 regenerados. `audio:import` verifica o acervo antes de copiar os MP3 sem recodificação. Ambos conferem os arquivos contra os hashes individuais, as amostras contra `conferencia.json` e executam `measure.py` para canais, taxa, duração, sinal, extremos e pico interpolado. A verificação rejeita outras revisões. Preserve as matrizes, bancos, ZIPs e montagens fora do repositório.

## Combate universal 01

Com as mesmas variáveis e o `uv` no PATH, execute `pnpm audio:generate combate-universal-01`. Guarde a pasta impressa, com matrizes, MP3 e medições. Para publicar uma revisão local, aponte `SFX_COMBAT` para essa pasta e execute `pnpm audio:import combate-universal-01`. A importação lê novamente os pares WAV/MP3 e confere as medições, amostras e hashes antes da cópia. A geração sem argumento continua dedicada ao piloto.

`CombatAudioCatalog` define os movimentos, contatos e respostas; as durações alimentam também a receita. Em **Debug → Sons**, procure a chave, o material, a arma ou o nome interno do combatente. A busca inclui famílias compatíveis. A manifestação concreta pode substituir uma família, como nos projéteis de fogo. Veja o [roteiro de escuta S02](evidence/gri-237/README.md).

## Dark Dungeon 01

Com os mesmos insumos e o ambiente offline acima, rode `pnpm audio:generate dark-dungeon-01`. Aponte `SFX_DUNGEON` para a pasta impressa e rode `pnpm audio:import dark-dungeon-01`. As receitas usam a duração de `DungeonAudioCatalog`, uma seed por variante e amostras verificadas do piloto. A importação confere as matrizes e copia somente os MP3 e os manifestos.

Vento, pressão e fogo têm uma sobreposição de potência constante e margens para a codificação. O mixer repete o intervalo de 0,1 s até 0,1 s antes do fim. `measure.py` verifica a diferença entre as amostras da emenda após decodificar o MP3, comparando-a às diferenças internas do trecho. Em **Debug → Sons**, pesquise `dark-dungeon-01`, marque **Repetir** e escolha uma variante individual para ouvir a emenda. **Comparar** percorre os arquivos inteiros. Veja o [roteiro com as seeds do Rei](evidence/gri-242/README.md).

## Autoria

1. Crie um pacote próprio sob `assets-src/audio/packages/`. Registre autoria, revisão, licença e SHA-256 de cada fonte. Consulte o [guia V1](../assets-src/audio/packages/piloto-01/guia.txt) para as seis origens CC0. A licença das amostras não constitui licença sobre o jogo.
2. Na receita de referência `forja.py`, `sample`, `filt`, `fade`, `speed`, `noise`, `osc` e `hall` formam as camadas. `render` inicia o gerador local por família e variante. `save` exporta o MP3 e mede o pico. Preserve a semente e a ordem das camadas ao reproduzir um pacote. Versione novos timbres em outro pacote, mantendo `sources.json` V1 intacto.
3. Declare o efeito em `src/game/systems/Audio/AudioCatalog.ts` ou em um catálogo incorporado a ele, com arquivos, título, canal, duração, posição, marcador de impacto em segundos, ganho, prioridade, intervalo de agrupamento, limite e modo. Acrescente a conferência do novo manifesto ao script antes de importar. O inventário e a aba usam o catálogo comum.
4. Emita o acontecimento após confirmação da regra. Para combate, use `audioDirector?.emit` com posição e ator; para uma confirmação já replicada use `play`. Não use nomes de arquivos no combate. Teste silêncio, duplicatas, interrupção, visibilidade e restauração. Valide o balanço com outros sons tocando.

Veja [contratos e mapa](../aicontext/game-audio.md) e [evidências e roteiro de escuta](evidence/gri-236/README.md).

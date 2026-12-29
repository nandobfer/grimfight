# GRI-258 · Exploração, saque e descida · S17

**Aprovação artística pendente.** Falta o dono ouvir em jogo todas as famílias abaixo, inclusive a integração com os sons anteriores. Registrar data, versão, cenário, herói, volumes, dispositivo, variantes aprovadas, ressalvas e pendências antes da integração. Não houve escuta em navegador ou partida real nesta etapa.

## Produção e integridade

`exploracao-17`, revisão 01. Composição e montagem por Astra com síntese e amostras CC0 de Kenney e Versilian Studios. [Receita, créditos e manifestos](../../../assets-src/audio/packages/exploracao-17/). O pacote tem 16 famílias instantâneas × A/B/C, 48 MP3 distintos, 721.503 bytes. `sources.json` registra SHA-256 de WAV e MP3; `conferencia.json` identifica os insumos e as medições individuais. Só os MP3 finais vão para o público.

```sh
export PATH="$HOME/.local/bin:$PATH" UV_CACHE_DIR=/tmp/opencode/gri256-uv TMPDIR=/tmp/opencode
export SFX_SOURCE="$HOME/grimfight-maddox/sfx-piloto"
export SFX_VSCO="$HOME/dndicas-maddox/acervo-dnd-105-v2/fontes/vsco.zip"
pnpm audio:import exploracao-17
pnpm audio:generate exploracao-17
```

O cache padrão não continha o NumPy fixado. Usei o cache local já preenchido da S15 com `uv` offline e o conversor do `imageio-ffmpeg`. Importação e regeneração: 48/48. Durações de 0,36 a 1,26 s; pico interpolado de −10,77 a −6,45 dBTP; diferença máxima entre extremidades de 0,005977. Início até 217 amostras, cauda abaixo do limiar entre 343 e 6.584 amostras. Nenhum alerta de borda na versão final. Conferir ataques e caudas também na escuta repetida.

Os 45 arquivos do piloto, inclusive ouro, baú e raio, conferem individualmente com o manifesto. SHA-256 agregado antes e depois (`sha256sum public/assets/audio/piloto-01/* | sha256sum`): `b6373bc036f8319a4e2982f8fd20d0d6c30c55d4e4e849f24ebbfe6f546c0d4c`.

## Mapa e escuta

Em **Debug → Sons**, buscar `exploracao-17`, comparar A/B/C e ouvir as sequências **Exploração · Sala comum**, **Tesouro** e **Expedição**. Repetir com música, ambiente, combate e companheiros. Usar os volumes padrão na primeira passagem e anotar os valores antes de alterar os canais.

| Evento | Família e critério |
|---|---|
| Caminhada | `bridgeStep` oco sobre travessias. Fora delas, `stoneStep` na masmorra, `vaultStep` no Covil (S16), `ashStep`, `cryptStep`, `ice-step`, `wood-step`, `temple-walk` e `abyss-walk` nos respectivos temas. S13 e S15 já oferecem materiais próprios. |
| Porta e portão | `doorOpen` e `gateOpen` na abertura visível. Comparar trinco e mecanismo pesado. |
| Baú e tesouro | `chest` V1 inicia a sequência. `treasureOpen` acrescenta brilho ao tesouro. |
| Moedas | `fallGold` para dispersão e `gold` V1 para coleta. |
| Componente | `fallCommon` e `takeCommon`, contato curto e couro. |
| Completo e artefato | `fallRare` e `takeRare`; `fallRelic` e `takeRelic` distinguem o artefato dentro dos raros. |
| Frasco | `fallFlask`, `takeFlask`, `drinkPotion`. Comparar vidro, acomodação e consumo sem segunda cura sonora. |
| Formação | `recruitAlly` na entrada ou substituição. |
| Escada | `descend` na chegada ao novo andar. |

As novas famílias usam Combate espacial, exceto a descida, central em Interface. Ouro e baú mantêm Interface com posição na Aventura. A prioridade local favorece confirmações e preserva os alertas de perigo.

1. Em `/?preview=expedition`, selecionar Maximus, andar 1, tamanho pequeno. Dark Dungeon, seed 42: caminhar, parar contra parede, abrir porta e baú. Recolher imediatamente um objeto. Alternar clique, E e ação contextual. A carteira deve atualizar imediatamente e a escuta seguir abertura → queda → coleta. Com Interface zerada e Combate ligado, conferir as quedas e o brilho do tesouro.
2. No mesmo tamanho e andar, Covil do Dragão, seed 186: conferir o tesouro. Seed 42: comparar gelo na Catedral Congelada, vegetação na Floresta Esquecida e cinzas com travessia no Trono Infernal. As plantas desses cenários foram verificadas em teste.
3. Na partida, tomar uma poção ferido, tratar um aliado, tentar com vida cheia e com alvo caído. Recusar uma oferta, recrutar e substituir. Comparar descarte da mochila, recompensa de Sorita e loot de monstros.
4. Em cooperativo com dois jogadores da mesma versão, silenciar o anfitrião, disputar um baú, recolher ouro com mochila cheia, sair de vista e reconectar. Conferir uma só abertura, silêncio na reposição e prioridade do herói local.
5. Vencer o chefe, recolher o prêmio, cancelar um voto e confirmar o próximo. Conferir a assinatura uma vez na chegada ao andar 2. Continuar o save e comparar com salto de debug: ambos silenciosos.

## Verificação técnica

Cada arquivo foi executado separadamente por `pnpm exec vitest run <caminho>`. Phaser e Web Audio simulados. O teste de economia inicializa `Game` após o mock do Phaser e antes dos módulos da Aventura.

| Arquivo | Passaram |
|---|---:|
| `__tests__/game-audio/ExplorationAudioRig.test.ts` | 3 |
| `__tests__/game-audio/ExplorationSteps.test.ts` | 5 |
| `__tests__/game-audio/ExplorationEconomyAudio.test.ts` | 21 |
| `__tests__/game-audio/ExplorationReplication.test.ts` | 3 |
| `__tests__/game-audio/ExplorationLifecycle.test.ts` | 8 |
| `__tests__/deployment/ExplorationAudioAnalytics.test.ts` | 3 |
| `__tests__/game-audio/AdventureProgressionAudio.test.ts` | 11 |
| `__tests__/game-adventure/AdventurePartyMultiplayer.test.ts` | 22 |

Recibos de ouro: revisão 2 com `share:1` e revisão 3 com `share:0, pooled:true` tocaram uma vez cada. Remetente alheio, revisão repetida, anterior, integral, andar diferente e aumento isolado de saldo ficaram silenciosos. Testes de mixer cobrem rotação após início, perda de visão, saturação, erro de decodificação e retomada em novo evento. O teste de checkpoint substitui a escrita por um espião e simula falha.

Pendentes no GitHub: suíte completa, TypeScript, build, `pnpm audio:check`, `pnpm check:assets` e `pnpm check:assets --dist`. O workflow de CI consultado contém Vitest e build, sem etapas explícitas para TypeScript web e esses checks globais. O teste do catálogo cobre URLs versionadas da PWA e hashes públicos; falta conferir o pacote construído.

### Revisão 1

Executados novamente os dois arquivos de economia e ciclo de vida (27 testes). Com relógio controlado, clique e tecla de interação, a carteira já estava na revisão de coleta antes da reprodução. O mixer iniciou `chest`, `treasureOpen`, `fallGold`, `gold`, inclusive com coleta anterior ao desenho. Com Interface zerada, iniciou `treasureOpen` e `fallGold`. Duas pilhas agrupadas compartilharam a queda antes da coleta.

O recibo de consumo enviado ao outro participante continha somente o paciente. Reaplicar a revisão 2 imediatamente e depois da 3 contou duas duplicatas e manteve uma única voz; sincronização integral, outro andar, outro remetente e atualização sem recibo ficaram fora da contagem. Na cena simulada, o voto passou por checkpoint, `reload`, reinício simulado e `syncIndicators`: silêncio no carregamento, uma voz `descend` após a chegada e nenhuma em restauração ou salto de debug.

### Revisão 2

`ExplorationEconomyAudio` executa `AdventureScene.create()` antes e depois da transição. O reinício simula `shutdown` e usa a limpeza da cena. A réplica simulada entrega a conclusão do carregamento pelo callback registrado. Os eventos `POST_UPDATE` confirmaram silêncio durante a carga, um único início de `descend` após voto e nenhum na restauração ou no salto de debug. Phaser, rede, montagem do mundo e saída Web Audio são simulados.

`ExplorationLifecycle` confirmou o agrupamento de duas pilhas antes da decodificação. As quedas de saque compartilham o prefixo `fall` com mortes e agora ficam fora da classificação de morte. Com sucesso, houve uma reprodução e um agrupamento; com erro de decodificação, dois descartes e nenhuma reprodução. Foram executados apenas os dois arquivos acima nesta rodada (29 testes).

### Integração da `main` antes do PR

Integrada a `main` com a S08 (técnicas físicas, GRI-247). Os conflitos preservam os dois pacotes no catálogo, no rig, no diretor e na telemetria. O diretor agora é criado antes da retomada das ações, como na `main`, e o áudio das portas é ligado logo em seguida. A visibilidade usa a consulta da `main`. O protocolo segue em `economy-9` e `expedition-12`.

Arquivos executados um a um após o merge: os seis testes `Exploration*`, `AdventureProgressionAudio.test.ts` e `AdventurePartyMultiplayer.test.ts`, todos aprovados. O Vite avisa membro duplicado `stopFlightSound` em `Projectile.ts`, já presente na `main` e não alterado aqui.

## `play_summary` · audio / explorar

Comparar janelas equivalentes por deploy e modo dentro da retenção da fonte. Somar `audio_explore_*` antes de calcular razões: `played/confirmed`, `grouped/confirmed`, `dropped/confirmed`, `ms/timed` com denominadores positivos. `confirmed` soma os três desfechos de solicitações elegíveis; uma abertura pode gerar várias vozes. `duplicate` fica separado. Passos seguem o emissor ambiental. `ms` mede da confirmação local ao início no mixer, incluindo a espera de apresentação; transporte e latência física ficam fora. A descida começa a ser medida na chegada.

Informar `samples`, faixa `fps` e `overflow`. Até doze amostras de cinco segundos ativos por janela e fechamento parcial; saturação, saída abrupta e falta de foco limitam as comparações. Web em produção, Aventura solo ou cooperativa, sem desktop, debug, prévias, offline ou DNT. Sem IDs, posições, texto livre ou áudio. Requisições nginx não comprovam reprodução.

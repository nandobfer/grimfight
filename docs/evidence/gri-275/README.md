# GRI-275 — Filomena, a Tecelã do Destino

## Correção dos atlas no CI

As quatro metamorfoses mantêm o apoio na linha 56 em repouso e conjuração. Um dos pés fica plantado durante a elevação do outro; no ataque frontal das três primeiras formas, o ajuste do torso evita ultrapassar o chão no quadro de impacto. Considerando todas as ações e direções, o último pixel opaco chegou à linha 57 nas três primeiras formas e à 56 na Rainha.

Os FX de dardo, cuspe e marca variam detalhes pela seed do compositor offline, sem consumir RNG de combate. O teste `FirePilotVisuals` conferiu o round-trip dos recortes, a âncora e a variação determinística. Nos efeitos transitórios corrigidos, a soma do alfa cai do primeiro ao último quadro: impacto, expansão e Catedral, de 100.980 para 46.745; encerramento, de 175.178 para 6.339. A duração dos clipes e as regras de combate foram preservadas.

## Revisão visual da Catedral (plano 2)

O teste de duelo falhou antes da correção por ausência de vínculo. Agora a Rainha sustenta a teia com uma vítima, sem retorno de dano. A Predadora continua exigindo múltiplos sobreviventes. O teste de abertura letal mantém um inimigo inelegível para que a rodada não encerre imediatamente.

Foram aprovados 34 testes individuais em oito arquivos: FilomenaAbility, FilomenaWeb, FilomenaFx, FilomenaCathedralGeometry, FilomenaCathedralFx, AdventureFilomena, AdventureFilomenaResume e AdventureFilomenaMultiplayer. A infraestrutura `nest` inicializa Phaser e `Game` antes da replicação. A geometria alcançou os cantos em quatro formatos de piso, inclusive no Econômico. Os testes de desenho com objetos simulados verificaram ancoragem, dissolução e descarte. O recorte excluiu a memória, a porta fechada e a sala vizinha. A retomada e a réplica conservaram a origem após movimento.

Sem navegador instalado, permanece pendente conferir na prévia a abertura, a leitura contra chefe isolado e grupo, a dissolução, o contraste em pisos claros e escuros, os avisos de perigo, o Econômico e o recorte em Aventura, em Canvas e WebGL. Falta também validar o cooperativo real.

## Arte

[Prancha 1×](formas.png) · [Prancha 4×](formas-4x.png)

Linhas: Aranhinha, Caçadora, Predadora, Rainha Aracne e Godric como referência. Cada bloco traz frente, costas e os dois perfis, em repouso, caminhada, ataques e conjuração. À direita fica o retrato permanente. As pranchas foram montadas com recortes dos atlas exportados. A Rainha recebeu perfil próprio e a Aranhinha ganhou contraste marfim.

O exportador de criaturas gerou os quatro atlas e `portraits/filomena-rig.webp`. O de FX gerou `filomena-{dart,spit,impact,root,mark,molt,spread,cathedral,close}`. O quadro lógico dos disparos mede 48 px com centro (24,24). Na escala 0,5, o dardo usa raio de origem 4 e offset (20,20); o cuspe usa raio 10 e offset (14,14). Os raios no mundo são 2 e 5 px. A conferência automatizada compara o centro ao recorte efetivamente exportado.

## Combate controlado

- Com 5 no dado por básico, sem eliminações, foram 15 pontos nos três primeiros disparos. As mudanças ocorreram nos disparos 4, 10 e 20. A 1,2 disparo/s, contando um intervalo para o primeiro disparo, correspondem a 3,33 s, 8,33 s e 16,67 s. Aos 24 disparos, 120 pontos e mais 4% de AP base. Tempos calculados pela cadência, sem caminhada ou pausa de ataque.
- Oito inimigos conectados, dano verdadeiro de 100 no primeiro: sete parcelas de 25 antes das defesas, total de 175. Depois da expiração, nenhuma nova parcela.
- O impacto letal em redes sobrepostas gerou uma transmissão por destinatário e um choque por transmissão nos quatro patamares de Poisoner. A queimadura derivada não retransmitiu.
- A retomada com 700 ms de veneno preservou os 300 ms até o primeiro pulso. Retomar o projétil não rolou Destiny. A réplica filtrou a ponta oculta e recebeu a rede sem pulsos no quadro completo.
- Os testes de Aventura inicializam o mock Phaser e importam `Game` antes dos módulos de replicação. Com vários efeitos simultâneos o EventEmitter do Node avisa sobre mais de dez listeners de `gamestate`. O teste de descarte verifica o retorno à contagem inicial de `gamestate` e `postupdate`.

## Validação pendente

Sem navegador local disponível, falta observar a sequência em jogo, principalmente a geometria no primeiro quadro, profundidade sobre avisos de chefe, acompanhamento de unidades, presets e renderizadores. A retomada e o cooperativo foram exercitados em testes de componentes; falta a verificação de uma partida real salva e de reconexão entre dois clientes. Suíte completa, TypeScript e verificações integradas ficam para o GitHub Actions.

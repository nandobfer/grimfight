# GRI-275 — Filomena, a Tecelã do Destino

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

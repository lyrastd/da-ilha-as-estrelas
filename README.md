# Da Ilha às Estrelas — Camada 7

Ilha procedural determinística (seed fixa) em primeira pessoa, com oceano,
céu com dia e noite pela hora do jogo, vegetação instanciada, nado, coleta de recursos e —
na Camada 3 — construção de itens compatíveis por experimento livre,
ferramentas com componentes reaproveitáveis, fogueira/abrigo/mesa de
trabalho colocáveis e pontos de exploração com livro de receitas
escondido. O naufrágio é escalável e desmontável por componente. Na
Camada 4 entram animais caçáveis (caranguejo, gaivota, tartaruga, porco
do mato e peixe), carcaça coletável por partes, fogueira como sistema
(armar, acender, alimentar, cinzas), carne assada no espeto de
galho ou no tripé sobre a fogueira e a escavação de verdade: cavar onde
mirar (fundo ou parede), camadas do subsolo reveladas conforme cava,
pá para solo e picareta para pedra, desenterrar itens soterrados,
abrir fosso-armadilha que prende bicho pequeno e aterrar de volta. Na Camada 6 entram fome/sede e o aparato evolutivo com
experimento de encaixes livres; espaço entra nas próximas
camadas, uma de cada vez, após validação.

Na v4 da Camada 4, a ilha ganhou formato assimétrico (enseadas e
pontas, raio da costa de ~62 a ~90 m), relevo mais suave com platôs
e encostas variadas (inclinação média ~0,22 contra ~0,41 do cone
antigo; topo ~13,6 m), faixa de areia larga em alguns trechos (até
~16 m) e costa rochosa sem areia em outros, com matacões costeiros
coletáveis pela regra de tamanho/ferramenta. Conchas coletáveis e
animais terrestres assentam na orientação do solo; animais têm
modelagem e movimento por espécie (pernas em ciclo de passada preso
à distância percorrida, porco trotando ao fugir, caranguejo de lado,
tartaruga lenta e pesada, gaivota batendo asa e planando, peixe
ondulando) e o peixe ficou menor, nadando mais no fundo do raso e
só em água com profundidade mínima — nunca sobre areia/terra. Save
antigo migra de layout (versão 4) preservando inventário,
construídos, livro, naufrágio/cabana e colocáveis reassentados;
estado por índice/id de fontes, árvores e pedras volta inteiro,
soterrados voltam inteiros e buracos/carcaças só ficam onde o
terreno novo continua válido.

Na v5 da Camada 4, o solo perdeu os degraus: sem bancada
quantizada, perfis da costa nascendo em zero na linha d'água e
encontro costa/interior arredondado — a quebra de subida entre
células vizinhas da malha caiu de p95 ~0,32 m para ~0,06 m,
mantendo assimetria, areia × rocha e inclinações naturais. Os
animais ficaram menos e mais espalhados (51 → 31: caranguejo 7,
gaivota 6, tartaruga 3, porco 6, peixe 9), em grupos sociais —
varas de porco, bandos de gaivota, caranguejos agrupados,
cardumes e tartaruga solitária — com coesão sem colar, susto
que contagia o grupo e fuga mais arisca. Sem presa fácil no
spawn (bicho terrestre a 30 m ou mais); o sinal de vida cedo é
a gaivota voando longe e o cardume no raso. Mirar um bicho vivo
dentro do alcance/ângulo do prompt de recurso mostra o nome da
espécie em rótulo discreto; de longe, nenhum rótulo. Save
existente ganha a população nova uma vez
(`populationVersion: 4`), preservando o resto.

Na v6 da Camada 4, a percepção deixou de ser interruptor de
distância: cada espécie tem campo de visão ao redor do olhar
(cabeça virando em vigia, pastando de cabeça baixa distraído) e
a suspeita acumula conforme distância, movimento e tempo
exposto. Cada indivíduo tem temperamento próprio (arisco
identifica cedo, calmo observa e recua, distraído demora) e
atraso de resposta variado entre identificar e fugir. Cabeça
levantada, corpo tenso, pinça/asa prontas denunciam o alerta
antes da fuga.

Na v7, a fuga ganhou compromisso próprio: distância e teto de
tempo decididos pelo bicho e pelo temperamento ao começar a
fugir, sem parar em sincronia com o jogador parar nem reagir
na hora quando ele volta a andar/correr em direção ao bicho.
Ao terminar a fuga, o episódio de percepção zera — fugir de
novo exige perceber outra vez. Bicho só percebe e olha para o
jogador se ele entrar na periferia do campo de visão; audição
e alarme do grupo só geram alerta genérico olhando ao redor,
sem mirar o jogador e sem fuga sem ver. Caranguejo que viu
reage instantâneo, sem o atraso das outras espécies.
As conchas coletáveis deixaram o trio fixo: cada ponto sorteia
o conjunto (individual é o mais comum, 4+ é raro) e cada concha
tem tamanho, cor, giro e inclinação próprios, assentada na
orientação do solo da posição dela; a coleta do ponto não muda.
População, terreno, modelagem e save não mudaram.

Na v8, nenhum bicho atravessa pedra nem árvore: troncos, pedras
médias/grandes, matacões costeiros, copas na altura do corpo e
estruturas (naufrágio, cabana, mesas) são sólidos no andar,
pastar, fugir e em grupo — rumo varrido em subpassos, desvio
com lado estável e deslize ao redor do colisor, sem tunelar em
fuga rápida nem tremer preso. Gaivota/garça voando passam por
cima; pousadas desviam como terrestres; peixe não atravessa
pedra submersa nem a costa. Arbusto e mato denso seguram o
terrestre como seguram o jogador (mesmas zonas, velocidade
reduzida e esforço visível no corpo), e fugindo ele prefere
contornar quando o desvio é curto. Na água, cada espécie tem
seu jeito: caranguejo e tartaruga nadam bem, gaivota e garça
flutuam e decolam, porco e cabra nadam mal e devagar
procurando a margem e cansando, lagarto não sabe nadar e se
debate até o raso — nenhum terrestre anda no fundo nem usa o
mar como atalho sem custo. A fauna ganhou diversidade sem
inchar o total (continua 31, trocando parte dos atuais):
caranguejo 5, gaivota 4, tartaruga 2, porco 5, peixe 6,
lagarto 2 nas pedras (carne + couro, solitário), cabra 3 nas
encostas em grupo (3 carnes + 2 couros + osso), garça 2 na
costa rasa (carne + 2 penas + osso) e borboleta 2 decorativa
sobre a flora (não caçável, sem carcaça). Cada espécie nova
tem modelagem, movimento, habitat e percepção/temperamento
no mesmo sistema. Save existente ganha a população nova uma
vez (`populationVersion: 5`), preservando o resto.

Na v9, a carcaça se coleta em ordem coerente: primeira coleta
apenas o couro (nas aves, arrancar as penas), depois a carne,
restando o esqueleto do bicho no chão, e no final coletar os
ossos do esqueleto. O visual acompanha cada estágio — carcaça
inteira, sem couro com a carne exposta (ave depenada perde as
asas) e esqueleto com ossos legíveis da espécie — e o prompt
diz o que a próxima coleta tira, só no alcance. Quantidades por
espécie são as de sempre, só reordenadas; caranguejo (só carne)
e lagarto (couro + carne) não deixam osso coletável. Esqueleto
persiste no chão até coletar, sem prazo nem renascimento por
cima; save antigo com carcaça fora de ordem migra reordenando
o que resta, no estágio equivalente.

Na v10, a fogueira virou sistema (lógica pura em
`src/campfire.ts`). Armar é selecionar a região no chão: com o
kit na mochila, "Armar aqui" mostra prévia do anel de pedras
seguindo a mira — verde só em chão firme e nivelado, fora de
água/areia molhada, arbusto denso, pedra/tronco/estrutura e
buraco, ao alcance sem colar no jogador; vermelho diz o motivo.
Armada nasce APAGADA, com a lenha da receita dentro e as pedras
recuperáveis; acender é gesto separado (fricção com isca:
1,5 s com fibra/tecido na pilha, até ~3,4 s só com lenha).
Qualquer combustível alimenta, acesa ou apagada — fibra 45 s,
erva 35 s, flor 25 s, pena 20 s, tecido 75 s, corda 150 s, corda
grossa 360 s, galho 150 s (fresco fumega), galho seco 240 s,
bambu 180 s, madeira 420 s, tábua 360 s, couro 180 s — inclusive
ferramenta montada: queima pelo material de cada parte, parte
gasta queima proporcionalmente menos e o que não queima (pedra,
concha, metal) volta para a mochila. Queima carga a carga,
virando cinza proporcional (cinzas coletáveis); acabando tudo,
restam cinzas e pedras. Apagar é abafar/espalhar as brasas, sem
molhar: preserva o combustível não queimado e reacender é o
mesmo gesto de acender. Desmontar devolve pedras, cinzas e o
combustível não queimado (inteiro volta inteiro, resto parcial
volta gasto, quase queimado vira cinza). O fogo é orgânico:
línguas de chama com fase própria, fumaça, brasas e luz
tremulando conforme intensidade, material e reserva; pilha
encolhe/escurece e o monte de cinzas cresce. Painel da fogueira
(tecla F ou botão) reúne estado, reserva, alimentar, acender/
abafar, coletar cinzas e desmontar, com gestos em barra de
progresso. Queima offline conta pelo tempo real; save antigo
migra (acesa com prazo vira combustível equivalente, apagada
vira cinzas com pedras, legado sem prazo entra acesa com a lenha
cheia). Closes da bancada em `preview-mao/v34-*.png`.

Na v11, assar é de verdade (lógica pura em `src/roasting.ts`):
carne crua não assa mais solta mirando a fogueira. Galho é o
fresco, ainda verde — cai no chão perto de árvores (com folhas)
e sai da árvore viva cortando com ferramenta de corte (até 3
galhos baixos por árvore, rebrota em 5 min; machado: clique no
tronco, E corta o galho). GALHO SECO é outro recurso: nasce
longe das árvores, sem folha, é lenha boa e nunca vira espeto.
ESPETO DE GALHO é 1 galho preparado — descascar e apontar exige
ferramenta de corte de verdade (mesa sozinha não prepara);
galho excedente reforça o cabo. Com o espeto equipado e carne
crua na mochila, E/botão espeta um pedaço (visível na ponta) e
SEGURAR o clique (ou E, ou o botão no celular) estica o braço
sobre a fogueira com a mesma animação da lança — soltou, recua
para o repouso e para de assar. Assa por lados: 12 s por lado
segurando; lado assado, soltar e apertar de novo vira a carne;
pronta nos dois lados, E coleta a carne assada. Segurar um lado
além do ponto ou esquecer a pronta no fogo queima (graça de
10 s) e vira carne queimada. O galho fresco não pega fogo fácil,
mas gasta enquanto assa (~6% por assada completa — muitas
assadas antes de quebrar; se quebrar com carne, ela cai no fogo
e queima). TRIPÉ DE CHURRASCO é 3 galhos + 1 amarra, construível
à mão e montável sobre fogueira armada ou acesa: pendurada a
carne, assa sozinha em 18 s por lado, vira sozinha, avisa quando
pronta e queima se esquecida (graça de 15 s); fogo apagando
pausa o assado, e o tempo offline só conta enquanto o fogo
esteve aceso. Retirar o tripé devolve o kit e a carne no estágio
em que estava; desmontar a fogueira devolve tripé e carne. A
carne muda de cor conforme assa (vermelha → marrom → preta) e o
prompt orienta a ação sem ensinar receita — espeto, tripé e a
diferença galho × galho seco estão no livro e no diário. Save
preserva carne espetada, carne no tripé e galhos cortados por
árvore. Closes em `preview-mao/v35-*.png`.

Na v12, escavar é de verdade (lógica pura em `src/animals.ts`,
`soilLayerAt`/`excavationHit`): o perfil do subsolo é do mundo,
determinístico pela seed — areia/terra por cima, terra dura e
cascalho no meio, pedra e rocha embaixo, com o teto da pedra
raso na costa rochosa/encosta e fundo na areia, e bolsões de
pedra enterrados. Cavar só revela as camadas: a parede do
buraco mostra as faixas por profundidade e o fundo ganha a cor
da camada em que parou. A fatia é de um palmo (0,25 m): mirar
um ponto escava naquele ponto, mirar a PAREDE escava atrás
dela, na direção
mirada — aprofundar, alargar e abrir passagem lateral são o
mesmo gesto (passagem é trincheira aberta, sem teto: o mundo é
heightfield, limite declarado). Quanto mais fundo, mais duro:
camada dura racha em vários golpes, com partículas do material,
prompt com o nome da camada e o progresso, ritmo e desgaste
pela dureza. Pá tira areia/terra; cascalho/pedra/rocha só a
picareta continua — revezar é regra do material, ferramenta
errada bate e não tira nada (pá raspando pedra desgasta à toa).
Fatia de pedra rende pedra na mochila, cascalho às vezes.
Limites: 3,0 m abaixo da superfície original, piso nunca abaixo
de −0,35 m (lençol d'água na praia), até 900 golpes salvos. Soterrado tem profundidade própria (0,5–1,25 m) e só
aparece escavando até ela; aterrar por cima esconde de novo.
Fosso de 1,0 m+ continua prendendo bicho pequeno (poço ou
trincheira, pela profundidade sob os pés), parede escavada se
sobe escalando devagar, não andando. Closes e simulação em `preview-mao/v36-*.png` / `v36.ts`.

Na v14, a escavação foi reformada a pedido do Thiago (buraco
muito quadrado, abrupto e pesado): nada de grade de células com
parede/fundo próprios. Cada fatia removida é um GOLPE salvo
(posição, raio de 1,8 m, profundidade) e a depressão é o
máximo dos golpes com curva suave de queda — fundo arredondado,
quina viva nenhuma, trincheira de fundo contínuo ao cavar em
linha. O buraco é só altura menor nos vértices da malha do
terreno que já existe, colorida pela camada do subsolo naquela
profundidade; colisão, apoio e bicho leem a mesma altura, sem
grade para consultar (índice espacial de golpes por trecho de
2 m). Só o entorno do golpe recalcula: vértices únicos num raio
pequeno (a malha facetada repete cada vértice — calcula uma
vez, escreve nas cópias), altura-base guardada sem reavaliar o
relevo analítico, cor da camada com cache por trecho/faixa e
normais só dos triângulos tocados. Save enxuto guarda os golpes
compactados e reconstrói ao carregar; buracos das grades
antigas (1,4 m e 0,7 m) migram para golpes no mesmo centro e
profundidade, sem perder o que foi cavado. Tudo que dependia
da escavação continua sobre a mesma depressão: cavar na
parede/passagem lateral, pá × picareta por camada, soterrado,
fosso, aterrar (reduz o golpe que mais contribui no ponto),
objeto sem apoio caindo, cone de raiz e desabamento por base.
Custo medido na bancada v38 com 200 marcas abertas: golpe
mediano de 5,17 ms (v13, reconstruindo paredes de todas as
células) para 1,82 ms na v14 (consulta de depressão 2,0 → 1,4 µs).
Closes em `preview-mao/v38-*.png` / `v38.ts`.

Na Camada 5 · v1 (Parte 1 do aparato fixo evolutivo aprovado
pelo Thiago), entram troncos físicos e o pátio. Tronco em três
tamanhos com peso: galho comprido (1,7 m, 3 kg) carregável na
mão, tronco médio (3,2 m, 18 kg) no ombro andando devagar
(fator 0,55) e tronco grande (5,2 m, 55 kg) arrastado pelo chão
(fator 0,38, ponta riscando a terra). Mãos ocupadas guardam
ferramenta/concha. Árvore derrubada deixa troncos de verdade no
chão (grande + médio, ou médio + galho), além de troncos caídos
determinísticos pela mata; machado corta tronco em pedaços
menores (grande → dois médios, médio → dois galhos, galho → 2
madeiras; progresso do corte persiste). Tronco pousa no terreno
e na terra mexida (cai se escavar embaixo, acompanha aterro),
é sólido para jogador e bicho e serve de degrau/plataforma. O
pátio do aparato é a base fixa: kit de 4 estruturas + 2 pedras + 1 corda
na mochila, lugar escolhido com prévia verde/vermelha em chão
firme e nivelado fora de água/mato/buraco (raio 4,2 m, terra
batida, pedras, estacas com corda e trilhos da pilha); dentro
dele, E empilha (25 vagas em fileiras/camadas) e da pilha só
sai o tronco do topo. Sons novos amarrados ao evento real, na
mistura aprovada: pegar, arrastar pela distância, pousar,
cortar, empilhar e armar o pátio. Tudo persiste no save
(`layer5`); save antigo ganha os troncos iniciais uma vez.
Estrutura de elevação, roldana, cobertura e experimento de
encaixe livre são as partes seguintes — sem fome/sede nesta
camada.

Na Camada 5 · v2, as duas abordagens juntas: a ilha reduz da
triplicada para o dobro da original (raio 285 → 190 m, costa
124–180 m, terreno 520 m, área ~4× a original; 688 árvores, 373
pedras, 583 fontes, fauna de 62) e entra streaming por raio de
verdade — bloco de vegetação/fonte fora do raio sai da cena,
dentro desvanesce por dissolução estável na faixa final do raio
(árvore/pedra marco 340 m, galhos 150 m, grama 78 m, mato 68 m,
flores 85 m, fontes 68–105 m conforme o tipo); bicho fora de
175 m dorme sem simular/desenhar e acorda a 165 m, preso e
carcaça nunca dormem. Névoa discreta de tempo limpo no padrão
(160/460 m): só ofusca o distante, sem parecer neblina, e o
desvanecimento cabe nela sem nascimento visível. Alteração do
jogador (buraco, monte, construção, pilha, carcaça) continua
salva inteira e reconstruída ao voltar de qualquer distância.
Save da triplicada acompanha ×2/3 e o da original ×2, mesmo lugar
relativo, incluindo troncos e pátio. Bancada SwiftShader no
spawn olhando a mata (relativa): 0,72 → 0,88 fps; depois,
241.070 triângulos/953 chamadas no quadro medido. Close em
`preview-mao/v54-depois.png`; bancada `preview-mao/v54.mjs`.

Na Camada 5 · v3, desempenho pela densidade primeiro: ilha de
190 → 160 m de raio (costa ~104–152 m) e contagens caindo mais
que a área — árvores 688 → 430, pedras 373 → 235, grama+mato
8.520 → 4.500, flores 640 → 340, fontes 583 → 393 e fauna
62 → 48; manchas densas preservadas, clareira/orla mais limpas.
Save migra por layout 7 (×16/19 do dobro, ×32/57 da triplicada,
×32/19 da original), preservando construções, terra mexida,
troncos e pátio no lugar relativo. Entra clima estrategicamente
leve: névoa vira tempo por hora/lugar — ondas de calor distantes
ao meio-dia limpo, poeira dourada no entardecer, névoa baixa
noturna mais fechada perto do mar/mata que no alto seco — e
chuva determinística pelas horas do jogo que fecha, aperta,
alivia e passa, com gotas/respingos baratos só ao redor do
jogador, cortina limitando a visão, céu fechando, vento, terra
molhada escurecendo e secando, fogueira fraca apagando sob chuva
forte (combustível guardado) e sons de chuva/trovão distante/
vento amarrados ao evento real. O streaming acompanha a
visibilidade: marcos de 500 m ficam sempre além do que a
condição deixa ler; calor/chuva encurtam o raio e aliviam junto.

Na Camada 5 · v4, meio-termo e gerenciamento amortizado: ilha
de 160 → 120 m de raio (costa ~78–114 m), conteúdo proporcional
à área — árvores 242, pedras 132, grama+mato 2.530, fontes 221,
fauna 36 — e save migra por layout 8 (×0,75 do layout 7,
×12/19 do dobro, ×8/19 da triplicada, ×24/19 da original),
preservando construções, terra mexida, troncos e pátio no lugar
relativo. Nenhum custo de gestão cai num quadro só: troca de
bloco de streaming entra em fila com orçamento por quadro (perto
troca na hora, longe espera dentro da névoa), vegetação e fontes
atualizam em rodízio de conjuntos, clima recalcula a 4 Hz,
sombra nunca redesenha no quadro da troca de bloco, rebrota da
casca refaz em fatias e alocação pequena sai do caminho do
quadro. Bancada SwiftShader no spawn olhando a mata (relativa):
0,92 → 1,16 fps, pior quadro 1.583 → 1.283 ms, 217.720 →
177.760 triângulos e 872 → 783 chamadas. Close em
`preview-mao/v56-depois.png`; bancada `preview-mao/v56.mjs`.
Bancada SwiftShader no mesmo spawn: 241.070 → 217.720
triângulos, 953 → 872 chamadas, 0,91 → 1,12 fps relativos.
Closes em `preview-mao/v55-*.png`; bancada `preview-mao/v55.mjs`.

Na Camada 5 · v5, ataque medido ao travamento restante, item a
item: sombra com âncora quantizada de 13 m e redesenho raro
(só ao sair de 26 m dela ou o sol andar 0,08 h, no máximo a
cada 4 s), alcance padrão 70 → 52 m; terreno em pedaços com
LOD por distância (detalhado < 72 m, simplificado > 88 m com
saia na borda; pedaço com terra mexida nunca simplifica, casca
intacta); bicho longe dormindo mais cedo (108/116 m) e tick
mais espaçado (10/5/2,5×/s, perto e urgente em tempo real);
resolução dinâmica descendo em 0,45 s de aperto, dois degraus
de uma vez no travamento feio e sem ignorar quadro acima de
250 ms — era esse descarte que impedia descer justamente
quando travava. Bancada SwiftShader no spawn olhando a mata
(relativa): 1,08 → 1,33 fps, pior quadro 967 → 800 ms,
179.328 → 167.096 triângulos, 792 → 775 chamadas, resolução
descendo a 0,50 sozinha na bancada. Close em
`preview-mao/v57-depois2.png`; bancada `preview-mao/v57.mjs`.

Na Camada 5 · v6, volta ao raio original validado por decisão
do Thiago (ainda travava um pouco no aparelho dele): ilha de
120 → 95 m (costa ~62–90 m), mantendo densidade, streaming,
amortização, clima/chuva, sons e todas as otimizações recentes.
Conteúdo proporcional à área (×0,63) — árvores 152, pedras 83,
grama+mato 1.586, fontes 139, fauna de volta aos 31 originais,
soterrados 9 — pontos do livro reposicionados e save migra por
layout 9 (×19/24 do layout 8, ×19/32 do 7, ×1/2 do dobro,
×1/3 da triplicada, ×1 da original), preservando construções,
terra mexida, troncos e pátio no lugar relativo. Bancada em
`preview-mao/v58.mjs`; closes `preview-mao/v58-*.png`.

Na Camada 5 · v7, billboarding aprovado pelo Thiago: nuvens
deixam o sólido facetado e viram vapor em sprites macios
sempre encarando o jogador (5 tufos por nuvem, densidade
adaptável ao ângulo — denso de frente, fino de raspão),
mantendo a inteligência de antes (nascer além da visão, vento
por altura, coesão fundindo ao encostar, dispersão por
cisalhamento) e nuvem baixa rara/alta o bastante para não
entregar o truque. Objeto distante dentro do raio de instância
vira impostor com a imagem dele — árvore, pedra média/grande,
cabana, naufrágio, caverna, abrigo, mesa, fogueira e pátio —
perto volta a modelo, troca desvanecendo por semente na faixa,
sem pop; bicho fora disso. Impostor tinge pela hora (noite
apaga, entardecer esquenta) e estrutura esgotada/desabada não
volta como imagem cheia. Menu de Opções ganha distância
(30–160 m) e qualidade (50–150%) do billboarding, salvas e nas
predefinições; regra do Thiago: com a adaptação dinâmica
ligada, os ajustes manuais de desempenho ficam desabilitados
no menu — visíveis mas travados, quem manda é o dinâmico
(resolução, nitidez, sombra, distâncias, névoa, ambiente e
billboarding apertam/afrouxam pelo degrau de resolução:
billboard 82 m/115% com folga → 42 m/65% sob pressão) — e
desligando, os manuais guardados voltam a valer exatamente
como configurados; som, campo de visão e brilho são gosto e
continuam do jogador. No mesmo lote, regra dele para os
bichos: nascimento/reciclagem só em espaço livre conferido —
fora de pedra, árvore, construção e naufrágio e sem corpo
sobreposto a outro bicho (altura conta: ave sobre o porco não
sobrepõe); quem nasceu dentro muda para o chão livre mais
perto. Movimento desvia de construção e naufrágio como já
desvia de pedra e árvore, inclusive fugindo: abrigo em pé
(águas/fundo sólidos, boca livre), estacas/trilhos do pátio e
pedras da caverna entraram no colisor do bicho, corpo vizinho
também é sólido no rumo e a separação impede ficar dentro do
outro. Simulação de fuga em grupo contra parede de construção
+ casco: zero atravessamento, zero sobreposição, grupo
contornando. Billboard é visual sem evento novo, então sem som
órfão; sons existentes preservados. Bancada SwiftShader no
spawn olhando a mata (relativa): triângulos 150.678 → 124.630
(−17%), chamadas 713 → 636 (−11%), fps saturado sem leitura
confiável na bancada; closes de céu dia/entardecer/noite e
menu travado em `preview-mao/v59-*.png`, bancada
`preview-mao/v59.mjs`. Sensação no aparelho aguarda o olho do
Thiago.

Na Camada 5 · v8, fundo do mar por proximidade (defeito
apontado pelo Thiago: do alto da ilha o fundo aparecia dividido
em blocos sob a água transparente). O leito desce gradual
afastando da costa — raso costeiro como sempre perto da linha
d'água (concha, soterrado na areia rasa e cardume intactos),
fundo de verdade longe (até ~12 m na areia, 14 m na rocha) —
e a cor/transparência da superfície lê a profundidade real da
costa assimétrica: raso claro deixando ler areia e peixe, fundo
fechando antes de o leito precisar aparecer. Geometria do
fundo separada da terra em cada bloco do terreno (detalhado e
LOD): fora d'água só raso perto do jogador instancia, fundo
longe/fundo nem entra no desenho; nadando/submerso o leito
instancia ao redor e desvanece na distância que a água turva
limita, voltando conforme desce perto dele, sem bloco visível
nem nascimento percebido. Peixe acompanha o leito mais fundo;
nado, mergulho, corrente e limite do mar aberto leem a mesma
profundidade analítica. Sem evento novo, sem som órfão.
Bancada `preview-mao/v60.mjs`, closes alto/praia/submerso em
`preview-mao/v60-*.png`; sensação no aparelho aguarda o olho
do Thiago.

Na Camada 5 · v9, nebulosidade e chuva das nuvens (pedido do
Thiago): taxa de nebulosidade determinística pelas horas do
jogo — limpo, parcialmente nublado e nublado se sucedem
devagar, cobertura do céu coerente com a taxa (limpo poucas
nuvens leves, parcial metade do céu, nublado todas, maiores
e mais baixas), sol ofuscado e calor tremulando só em tempo
limpo quente. Nuvem tem densidade própria: clara é vapor
leve e branco; densa escurece (base mais escura que o topo),
achata e baixa a base conforme carrega água. Chuva só cai de
região do céu com nuvem densa: cada nuvem carregada vira
célula móvel com cortina visível sob ela, deslocando-se com
a nuvem e o vento; gota e respingo só existem sob a célula
(máscara no shader e na amostragem), jogador entra e sai da
chuva andando com borda legível, som e névoa da cortina só
para quem está sob ela, fogueira só molha/esfria/apaga sob a
cortina e trovão só com frente densa por perto. Terra
molhada e streaming pelo clima como antes. Bancada
`preview-mao/v61.mjs`, closes limpo/parcial/nublado/chuva em
`preview-mao/v61-*.png`; sensação no aparelho aguarda o olho
do Thiago. No mesmo lote, tela de menu inicial ao abrir o
jogo, com a identidade visual da ilha sobre o mundo vivo
montando atrás (carregamento não trava, mundo pausado):
Iniciar — Continuar quando há save, de onde parou —,
Configurações gerais e do jogo (mesmos controles, acessíveis
do menu e de dentro do jogo), Novo jogo pedindo confirmação
antes de apagar o progresso (configurações preservadas) e
Sair do jogo; sair de dentro do jogo volta ao menu inicial
gravando o save. Sons de interface amarrados ao clique.


Na Camada 5 · v10, aves de corpo deitado e percepção aguçada
(pedidos do Thiago): gaivota e garça voam com o corpo
horizontal alinhado à direção do voo, pescoço e cabeça na
linha do corpo — o pescoço em S da garça dobra para a frente
e o bico-lança continua horizontal — e patas estendidas para
trás (as pernas longas da garça passando da cauda). A postura
transiciona com taxa limitada: decolando o corpo deita ao
subir, pousando volta a ficar em pé ao descer, sem teleporte
de pose; asa bate/plana a partir da postura deitada e a
borboleta mantém o corpo horizontal no que couber. Percepção
de ave mais aguçada que a dos terrestres, em voo e pousada,
continuando processo: gaivota alcance 24 → 36 m e cone total
147° → 186°, garça 27 → 40 m e 154° → 181°, olhar varrendo
mais largo e mais seguido (taxa de virada 3,4 → 5,2 rad/s),
identificação mais rápida (a 14 m, pior temperamento, gaivota
0,95 → 0,43 s e garça 0,80 → 0,40 s; porco 2,9 s e cabra
2,5 s no mesmo ponto) e atraso de resposta 0,05–0,34 →
0,03–0,22 s. Atrás do cone continua sem perceber e sem
fugir sem ver. Sem evento novo, sem som órfão. Bancada
`preview-mao/v62.mjs`, closes de lado em pé/decolagem/voo/
pouso em `preview-mao/v62-*.png`; sensação no aparelho
aguarda o olho do Thiago.


Na Camada 5 · v11, bichos com colisão de verdade e subida em
bicho maior (pedido do Thiago): todo bicho vivo é corpo
sólido para o jogador e para outro bicho — jogador não
atravessa nem fica dentro de bicho, bicho contorna o jogador
no chão e companheiros continuam se separando sem sobrepor;
ave voando e peixe são esfera no corpo, sem parede invisível
no chão embaixo deles. Porco, cabra e tartaruga têm dorso
elíptico orientado pelo rumo, com topo abaulado: pular ou
subir de pedra/encosta pousa em cima, andar contra a lateral
continua barrado, fora da elipse não há apoio e cai. Em cima,
o jogador acompanha o bicho andando e virando (deslocamento
local preservado), pode andar sobre o dorso e pular para
sair. O peso é percebido pelo tato, fora do cone de visão,
mas a resposta é do indivíduo: sai andando assustado no
atraso de reação dele, sacode em rajadas conforme o
temperamento, tenta fugir para a frente do corpo com o peso
freando velocidade e curva, e o equilíbrio de quem está em
cima drena com velocidade, curva, sacudida, borda do dorso e
andar sobre ele — disparou/sacudiu demais, derruba para o
lado; tartaruga lenta tolera bem mais. Cair também ao sair
da elipse, ao bicho morrer, prender no fosso ou entrar em
água funda. Sons novos amarrados ao evento, na mistura:
`bicho-subir` (baque do peso + voz real de porco/cabra ou
casco da tartaruga), `bicho-peso` (sacudida com voz urgente)
e `bicho-cair` (escorregão do dorso; o baque no chão continua
a aterrissagem pelo solo), sem passo fantasma enquanto
carregado. Bancada `preview-mao/v63.mjs`: porco carregou
4,25 s/16,8 m, cabra 3,68 s/15,0 m e tartaruga 15,7 s/8,7 m
até derrubar, com sacudida máxima 0,9/1,0/0,5; colisão no
chão distância mínima 1,115 m (necessário 1,085 m) e
bicho×bicho 1,606 m (necessário 1,576 m), zero sobreposição;
closes do dorso em `preview-mao/v63-*.png`. Sensação de subir,
equilíbrio e leitura da sacudida no aparelho aguardam o olho
do Thiago.

Na v25, a ilha foi triplicada nas dimensões lineares (raio
95 → 285 m; terreno 260 → 780 m; área ~9×), mantendo relevo,
biomas e densidade regional legíveis: 1.548 árvores, 840 pedras,
1.310 fontes de recurso, 24 soterrados e fauna de 31 → 93 bichos
espalhados por habitat/grupo, sem reciclagem que esvazie o outro
lado da ilha. Naufrágio, cabana e caverna foram reposicionados na
escala nova (livro continua sorteado pela seed, páginas nos outros
dois), spawn/vista inicial mantêm sinal de vida e a névoa padrão
passou a 120/520 m. Grades espaciais e culling por blocos/tiles
seguram as varreduras quentes; na bancada SwiftShader (relativa,
não aparelho real), construir céu+terreno+vegetação+recursos levou
14,6 s e as vistas medidas ficaram em 118.826 triângulos/317
chamadas no spawn olhando a mata, 39.588/90 olhando o mar e
134.646/255 no interior. Save antigo migra: inventário,
ferramentas/partes, descobertas, livro/páginas e componentes de
naufrágio/cabana preservados; construções, terra mexida e carcaças
acompanham ×3 para o mesmo lugar relativo e reassentam na altura
nova (terra sem escalar raio/profundidade/volume). Estado por
índice de fonte/árvore/pedra/soterrado, objetos deslocados e
colapso salvo da cabana resetam no layout novo. Modelagem da
fauna viva ganhou marcas de silhueta/proporção por espécie e a
carcaça sem couro/depenada e o esqueleto passaram a ser
específicos do bicho (quilha e cotos nas aves, presunto/ombro no
porco, chifres/barba na cabra, pescoço em S na garça, cauda longa
no lagarto, casco ósseo na tartaruga, espinha/leque no peixe,
carapaça vazia no caranguejo), sem mudar ordem/rendimentos.
Sons novos na mesma mistura: passo por distância real com passada
fixa — cadência ~2,24 passos/s andando e ~3,90 correndo, mesma
razão da velocidade, intensidade e timbre pelo ritmo e pés
alternando panorama; aterrissagem com prioridade sobre
andar/correr (sem passo por cima ao tocar o chão), força pela
altura da queda e timbre pelo solo; fundo sem loop percebido, com
base derivando devagar e acontecimentos irregulares de onda,
folhas, rajada e bicho distante escolhidos pelo lugar, sem repetir
o anterior quando há alternativa. Closes em
`preview-mao/v51-fauna.png` e `preview-mao/v52-spawn.png`;
bancadas `preview-mao/v50.mjs`, `v51.mjs` e `v52.mjs`.

Na v24, efeitos sonoros na mistura escolhida pelo Thiago
(ambiente e bichos reais livres; impactos, passos, escavação e
interface gerados por código), cada som amarrado ao evento real —
passo por distância e solo, impacto por material, coleta,
construção e falha sem dica, fogo acendendo/crepitando por
distância/apagando, carne assando com chiado/pronta/queimou,
mar/mata/vento cruzando conforme o lugar, bicho só em mudança de
estado pela posição, água na concha e beber, cavar pá/picareta
por camada, monte assentando, mochila/livro/página/diário.
Volume e ligar/desligar no menu de Opções, salvos; áudio só após
o primeiro gesto e falha de amostra vira silêncio, nunca trava.
Gravações reais CC0 embutidas (530.014 bytes de .ogg): mar
"Gentle Ocean Waves Loop" de kkenny101, mata "ambient_brazilianwoods"
de pa_909, fogo "Fireplace crackling" de cribbler, gaivota
"Seagull single call" de steaq, garça "Heron" de Aenimamusica,
porco "Pig - Grunt" de JarredGibb e cabra "Goats - Billy Goat
Bleat"/"Goat Bleat" de TheKingOfGeeks360 — todas do Freesound,
licença Creative Commons 0 conferida na página de cada som.
**Regra permanente do Thiago (vale da v24 em diante, todas as
camadas): a cada nova modificação aplicável, já adicionar o
respectivo efeito sonoro junto, amarrado ao evento real, na
mistura aprovada** — som novo entra no catálogo
(`src/sound-events.ts`), dispara do evento (nunca de
temporizador solto) e é conferido no registro da bancada.
Na mesma v24: pá ainda mais resistente (desgaste a 28% no solo
dela; pá base ~180 golpes em areia/terra, era ~143 na v23) e
modos de aumentar a resistência na construção de forma legível —
material/amarra melhores, excedente reforçando e auxílio
adequado combinam marcas nomeadas na parte ("ponta de metal +
fio talhado"), a mochila mostra integridade e resistência em
usos (~N golpes) e desmontar devolve as partes com o reforço
marcado. Medido: pá base ~180 → pá reforçada (tábua excedente +
cabo excedente + corda grossa excedente + auxílio) ~420 golpes;
adaga base ~45 → adaga de metal com cabo de madeira maciça,
amarra de corda grossa e auxílio ~124 usos. Sem dica de receita:
descoberta por experimento e livro, como antes.

Na v23, ajustes pedidos pelo Thiago após validar a v22: raio do golpe de escavação 1,8 → 1,15 m (fatia de 0,25 m: ~1,03 → ~0,42 m³, buraco cresce devagar e com controle, monte menor assentando ao lado), pá mais resistente (desgaste a 45% no solo dela; amarra dupla, parte que manda, ~64 → ~143 golpes em areia/terra) e tampar pelo monte — mirando o monte com a pá, E/botão TAMPAR devolve terra dele ao buraco vizinho na mesma proporção até tampar e o monte esgotar, clique continua cavando o monte para o lado e aterrar mirando o buraco continua igual.

Na v22, três correções relatadas pelo Thiago jogando: (1)
transições da grama borradas — cor do terreno por vértice
contínuo (variação por ruído do lugar, sem sorteio por face),
faixas largas de mistura grama→areia/terra/pedra e a casca
lendo a mesma cor contínua da malha, sem grade grossa nem
célula com floor; (2) borda e interior do buraco na casca
curva — a mesma superfície de continuidade do monte cobre o
buraco inteiro por dentro (parede, fundo e camadas expostas),
só visual, com física/interação nas faces ocultadas; alfa
desvanecendo no ombro sem contorno quadrado, malha original
afundando só depois que o alfa fecha (mais fundo dentro do
buraco, para nenhuma face quadrada furar), casca mais fina
(passo ~0,21 m), cache de cor da camada fino (0,25 m em vez
de célula de 2 m) e faixa de camada com transição suave; (3) monte assentado ao lado —
depósito com centro fora da pegada do buraco conforme o raio
que o monte terá, candidato com depressão sob centro/pé
perdendo para chão firme, monte fundido empurrado para fora
ao crescer e monte antigo salvo sobre o buraco assentando ao
lado ao carregar, volume conservado. Closes em
`preview-mao/v48-*.png`.

Na v21, correção do defeito relatado pelo Thiago na v19/v20:
a cada degrau que a resolução dinâmica descia, a tela diminuía
para a lateral inferior esquerda e a margem congelava com a
imagem anterior, empilhando retângulos. Causa: `SharpenPass`
redimensionava a `FramebufferTexture` mudando só
`image.width/height` + needsUpdate, o que não realoca a textura
na GPU (texStorage imutável, alocação só na primeira subida);
a cópia do quadro menor caía no canto inferior esquerdo da
textura antiga e o resto ficava congelado. Correção: textura
nova no tamanho certo a cada troca de degrau, antiga
descartada. Só o filtro foi corrigido. Bancada `preview-mao/v47.mjs` desce os
degraus em sequência dia e noite conferindo tela cheia sem
margem congelada.

Na v20, alocação da casca na ordem do Thiago e voo livre das
aves. Medido antes no barranco vivo (buraco de 2,25 m + monte,
bancada `preview-mao/v46-bench.mjs`): ~1,8–2,2 ms e 6,4–9,3 KB
de lixo por golpe. Depois: chave de bloco em inteiro
empacotado, cor por vértice em float direto no buffer, chave
da cor exposta também inteira, scratch pré-alocado reusado
entre golpes e reamostragem só da sub-região do golpe expandida
pela margem de influência — ~0,73–0,78 ms e 0,1–0,2 KB por
golpe, visual idêntico e sem costura nos closes
`preview-mao/v46-casca.png`. Upload parcial descartado
medindo: bloco de 6,8 m sobe barato inteiro e faixa por linha
custaria chamadas ao driver sem ganho apontado. Ave
(gaivota/garça) não nivela mais altura com o solo embaixo:
altitude absoluta referenciada ao terreno original suavizado
(passa-baixa), cruzeiro com térmica, subida/descida limitadas
e pouso no chão de verdade — sobre buraco de 2,25 m e monte de
0,93 m a altitude variou 19,07 → 19,36 m, sem copiar o chão.
Reação quase instantânea ao ver, inclusive em voo: olhar
varrendo em voo, identificação em fração de segundo dentro da
periferia do campo de visão (bancada: 0,37 s), atraso curto com
temperamento, tick em tempo real com o jogador se aproximando
e mudança de rota em curva legível com bank (virada de 142°
sem teleporte de direção). Atrás do cone continua sem perceber.

Na v19, filtro de nitidez estilo CAS na ampliação da resolução
interna (`src/sharpen.ts`): o mundo renderiza direto como sempre,
o quadro pronto é copiado para uma textura e uma passada de tela
cheia realça só a borda, com peso adaptativo pelo contraste local
e resultado preso entre o menor e o maior vizinho, sem halo.
Copiar o quadro pronto preserva exatamente tone mapping, cor do
céu/oceano e antialias; intensidade zero nem entra e o caminho
direto continua intacto. HUD, mochila e livro são DOM e ficam fora do
filtro, sempre nítidos. No menu, chave liga/desliga e deslizador
fino de intensidade (padrão ligado, 65%), persistidos no save.
Com o Ajuste dinâmico automático ligado, a intensidade efetiva
acompanha sozinha o degrau de resolução: cheia sem realce e
quanto menor a resolução interna, maior a fração da intensidade
configurada, em curva suave entre degraus. Dinâmico desligado,
vale exatamente a intensidade configurada em qualquer resolução.
Custo medido da passada isolada em 640×400 (cópia do quadro +
CAS, bancada em Chromium/SwiftShader): ~0,17 ms por quadro, uma
chamada de desenho sobre 256 mil pixels; no jogo inteiro a
medição por quadro da bancada é relativa ao render em software.
Closes baixa sem filtro × baixa com filtro × cheia em
`preview-mao/v44-*.png`.

Na mesma v19, superfície de continuidade visual sobre monte e
buraco (`EarthContinuityShell` em `src/island.ts`): geometria
nova apenas visual, malha fina de passo ~0,34 m só nos blocos de
~6,8 m onde a terra foi mexida, amostrada da mesma curva do
campo de alturas e escondendo pontas, quinas, vértices e arestas
das faces originais, inclusive na silhueta. A malha original
afunda só no visual embaixo da casca, porque a interpolação
grossa desvia mais de 1 m da curva na parede do buraco e furaria
a superfície; a casca fica 1,2 cm acima da curva, então objeto
pousado pela altura do campo não flutua nem afunda. Cavar,
colidir, pousar e volume continuam lendo o campo de alturas
como hoje, sem mudar nenhuma conta. Atualização localizada por
bloco, altura-base e cor-base do bloco guardadas; bancada v45
mediu 4 blocos/3.200 triângulos e atualização localizada na casa
de 1–3 ms em CPU de bancada, com pedra pousada na encosta do
monte conferida de cima, de dentro e de perfil em
`preview-mao/v45-*.png`.

Na v18, menu de opções gráficas bem personalizável dentro do
jogo (botão Opções, tecla O ou pela mochila), porque o embaço
da resolução dinâmica foi percebido. Cada opção perceptível tem
deslizador fino próprio (`src/graphics.ts` +
`src/graphics-menu.ts`): resolução interna 50–100%, densidade
de pixels 0,75–3×, brilho, campo de visão, qualidade da sombra
(desligada/256/512/1024/2048/4096), borda da sombra 0–10,
alcance da sombra, distância de vegetação/fontes 30–200%,
detalhe dos bichos, bichos terrestres longe, névoa começando e
fechando a vista, nuvens, brilho do oceano e estrelas. A
abordagem dinâmica atual tem chave explícita: ligada (padrão,
como na v17), a resolução escolhida é o teto e o jogo pode
descer degraus para manter a fluidez — é isso que pode embaçar;
desligada, vale exatamente o que foi configurado, sem o jogo
mexer sozinho, inclusive travar em 100%. Predefinições
Desempenho/Equilibrado/Qualidade/Máxima são só atalho que
preenche os controles, sem substituir o ajuste fino e sem
ligar/desligar o dinâmico. Tudo aplica na hora sem recarregar,
volta ao padrão por botão e persiste no save, sendo lido antes
de montar o renderizador para valer já na abertura. Otimização
invisível (blocos de corte, dirty flags, tick por distância,
quantização) não vira opção. Closes em `preview-mao/v42-*.png`.
Na mesma v18, montes e buracos suaves sem polígono a mais: o
monte deixou o perfil do buraco e virou cúpula de terra
assentada (cosseno levantado, derivada zero no topo e no pé),
nascendo mais espalhado e espalhando a base conforme o volume
cresce, para a altura ficar em ~38% do raio; o ombro do buraco
alargou. Na mesma malha, a deformação escreve normal suave por
vértice (gradiente do campo de alturas entre vizinhos) misturada
só onde a terra foi mexida — fora dela o facetado da ilha fica —
e a luz interpola entre vértices, sem linha dura em quina,
aresta, borda ou fundo; a transição de cor também suavizou.
Conservação intacta: integrais separadas de buraco e monte,
depósito/tirada pelo volume exato, monte antigo do save
espalha o raio uma vez na migração do bloco v3. Limite: a
silhueta continua amostrada nos vértices da malha (~1,37 m),
então monte muito alto ainda pode ler um topo macio de perfil.
Closes de cima, de dentro e de perfil em `preview-mao/v43-*.png`.

Na v17, sombra menor, resolução interna ajustável, simulação
longe em câmera lenta e dados arrumados — medido na bancada v41,
ficando só o que ganhou sem perda perceptível. Mapa de sombra
2048→1024 (tela grande) e 1024→512 (celular), um quarto dos
texels, PCFSoft borrando a borda; closes lado a lado
(spawn/mata/cabana/entardecer) sem serrilhado novo nem
vazamento. Resolução interna dinâmica (`src/resolution.ts`):
degraus de escala 1 → 0,85 → 0,72 → 0,60 → 0,50 sobre a
densidade base (pixels 100% → 72% → 52% → 36% → 25%), descendo
quando o quadro aperta de forma sustentada e subindo com folga
longa, com histerese, espera entre trocas e teto aprendido
anti-oscilação; HUD/livro são DOM e ficam nítidos, só o mundo
3D amplia suave. Simular longe em câmera lenta
(`src/simtick.ts`): bicho a menos de 35 m pensa em todo quadro
(percepção/fuga idênticas, dt intacto), 35–70 m a 15×/s,
70–110 m a 8×/s, além a 4×/s, sempre com o dt acumulado
(velocidade média igual) e fases espalhadas amortizando os
ticks pelos quadros; urgente (identificou, reagindo, fugindo,
preso, caindo) volta a tempo real. Custo de simulação na
bancada: 44,3 → ~39,3 ms/update. LOD de simulação por fluxo
não entrou: os 31 bichos com temperamento individual continuam
indivíduos, guardado para multidão/tribo. Dados: terra já era
SoA em typed arrays; SoA completo nos bichos foi medido e
descartado (objetos × typed arrays empatados com 31 bichos,
234 ms × 235 ms no microbench — fica para multidão), e as
colunas do agendador de tick nascem SoA. Quantização no save
da terra (bloco v2): posição int16 em ±256 m (erro máximo de
3,9 mm), raio/profundidade uint16 em 0–4 m, nascimento em
minutos; entrada de 22 → 14 bytes (200 buracos + 200 montes:
8.816 → 5.616 bytes), bloco v1 migra preservando tudo e o
próximo save sai quantizado. Normal não vai ao save, é
recalculada da malha. Instancing conferido: vegetação, fontes
e nuvens instanciados em blocos, estruturas em lote estático
mesclado, bichos individuais com partes mescladas. Closes em
`preview-mao/v41-*.png` / `v41.ts`.

Na v16, o desenho só desenha o que alguém vê — medido na
bancada v40 antes/depois, ficando só o que ganhou de verdade.
Antes: cada tipo de vegetação/recurso era um InstancedMesh da
ilha inteira e o terreno uma malha só, então o corte pelo
enquadramento nunca descartava nada (~483 mil triângulos e 360
chamadas no spawn, ~475 mil até dentro da cabana). Agora as
instâncias vivem em blocos espaciais de 58 m (`src/culling.ts`,
índice global intacto) com distância máxima por tipo (raiz
enterrada 48 m e sem sombra — eram ~89 mil triângulos de raiz
sob o solo; grama 78 m, mato 68 m, flor 85 m, recurso pequeno
92 m; árvore/pedra/bambu são marco e não somem), o terreno é
4×4 pedaços da mesma malha, grama/mato encolhem na GPU entre
52–72 m, as ~155 pecinhas de naufrágio/cabana/caverna viram
lote estático mesclado por material (173 → ~30 chamadas),
detalhe de bicho some além de 55 m e bicho terrestre além de
125 m. Portal suave: dentro da cabana/caverna a faixa da grama
aperta gradual para 22–38 m, sem piscada na porta. Baking do
que é fixo: oclusão de contato assada na cor do vértice (base
de tronco/pedra, pé de parede e interior das estruturas), sem
assar o sol, que anda com dia/noite. Dirty flags: mapa de
sombra só redesenha quando suja (âncora de 18 m, sol andou,
1 s), matrizes de objetos parados congeladas, visibilidade em
cache entre quadros próximos e HUD só reescreve quando muda.
Resultado no spawn: 483 → 377 mil triângulos e 360 → 393
chamadas; com a sombra em cache, 280 chamadas e 326 mil
triângulos nos quadros sem redesenhar sombra. Olhando para o
mar: 310 → 125 mil triângulos. Occlusion culling clássico e
PVS rígido foram descartados medindo: nesta ilha aberta, o que
sobra atrás de morro/parede já sai por bloco/distância, e a
consulta custaria mais que o desenho economizado. Closes em
`preview-mao/v40-*.png` / `v40.ts`.

Na v15, terra é conservada e o jogo ganhou relógio. Cavar uma
fatia mede o volume realmente removido e deposita o mesmo
volume num MONTE ao lado do buraco (mesma curva de queda, sinal
trocado); cavar dentro de outro buraco deixa o monte ao lado do
buraco interno, ocupando o compartimento — para aprofundar, o
jogador move a terra cavando do monte ou aterra devolvendo
volume dele. Terra não some da ilha. Monte em encosta escorre e
espalha (raio maior, altura menor, mesmo volume), perto da água
o depósito procura chão firme, e monte tem altura/colisão para
jogador e bichos pela mesma altura do campo. Cálculos de
buraco/monte/acontecimentos em valores NATIVOS em blocos
contínuos (`src/earth.ts`: colunas Float32Array/Uint8Array,
grade espacial de índices inteiros, nenhuma conversão para
texto durante o jogo) e o save da terra é o bloco binário
gravado como está (base64 só porque o localStorage guarda
texto; nenhum valor passa por JSON), com migração do save JSON
antigo ganhando monte ao lado de cada buraco. O resto do save
(inventário, construídos) continua JSON. Dia e noite pela hora
do jogo (`src/daynight.ts`): dia completo de 12 min reais,
nascer 6h/pôr 18h, crepúsculo, noite escura com estrelas e
luar fraco, névoa e oceano acompanhando, relógio discreto do
náufrago no HUD (HH:MM · período) e hora guardada no save.
Com as horas de jogo, terra mexida reverdece — só o verde da
textura voltando, e só onde o solo original tinha grama (areia
continua areia); monte em ~1 dia, parede de buraco mais devagar,
sem apagar a forma. Bicho reage ao ciclo: gaivota/garça recolhem
à noite, borboleta some na flora, porco/cabra andam devagar.
Closes em `preview-mao/v39-*.png`.

Na v13, apoio é de verdade (lógica pura em `src/support.ts`):
cavar embaixo de planta, pedra pequena, galho, flor, fonte
coletável, pedra do cenário, grama/mato/flor decorativa ou
bicho tira o apoio e o objeto cai solto — desce com a
escavação, tomba/rola para o fundo ou para a borda conforme o
formato (planta tomba sem rolar, pedra/concha rolam, galho
deita, matacão afunda e inclina), sem flutuar nem ficar preso
na célula. Bicho cai com gravidade, assusta e foge se der
(ave levanta voo; fosso fundo prende ao pousar); carcaça e
soterrado revelado também caem. Fonte que cai continua
coletável onde pousar e as porções renascem nela; item solto
coletado renasce no ponto original declarado e, se o buraco
continuar, cai de novo; pedra do cenário idem. Posições
pousadas persistem no save. Junto ao tronco, a base da árvore
é um CONE de raiz: o limite de escavação abre conforme desce
(0,62 m de raio por metro de profundidade) até o raio máximo
(2,15× a coroa) e só daí a parede pode descer vertical
encostada nesse raio — coroa e raízes radiais visíveis
acompanham o perfil na parede escavada, e o pedestal que sobra
tem exatamente essa rampa. Raiz lateral exposta na parede do
cone é material duro cortável com machado (rende madeira na
primeira fatia); a base em cone é intocável e a árvore continua
em pé — cortar raízes não derruba a árvore (derrubada continua
só pelo tronco). Casa/barraca abandonada e estruturas
colocáveis grandes (cabana, abrigo, mesa; fogueira pelo círculo
de pedras e tripé pelos três pés) seguem a regra do Thiago:
em pé enquanto duas ou mais pontas/apoios ainda estiverem
sobre o solo OU metade da base, em qualquer orientação, ainda
estiver sobre o solo — cavar embaixo de uma parede é permitido,
quem sustenta é o resto da estrutura. Com apoio parcial a
estrutura inclina/afunda um pouco para o lado sem solo e
continua utilizável (aterrar devolve a pose); sem base, desaba
com movimento legível e poeira, o jogador é empurrado para
fora da pegada, e vira escombro baixo atravessável: componentes
da cabana continuam coletáveis nos escombros (livro/página
pousa neles), mesa/abrigo viram escombros coletáveis que
devolvem recursos, fogueira apaga abafada mantendo pedras/
cinzas/combustível recuperáveis e tripé tombado volta para a
mochila com a carne. Desabamento é irreversível e persiste no
save; cerca e fogueira-ruína do quintal da cabana não tombam
junto com a casa. Closes em `preview-mao/v37-*.png`.

## Como rodar

```bash
cd ~/workspace/da-ilha-as-estrelas
npm install
npm run dev
```

Build de produção:

```bash
npm run build
npm run preview
```

## Controles

- Desktop: clique para capturar o mouse (ou arraste para olhar), WASD/setas
  movem, Shift corre, Espaço pula. Na água: vadear no raso, nadar no fundo
  (Shift = nado rápido, Espaço sobe, Ctrl/C mergulha).
- Celular: joystick virtual move, arrastar na tela olha, botões PULAR/CORRER
  (nadando viram SUBIR/MERGULHAR), COLETAR contextual e USAR com
  ferramenta equipada. F (ou botão) abre o painel da fogueira mirada;
  com espeto equipado e carne espetada, SEGURAR o clique/E/botão
  mantém assando sobre o fogo e soltar recua.
- Coleta com MIRA PRECISA: mire de verdade no item a até 2,7 m — E
  coleta no desktop, botão COLETAR no celular (só aparece com alvo bem
  mirado). Tolerância diminuída: alcance 3,4 → 2,7 m; ângulo de mira
  dot > 0,86 → > 0,94 (pedra do cenário 0,82 → 0,92); atalho de
  proximidade 1,3 → 0,9 m; no celular, antes dist < 2,6 m com
  dot > 0,15, agora dist < 1,7 m com dot > 0,55. Componente grande do
  naufrágio usa o raio angular dele, com piso dot > 0,90. Arbusto de
  fruta e tufo de fibra são fontes permanentes: colhe-se uma porção
  por vez e as porções renascem devagar.
- TODAS as pedras do cenário são coletáveis, por tamanho: pequena à mão;
  média exige ferramenta de impacto equipada (machado, martelo ou
  picareta); grande/matacão exige picareta. O prompt diz o que falta
  ("Matacão — precisa de uma picareta"). Cada golpe rende 1 pedra, a
  pedra encolhe (o colisor acompanha), só some ao esgotar e renasce
  devagar (6–10 min) longe do jogador — fonte ≠ rendimento. Média e
  grande COLIDEM conforme o tamanho atual (pequena não); o limiar
  antigo de escala 1,0 deixava as médias de 0,8–1,0 sem colisor.
  Média/grande também é PLATAFORMA: dá para pular sobre ela, pousar
  e ficar em cima conforme a altura atual (encolhe com a coleta);
  andar contra a lateral não teleporta para o topo. Copas das
  árvores COLIDEM (esfera por árvore, some ao derrubar): no chão
  passar sob a copa não é parede, pular/subir pedra para dentro
  dela colide. Mato não atravessa pedra: grama, mato baixo, arbusto
  e tufo que cairiam dentro de uma pedra nascem encostados na borda
  dela (empurrão determinístico, sem mudar a seed do resto). Grama
  tem 4 variantes de tufo (lâminas/altura/largura/inclinação e
  escala largura×altura por tufo, tons por bioma — verde vivo no
  baixo, fechado na mata, seco no alto) mais uma camada de MATO
  BAIXO rasteiro esparso (1.700 instâncias; tufos 1.500 — reduzidos
  de 3.000/2.600 para a flora nova entrar sem pesar) e uniforme
  cobrindo o chão; tudo
  instanciado e MALEÁVEL: shader dobra as lâminas para longe do
  jogador ao passar (uniform por quadro, custo zero de CPU).
- Arbusto de fruta é um pouco difícil de atravessar: dentro dele a
  velocidade cai a 42% no centro (tufo alto de fibra, 68%), com
  transição suave na borda, folhas balançando ao passar e velocidade
  restaurada ao sair — resistência, nunca parede. Vale andando e
  correndo, PC e celular.
- Flora variada (cores sem carnaval, fonte ≠ rendimento em tudo):
  fruta vermelha e FRUTA DOURADA (arbusto alto, 7 porções), fibra,
  ERVA (roseta baixa, 5 folhas — amarra leve/fraca nas receitas,
  tier da fibra; corda continua só de fibra; uso medicinal é
  futuro), BAMBU (moita na faixa baixa da costa, 5 colmos — cabo
  leve e resistente no lugar do galho, "cabo de bambu", também
  estrutura/lenha), FLOR coletável (canteiro, 4 flores coloridas —
  comida leve, sem receita) e flores decorativas não coletáveis
  (240, branco/amarelo/rosa/roxo/laranja). Árvores com madeiras e
  copas de espécies diferentes (clara/comum/avermelhada/escura;
  verde, verde-azulado, amarelado, avermelhado). Tudo colhe uma
  porção por vez, fonte permanente, renasce devagar longe do
  jogador e resiste à passagem como arbusto/tufo. Instâncias:
  grama 2.600→1.500 e mato baixo 3.000→1.700 compensam a flora
  nova (fontes+porções 406, flores decorativas 480) — total
  instanciado cai de ~7.951 para ~6.437.
- Pedra MÉDIA encolheu (fator visual 0,72: diâmetro ~0,9–1,6 m,
  topo 0,4–0,9 m) para ler como pedra que se quebra com impacto,
  não matacão; colisor, mira e plataforma acompanham o novo
  tamanho (pousar sobre ela continua). Grande não mudou.
- Mochila e construção: M/Tab ou toque no inventário. Selecione até 6
  tipos de item com quantidades (+/− por tipo) e CONSTRUIR — RECEITA
  DEFINE, EXCEDENTE REFORÇA (decisão do Thiago, estilo Minecraft): a
  combinação exata de quantidades por encaixe define o item
  (3 pedras + 2 galhos + 1 fibra = picareta; 2 + 1 + 1 = espada) e
  unidade acima da receita, no mesmo encaixe, reforça aquele
  componente (teto +3, retorno decrescente; o nome mostra, ex.:
  "Picareta · ponta reforçada +2"). Se o excedente completa outra
  receita exata, vale a receita exata. Tipo fora dos encaixes não
  entra. Mesmo encaixe, outro material = versão daquele material
  (metal no lugar da pedra, concha fraca no fio, corda/corda grossa
  no lugar da fibra, madeira no lugar do galho). O painel mostra só
  o que o jogador montou, sem revelar receita. Construção que falha
  NÃO dá dica do que falta: só "Não deu certo.", sem consumir nada.
  Descoberta é por experimento livre e pelo livro; descobertas vão
  para o diário com a receita.
- Construção à mão é LIMITADA: à mão só o simples — cordas, faca de
  pedra, faca curta de concha, adaga de pedra, fogueiras, martelo
  (este pede 2 cordas, recurso específico) e a própria mesa de
  trabalho (2 de tampo + 2 de pernas + 1 amarra, colocável no chão).
  Espada, machado, machado grande, lança, lança longa e abrigo pedem
  auxílio de corte (faca/adaga/espada/machado presente ou equipada)
  OU mesa de trabalho perto; picareta, picareta reforçada e martelo
  maciço pedem auxílio de impacto (machado/martelo/picareta) ou mesa.
  A mesa SUBSTITUI o requisito de auxílio (perto dela, até 3,2 m, o
  complexo sai sem ferramenta de auxílio), mas o auxílio continua
  dando resistência (cabo talhado etc.) e desgasta um pouco ao
  ajudar. Sem requisito: recusa sem consumir e sem dica.
- Resistência por auxílio/recurso específico: componente construído
  com auxílio ou material específico nasce marcado — "cabo talhado",
  "amarra de corda", "ponta de metal", "reforço de tábua" — e desgasta
  mais devagar. A marca e o desgaste acompanham a parte ao desmontar
  e reaproveitar.
- Ferramentas: teclas 1–6 ou toque na barra equipam; USAR é clique
  do mouse (pointer lock) ou E no desktop — dica e prompt dizem
  "Clique ou E" — e botão USAR no celular. Mão e antebraço low poly
  segurando a ferramenta no canto inferior direito (posição
  calculada do frustum — visível no celular em pé e no PC), com
  balanço ao andar e golpe ao usar: antebraço é segmento do cotovelo
  ao pulso encostado na palma, conjunto rígido no golpe (nada de
  braço ortogonal solto). Dedos são falanges segmentadas seguindo o
  arco ao redor do cabo: saem da palma, cruzam a frente do cabo e as
  pontas fecham atrás apontando para a palma, polegar cruzando a
  frente por cima (nada de arco de toro com o vão para a câmera). O viewmodel renderiza sempre por cima do
  mundo (transparente, renderOrder alto, sem profundidade/névoa):
  água e nuvens não cobrem a mão/ferramenta, nem de longe. Machado corta árvore aos poucos
  rendendo madeira (fica o toco, renasce devagar); adaga de pedra
  colhe fonte melhor; faca curta de concha corta fonte/corda/vela com
  a lâmina desgastando rápido (concha é cortante de baixa resistência
  e NÃO faz adaga — adaga é só de pedra; sozinha, a concha é
  recipiente: na água, encher vira "concha com água" e beber esvazia,
  sem sistema de sede ainda); martelo quebra pedra média; picareta
  quebra matacão; lança equipável e com golpe (caça é camada futura).
- Desgaste é DO COMPONENTE: cada componente tem condição própria
  (100% íntegro). Usar desgasta conforme o papel — fio/ponta e cabeça
  mais, amarra no meio, cabo menos —, material melhor dura mais e
  componente com marca de resistência dura mais ainda.
- Integridade de SEIS componentes: item construído registra até 6
  componentes (selecionar reforços extras — cunha, amarra extra,
  reforço de tábua — entra como componente de verdade). A integridade
  exibida (barra na barra de ferramentas e na mochila, com os
  componentes e seus % listados) é calculada de todos eles:
  integridade = Σ(peso do papel × quantidade × condição) /
  Σ(peso do papel × quantidade), com pesos lâmina/cabeça 3, cabo 2,
  amarra/reforço 1,5 e cunha 1. Não é mais só a parte mais gasta —
  mas componente que chega a 0% continua quebrando só ele (vira resto
  reaproveitável menor, ex.: pedra lascada a 12%) e os demais são
  recuperados com aviso; abaixo de 25% num componente o jogo avisa.
- Desmontar devolve cada componente COM o desgaste e a marca de
  qualidade que tinha: parte gasta não empilha como nova, fica marcada
  com a condição na mochila, e a construção consome as mais gastas
  primeiro — o cabo talhado e gasto do machado vira cabo talhado e
  gasto da adaga, nada volta novo. Corda trançada de fibra gasta
  nasce gasta. Fogueira desmonta recuperando pedras/cinzas/
  combustível (v10); abrigo ainda não tem desmontar.
- Fogueira, abrigo e mesa de trabalho criados são colocáveis pelo
  botão "Colocar aqui" (mesa tem colisão e dá para subir nela).
- Exploração: naufrágio, cabana abandonada e caverna existem sempre;
  o livro de receitas está escondido em um deles (sorteado pela seed,
  nunca de cara) e nos outros há páginas soltas. O naufrágio é
  ESCALÁVEL (rampa da popa até o convés, plataforma de verdade, laterais
  que só colidem abaixo do convés) e DESMONTÁVEL POR COMPONENTE, cada
  um com ferramenta específica equipada: tábuas do casco/convés, mastro,
  barril e caixa com machado; cordas e vela (rende tecido) com adaga ou
  faca curta; ferragens (metal) com martelo ou picareta. O prompt nomeia
  componente e ferramenta. Cada componente perde peças/encolhe aos
  poucos e some ao esgotar; colhido tudo, o naufrágio inteiro some —
  recurso finito de mundo, NÃO renasce. Estado por componente persiste;
  save antigo das pilhas migra descontando o já colhido. A CABANA
  abandonada tem telhado de duas águas com a cumeeira no topo (águas
  descendo para as laterais), é assentada sobre estacas acima do
  terreno mais alto da pegada — sem soterrar, porta com 2,1 m livres
  e degraus, interior entrável (mesa quebrada, toco de banco) — e
  colisão completa: paredes fileira a fileira (topo acompanha o que
  resta; parede baixa dá para pular por cima), vão da porta livre e
  telhado inclinado como plataforma (pousa sobre ele sem atravessar;
  de dentro, não teleporta para cima). A estrutura é EXTRAÍVEL por
  componente com a ferramenta adequada: telhado (fibra), toras das
  paredes, mesa e cerca (madeira) e piso (tábua) com machado;
  ferragens (metal) com martelo ou picareta; amarras (corda) com
  adaga ou faca curta. Cada componente perde peças aos poucos
  (paredes de cima para baixo, piso da frente para o fundo), os
  colisores acompanham, sem parede o telhado cede e desaba em vez de
  flutuar, e extraído tudo a estrutura some — recurso finito, NÃO
  renasce; a fogueira apagada fica como ruína. O livro/página que
  estiver na cabana desce da mesa para o piso e para o chão conforme
  a demolição, sempre coletável. Estado por componente persiste no
  save (save anterior = cabana inteira). Tudo persiste
  em localStorage, migrando saves anteriores sem apagar o inventário
  (adaga de concha antiga vira faca curta, sem perda).
- Livro físico: capa de couro, lombada, papel envelhecido manchado,
  letra à mão e desenhos das construções; a folha VIRA sobre a lombada
  (CSS 3D, frente e verso, sombra na virada), duas páginas em tela
  larga e uma no celular em pé. Vira com setas ‹ ›, toque nas bordas,
  ←/→ ou ARRASTANDO: a folha gira acompanhando o dedo/mouse e, ao
  soltar, completa a virada (passou de 35% ou deslize rápido) ou
  volta assentando. O livro aparece FECHADO e arrastar gira o
  objeto inteiro em 3D (capa, lombada, bloco de páginas e verso);
  abrir é só pelo botão "Abrir o livro" — aberto, arrastar volta a
  virar a página. "Fechar o livro" volta ao fechado girável;
  "Guardar o livro"/"Guardar a página" (sempre visível) e Esc saem
  direto para o jogo, sem perder a página recuperada nem onde parou.
  Página solta é folha única rasgada que gira arrastando em torno do
  EIXO VERTICAL CENTRAL dela, apenas girando no lugar (sem virada
  sobre a borda saindo da posição), nos dois sentidos; ao soltar,
  assenta na face mais próxima. O VERSO tem conteúdo próprio e
  legível por ponto — mapa torto da costa no naufrágio, contas e
  riscos na cabana, pegadas na caverna — nunca a frente espelhada.
  Recuperada, ela volta colada no livro com fita. Páginas rasgadas
  faltam de verdade.

- Receita define, excedente reforça (reformulação pedida pelo Thiago
  sobre a v11): tabela completa — corda 3× fibra; corda grossa
  5× fibra, 2× corda ou 1× corda + 3× fibra; fogueira 3× pedra +
  3× lenha; fogueira grande 5 + 5; mesa 2× tábua/madeira (tampo) +
  2× estrutura (pernas) + 1× amarra; abrigo 6× estrutura + 1× corda;
  abrigo reforçado 10× estrutura + 1× corda grossa; faca de pedra
  1× pedra + 1× galho (sem amarra); faca curta 1× concha + 1× galho
  + 1× fibra; adaga 1× pedra + 1× galho + 1× fibra; ESPADA (nova)
  2× pedra + 1× galho + 1× fibra (corte/colheita melhor que a adaga,
  modelo na mão, corta corda/vela/amarras); machado 2× pedra +
  2× galho + 1× fibra; machado grande 2× pedra + 3× galho +
  1× corda grossa; lança 1× pedra + 3× galho + 1× fibra; lança
  longa 1 + 4 + 1; picareta 3× pedra + 2× galho + 1× fibra;
  picareta reforçada 4× pedra + 2× galho + 1× corda grossa; martelo
  2× pedra + 1× galho + 2× corda; martelo maciço 3× pedra +
  1× galho + 2× corda. As variações grandes têm receita própria com
  quantidades maiores — um caminho só por item, sem duplicar com o
  reforço. Excedente reforça o componente (força sobe com retorno
  decrescente, desgaste cai, teto +3 por componente) e desmontar
  devolve receita + excedente com o desgaste. Item empilhável/
  colocável não guarda componente, então não tem reforço: quantidade
  exata ou a variação maior. Livro mostra as básicas com quantidades
  desenhadas (ícone com número); cada página solta traz uma variação
  (martelo maciço no naufrágio, espada na cabana, corda grossa na
  caverna); grandes só por experimento. Save migra sem apagar nada:
  itens antigos continuam existindo e usáveis, reforço novo persiste.
  Testes em Node: `npm test` (tests/construction.test.mjs).

- Lote v14 (observações do Thiago na v13): folha solta e livro sem
  nenhum texto meta na folha (só inscrições do náufrago; indicador
  de gesto fora da folha); mochila reorganizada em abas
  (Recursos/Ferramentas/Construir/Diário) com grade de células —
  cada item ocupa um espaço com ícone, nome curto e quantidade,
  item construído em célula própria com integridade/reforço,
  espaços vazios completando a grade, 4 colunas no celular em pé;
  concha-recipiente equipável na barra (e pela célula da mochila),
  mão em concha segurando, animação de mergulhar ao encher e de
  levar à boca ao beber (água some no meio do gesto), sem mexer na
  faca curta de concha; mão remodelada fora do vale da estranheza —
  pele com sombreamento suave e um tom só, palma arredondada com
  eminência do polegar, dedos grossos em cápsulas contínuas sem
  bolinha de articulação, polegar por cima, braço alinhado como
  aprovado. Save intacto (campo novo shellEquipped opcional).

Nuvens volumétricas de lóbulos low poly derivam com o vento, nascem e
reciclam só além da névoa, fundem-se ao se encostar e dispersam com o
cisalhamento/rajadas.

## Estrutura

- `src/config.ts` — seed e parâmetros centrais.
- `src/noise.ts` — RNG e ruído determinísticos.
- `src/island.ts` — altura do terreno, malha facetada, vegetação
  instanciada, árvores derrubáveis (toco/renascimento) e pedras do
  cenário coletáveis por tamanho (encolhem, colisor acompanha).
- `src/sky.ts` — céu, oceano, nuvens e luz.
- `src/player.ts` — jogador em primeira pessoa (desktop + touch).
- `src/items.ts` — lógica pura de itens/construção/componentes/livro
  (testável): experimento livre, auxílio, resistência e integridade.
- `src/book.ts` — livro físico: páginas, navegação pura testável e
  vista com virada de folha em CSS 3D (sem biblioteca externa).
  Regra da cadeia 3D: nenhum `filter`/`opacity`/`backdrop-filter`
  em `#book`, `#book-object` ou `.book-sheet` (nem inline via JS) —
  são propriedades de agrupamento, forçam `transform-style: flat`
  e quebram o `backface-visibility`, fazendo o verso da folha
  mostrar a frente espelhada (defeito da v8). Sombra em
  `box-shadow` das peças; escurecimento do giro em overlay nas
  faces via variável `--sheet-shade`.
- `src/exploration.ts` — naufrágio e cabana escaláveis/desmontáveis
  por componente (plataformas, colisores dinâmicos), caverna, livro
  e páginas.
- `src/resources.ts` — coleta (incl. pedras do cenário), inventário,
  construção (UI), ferramentas,
  colocáveis, HUD e persistência.
- `src/density.ts` — campo de densidade da vegetação: orla limpa de
  mato, transição suave, interior com manchas densas de mata e
  clareiras (ruído de baixa frequência + altura/costa, determinístico).
  Fontes coletáveis acompanham com piso (clareira tem recurso, só
  espaçado); spawn/naufrágio/cabana/caverna com clareira legível.
  Também é dono da forma da costa assimétrica: raio e arenosidade
  por ângulo (praia larga x costa rochosa sem areia), usados por
  terreno, cor, densidade, recursos, exploração e habitats.
  Arbusto/fonte/mato não sobrepõe tronco (afastamento mínimo,
  folga acompanha o tamanho da árvore) e assenta na normal do
  solo na encosta. Layout do mundo versão 4: save antigo descarta
  só o estado de esgotamento por índice/id (posições mudaram) e
  preserva o resto, reassentando colocáveis no relevo novo.
- `src/icons.ts` — ícones desenhados da interface (SVG inline por
  item/ferramenta/símbolo). Nenhum emoji na interface: emoji novo
  (galho/pedra) nem glifo tinha em aparelho antigo.
- `src/seabed.ts` — lógica pura do fundo do mar (v8): perfil
  de profundidade afastando da costa, faixa de desvanecimento
  e visibilidade do bloco de leito por proximidade/submersão.
- `src/climate.ts` — lógica pura do clima: ciclo de chuva pelas
  horas do jogo, calor/entardecer/noite úmida, visibilidade e
  escala do streaming.
- `src/weather.ts` — chuva visual leve: gotas em linhas e
  respingos só ao redor do jogador.
- `src/logs.ts` — lógica pura da Camada 5: tamanhos/peso dos
  troncos, corte em pedaços, vagas da pilha, veredito do pátio,
  repouso no chão e normalização do save.
- `src/campfire.ts` — lógica pura da fogueira como sistema:
  combustível por material, queima/cinzas, acender/abafar,
  região de armar, migração do save antigo.
- `src/support.ts` — lógica pura de apoio/queda/desabamento:
  regra das duas pontas/metade da base e corpo solto caindo.
- `src/roasting.ts` — lógica pura do assado por lados (espeto e
  tripé): tempos, virada, queima, pausa sem fogo, cor da carne.
- `src/geometry.ts` — mescla de geometrias simples.
- `src/billboard.ts` — nuvens de vapor e impostores distantes
  (árvore/pedra/estrutura) em sprites instanciados com textura
  procedural, troca desvanecendo por semente (v7).
- `src/main.ts` — montagem da cena e laço principal.
- `src/handview.ts` — viewmodel da mão + ferramenta/concha em
  primeira pessoa (extraído de resources.ts). Punho com dedos
  empilhados na frente do cabo e polegar curto, sem unhas (liam
  como ovais flutuantes); lâminas de pedra lascada extrudadas com
  borda serrilhada (adaga/espada/faca de pedra), faca curta com
  lâmina de concha sulcada, amarras de voltas finas de fibra em
  todas as ferramentas (sem rosquinha), concha-recipiente em
  leque inclinado com sulcos internos e água visível, mão por
  baixo sem cobrir a tigela. Conferido em closes renderizados
  (Chromium headless) em `preview-mao/` — página isolada
  `preview-mao/index.html` (?item=adaga|faca|concha|...&view=jogo|frente)
  e PNGs finais ao lado; visual no aparelho continua inconclusivo
  até o olho do Thiago.
- `src/armview.ts` — viewmodel principal: braço importado
  **PSX First Person Arms, de Drillimpact, licença CC0**
  (https://drillimpact.itch.io/psx-first-person-arms-free),
  enxugado por `scripts/enxugar-braco.py` (só braço direito,
  animações knife_idle/knife_hit_01/grab.R/relax, textura 256px;
  1.099.832 → 193.584 bytes) e embutido em base64 no HTML único
  (`src/assets/braco-direito.glb`). Ferramenta anexada ao osso da
  mão. O golpe de cada ferramenta anima gradualmente da
  **posição inicial à final configurada pelo Thiago no editor**
  (ferramenta, mão, dedos, cotovelo e ombro — levantar/abrir/
  girar) e volta, no tempo do golpe atual (ferramenta pesada,
  golpe mais lento); não "corrigir" os números dele. Picareta
  reforçada, martelo e martelo maciço, que ele não fez, foram
  completados por Muse no mesmo padrão (mais pesada = golpe
  mais amplo/comprometido). Repouso é o knife_idle congelado no
  meio do clipe — a mesma base do editor — e todos os deltas são
  absolutos sobre a base capturada (mão, dedos, ombro, cotovelo):
  nada gira sozinho e não há clipe genérico de golpe por baixo.
  O conjunto não gira/desloca por fora com o braço importado
  (deformaria a final dele); o balanço de andar continua sobre a
  inicial. Em retrato, o conjunto desce um pouco e puxa para a
  esquerda conforme o golpe avança, para o corte do ombro ficar
  fora do quadro. A concha segue o ajuste dele
  (`concha-thiago-2026-12-24-v2.json` + composição na tela com
  braço esticado, sem delta de braço). Profundidade real dentro
  do viewmodel (clearDepth uma vez por quadro): o punho cobre o
  trecho do cabo que ele segura e a parte interna dos dedos não
  aparece — sem depth, a ferramenta desenhava por cima da mão
  inteira. Se o GLB falhar, a mão procedural de `handview.ts`
  assume — nunca mão invisível. Closes inicial/meio/final em
  `preview-mao/v22-*.png` (página `preview-mao/v22.html`); o
  editor em `editor-encaixe/index.html` parte desses valores.

Na Camada 5 · v12, tempestades têm variação e o ano tem estações.
Calendário reduzido: estação de 6 dias de jogo (ano de 24 dias,
4h48 reais), HUD mostrando estação e dia dela (sem mês/ano/data),
save guardando dia/estação — base pronta para tribo, plantio e
colheita lerem o ciclo depois. Frentes sorteadas por janela de
6 h de jogo (3 min reais), determinísticas pela seed/hora, com
chances comparadas a clima tropical real: chance de chuva por
janela na tarde convectiva (14–19h) é primavera 52%, verão 73%,
outono 57% e inverno 34% (madrugada/manhã aliviam); quando
chove, a fatia de cada variação é — primavera: leve 42%, forte
28%, vento 16%, elétrica 14%; verão: 34/30/14/22; outono:
44/27/19/10; inverno: 56/24/15/5. Relâmpago, raio e trovão só
na tempestade elétrica: clarão iluminando nuvem e ilha, risco da
nuvem densa ao chão, trovão atrasado pela distância (÷343 m/s) e
bichos reagindo ao estrondo conforme distância e temperamento.
Estação também manda na nebulosidade, no calor tremulando, na cor
da vegetação e na atividade leve da fauna.

Ainda na v12, o lote de luz, lua, pesca e barco. Tocha (1 galho
seco/madeira + 2 fibra/tecido de mecha) e lampião rudimentar
(1 pedra + 2 conchas de cuba + 1 galho de alça + 1 fibra/tecido
de pavio) são construíveis por experimento e estão no livro;
queimam o combustível das próprias partes pelo sistema da
fogueira — tocha exposta dura ~3 min, lampião protegido ~6 min
com o mesmo material, excedente alonga e fibra/tecido alimenta
pela mochila. Clique acende: na fogueira pega na hora, sem fogo
é fricção demorada; chuva forte e água apagam a tocha, o
lampião só apaga mergulhando. Lampião fica no chão ou pendurado
no abrigo pela mochila e recolhe mirando nele. Uma luz pontual
econômica na mão (tremulando na tocha, estável no lampião) mais
a do lampião colocado. Lua com disco de manchas/crateras, halo
discreto e fases no ciclo de 12 dias do calendário reduzido
(estação = meia lua): nova junto do sol, crescente no céu da
noite, cheia nascendo ao pôr do sol e culminando à meia-noite;
o luar vem da direção dela com força da fase e da altura — lua
nova é noite escura de verdade. Vara de pesca (2 galhos/bambus
+ 1 corda de linha + 1 pedra de anzol, com auxílio de corte):
clique mirando água funda lança a boia, peixe belisca conforme
lugar, hora e clima (amanhecer/entardecer e chuva leve ajudam,
tempestade espanta), boia afunda com som e fisgar no tempo certo
rende peixe como recurso. Barco de troncos (5 tábuas/madeiras/
bambus + 2 cordas) é construção grande: só perto de mesa ou do
pátio do aparato, sem dica na falha. Coloca na água pela mochila,
embarca mirando nele, W rema com inércia (o casco desliza ao
soltar), A/D vira remando, S freia e dá ré, encalha na areia com
som e sai remando para trás ou desembarcando com E; tronco
segurado vai de carga no casco e volta à mão ao desembarcar.
Posição, encalhe e carga persistem no save. Sons de acender,
crepitar, apagar, lançar, beliscar, fisgar, recolher, remar,
casco e encalhar amarrados ao evento real.

Na Camada 5 · v13, construção com progresso, papel, caderno e
folha de projetos (desenho do Thiago). Na aba Construir há dois
modos: INVENTAR é o experimento livre de sempre, sem progresso;
PRETENDO CRIAR escolhe entre o básico e o já descoberto/lido sem
ver a receita — ferramenta não liberada fica oculta, começando
pelas básicas e abrindo conforme descobre — e o progresso sobe
conforme os recursos certos entram, mostrando quanto falta,
nunca o quê; item errado ou excedente além do reforço derruba o
progresso, e tentar construir incompleto ou outro produto falha
com o mesmo "Não deu certo." sem consumir. Perto de uma mesa de
trabalho, os itens colocados ficam guardados nela de verdade
(unidades com desgaste, modo e alvo por mesa, tudo no save; mesa
desabada devolve o guardado nos escombros). À mão é a mesma ideia
reduzida: seleção temporária e teto manual travando o complexo
antes de completar, sem dica — com auxílio presente ou na mesa,
o teto some. Sons de progresso subindo (tom conforme o
percentual) e de completar a 100%, no evento real.

Papel só nasce na prensa de papel, item exclusivo construível
(2 tábuas/madeiras de pranchas + 2 estruturas de pés + 1 pedra
de peso + 1 amarra, com auxílio de corte ou na mesa; está no
livro). Colocada no chão, a prensa guarda fibra em
processamento: mire e macere 3 fibras por folha, molhe com a
concha de água e prense — a pedra aperta, 45 s secam, e a folha
pronta se coleta mirando nela, com som de prensar e de papel
pronto. Caderno (3 papéis + 1 amarra na lombada) guarda receitas
completadas a 100%: anotar é escolha na aba Diário e consome
uma página em branco, com o desenho da combinação realmente
usada; papel novo adiciona página ao mesmo caderno (craftar
caderno de novo soma +3 páginas em vez de duplicar), com sons
de anotar e virar página.

Folha de projeto (2 papéis + 1 fibra) desenha o grande antes de
construir: jangada com vela (8 tábuas/madeiras/bambus de casco +
2 galhos/madeiras/bambus de mastro + 2 tecidos de vela + 3
cordas), barco a motor (10 tábuas/madeiras de casco grande + 4
metais de motor rudimentar + 2 metais de eixo/hélice + 2 cordas
+ 3 lenhas da caldeira) e espada longa (3 metais/pedras de
lâmina + 2 cabos + 1 corda grossa) — nenhum dos três sai por
receita simples no modo inventar. Desenhado o projeto, as
partes depositam na mesa ou no pátio do aparato e o progresso
sobe por partes; fora deles trava sem dizer o que falta.
Foguete está na folha como desenho futuro bloqueado, estrutura
pronta sem peças nesta ilha. Jangada coloca na água e navega a
vela (máx. 6,2 m/s); barco a motor tem casco maior que o barco
a remo, motor rudimentar a vapor/lenha (máx. 9,5 m/s), caldeira
abastecida pela mochila embarcado (galho seco 45 s, bambu 60 s,
madeira/tábua 90 s de motor) e consumo crescendo com a
velocidade — sem lenha, não acelera; sons de partida e ronco
conforme acelera. Espada longa é arma de projeto com alcance,
corte e dano acima da espada comum (pose do braço copiada da
espada configurada pelo Thiago, golpe um pouco mais amplo).
Projetos, caderno, receitas completadas e modo/alvo persistem
no save; save antigo migra sem perder nada.

Na Camada 5 · v14, segunda ilha navegando (pedido do Thiago).
Navegar para o norte a perder de vista: a névoa de mar aberto
fecha, a ilha atual sai de cena e é apagada da memória, e a
outra nasce além da névoa conforme o barco avança — nunca duas
ilhas carregadas. Inventário, caderno, livro, projetos e o
barco (com carga, combustível e tronco segurado) viajam com o
jogador; o save é dividido em jogador × cada ilha, então voltar
para o sul encontra a ilha antiga igual, pela seed e pelas
alterações guardadas nela. Fora da rota entre as ilhas, a
corrente do mar aberto segura o barco.

A segunda ilha tem o mesmo tamanho (raio de 95 m, costa de
62–90 m), forma e relevo diferentes, seed própria, menos
árvores (68 contra 152) e de espécies diferentes — pinheiros
em camadas e palmeiras de folhas em leque, com impostor
próprio —, menos bichos (19 contra 31) e mais casas: uma vila
como base para futuras melhorias, com dez casas entráveis,
praça com poço e bancas, caminhos, hortas cercadas, postes de
lampião e um porto de madeira ao sul para atracar o barco
(casco encostando no píer atraca com som, E desembarca no
convés). Não há naufrágio, cabana, caverna nem livro novo na
vila: o que o jogador já tem viaja com ele.

Mapa HUD provisório só para testes mostra as duas ilhas, a
rota entre elas, o porto e a posição do jogador. Sons novos
amarrados ao evento real: mar aberto ao cruzar, terra à vista
na chegada, atracação no píer, sino ao ler a placa do porto e
porta ao interagir com casa da vila.

Na Camada 5 · v15, travessia a nado (correção do Thiago: indo a
nado até a segunda ilha, chegava um ponto limite em que não se
movia mais). A causa era a corrente radial antiga do mar aberto,
que chegava a 3,2 m/s contra 2,6 m/s de nado e prendia o jogador
no ponto de equilíbrio (~141 m do centro), antes do meio do
caminho (250 m), com teto duro em 161 m. A corrente virou campo
por rota (seaCurrentAt em src/world.ts): no canal entre as ilhas
é contrária moderada (até 0,85 m/s) até o meio do caminho e
depois empurra para a ilha de destino; fora do canal empurra de
volta para a ilha com teto de 1,7 m/s, abaixo do nado já cansado
(~2,0 m/s) — em nenhum ponto a corrente iguala o nado, então não
existe ponto onde o jogador fica preso sem se mover. Nadar em mar
aberto cansa (até −22% de velocidade, descansando perto da costa
ou parado) e cruzar o meio do caminho nadando troca a ilha igual
ao barco: fade de mar aberto, inventário/caderno/tronco segurado
viajam, chegada nadando rumo à costa, sem barco nascendo. Fora do
canal, aviso diz para onde fica a outra ilha e o limite do mar
(305 m, o mesmo do barco) desliza ao redor em vez de parede seca.
Simulação ida e volta nos testes: costa → meio do caminho em
~105 s nadando normal contra a corrente e com cansaço no teto,
avanço líquido mínimo de ~1,18 m/s; chegada à outra costa em
~50 s com a corrente a favor depois do meio.

Na Camada 5 · v16, travessia contínua (pedido do Thiago ao ir
à segunda ilha e ver a tela de transição): sem fade, sem
recarregar a página. Ao sair da costa pelo canal, a ilha de
destino começa a montar em segundo plano, em fatias por quadro
com orçamento de poucos milissegundos (terreno, vegetação,
fontes, fauna, save e estruturas, tudo em geradores com
yield), deslocada 500 m além da névoa e invisível até ficar
pronta; mão/braço são herdados, sem reconstruir modelos nem
recarregar o GLB. Cruzando o meio do caminho, o mundo é
rebaseado: jogador, barco, troncos e inventário passam para a
ilha nova já montada, a antiga é apagada atrás da névoa e a
posição global não muda — ida e volta, de barco ou a nado.
Voltar para perto da costa descarta a pré-montagem. O oceano
passou a ler as duas costas (uniforms no shader), então a água
perto da vila tem a profundidade da costa dela. Sons de mar
aberto e terra à vista amarrados ao cruzar o meio e à costa
entrando na névoa.

Casas da vila com luz interna de verdade (observação do
Thiago: janela amarela acesa sem condizer com dentro): vão
real na parede com moldura, travessas em cruz e vidro fino.
De dia o vidro lê o céu (azul-acinzentado, sem emissivo); à
noite só acende casa com lampião interno de verdade — seis
das dez têm lampião pendurado visível e luz quente que
ilumina o interior ao entrar, as outras ficam escuras. Um
único fator de noite manda junto em vidro, emissivo e luzes;
postes da praça e do porto acendem igual, apagados de dia.

Árvores da ilha original refeitas no padrão das da ilha nova,
mantendo espécie diferente (pinheiro/palmeira continuam só da
vila): tronco com base larga de raiz, fuste afunilando e
bifurcação em dois fustes mergulhando na copa; copa em seis
lóbulos agrupados descendo até encostar no fuste, com duas
leituras (larga/baixa ou alta/estreita); cinco galhos de
alturas e inclinações variadas ligando tronco à copa;
impostor de longe redesenhado igual. Índices, colisores, toco,
corte/renascimento e save por índice intactos.

Na Camada 6 · v1, fome, sede e aparato evolutivo. Fome e sede
caem com o tempo e com o esforço real (velocidade, tronco
segurado/arrastado, nado e barco), e a sede também com o calor
do meio-dia. Ritmo declarado: parado, fome cheia esvazia em
~36 min e sede cheia em ~24 min; esforço máximo acelera a fome
em até ~1,85× e a sede em até ~2× antes do calor. Come-se pela
mochila: fruta +14 de fome, fruta dourada +22, carne assada
+42, peixe assado +34; carne crua rende +24 mas tem 42% de
mal-estar por 150 s, peixe cru +20 com 28% por 120 s e carne
queimada só +12, seca a boca (−6 de sede) e tem 18% de
mal-estar. Peixe agora assa no espeto e no tripé e vira peixe
assado, com cor própria. Bebe-se da concha ou de fonte: concha
de água doce +34 de sede, fonte/poço +46, chuva enche a concha
com água doce e o poço da praça da vila é fonte permanente;
água do mar é salgada, só +9 e com 22% de mal-estar. HUD
discreto sob o relógio mostra Fome, Sede e Corpo (este só
quando a saúde cai ou há mal-estar). Avisos em 35% e 16%,
barriga roncando com fome baixa, fraqueza gradual reduzindo a
velocidade até ~0,58× e tremendo a mira até ~0,012 rad; saúde
só cai com necessidade zerada ou doença e recupera comendo e
bebendo. No limite há desmaio, não morte seca: acorda no abrigo
mais próximo, na praça da vila ou no spawn, com fome/sede
mínimas e o inventário intacto; em barco/água o desmaio espera
sair do mar. Save guarda fome, sede, saúde, mal-estar e quantas
conchas são de água doce, viajando com o jogador entre ilhas.
Sons novos gerados por código, no evento real: comer por tipo,
barriga, fraqueza, desmaio, mal-estar, beber/encher na fonte e
na chuva. Livro ganha as páginas de fome/sede e do aparato.

O pátio do aparato cresce em sequência, na aba Construir perto
do pátio: estrutura de elevação (8 estruturas + 2 cordas + 2
pedras) libera a jangada com vela e o 2º andar do experimento;
roldana e guincho (6 madeiras + 1 corda grossa + 2 pedras)
liberam o barco a motor e o 3º andar; cobertura (6 tábuas + 6
estruturas + 2 cordas) libera a torre de vigia de projeto
(12 estruturas + 4 tábuas/madeiras + 3 cordas grossas + 2
pedras, colocável com escada e plataforma) e protege o
experimento da chuva. Visual 3D acompanha cada melhoria, com
postes nos cantos, pórticos/contraventamento, roda, corda,
gancho, guincho e telhado de duas águas, sem bloquear a pilha.

Experimento de encaixes livres: troncos reais da pilha, do chão
do pátio ou da mão entram no experimento (até 12) e são
posicionados numa grade 7×7, com giro de 45°, andar e junta
escolhida — só apoiado, amarra de fibra, corda, corda grossa
(material consumido e devolvido ao desmontar) ou encaixe
entalhado com ferramenta de corte. O painel mostra o cálculo
ao vivo e o teste aplica a consequência: apoio espalhado,
centro de massa sobre a base, qualidade das juntas, carga por
tronco e integridade do tronco decidem firme (≥72%), cedendo
(≥54%), entortado (≥36%) ou desabado. Ceder/entortar inclina e
desloca as peças; desabar derruba os andares de cima, perde a
amarra das peças caídas e o dano fica na integridade de cada
tronco. Chuva sem cobertura tira até 8 pontos de integridade.
Melhorias, experimento, status, integridade e dano persistem no
save da ilha; pátio antigo migra sem melhoria e sem experimento.
Sons novos gerados por código: erguer melhoria, roldana,
cobertura, encaixar, testar, firme, ceder, entortar e desabar.

Na Camada 6 · v2, chuva e raio ancorados no mundo: a célula de
chuva nasce sob a nuvem densa, na posição dela no cenário, com
raio pela pegada da nuvem e intensidade pela faixa da frente
naquele ponto — a frente atravessa a ilha com o vento, a cortina
anda junto da nuvem e afina com a distância, e o campo ao redor
do jogador só recicla nuvem longe (nada de chuva perseguindo o
jogador). Gota só existe sob a célula; som de chuva lê a cobertura
real sobre o jogador. Raio nasce da nuvem de verdade, com risco e
clarão na posição dela, clarão proporcional à distância e trovão
atrasado pela distância real (÷343 m/s), com panorama e reação dos
bichos quando o estrondo chega.

Ferramenta agora é com clique: clicar em qualquer lugar faz a
animação do golpe (com som do gesto) e só desgasta se acertar
algo — bicho, tronco, árvore, pedra, fonte, construção, chão.
Eficiência maior é limitada pela aplicabilidade: machado em
madeira, picareta em pedra, pá em terra, corte em galho/fibra;
ferramenta errada bate, desgasta mais e não rende. E continua
interagindo/coletando (recurso, escombro, carcaça, barco, poço,
livro, fogueira), e o prompt nomeia o gesto certo de cada alvo.

Bichos não atravessam construções, inclusive fugindo: casas da
vila (paredes, mobília, varanda e horta; a porta é livre para o
jogador e fechada só para bicho), porto (convés fechado para
bicho), praça, bancas e construções do jogador (mesa, prensa,
torre, abrigo, fogueira, pátio, troncos, lampião e embarcações).
O avanço do corpo é varrido em subpassos e desliza ao redor do
colisor; nascimento/reciclagem conferem espaço livre sem
sobreposição. Construção nova entra na grade dos bichos na hora.

Esc abre o menu (com o cursor travado, quem sai do lock é o
navegador e o jogo abre o menu nesse instante; Esc de novo ou
Continuar volta ao jogo). Ao fechar qualquer modal — mochila,
livro, fogueira ou gráficos — o cursor trava de volta na mira,
com novas tentativas após o cooldown do navegador.

Na Camada 6 · v3, modo criativo para testes, ativado pelo menu
inicial ("Modo criativo: desligado/ligado"). O save do criativo
é separado do normal (namespace próprio para jogador e para as
duas ilhas, marcado como criativo): ligar, jogar, recomeçar ou
apagar no criativo nunca lê nem apaga o progresso normal, e
voltar ao normal encontra tudo como estava. Alternar grava o
modo vigente, preserva as configurações e recarrega já dentro
do jogo.

No criativo, qualquer ferramenta, veículo ou item está liberado
na mochila sem custo: 99 de cada item empilhável (barco,
jangada, barco a motor, torre, prensa, folha de projeto, pátio
e todo o resto), as 18 ferramentas íntegras na barra e estoque
reposto sozinho conforme usa, coloca, desmonta ou quebra.
Receitas e projetos todos abertos: descobertas completas,
caderno com todas as anotações, livro e páginas liberados,
construção complexa e depósito de projeto em qualquer lugar,
sem depender de mesa, pátio ou melhorias do aparato (se houver
pátio, as melhorias constam completas). O foguete continua
sendo só desenho futuro: no criativo dá para desenhar e abrir o
projeto, mas as peças ainda não existem nesta camada — nada de
foguete fingido. Sem fome, sede ou desgaste no criativo: corpo
sempre inteiro, ferramenta nunca gasta e combustível de tocha,
lampião e motor não consome.

Voar é com 2 cliques rápidos na barra de espaço (no celular,
duplo toque no PULAR): o primeiro toque ainda pula, o segundo
rápido liga o voo; repetir desliga. Voando, Espaço/SUBIR sobe,
Ctrl/C ou DESCER desce, Shift acelera (horizontal e vertical),
sem gravidade, corrente, cansaço ou fraqueza, com colisão na
altura do corpo e teto alto de teste. Descer até o chão, uma
plataforma ou a superfície da água pousa e volta ao normal
(terra ou nado); desligar no alto volta à gravidade. Embarcado
não voa, e espaço com menu/modal aberto é da interface. Voar
pelo canal entre as ilhas cruza igual ao barco e ao nado, com
a travessia contínua pré-montando a ilha de destino. Selo no
HUD mostra o modo e o estado do voo; sons de ligar, desligar e
pousar nascem do evento real do voo.

Na Camada 6 · v4, correções apontadas pelo Thiago. A torre de
vigia ganhou telhado alto de duas águas na orientação certa:
cumeeira no meio (cerca de 5,5 m), águas descendo para os
beirais acima do guarda-corpo, apoios até a cumeeira e impostor
de longe acompanhando a altura nova.

No barco a motor, o leme é em pé atrás de uma cabine mais baixa
e mais para a proa: o olho fica acima do teto dela e enxerga a
proa e o horizonte, sem a cabine tampando a frente. Sobram
passagens laterais pelo convés ao redor da cabine.

Desembarcar de qualquer embarcação (barco, jangada ou barco a
motor) agora larga o leme e mantém o jogador SOBRE o barco,
livre para andar pelo convés, pular ou sair pela borda. A
embarcação mantém força e direção do movimento de antes do
desembarque e só perde velocidade pela inércia da água, pelo
encalhe ou pelo píer; o motor desembarcado continua girando e
queimando lenha enquanto anda. E sobre o convés volta ao leme;
pousar sobre um convés pulando da margem/pedra também adota a
embarcação. Travessia entre ilhas sobre o convés leva barco,
carga, combustível e velocidade junto; casco sozinho não cruza.
Sons novos no evento: largar o leme/pousar no convés e passo em
madeira andando sobre ele (ser carregado pelo casco não vira
passo fantasma).

Scroll do mouse troca a ferramenta da mão: rolar para baixo
avança e para cima volta, ciclando pelas ferramentas equipáveis
da mochila e pela concha-recipiente quando existe, com a mão
vazia no ciclo. O nome aparece breve no HUD, a barra acompanha
e o som de troca nasce do evento. Com modal, menu ou livro
abertos o scroll é da interface, não troca ferramenta; entalhe
do mouse é um passo e trackpad soma deltas pequenos até um
passo, sem pular ferramentas.

Na Camada 6 · v5, correções apontadas pelo Thiago. O teto da
torre de vigia subiu de verdade: a face de baixo do telhado
fica a mais de 2,2 m da plataforma em qualquer ponto dela,
inclusive na borda onde a escada chega — subir não atravessa
mais o teto para entrar. O topo ganhou parapeito de verdade
(trilho de cima e do meio, montantes, colisão na mesma medida
do visual) em volta da plataforma, com abertura só na frente,
onde a escada chega: quem sobe entra pela abertura e o
parapeito do fundo e dos lados para o passo, sem passar direto
e cair do topo andando. No chão, embaixo da torre, o parapeito
não vira parede invisível. Pular por cima continua possível —
o parapeito para o passo, não é grade fechada.

O clique passou a interagir conforme o que o jogador está
segurando: espeto com carne/peixe assado (ou queimado) come
direto do espeto, levando à boca e consumindo na mordida, com
o som de comer do evento (E mirando a fogueira continua
coletando para a mochila); espeto com comida crua sobre fogo
aceso assa segurando o clique, como antes; concha com água
bebe em qualquer lugar, não só na água, e concha vazia enche
na água/chuva; ferramenta (faca, lança, machado...) bate ou
usa conforme o que a mira alcança — dentro do alcance da mira,
sem folga extra — com animação de golpe sempre, mesmo mirando
no ar sem acertar nada e mesmo clicando rápido demais para o
próximo golpe valer. Desgaste só ao acertar, como já era.
Mão vazia, espeto sem comida pronta fora do fogo e concha
vazia fora d'água fazem o gesto no ar, sem desgastar. Prompt
e botão do celular nomeiam a ação da mão (COMER, BEBER,
ENCHER, ASSAR, USAR).

Na Camada 6 · v6, correção apontada pelo Thiago: a mão não se
movia ao clicar com a ferramenta empunhada. A causa era o
segurar do espeto: fora dele, o jogo soltava o segurar a cada
quadro pelo mesmo caminho da prévia de closes, e isso apagava
o golpe recém-disparado pelo clique antes de ele interpolar da
posição inicial à final configuradas pelo Thiago. Golpe
cronometrado, segurar assando e prévia viraram estados
separados: soltar o segurar nunca cancela o clique, segurar de
verdade é que assume a pose. Clique anima a mão/ferramenta
sempre, mesmo no ar e mesmo clicando rápido demais para o
próximo golpe valer; mão vazia também gesticula — o braço
entra em quadro só durante o gesto, na pose da adaga sem a
lâmina, e sai ao terminar. Desgaste continua só ao acertar.

Ainda na v6, três defeitos apontados pelo Thiago. Subir a
escada da torre correndo atravessava a escada: correndo a
8 m/s com quadro longo, o passo pulava o degrau alcançável.
Agora o jogador anda em subpassos curtos em qualquer
velocidade, o apoio da escada é uma rampa guiada contínua do
pé à plataforma e degraus/montantes barram quem entra por
baixo ou de lado (e barram bicho sempre), sem empurrar quem
está subindo. Ao mudar de ilha, o braço duplicava segurando
outra ferramenta: o estado do viajante mandava o braço
importado já zerado e o destino desenhava a mão procedural
por cima do braço herdado; agora um braço só cruza, com a
ferramenta empunhada preservada. E a certa distância a ilha
se dividia em grandes blocos: a grade do terreno simplificado
não fechava o pedaço, a normal era de face em triângulo
grande e uma saia vertical de 2,5 m desenhava a grade.
Grade fechando o pedaço inteiro, normal suave analítica, cor
amansada com a distância e costura só da diferença de altura
— longe a ilha lê contínua, sem padrão de blocos repetidos.
No modo criativo, mão vazia escolhida no scroll fica vazia:
o criativo semeia a mão uma vez só, sem reequipar por cima.

Na Camada 6 · v7, correções e regras da conferência do
Thiago. A barra de ferramentas com todas as células virou
barra de segurar estilo Minecraft com poucos espaços: cinco
espaços no HUD e a mesma barra dentro da mochila, para
arrastar itens ou ferramentas para os espaços (no toque, o
botão "Na barra" faz o mesmo); arrastar troca de lugar sem
duplicar, clique duplo esvazia o espaço sem apagar nada da
mochila, scroll e teclas 1–5 ciclam os espaços com a mão
vazia no ciclo, e a barra viaja entre ilhas e persiste no
save (save antigo semeia os espaços com as ferramentas e a
concha que já existiam, mantendo o que estava na mão). Item
empilhável segurado aparece na mão — pedra legível, comida,
galho, corda e o resto em forma coerente — e o clique segue
o que está na mão: comida come, item golpeia sem consumir.
Para a fricção da fogueira o jogador precisa segurar uma
pedra na mão: clique/E mirando a fogueira apagada com a
pedra acende; sem pedra, prompt e painel orientam arrastar
a pedra para a barra, sem acender. Comer do espeto ficou
reforçado como regra: clique segurando o espeto com a carne
pronta (ou queimada) come indiferente de onde a mira
aponta — alvo, barco ou fogueira — com prompt e botão COMER
nomeando a ação.

Estrela não aparece mais à frente da lua: o disco lunar
escreve profundidade e desenha antes das estrelas, então
estrela atrás do disco — inclusive da parte escura — fica
ocluída; o halo continua atrás/ao redor. Chuva ganhou
paralaxe de velocidade: gota perto cai mais rápida que a
velocidade de antes (1,6× junto ao jogador, 1,31× a 3 m),
longe mais lenta (0,69× na borda das gotas locais, 0,34× a
170 m na cortina), mesma fórmula nas gotas locais e na
cortina distante. E a regra de onde chove mudou para o
acúmulo carregado decidir: chuva forte só em alguns
acúmulos de nuvens em céu parcialmente nublado/nublado —
mesmo nublado pode não chover; acúmulo de poucas nuvens
pode dar chuva isolada fraca, mas também pode não chover.
Só acúmulo carregado chove, em qualquer tamanho (sorteio
determinístico por seed/nuvem/janela da frente: 18% na
frente leve até 42% na elétrica, nunca todos); intensidade
lê a densidade do acúmulo — nuvem isolada carregada no
máximo fraca, várias densas juntas fecham a cortina e a
chuva aperta. Sem frente, continua sem chuva.

Monte de buraco cavado na grama agora é de terra: o
material e a flag de grama vêm da origem do buraco, não do
lugar onde o monte pousou — areia de origem arenosa
continua areia e nunca reverdece. A superfície do monte e
do buraco volta a ter grama com o tempo só onde era grama,
mais rápido e por completo: monte maduro às 18 h de jogo,
buraco às 36 h, verde pleno com a textura original
voltando inteira onde a base já era grama. Sons acompanham
os eventos reaproveitando o catálogo: trocar/arrastar
espaço usa o som de equipar, comer da mão o de comer,
fricção o de acender e golpe com item o impacto do
material.

Na Camada 6 · v8, embarcações têm colisão sólida: casco
contra casco empurra, troca força e desliza sem sobrepor nem
atravessar, e casco contra jogador fora do convés empurra o
corpo e freia a atravessia; colocar embarcação nova procura
espaço livre, e batida soa conforme o impacto. O barco a
motor ganhou controles na tela: alavanca deixável em Ré,
Neutro, Lenta, Média, Rápida e Máxima — o motor acelera
sozinho até a velocidade do nível, continua ao largar o leme
enquanto houver lenha, e o consumo cresce com o nível —,
botão FREIO de segurar, que vence a alavanca sem dar ré, e
timão arrastável com o mouse (duplo clique centra o leme).
Nível e leme persistem no save e viajam entre ilhas; no leme
do motor o mouse fica livre para os controles e volta a
travar na mira ao largar. No modo criativo, o painel
"Clima, hora e turno" (no menu e no HUD) controla o clima —
automático, limpo, parcial, nublado, chuva leve/forte e
tempestades com vento/elétrica, com chuva caindo sob as
nuvens de verdade —, a hora por deslizador, o turno por
botões de período e a estação, valendo só no criativo.
Tocha e lampião acendem sobre embarcação e em qualquer
espaço aéreo sobre a água: só apaga mergulhando de verdade
ou, a tocha, sob chuva forte — estar sobre o mar não conta
mais como estar na água. Durante o jogo, atalhos e
combinações do navegador que a página pode interceptar têm
o comportamento padrão bloqueado (Shift+S, Ctrl/Meta/Alt+
tecla, F1–F12, Tab, Ctrl+scroll, botão do meio, menu de
contexto), sem impedir o jogo de receber as teclas; fora do
jogo nada é bloqueado, digitar em campo de texto continua
intacto e, em painéis/modais, Tab, Enter, Espaço e setas
continuam navegando a interface. Combinações reservadas
pelo sistema/navegador que nem chegam à página (Alt+Tab,
tecla do sistema e afins) não são interceptáveis. Sons
novos amarrados ao evento real: batida de casco, detente da
alavanca, freio, timão e mudança de clima/hora no painel.

Na Camada 6 · v9, fogo que pega: tocha acesa clicando em
madeira seca coloca fogo — construções do jogador, embarcações
(convés, banco, mastro, vela e cabine; a parte do casco
encostando na água não pega), naufrágio e cabana por
componente, galho seco, troncos físicos, pátio/aparato,
madeira da fogueira (a tocha acende a fogueira apagada) e, na
vila, casas, bancas, telhado do poço, ponte/píer em trechos,
caixas e barris. O fogo se espalha pela madeira seca vizinha
(calor acumula; vela e corda pegam antes de tábua grossa),
consome com consequência real — componente encolhe, estrutura
perde integridade e desaba, vela/mastro somem, casco consumido
leva a embarcação e deixa cinza/escombro carbonizado. Não pega
em galho verde, na parte encostando na água nem em madeira
molhada: chuva molha a madeira conforme a força e apaga
incêndio, tocha e fogueira conforme a força (garoa enfraquece,
chuva forte apaga chiando); madeira que molhou precisa de
tempo sem contato com a água e sem chuva para secar antes de
pegar de novo, e fogueira acesa perto da água apaga quando a
água encosta nela. Umidade, queima e consumo persistem no
save da ilha. Sons novos amarrados ao evento real: pegar fogo,
espalhar, crepitar do incêndio, apagar chiando e consumir.

Na Camada 6 · v10, o fogo nasce onde encosta: a tocha acende
no ponto exato da mira sobre a madeira, construção, embarcação,
tecido ou galho — uma linguinha pequena naquele canto, não a
peça inteira em chamas. A frente de queima alastra a partir da
origem (tecido e corda tomam a peça antes da madeira), a
intensidade cresce com a cobertura e a vizinha só pega quando a
frente chega perto dela, nascendo pequena na borda voltada para
a fonte. A partícula acompanha a frente: línguas de chama
achatadas com fase própria, núcleo brilhante, brasas subindo e
girando, fumaça que sobe, abre e deriva com o vento (mais
escura em tecido) e luz tremulando na origem. Madeira ou
tecido consumido some de verdade virando cinza e fumaça:
abrigo, mesa, prensa e torre são removidos, convés/banco e
cabine somem do barco, elevação do aparato leva roldana e
cobertura apoiadas, pátio consumido derruba pilha e experimento
no chão, e na vila casa, banca, ponte, caixa, barril e telhado
do poço somem por peça — grupo, colisor, plataforma e luz —
restando monte de cinza fumegando no lugar até assentar.
Origem, frente e cinza persistem no save; peça reconstruída ou
renascida no mesmo lugar nasce inteira, com a cinza antiga
ficando como resíduo. Sons do incêndio seguem amarrados ao
evento real: pegar, espalhar, crepitar, apagar chiando e
consumir, com panorama na origem da chama.

Na Camada 6 · v11, bicho sente encostar: contato do jogador é
percebido pelo tato conforme espécie e temperamento, mesmo sem
ver — encostar devagar em bicho calmo só levanta suspeita,
empurrão afasta de lado e trombada correndo dispara fuga;
pressão sustentada soma e bicho ferido sente mais. Clicar com a
tocha acesa no bicho queima: dano de queimadura (pena e pelo
queimam fácil, casco protege, peixe na água quase não queima),
pena/pelo/casco/escama chamuscado visível no corpo enquanto o
indivíduo vive e fuga — sem virar incêndio no bicho nem
espalhar para a mata; borboleta queimada cai e some, sem
carcaça. A posição da mão foi acertada somente segurando a
tocha acesa: pose própria mais erguida e afastada, chama
legível sem cobrir a mira, golpe estendendo a chama à frente;
tocha apagada e todas as outras ferramentas mantêm as poses
configuradas pelo Thiago, sem tocar num número. E há bichos
hostis que podem até matar: onça-pintada predadora na mata da
ilha de origem (identificou, caça; não mora na vila habitada),
javali defensivo nas duas ilhas (investe em quem encurrala,
fere, encosta ou chega perto demais) e porco/cabra que só se
defendem feridos ou encurralados de perto. A percepção é o
mesmo processo de sempre — periferia do cone, olhar, suspeita,
identificar, atraso — ninguém ataca por telepatia. O ataque
prepara de forma legível (agacha, rosna, raspa) antes do golpe
e respira entre golpes: fugir correndo funciona (nenhum hostil
corre mais que o jogador em fuga), acertar com ferramenta
interrompe a preparação, queimar ou ferir bastante faz desistir
e fugir, e subir em torre, pedra alta ou embarcação tira do
alcance. Dano no corpo: onça 17, javali 13, porco 7, cabra 6.
Morrer é de verdade e diferente do desmaio de fraqueza: tela
de morte com a causa, perde os recursos soltos da mochila
(ferramentas, descobertas, construções e livro ficam) e acorda
machucado no lugar seguro. Save antigo redistribui a população
uma vez para os hostis nascerem longe do spawn e fora das
casas/porto, sem apagar inventário nem construções. Sons novos
amarrados ao evento real: toque/roçada, queimadura chiando,
ameaça, ataque, jogador ferido e morte.

Na Camada 6 · v12, embarcação queimando afunda: sobre a água,
o fogo queima até uma parte variada conforme a progressão da
queima — o limiar é sorteado a cada incêndio e a parte que
cruza primeiro (vela, cabine, convés, casco) é a que abre o
vazamento, no lado e na ponta onde a chama estava. A água
entra pelo rombo e pesa: o alagamento sobe devagar no começo
e acelera com a pressão, a embarcação perde velocidade e
resposta (motor apaga com a caldeira alagada), desce abaixo
da flutuação e inclina para onde a água acumula — a
inclinação lateral e a de proa/popa seguem o centro do
acúmulo, crescendo com ele, nunca uma inclinação genérica.
Conforme desce, cada parte que encosta na água apaga chiando;
quem está no leme/convés é solto nadando quando o convés
alaga, sem afundar junto. Encalhar na margem antes de encher
salva o casco: para de entrar, drena devagar e o rombo espera
a próxima flutuação. Cheia, ela continua descendo até pousar
naufragada no fundo, inclinada para o lado que pesou, com as
marcas de queimadura escuras nas partes queimadas — e fica
desmontável/coletável onde pousou, por componente e ferramenta
(machado tira tábua/madeira, corte tira corda/tecido, martelo
ou picareta tira o metal do motor), rendendo menos conforme o
fogo comeu, até sumir desmontada. Vazamento, alagamento,
inclinação, marcas, naufrágio e resto desmontável persistem
no save da ilha e viajam com o casco na travessia enquanto
ele ainda flutua. Sons novos amarrados ao evento real: rombo
abrindo, água entrando pelo vazamento, casco rangendo com o
peso e a inclinação, borbulho afundando, pouso no fundo e o
chiado do fogo apagando ao descer até a água. Junto, a queima
virou física do formato para qualquer material combustível,
sem animação fixa: cada peça — construção, casa, embarcação,
item, tronco, caixa, banca, ponte — registra dimensões,
disposição, espessura, exposição ao ar e veio da fibra, e a
frente elipsoidal anda por esse formato a partir de qualquer
ponto onde o fogo começa. Origem no canto, no centro, embaixo
ou em cima produz caminhos diferentes; a frente corre ao
longo do veio antes de atravessar, sobe mais rápido que desce
(a chama lambe para cima), material fino e exposto alastra e
consome antes do grosso e abafado, e o vento empurra frente e
calor para sotavento — vizinho acima e a sotavento pega antes
do de baixo e a barlavento, sempre pelo ponto do formato dele
voltado para a frente que chegou. A partícula acompanha a
frente real: língua de chama, brasa e fumaça moram em pontos
do material e só aparecem quando a frente chega neles, com a
borda viva mais quente e alta, o miolo carbonizado mais baixo,
núcleo e luz no centro quente da frente, carvão com o formato
dela e fumaça escura de tecido/corda ou vapor claro de madeira
molhada. Origem, frente elipsoidal e deriva persistem no save.

Na Camada 6 · v13, embarcação acompanha as ondas de verdade:
a mesma conta que desenha a superfície do oceano — marola
larga, marola curta cruzada, amplitude crescendo com vento e
chuva — é a que flutua o casco. A embarcação amostra a altura
da onda no centro, na proa, na popa e nos bordos, sobe e desce
com a nivelação, arfa e balança com a encosta da onda, com
inércia própria por tipo (jangada larga responde menos, barco
leve responde mais) e folga garantida: a crista empurra o
casco antes de alcançar o convés, sem água atravessando o
chão — só alaga quando o vazamento de um incêndio pesa de
verdade. Quem está no convés ou no leme sobe e desce com o
ponto inclinado onde pisa, a carga acompanha o convés e o
fogo a bordo acompanha o formato inclinado. Encalhada, a onda
perde para o apoio do chão e o balanço assenta. Som novo
amarrado ao evento real: casco trabalhando na crista que o
empurra, com força pelo empurrão.

O fogo ficou mais vivo: a frente alastra quase como líquido,
mas devagar, com dedos e lóbulos irregulares próprios de cada
peça (o caminho queimado não é um círculo e repete igual ao
recarregar), manchas de combustível e concentração de calor
que fazem trechos correrem e outros esperarem, e pulso lento
na velocidade conforme o calor acumulado. A forma do fogo abre
conforme alastra: línguas curvas e torcidas nascem nos pontos
alcançados, crescem em altura e largura com a cobertura e
queimam em ondas que viajam pela frente, cada língua com
velocidade própria conforme combustível, posição e
concentração de calor; brasas e fumaça sobem mais rápido onde
o calor concentra, e manchas de carvão marcam o caminho por
onde a frente passou. Construção queimando desmorona com as
mesmas regras da embarcação: o fogo alastra do ponto de
contato, a estrutura enfraquece conforme cobertura,
carbonização e onde a origem atacou o apoio (fogo na base
derruba antes do fogo no telhado), cede e inclina para o lado
queimado, madeiras despencam uma a uma em limiares variados —
viga carbonizada com brasa na ponta, caindo, quicando e
pousando torta no chão — até restarem só cinzas não uniformes
assentadas no solo, montículos irregulares de tamanhos e tons
variados seguindo o formato da peça e a altura do terreno sob
cada um, nunca flutuando nem em formato uniforme; sobre a
água, a cinza afunda em vez de flutuar. Vale para construção
colocada, casa e peça da vila, pátio/aparato e cabana. Sons
novos amarrados ao evento real: estrutura cedendo e madeira
despencando batendo no chão, com poeira no impacto.

O editor de encaixe abre com a tocha acesa e o lampião para
posicionar o braço: a tocha só na pose acesa (inicial de
repouso com a chama erguida e final do golpe estendendo a
chama) e o lampião aceso e apagado na mesma pose, com botão
para alternar só a chama sem mexer no braço. O JSON exportado
traz `ferramentas.tocha_acesa` e `ferramentas.lampiao` com
inicial/final, mão, dedos e braço, declarando a pose de cada
um; a concha com água continua na outra pose.

Na Camada 6 · v14, as poses que o Thiago posicionou no
editor de encaixe entraram exatas no jogo
(`tocha-lampiao-thiago-2026-12-27.json`): tocha acesa na
pose somente-acesa — inicial e final, mão, dedos e braço
dele, valendo só com a chama acesa; apagada, volta à
empunhadura padrão — e lampião na mesma pose aceso e
apagado, inicial e final dele. A base e as iniciais das
demais ferramentas vieram resetadas aos padrões no JSON
exportado e não foram aplicadas: os encaixes já validados
foram preservados, só tocha acesa e lampião mudaram.


## Camada 7 · v1 — combustível refinado (Parte 1)

Desenho do Thiago: embarcações (e, nas próximas partes,
veículos e o foguete) usam combustível, e há dois caminhos
para ele — o construtor produz/refina na ilha de origem, o
oportunista pega da outra ilha. Esta parte entrega os dois
caminhos até o tanque do barco a motor; foguete/veículos
ficam para as partes seguintes. Taxas, capacidades e tempos
abaixo são **escolhas de implementação desta parte, não
validadas** — o olho e o teste do Thiago decidem o ajuste.

**Caminho do construtor.** A resina se raspa do tronco das
árvores vivas com ferramenta de corte (E mirando a árvore; o
clique continua cortando galho fresco ou tronco). Fonte ≠
rendimento: cada árvore dá 3 porções e repõe em 8 minutos,
só com o jogador longe. O destilador primitivo é estrutura
processadora colocável como a prensa de papel, obtível por
experimento (falha sem dica: “Não deu certo.”) e explicado no
livro/diário: 2× metal (cuba e serpentina) + 2× tábua/madeira
(pés) + 1× pedra (fornalha) + 1× amarra, com auxílio de corte
ou mesa. Colocado no chão, ele guarda até 9 resinas, 3 lenhas
secas de aquecimento e 3 fornadas prontas; cada fornada
consome 3 resinas + 1 galho seco e destila em 60 segundos,
borbulhando, até encher um recipiente. O recipiente (2× metal
+ 1× corda de alça, também por experimento/livro) é
reutilizável: vazio volta da mochila depois de despejar, e
cheio/vazio são o mesmo recipiente na barra de segurar, com
ícone e modelo na mão próprios (sem emoji).

**Tanque do barco a motor.** Além da caldeira a lenha, que
continua funcionando exatamente como antes, o barco a motor
ganha tanque de refinado de 40 unidades; um recipiente cheio
carrega 10 e despeja inteiro pela mochila, embarcado no leme
(botão “Abastecer o tanque”, ao lado do “Abastecer a
caldeira” — desktop e touch equivalentes). Tanque quase cheio
recusa o despejo sem consumir nada. O nível aparece nos
controles do motor e nos prompts (percentual, unidades e
lenha da caldeira). O motor bebe o refinado primeiro e cai
para a lenha quando ele acaba, avisando na troca. Refinado
rende mais e anda melhor, de forma declarada: na mesma
alavanca consome 0,022 unidade/s por unidade da taxa da
caldeira (um recipiente dura cerca de 3× uma madeira na mesma
alavanca) e a velocidade-alvo sobe 18% (máxima de 9,5 para
~11,2 m/s).

**Caminho do oportunista.** Dois navios ficam atracados no
porto da vila, um de cada lado do píer, com tanque de
combustível de 60 unidades, medidor de nível visível e
válvula/mangueira alcançável do píer. Encher o recipiente
nele (E ou botão touch) é rápido — e dispara a consequência,
sem NPC ainda: o sino do porto toca, as luzes de alarme dos
navios piscam por 45 segundos, o tanque baixa um recipiente
por roubo, a marca do roubo fica persistida e a reposição é
lenta (tanque cheio de volta em ~20 minutos reais, pausada
durante o alarme, contando também fora do jogo). Tanque abaixo
de um recipiente não enche: está quase vazio e repondo. Os
navios são inflamáveis como o resto da vila; queimados, o
tanque roubável some junto.

**Sons, save e criativo.** Sons novos no catálogo fechado,
amarrados ao evento real: raspar resina, destilador
borbulhando e fornada pronta, despejar no tanque, encher no
tanque do navio e sino do alarme do porto. O save migra
preservando tudo: save antigo nasce sem resina raspada,
tanque refinado vazio e navios cheios; o destilador e o
processo ficam na ilha onde foram colocados, o tanque do
barco viaja entre ilhas (inclusive na travessia) e o tanque
dos navios fica na vila. O modo criativo recebe os itens
novos, enche o tanque refinado dos barcos a motor e não
consome nada ao destilar, roubar ou abastecer (roubar no
criativo nem baixa o tanque nem dispara o alarme). A lógica
pura vive em `src/fuel.ts`, com testes de refino, tanque,
consumo refinado × lenha, roubo/consequência e migração.


## Camada 7 · v2 — revisão de layout, fluxo e jogabilidade

Coerência desktop × celular: com o cursor travado na mira,
botão de HUD no desktop é inclicável, então ele sai do layout
e vira tecla anunciada — clima/hora/turno do criativo é a
tecla **V** (abre e fecha; no celular o botão fica), Opções é
**O**, mochila é **M/Tab** e a barra de segurar é **1–5/scroll**
(chips e barra viram só leitura no desktop; no celular, tocar
nos chips abre a mochila e os botões Clima/Opções ficam
empilhados sem cobrir HUD nem barra). Modal aberto
(mochila/livro/fogueira/opções/criativo) pausa o jogador, não
deixa tecla de jogo vazar para trás do painel (E/F/1–5
bloqueados; M/Tab/Esc fecham) e esconde os controles do jogo
atrás dele, sem botão fantasma clicável; fechar limpa o input
e trava o cursor de volta na mira. Toque de coletar não
dispara duas vezes pelo mesmo toque, e USAR/COLETAR não agem
com modal ou menu abertos. Prompt no celular fala dos botões
da tela (USAR/COLETAR/FOGUEIRA/joystick), nunca de tecla de
desktop; no desktop o prompt continua nomeando clique/E/F.
Equipar ferramenta pela mochila fecha o painel e devolve a
mira, igual segurar a concha e comer/beber; organizar a barra
sem equipar continua com o painel aberto. HUD sem se cobrir:
objetivo com largura própria, chips compactos com teto e
desvanecimento, dica acima da barra, mapa de testes abaixo
dos chips, mochila sem corte lateral no celular e alvos de
toque maiores nas células e quantidades. Sons seguem nos
eventos reais existentes (abrir/fechar painel, equipar,
trocar de espaço). Lógica pura em `src/ui-flow.ts`, com
testes de tecla do criativo, bloqueio de tecla com modal e
prompt touch. Inconclusivo até o olho do Thiago no aparelho:
sensação do fluxo e leitura do HUD em jogo normal.

## Camada 7 · v3 — navios da vila pilotáveis

Pedido do Thiago (2026-12-27): subir nos navios da vila e
pilotar eles. Os dois navios do porto deixaram de ser
geometria estática da vila e viraram embarcações de verdade
(`PlacedKind 'navio'`, identidade `shipIndex` 0/1): casco
grande com convés andável (topo a ~1,19 m; do píer é um
degrau), cabine atrás, timão à frente dela enxergando a proa,
mastro com vela enrolada, chaminé, caixas/barril e tanque
lateral apoiado no casco, com medidor, válvula e mangueira
curta presos nele — tudo acompanha o casco na onda, no rumo
e no fogo. Sobe-se andando do píer para o convés (adota o
convés e o passo vira madeira) ou mirando o navio com E, que
leva ao leme. No leme valem os mesmos controles de tela do
barco a motor — alavanca de aceleração que fica no nível e
acelera sozinho, FREIO de segurar e timão arrastável — com
peso de navio: acelera, freia e vira bem mais devagar que o
barco a motor (máxima declarada 7,5 m/s, ré 1,8 m/s). O motor
bebe do tanque do próprio navio, o mesmo que dá para roubar
com recipiente: na máxima um tanque cheio (60) dura ~8 min,
na lenta ~20 min (escolhas declaradas, sem validação dele);
acabou, o navio segue só na inércia e a reposição lenta
continua. Desembarcar com E larga o leme e mantém o jogador
sobre o convés andando livre, com força e direção do casco
preservadas; E longe do tanque volta ao leme, sair pela borda
cai na água. Roubar combustível continua possível do píer
com o navio atracado e do convés com ele fora: mirando/perto
do tanque, E enche o recipiente (sino, luzes piscando no
topo do mastro, tanque baixando e reposição pausada no
alarme, como na v1). Colisão de casco grande com círculos
intermediários (sem vão lateral): píer sólido sem prender na
vaga ao sair de ré, outro navio, barcos/jangadas, jogador
nadando e bichos não atravessam; encalhe pelo calado maior.
Ondas com resposta e massa de navio, folga garantida para a
água não atravessar o convés e jogador carregado no leme e
no convés. Identidade sem duplicar nem perder: save antigo
nasce com os dois navios nas vagas e o tanque vindo do
`layer7`; navio pilotado para a outra ilha marca a vaga como
vazia (`away`) e o tanque viaja com o casco, voltar com ele
não duplica e voltar sem ele não renasce outro; navio
queimado no save antigo, desmontado do naufrágio ou consumido
fora d'água não renasce (`destroyed`). Fogo por parte
(casco, convés, cabine, mastro, vela, tanque): casco
consumido na água abre vazamento, alaga, inclina, afunda e
pousa naufragado desmontável com rendimento de navio;
tanque queimado zera o combustível e não dá mais para roubar
nem pilotar com motor. Criativo não consome e nasce com o
tanque cheio. Sons novos amarrados ao evento real
(`navio-leme` ao assumir/largar o leme, mexer na alavanca,
timão e freio; `navio-motor` ligando/andando conforme
alavanca e velocidade), reaproveitando casco/onda/colisão/
encalhe/roubo/alarme existentes. Selo Camada 7 · v3. 230
verificações, build limpo. Inconclusivo até o olho do Thiago
no aparelho: leitura do convés/timão, sensação de pilotar o
casco grande, sair da vaga sem prender, colisões e sons —
closes não saíram porque o Chrome headless da VM recusou
subir (política de WebGL do ambiente).

## Camada 7 · v4 — pouso voando no navio e extrair sem conflito

Correções do Thiago (2026-12-27). Pousar voando no criativo
sobre o navio expulsava o jogador para o lado, só saltando
subia: a colisão casco×jogador empurrava quem descia para o
convés antes de o convés ser adotado, e o voo descia num
quadro só penetrando o convés. Agora quem está dentro da
pegada do convés na altura dele (logo acima descendo, nele
ou penetrando um pouco no quadro do pouso) não é expulso —
`isLandingOnBoatDeck` em `src/boats.ts`, valendo para
qualquer embarcação —, o topo do apoio não empurra no
quadro do pouso no jogador, o voo é fatiado em passos
curtos como o passo em terra e a adoção do convés tolera a
penetração do pouso. Nadando ao lado o casco continua
barrando, saltar continua igual e obstáculo sobre o convés
(cabine/mastro/tanque) continua sólido. Extrair combustível
saiu do E: no convés perto do tanque o E roubava em vez de
voltar ao leme. Agora extrair é outro botão — **F** no
desktop junto ao tanque, botão **ENCHER** no celular — e o
**E** é só assumir/largar o leme, do píer, do convés e
perto do tanque, com prompt nomeando os dois gestos
("F enche o recipiente…; E volta ao leme") e botão grande
LEME/EMBARCAR no celular. Longe do tanque, F continua
abrindo o painel da fogueira. Sons existentes nos eventos
reais (roubo/alarme ao extrair, leme ao assumir, desembarcar
ao pousar no convés). Selo Camada 7 · v4. 232 verificações,
build limpo. Inconclusivo até o olho do Thiago no aparelho:
pouso voando no convés e leitura dos gestos F/E.

## Camada 7 · v5 — convés e visão no referencial do casco

Correções do Thiago (2026-12-27). Sair do leme para o convés
no meio do mar deslizava sobre o barco em movimento, e no
leme a visão ficava presa à direção do mundo. Agora quem
está no leme ou sobre o convés pertence ao referencial da
embarcação, valendo para qualquer uma: a posição sobre o
convés é uma âncora local guardada (`deckAnchor`, lógica em
`src/boats.ts`) — parado, ela não muda enquanto o casco anda
e vira, e o mundo dela é recalculado da pose nova a cada
quadro, inclusive colisão empurrando o casco; andando, só o
passo relativo ao casco entra na âncora. A visão é o ângulo
que o jogador escolhe em relação à embarcação: quando ela
vira, a visão vira o mesmo tanto (`angleDelta` +
`player.rotateView`), mantendo o ângulo relativo ao casco
sem prender à direção do mundo, no leme e sobre o convés.
Sons existentes. Selo Camada 7 · v5. 234 verificações
(simulação: navio andando/virando 10 s com âncora local
idêntica parado e passo relativo exato andando; visão
virando 80° com o casco e ângulo relativo preservado),
build limpo. Inconclusivo até o olho do Thiago no aparelho:
sensação de andar parado/andando no convés em movimento e
de olhar virando junto no leme.

## Camada 7 · v6 — vida marinha

Pedido do Thiago (2026-12-27): vida marinha com as técnicas de
otimização já usadas no jogo. São 186 bichos em 10 espécies —
sardinha, castanhola e anthias em cardumes grandes,
peixe-palhaço e peixe-cirurgião em grupos de recife, garoupa,
barracuda, tubarão e arraia sozinhos e águas-vivas à deriva —
com cores, tamanhos e profundidades próprios, nadando em rumo
próprio, assustando pela percepção como processo (suspeita
acumula com proximidade e velocidade; devagar não assusta,
rápido dispersa o cardume, alarme espalha no grupo) e maior
comendo menor com saciedade e reciclagem longe do olho. O
tubarão circula curioso quem mergulha perto, sem atacar. O
recife parado são 733 instâncias em manchas pelo ruído do
fundo: coral-cérebro, coral-chifre, coral-leque, anêmona,
algas balançando, pedras marinhas, estrelas e ouriços, só
onde o leito submerso combina. Otimização: simulação pura em
colunas SoA (`src/marine.ts`) com o tick por distância dos
bichos de terra, cardume pensado pelo centro sem O(n²), um
InstancedMesh por espécie com matriz só de quem está no raio
de streaming da espécie, nado/asa/pulso no shader sem osso, e
recife nos blocos espaciais existentes com desvanecimento —
fundo por proximidade respeitado. Medido na bancada
(`preview-mao/v78.mjs`): 0,12 ms/quadro de simulação com o
jogador submerso perto do cardume e 0,05 ms longe (12 de 186
ticks por quadro), coesão média de 3,0 m no cardume de
sardinha, fuga só com jogador rápido e predação acontecendo
sem colapsar a população. Sons novos no evento real: fundo
submerso enquanto mergulhado, cardume passando, tubarão
próximo, predação e fuga. Selo Camada 7 · v6. 238
verificações, build limpo. Inconclusivo até o olho do Thiago
no aparelho: leitura dos cardumes/recife submerso, sensação
do tubarão circulando e sons.

## Camada 7 · v7 — convés ancorado ao casco e âncora do barco

Defeito apontado pelo Thiago (2026-12-27): apertar CONVÉS
saindo do leme tirava o jogador do navio em movimento e,
mesmo saindo certo, parado ele deslizava sobre o convés até
cair. Causa: o corpo sobre o convés ainda lia o fundo sob o
casco — a corrente do mar aberto empurrava quem estava
parado (e embarcar nadando mantinha o modo de nado), e esse
empurrão entrava na âncora local como se fosse passo.
Correção em três frentes: `player.deckMode` sincronizado do
resources antes do passo (no convés é chão de madeira: sem
corrente, vau, arbusto nem modo de nado; andar/pular livre em
relação à embarcação), âncora local autoritativa no
`updateBoat` (quem decide continuar no convés é a posição
local guardada e o corpo é reassentado nela a cada quadro;
só sair andando pela borda ou cair/pular para fora solta) e
passo cortado ao andar real (`clampDeckWalk`), para empurrão
externo não teleportar a âncora. Simulação nos testes:
navio a 6 m/s virando por 20 s com corrente empurrando o
corpo, âncora local idêntica e jogador sobre o convés o
tempo todo; andar 4,6 m/s entra inteiro no referencial.

Âncora nos barcos (pedido do Thiago): G no desktop e botão
ÂNCORA/RECOLHER ÂNCORA na tela, no leme ou sobre o convés,
em qualquer embarcação. Lançada à frente da proa (água rasa
demais recusa), a corrente de comprimento por casco
(`anchorRodeLength`, lógica pura em `src/boats.ts`) prende a
proa ao ponto do fundo: onda/corrente empurram e o casco
gira/swinga em torno da âncora com a proa procurando o
ponto e balanço lento do mar, sem derivar para longe; motor
ou remo contra a corrente só estica. Corrente com folga e
âncora no fundo desenhadas acompanhando proa e leito, estado
persistido no save da embarcação. Sons novos no evento
real: lançar, corrente tilintando e recolher. Selo
Camada 7 · v7. 240 verificações (simulação ancorada de
3 min por casco com corrente forte: proa nunca passa da
corrente, rumo gira, embalo morre), build limpo.
Inconclusivo até o olho do Thiago no aparelho: sensação de
ficar parado/andando no convés em movimento e leitura da
corrente/âncora e do giro ancorado.

## Camada 7 · v8 — vela do navio, pano no vento e cascos de verdade

Pedido do Thiago (2026-12-27): aproveitar a vela enrolada do
navio da vila para navegar quando não houver combustível. T
no desktop e botão DESENROLAR/ENROLAR VELA na tela, no leme
ou sobre o convés; o pano desce da verga em ~2,8 s (o rolo
encolhe conforme abre) e o vento do clima empurra conforme
direção e força — de popa cheio, de través menos, contra o
vento zona morta sem empurrão — sem gastar tanque. Com motor
empurrando, a vela soma um ganho pequeno (teto do casco
+0,8 m/s) e nunca freia a máquina; FREIO segurado vence o
pano; âncora lançada continua prendendo; vela ou mastro
queimados não desenrolam. Estado persiste no save do navio
e viaja na travessia entre ilhas. Escolhas declaradas ainda
não validadas: alvo a vela até ~5,8 m/s em vento forte de
popa, aceleração pesada de navio, eficiência de vela
quadrada (través rende ~62% da popa).

O tecido reage às correntes aéreas (refinamento do Thiago):
sente o vento aparente — vento do clima menos o andar do
navio — com rajadas que fazem a barriga respirar, fundo da
barriga (draft) deslocando, topo torcendo de través e pano
batendo quando o vento falha ou vem de frente; correndo a
favor, o vento aparente cai e o pano murcha um pouco.
Lógica pura em `src/boats.ts` (`shipSailDrive`,
`advanceShipSailSpeed`, `shipSailCloth`). Sons novos no
evento real: desenrolar, enrolar, pano batendo murcho e
vento no pano cheio.

Modelo das embarcações (pedido do Thiago): casco loftado
por estações em barco, barco a motor e navio — proa alta e
afilada com roda de proa, borda subindo nas pontas seguindo
a sheer, quilha em V, espelho de popa, cinta lateral e
faixas de tábua; navio com castelo de proa, barco a motor
com convés de proa, barco a remo com fundo e bancos.
Jangada com pontas dos troncos curvadas para cima na proa.
Selo Camada 7 · v8. 241 verificações, build limpo.
Inconclusivo até o olho do Thiago no aparelho: sensação de
navegar a vela, leitura do pano enchendo/batendo, silhueta
dos cascos novos e sons.

## Camada 7 · v9 — convés moldado, mar escuro de fora e Salvar agora

Correções apontadas pelo Thiago (2026-12-27): o chão do
navio era um retângulo — faltava atrás e vazava nos cantos
da proa afilada — e barris, caixas e o tanque de combustível
ficavam para fora do chão, flutuando ao lado do navio. Agora
o convés é moldado pela mesma curva do casco
(`shipDeckHalfWidthAt` em `src/boats.ts`, lida pelo visual e
pelo apoio andável): chega ao espelho da popa, afila na proa
até a roda, tábuas por cor de vértice e saia encostando no
casco. Tanque assentado sobre o convés dentro da borda
(medidor/válvula na face do píer), caixas e barril dentro do
chão moldado, postes da amurada seguindo a borda real.
Obstáculos, fogo e o ponto de extração leem as mesmas
posições (`SHIP_DECK_ITEMS`).

Mar mais escuro para quem está fora: da areia não se lê mais
tudo através da água — a superfície nasce bem fechada
(alfa 0,82 no raso, fechando com a profundidade) e a cor
fecha mais cedo; o leito também fecha mais raso visto de
fora. Submerso a leitura continua: o alfa volta ao véu claro
e quem manda é a névoa da água.

Botão **Salvar agora** no menu: grava tudo na hora — posição
e olhar do jogador, ilha, vínculo com a embarcação (terra,
leme ou convés, com a âncora local), status, itens,
necessidades e todo o resto do save — com retorno visível
(botão e nota do menu) e som no evento (`salvar-agora`).
Abrir o jogo volta à posição gravada em vez da praia
inicial. Selo Camada 7 · v9. 243 verificações, build limpo.
Inconclusivo até o olho do Thiago no aparelho: leitura do
convés moldado por cima, do mar da praia e do retorno do
salvamento.

## Camada 7 · v10 — moradores da vila (modelo humano importado)

Decisão do Thiago (2026-12-27): NPC pela primeira opção — modelo
humano importado livre, casando com a mão realista do jogador; a
terceira (NPC low poly procedural) fica como reserva. Modelo:
**Quaternius, "Ultimate Animated Character Pack", licença CC0**
conferida na página do autor
(https://quaternius.com/packs/ultimatedanimatedcharacter.html).
Dois corpos do pacote (Casual_Male/Casual_Female, ~6,5 mil
triângulos cada) convertidos de FBX com FBX2glTF e enxugados por
`scripts/enxugar-npcs.py` como o braço PSX: saem as animações que
a vila não usa (ficam Idle/Walk/Walk_Carry/PickUp/Victory),
posição/normal/peso e trilhas viram inteiros normalizados e as
chaves descem para ~15 fps — 666.828 → 244.656 bytes (homem) e
680.532 → 247.884 bytes (mulher), embutidos em base64 no HTML
único (`src/assets/npc-homem.glb`, `src/assets/npc-mulher.glb`).

Oito moradores povoam a vila (Marta, Rui, Lina, Tomás, Bia, Caio,
Nara, Otto), clonados dos dois corpos com paleta de roupa/cabelo/
pele, altura (1,62–1,84 m) e temperamento próprios. Rotina simples
(`src/npc-logic.ts`, lógica pura): rota de pontos coerentes —
praça, bancas, poço, rua, caminho do porto, caixas, píer — andando,
parando, gesticulando ao pegar algo na banca/caixa e às vezes
carregando na perna seguinte; à noite recolhem para a porta de
casa. Percepção como processo, igual à dos bichos: cone de visão
(~124°, 18 m), suspeita acumulando por proximidade e velocidade do
jogador, reação depois do atraso do temperamento — de longe acena
(Victory), de perto para e olha; atrás do cone não percebe, só
encostar chama atenção devagar. Corpo sólido para o jogador,
desvio de casas/bancas/poço/construções e separação entre
moradores; posição/rotina persistem no save da ilha da vila
(save antigo nasce na rotina inicial). Tick por distância: longe
a rotina espaça e o mixer dorme. Sons novos no evento real
(`npc-passo` no pé que toca o chão, por superfície e posição;
`npc-presenca` ao perceber o jogador). Escolhas declaradas, não
validadas: oito moradores, rotas/tempos da rotina, alcance do
cone e tempos de suspeita. Selo Camada 7 · v10.
246 verificações, build limpo; HTML único de 3.311.117 bytes.
Bancada (Chromium/SwiftShader): moradores carregados, andando/
carregando/acenando com os clipes certos, passos soando no ciclo;
update dos oito ~0,2 ms/quadro na CPU da bancada. Closes em
`preview-mao/v84-*.png` (praça, Marta lado a lado com a mão/tocha
do jogador, morador andando). Inconclusivo até o olho do Thiago:
leitura/proporção do modelo importado ao lado da mão realista,
sensação da rotina/percepção e sons no aparelho dele.

## Camada 7 · v11 — moradores: pés, desvio, fluidez e percepção

Correções apontadas pelo Thiago (modelo e sincronia
andar/velocidade aprovados, preservados): o pé afundava até meia
canela porque praça e caminhos têm topo acima do terreno cru
(praça +0,12, caminho +0,09 sobre o trecho) e o morador lia só
o terreno — `villageSurfaceHeightAt` (village.ts) devolve a
superfície pisável e o pé lê o máximo de terreno/plataforma/
superfície. Nadando contra o poço: a repulsão radial equilibrava
com o rumo; obstáculo à frente ganha componente tangencial e o
morador contorna poço/banca/casa (e desvia de lado de outro
morador de frente). Animação travando: Y exibido suavizado sem
degrau ao trocar de superfície (sai o cache de 0,4 m), dt do
mixer em média móvel curta, timeScale do andar suavizado
(sincronia preservada na média), crossfade na ordem certa e
sombra de esqueleto só a menos de 38 m.

Combinação aprovada — inteligência de espaço e percepção real:
o morador percebe pelo mesmo processo (cone ~124° + alerta que
acumula por proximidade/temperamento, atrás não percebe) bichos
conforme o bicho (onça/javali ou bicho atacando: foge para a
porta de casa ou para o lado oposto, mais rápido; porco/cabra
mansos: para e olha), outros moradores (cumprimenta de perto,
fuga de outro à vista contagia o alerta), clima (chuva abrigar
na porta de casa, tempestade com prioridade maior) e o jogador
(como na v10). Acontecimento passou, o plano expira/cancela e a
rotina recalcula. Base de tarefas preparada sem implementar
tarefa: plano corrente com tipo/prioridade/motivo/destino/ttl
(`NpcPlan`, `setNpcPlan`, `cancelNpcPlan` em npc-logic.ts) —
rotina e reações já passam por ele; fluxo programado adaptável
futuro entra como plano a mais. Bichos percebidos vêm de
`wildlife.perceivedAnimals()`, chuva local de `rainHere` na
praça. Selo Camada 7 · v11.
Prioridades de reação (refinamento do Thiago): ataque a si mesmo
(100, emergência imediata) > ataque a outro NPC/jogador (90) >
fuga de outro morador (88) > presença hostil (85) > clima
(tempestade 70, chuva 55) > olhar bicho manso (30) > presença de
outro morador/cumprimento (20) > rotina. Emergência interrompe
abrigo, aceno e observação em curso.

## Camada 7 · v12 — nome só depois de conhecer

Desenho do Thiago: cada morador tem nome, mas ele não aparece
na tela. De perto e mirando no morador, o prompt oferece
"Perguntar o nome" (E no desktop, botão CONVERSAR no celular)
sem revelar quem é. Ao perguntar, ele para, olha para o
jogador, acena na apresentação e responde ("— Meu nome é
Marta."); só então o rótulo do nome passa a aparecer sobre a
cabeça dele, lendo de perto e desvanecendo até sumir a ~20 m.
Conhecido, o prompt vira "Conversar com Marta" e ele responde
lembrando. Quem está fugindo de emergência não para para se
apresentar — prioridade da v11 acima da conversa — e o
jogador não aprende o nome assim. Conhecidos (`knownNpcs`,
ids estáveis) gravam no save do jogador e viajam entre ilhas
(o conhecimento é do jogador, não da ilha); save antigo nasce
sem conhecer ninguém. Som novo no evento real da resposta
(`npc-nome`, duas sílabas de voz gerada pelo tom do morador).
Escolhas declaradas, não validadas: distância de conversa
(3,4 m), alcance do rótulo (~20 m) e tempos da conversa.
Selo Camada 7 · v12. 250 verificações, build limpo.
Inconclusivo até o olho do Thiago: leitura do rótulo sobre a
cabeça e sensação da apresentação no aparelho dele.

## Camada 7 · v13 — pé em todo relevo, moradores leves, nome mirando

Apontado pelo Thiago: morador não pisa só no solo. O apoio do pé
agora lê o topo exato da geometria desenhada em toda superfície
pisável do caminho dele (`supportCandidatesAt` em village.ts,
especificações nascidas junto da geometria): praça com saia,
caixa exata de cada trecho de calçada/caminho, poço/balde,
balcão e toldo de banca, poste, fundação/piso/varanda/degrau/
horta/mobília/telhado/cumeeira/chaminé das casas, tábua a tábua
da ponte/píer (fresta entre tábuas segura pela pegada), vigas,
rampa inclinada do porto, postes e cabeços (cabeço virou
obstáculo), caixas/barris do porto e placa. `npcSupportAt`
(resources.ts) combina solo escavado/monte, vila, pátio do
aparato e plataformas dinâmicas alcançáveis (pedra, tronco,
mesa/prensa/destilador, torre/escada, escombro, naufrágio,
cabana) por continuidade da altura anterior do pé — degrau até
0,68 m, sem teleportar do chão para telhado/balcão/caixa alta;
convés móvel e dorso de bicho continuam só do jogador, porque a
rotina 2D do morador não ancora neles. Peça queimada sai do
apoio e peça queimando cede com a pose. Apoio em cache por
morador, relido ao andar ou em rodízio; degrau assenta rápido e
beira alta cai de verdade. Som do passo lê a superfície real.

Travamento investigado e atacado em várias frentes, todas
ajustáveis no menu (grupo "Moradores da vila" em Opções):
população 0–8 (padrão 8; inativo não pensa, não anima, não
desenha, não colide nem é mirado, save/conhecidos preservados),
moradores desenhados até (120 m), animação cheia até (42 m),
sombra dos moradores até (38 m, 0 desliga), pensamento em tempo
real até (55 m) e nome conhecido até (20 m). Predefinição
Desempenho usa população 4 e distâncias curtas; Máxima mantém 8
e teto alto; dinâmico ligado aperta os seis sob pressão e o
manual guardado volta ao desligar. Técnicas: as 6
primitivas/materiais de cada corpo mescladas em 1 malha skinada
com cor por vértice (48 → 8 chamadas de desenho com todos
visíveis, paleta preservada), frustum culling de volta com
esfera generosa, LOD de animação e de lógica/percepção por
distância em faixas desencontradas entre moradores com dt
acumulado conservado e posição exibida interpolada, gesto em
tempo real sem a média que dessincronizava pé/raiz em quadro
irregular, obstáculos só os próximos, percepção de bichos sem
alocação por quadro e colisor do morador sem reler o chão.

Refinamento do Thiago: o rótulo com o nome só aparece quando o
jogador mira no morador e está dentro do alcance ajustado —
conhecido sem mira não mostra nome; conversar continua a 3,4 m.

Escolhas declaradas, não validadas: valores padrão/faixas dos
seis ajustes e população 4 no Desempenho/dinâmico apertado.
Selo Camada 7 · v13. 253 verificações, build limpo.
Bancada (Chromium/SwiftShader, `preview-mao/v86-*`): oito
moradores postos em ponte/píer, rampa, piso, varanda, degrau,
calçada, praça e horta com apoio = Y exibido em todos; closes
olhados em ponte, piso e calçada com o pé nivelado; menu de
moradores aberto e população 8→4→8 aplicada; nome do Caio
apareceu mirando, sumiu desviando a mira e voltou mirando de
novo. Inconclusivo até o olho do Thiago no aparelho real:
sensação de fluidez, valores dos ajustes e pé em cada relevo
andando a rotina inteira.

## Camada 7 · v14 — editor de altura dos moradores

O Thiago apontou o tornozelo dos moradores ainda coberto e pediu
regular ele mesmo antes de qualquer ajuste no projeto, como no
editor de encaixe da mão. Editor novo em `editor-moradores/`
(fonte) gerando HTML único em `publish/editor-moradores/`
(`scripts/build-editor-moradores.mjs`), publicado junto como
`editor-moradores/` ao lado do `editor/` de encaixe. Selo
Camada 7 · v14 no editor e no jogo (lote completo abaixo).

O morador nasce posicionado exatamente como em `src/npcs.ts`
(escala para a altura dele, pé do modelo cru em y=0, raiz sobre
a superfície) sobre piso, calçada ou ponte com topo exato em
y=0, parado ou andando, vista do jogo, close dos pés ou de
lado, plano da superfície e régua em cm. O único ajuste é a
altura extra do corpo em relação à superfície, por modelo
(homem/mulher), com slider, passos de 1 mm/1 cm, medida do
ponto mais baixo do corpo na animação e exportação em JSON
(`moradores.alturaExtra.homem/mulher`, em metros, 0 = como
está no jogo) para colar no chat. **Nenhum ajuste de altura
foi aplicado no jogo** — ele regula primeiro e o número dele
entra exato depois, como os JSONs do editor de encaixe.

Bancada `preview-mao/v87-editor-moradores.mjs`: editor abriu
com selo v14, Marta no piso na vista do jogo, close dos pés na
ponte andando, slider em +12 cm refletindo no JSON exportado
e zerando de volta. Inconclusivo até o olho do Thiago: o valor
que descobre o tornozelo sem flutuar, nos dois modelos.

## Camada 7 · v14 — rostos, bichos importados, sexo, ajustes e outro navio

Mesmo lote do editor de altura, pedidos do Thiago:

- **Rostos variados nos moradores**: traços procedurais presos
  ao osso `Head` (acompanham gesto, aceno e conversa), uma
  malha mesclada com cor por vértice por morador — olhos com
  branco/íris/brilho, pálpebra, sobrancelha, nariz e boca
  próprios; Marta e Nara de óculos, Rui de barba cheia, Otto
  de barba branca e óculos, Tomás de bigode, Caio de
  cavanhaque, Lina de sardas, Bia de argolas. Paleta, altura,
  temperamento, rotina, percepção e sincronia andar/velocidade
  preservados.
- **Todos os bichos terrestres com modelo importado livre**,
  mesmo tratamento dos moradores: licença CC0 conferida nas
  páginas dos autores (Quaternius via Poly Pizza; Kit Fauna
  Ameaçada Low Poly, LICENSE CC0 1.0 no repositório),
  enxugados por `scripts/enxugar-bichos.py`, animações
  variadas por estado/velocidade (idle, andar, correr, comer,
  atacar quando há clipe; balanço corporal onde o modelo não
  tem clipe de andar). 18 GLBs somam 1.090.272 bytes.
  Percepção como processo, comportamento, caça, carcaça
  (inteira importada deitada; sem couro/esqueleto procedurais),
  sons e LOD preservados; procedural continua reserva se o
  GLB falhar. **Vida marinha não trocou**: segue o sistema
  instanciado próprio (186 bichos/10 espécies).
- **Domésticos novos** na vila: cachorros (acompanham o jogador
  calmo a alguns metros), gatos e papagaios (circulam a vila/
  telhados). **Selvagens novos**: cobras e bois/vacas
  defensivos, macacos em bando com alarme social (não sobem em
  árvore nesta entrega). 17 espécies; população redistribuída
  uma vez no save antigo (`ANIMAL_POPULATION_VERSION` 12) sem
  apagar inventário, construções, livro ou buracos. Sons novos
  por evento: latido, miado, grito de papagaio, chiado,
  tagarelice e mugido.
- **Sexo oposto para todos**: nome por sexo nos avisos
  (cachorro/cadela, gato/gata, boi/vaca, bode/cabra…); só
  boi/vaca troca o modelo, o restante muda detalhe (fêmea um
  pouco menor e mais clara, coleira azul/vermelha em cachorro
  e gato, papagaia apagada, cobra fêmea mais grossa, chifres/
  barba do bode).
- **Ajustes legíveis**: cada indicador rotula as pontas
  (◀ Desempenho × Qualidade ▶ quando aplicável; descritivas
  onde não é desempenho × qualidade) e o potencial de impacto
  computacional (●○○ baixo, ●●○ médio, ●●● alto).
- **Outro modelo de navio livre, sem excluir o anterior**:
  "ship-large" do Pirate Kit 2.1 de Kenney
  (kenney.nl/assets/pirate-kit), CC0 conferida na página do
  autor e no LICENSE do pacote, enxugado para 112.788 bytes /
  1.849 triângulos. Terceiro casco atracado ao lado do
  primeiro no porto, opcional de usar, para o Thiago decidir
  qual deixar. Mesmo tipo `navio`, mesmos recursos: convés
  andável, leme/alavanca/freio/timão, tanque roubável em
  F/ENCHER (E só leme), sino/luzes e reposição, âncora em G,
  vela em T combinável com motor, colisão, ondas, fogo e
  save (save antigo com 2 tanques ganha o terceiro cheio).
  Animado por código amarrado ao estado real: velas do modelo
  desenrolam com o mesmo `amount` da vela anterior, bandeiras
  ondulam com o vento do clima, casco balança nas ondas pelo
  referencial comum. Se o GLB falhar, entra o casco anterior
  de reserva — nunca um navio sem recursos.

Inconclusivo até o olho do Thiago no aparelho: leitura dos
rostos, orientação/escala dos bichos novos no jogo, cabra
(ovelha com chifres/barba), gato (gato-maracajá com coleira),
gaivota (albatroz) e garça (soco-boi), e a comparação dos
navios lado a lado.

## Camada 7 · v15 — pés, escala dos bichos e leme do importado

O Thiago percebeu o que o editor de altura expôs: o modelo dos
moradores não tem pé — a perna termina afilada, parecendo
afundada no chão. Pé descalço procedural (sola, peito,
calcanhar/tornozelo e dedos com unha, uma malha mesclada com
cor por vértice por pé, pele do morador) preso ao osso
FootL/FootR do próprio modelo (`src/npc-feet.ts`, compartilhado
entre jogo e editor de altura): esses ossos acompanham o
tornozelo e inclinam no passo (calcanhar, apoio, ponta) no
Walk/Walk_Carry; parado/gesticulando/acenando, o osso assenta
na pose de repouso em vez de congelar no último passo. A sola
nasce em y=0 do referencial do morador e assenta na superfície
pisável que o apoio já lê (calçada, ponte, piso…), sem mudar
altura nenhuma — o editor de altura continua valendo para o
Thiago regular o conjunto, agora assentando a sola de verdade
(medida do editor lê os vértices dos pés). Sombra dos pés segue
o LOD de sombra dos moradores.

Dois defeitos que o Thiago apontou no mesmo lote:

- **Animais gigantescos**: alvos de escala rebaixados para o
  porte real ao lado de um morador de ~1,7 m — caranguejo
  45 cm, borboleta 28 cm, gato 38 cm, cachorro 52 cm, porco e
  javali 78 cm, cabra 82 cm, tartaruga 85 cm, onça 72 cm, boi
  1,32 m/vaca 1,26 m (resto na mesma régua, em
  `src/animal-models.ts`). Colisão, caça e carcaça não mudam.
- **Navio importado no leme**: sumiam chão, mastros, cabine e
  outras partes — o modelo é uma malha só para tudo isso, e de
  dentro o verso das faces era descartado (material de um lado
  só), com a esfera envolvente podendo tirar a malha inteira
  do quadro. Agora frente-e-verso e sem culling nas 6 malhas:
  parte nenhuma some de nenhum ângulo. E a vela principal
  desenrolada descia a menos de 1 m do leme, na altura do
  olho, tapando a visão de quem pilota: na vista do leme o
  pano desvanece translúcido (continua lá, com o vento); no
  convés e fora, pano cheio normal.

Selo Camada 7 · v15. 258 verificações, build limpo. Bancadas
`preview-mao/v90-*` (editor: ponte andando, piso parado,
calçada andando com o Rui; medida "Pé encostando na
superfície" nos três), `preview-mao/v91-*` (jogo: 8 moradores
com 2 pés, andando no Walk) e `preview-mao/v92-*` (cachorro/
boi na escala nova e leme do importado com vela aberta).
Inconclusivo até o olho do Thiago: leitura dos pés andando na
vila, valor final no editor, escala dos bichos no aparelho e
a vista do leme com o pano translúcido.

## Camada 7 · v16 — terceira pessoa, editor de bichos, pé simples

Desenho do Thiago: visão em terceira pessoa alternável (tecla
**P** no desktop, botão **3ª pessoa** no celular; preferência
guardada fora do save). O corpo do jogador é o **mesmo modelo
importado dos moradores** (Quaternius CC0, paleta própria, rosto
e pés), construído pelo mesmo `buildHumanBody` de `src/npcs.ts`
(`src/player-body.ts`). O item que a mão segura em primeira
pessoa continua na mão do corpo: mesmos modelos de
`src/handview.ts` presos ao punho direito, espelhando ferramenta,
concha, item empilhável, tocha acesa e carne no espeto; tronco
segurado usa `Walk_Carry`. Andar/correr usam o `Walk` do modelo
no ritmo do passo real (relativo ao convés); pular, nadar, voar
no criativo, leme, convés e montado são poses do corpo inteiro
sobre o `Idle`, sem clipe inventado (`src/third-person.ts` é a
lógica pura, testada). A câmera recua sobre o ombro paralelo ao
olhar — mira e alcance idênticos — amostrando o caminho contra
colisores, plataforma e chão: encosta na parede, não atravessa;
aproxima rápido ao bater e volta devagar. Em terceira pessoa a
mão da câmera some; voltando, ela restaura exatamente. Sons são
os existentes (passo/nado/golpe já nascem do estado real).

**Editor de tamanho dos bichos** (`editor-bichos/`, HTML único
em `publish/editor-bichos/` via `scripts/build-editor-bichos.mjs`,
publicado como `editor-bichos/`): cada uma das 18 espécies/modelos
no tamanho atual do jogo ao lado de um morador de **1,72 m**, com
régua em metros, fator 0,30×–2,50× por espécie e exportação JSON
(`bichos.tamanhos`, com altura/comprimento regulado e o atual).
**Nenhum tamanho é aplicado no jogo antes de o Thiago regular e
colar o JSON.**

Defeitos do mesmo lote: **pé simples** — removidos dedos, unhas,
peito e volta de tornozelo dos moradores (e do corpo do jogador);
fica uma forma só, sola em y=0 (`src/npc-feet.ts`). **Coleira sem
toco parado**: aro e plaquinha do cachorro/gato presos ao nó
animado do modelo (pescoço/corpo), acompanhando a animação; o
editor de bichos ganhou ajuste de coleira (altura, frente/trás,
tamanho do aro, inclinação) exportado no mesmo JSON
(`bichos.coleiras`), sem aplicar no jogo antes da regulagem dele.
**Gato sem cara de onça**: o modelo é gato-maracajá; pelagem
recolorida para cinza de gato de casa, manchas virando listra
suave.

Selo Camada 7 · v16. 260 verificações, build limpo. Bancada
`preview-mao/v94-*` (editor: cachorro/gato/boi ao lado do
morador; jogo: corpo em terceira pessoa com mão da câmera
escondida e recuo limitado pelo naufrágio). Inconclusivo até o
olho do Thiago: leitura do corpo andando/correndo/pulando/
nadando/embarcado, item na mão do corpo em cada ferramenta,
câmera em parede/convés/leme, tamanhos e coleira regulados por
ele no editor.

## Camada 7 · v17 — editor de bichos com faixa maior

Correção apontada pelo Thiago no editor de tamanho dos
bichos: mesmo no menor ajuste (0,30×) os animais ainda
estavam 10 vezes maiores que o NPC, e a inclinação da
coleira tinha liberdade limitada. A faixa do fator desceu
para **0,01×–2,50×** e o deslizador virou **logarítmico**
(posição 0–1000, passo relativo de ~0,55%): a maior parte
do curso é para diminuir, com ajuste fino também nos
tamanhos bem pequenos — no mínimo, até o boi de 1,32 m fica
abaixo de 1/10 da altura do morador. Os botões de passo
viraram multiplicativos (**÷10, −10%, −1%, +1%, +10%, ×10**),
a leitura mostra cm e porcentagem com decimal nos tamanhos
pequenos e o JSON exporta o fator com 4 casas. A
**inclinação da coleira** abriu de ±0,80 rad (±46°) para
**±π (±180°)**, giro completo do aro. O que ele já tinha
regulado no editor continua guardado (mesma chave de
armazenamento) e **nenhum tamanho é aplicado no jogo**
antes de ele colar o JSON. Editor republicado junto
(`editor-bichos/`, e o de moradores com o selo novo).
Também dá para **selecionar malhas (poliedros) do modelo**
— tocando na parte na vista ou na lista de malhas da
espécie (nome e triângulos, caixa amarela na selecionada) —
e **excluir as selecionadas**: elas somem no editor e vão
no JSON em `bichos.malhasExcluidas` por espécie
(ids `nome#índice`), sem aplicar no jogo ainda.

Selo Camada 7 · v17. 261 verificações, build limpo.

## Camada 7 · v18 — números do Thiago aplicados

O Thiago regulou os bichos no editor comparando ao NPC de
1,72 m e colou o JSON (`bichos-thiago-2026-12-27.json`).
Aplicados **exatamente** os tamanhos dele: porco 0,8061 m,
cabra 0,7464 m, garça 0,8319 m, onça 0,6553 m, javali
0,6535 m, cachorro 0,7779 m, gato 0,2931 m, papagaio
0,3116 m, boi 1,4738 m, vaca 1,4703 m e as espécies de
comprimento bem pequenas que ele deixou perto do mínimo
do editor (caranguejo 0,0045 m, gaivota 0,0263 m, tartaruga
0,0126 m, lagarto 0,0202 m, borboleta 0,0121 m, cobra
0,011 m, macaco 0,0204 m). Peixe veio com fator 1 (não
ajustado) e ficou 0,5 m; nenhuma malha excluída. Coleira do
**cachorro** aplicada inteira (altura −0,04, frente −0,03,
tamanho 0,67, inclinação 0,91) já no nascimento. Coleira do
**gato**: só o tamanho do aro (1, como estava) — a posição
dele bateu nos limites do editor (altura −0,35, frente
+0,35) e **não foi aplicada**; a faixa de posição da coleira
no editor abriu de ±0,35 para **±1,50** para ele regular de
novo. O editor de bichos ganhou chave de armazenamento nova
(os fatores antigos já estão no jogo; reaplicá-los
encolheria duas vezes) e nasce com a coleira como está no
jogo. Selo Camada 7 · v18.

## Camada 7 · v19 — coleiras do Thiago aplicadas

O Thiago regulou de novo no editor de bichos com a faixa de
posição maior e colou o JSON
(`bichos-thiago-2026-12-27-v18.json`), mandando aplicar
tudo. Coleiras aplicadas **exatamente**, inteiras:
**cachorro** altura −0,09, frente −0,06, tamanho 0,81,
inclinação 0,96; **gato** altura 0,37, frente 1,14,
tamanho 1,04, inclinação −1,71 — já no nascimento. Os
tamanhos vieram com fator 1 (já aplicados na v18) e não
foram reaplicados, para não encolher duas vezes; nenhuma
malha excluída. O editor de bichos ganhou chave de
armazenamento nova e nasce com as coleiras como estão no
jogo. Selo Camada 7 · v19.

## Camada 7 · v20 — animação básica de todos, sem tocos

Defeitos apontados pelo Thiago: quase todos os animais
importados sem animação nenhuma (porco e cachorro tinham) e
todos com pernas e rabo adicionais que não fazem parte do
modelo. Duas causas: (1) o enxugador descartava os **morph
targets** do Kit Fauna e achatava os pesos morph no
downsample — os canais "weights" animavam o vazio; (2) o
detalhe procedural por distância (perna/rabo/pinça) religava
por cima do visual importado quando o jogador chegava perto.
Correção: enxugador preserva morph targets e pesos por
chave, os seis bichos morph (caranguejo, gaivota, tartaruga,
lagarto, cobra, macaco) foram reenxugados da fonte CC0, e
parte viva procedural nunca aparece com visual importado —
nem viva, nem sobrando sobre carne/esqueleto. Orientação
dele: animações básicas de geral agora (repouso/andar/correr/
voar/nadar dos próprios modelos), refinamento de cada um
depois. Bancada conferiu as 18 espécies animando o clipe de
andar. Selo Camada 7 · v20.

## Camada 7 · v21 — animação coerente de seis bichos

Defeitos apontados pelo Thiago: garça sem animação, voando de
asas fechadas como se estivesse em pé no chão; macaco de
patas travadas; cobra sem esticar para andar em S; gato
deslizando de patas travadas; papagaio voando de asas
fechadas com um pedaço de tronco preso na pata do próprio
modelo; caranguejo deslizando sem mover as patinhas. Causa:
garça e papagaio só têm clipe de cabeça no modelo,
macaco/cobra/caranguejo só morph de respiração de ~2% e a
passada do gato era curta demais para ler. Correção:
animação procedural por código sobre a geometria/nós do
próprio modelo, presa à fase real da passada — asa abrindo e
batendo com corpo horizontal e pernas esticadas para trás no
voo (garça/papagaio), perna alternando no chão, membros do
macaco em passada diagonal com cauda balançando, cobra
esticando e ondulando em S com onda viajando, patinhas do
caranguejo em sequência levantando, passada do gato ampliada
com elevação da pata. O galho do papagaio (material
madeira_escura do modelo) some. Mistura suave ao começar/
parar e ao decolar/pousar; carcaça volta à geometria
original. A bancada achou outra causa: a caixa pré-computada
do loader vem errada nos modelos morph quantizados e a
escala de macaco/cobra/caranguejo (e gaivota/tartaruga/
lagarto) saía fora do tamanho que o Thiago regulou; a
medição do modelo passou a ser pelos vértices reais, então
o tamanho no jogo é o regulado. Selo Camada 7 · v21.

## Camada 7 · v22 — terceira pessoa, galope e rótulo

Defeitos apontados pelo Thiago: na terceira pessoa o avatar
aparecia deitado flutuando no ar, sem animação nenhuma e com
a ferramenta gigantesca; melhorar a animação de cachorro,
gato e onça correndo; rótulo de nome do NPC aparecendo atrás
das nuvens. Causas da terceira pessoa: a inclinação de
nado/voo tinha o sinal trocado e girava pela sola (corpo de
costas no ar), o Idle do modelo não anima os braços e a pose
por código somava rotação a cada quadro sem restaurar a base
(braços girando sem parar), e o item era filho do osso do
punho, cuja escala mundial é ~55x pela armadura do modelo.
Correção: corpo em pé assentado nos pés em terra, nado/voo
inclinando para a frente com pivô na cabeça/olho e braçada/
pernada animadas, base dos braços restaurada antes da pose,
item seguindo a posição do punho em escala real de metros.
Correndo: cachorro com o Gallop no ritmo da passada longa,
gato e onça com galope por código (par da frente junto, par
de trás junto, corpo arqueando na suspensão) sobre o
Caminhar acelerado, e passada da fuga longa no wildlife para
a fase acompanhar a distância sem vibrar nem deslizar.
Rótulo do nome: profundidade de verdade e renderOrder abaixo
das nuvens (a nuvem na frente cobre o nome), aparecendo só
com a mira no morador conhecido e dentro do alcance — sem
forçar a mira ao perguntar o nome. Selo Camada 7 · v22.

## Camada 7 · v23 — galope felino alongado e flexível

Defeito apontado pelo Thiago: a animação do cachorro correndo
melhorou, mas a do gato continuava a mesma; gato e onça
correndo devem ser similares à do cachorro, com o corpo mais
alongado e flexível. Correção: galope procedural felino com a
coluna trabalhando por deformação de vértice no `rig_corpo` —
estica e afina na pose estendida (par da frente para a frente,
par de trás para trás) e encolhe arqueando o dorso na pose
recolhida, com ombro/quadril viajando junto, amplitude de
perna maior, suspensão uma por passada e galope entrando cedo
(fechando antes da velocidade de fuga máxima, que era quando o
gato "correndo" ainda lia quase andando). Cabeça/cauda da
onça e a coleira do gato acompanham a coluna sem mudar os
números regulados. Bancada lateral ampliada conferiu as poses
estendida e recolhida do trio. Selo Camada 7 · v23.

## Camada 7 · v24 — pets com dono, pata na calçada e interação

Defeitos apontados pelo Thiago: cachorro sempre nascia preso
entre a barraca de feira e um tronco perto do poço; muitos
cachorros/gatos na vila; bichos afundando as patas nas
calçadas; coleira do gato fora do pescoço regulado. Desenho
acrescentado por ele: interação com pets e alguns selvagens,
sem comando de treino, e moradores donos de bois/vacas em
relação 1 para 1 ou 1 para vários; o mesmo vale para
cachorros e gatos. Correção: vila com 2 cachorros, 1 gato e
2 papagaios, todos com dono, casa e nascimento livre perto da porta do dono; coleira só em
cachorro/gato com dono (fora da vila, sem coleira); rotina,
acompanhamento, voo do papagaio e reciclagem presos ao
entorno da casa, sem impedir fuga/alerta. Marta tem cachorro
e gata (1 para vários) e Bia tem uma cachorra (1 para 1).
Gado da vila: Rui com boi e vaca no mesmo pasto, Otto com uma vaca. Pata lê o
topo real de praça/calçada/ponte/piso/varanda/degrau/horta/
pátio por continuidade, sem subir em balcão/telhado/caixa/
poço. Coleira do gato mantém exatamente os números enviados
pelo Thiago e passa a acompanhar o pescoço animado no galope
(coluna esticando/recolhendo e arco do dorso), voltando ao
ponto regulado ao parar. Interação no E/botão: fazer carinho,
conversar com papagaio ou aproximar-se com calma de gado,
cabra, porco, macaco e tartaruga; o bicho escolhe aproximar,
esfregar, responder, cheirar, observar, recuar ou recolher
conforme espécie, confiança, temperamento, vínculo e
ferimento — sem senta/deita. Sons novos nascem com o gesto:
carinho/choramingo e plaquinha, ronrono, resposta do papagaio/
macaco, fungada/cheirada do gado e roçada do recuo. Selo
Camada 7 · v24.

## Camada 7 · v25 — zoom e câmera do veículo

Desenho do Thiago: em terceira pessoa, o scroll do mouse
aproxima e afasta o zoom no personagem (1,8–9 m, suave, com a
colisão de parede/chão de sempre); na primeira pessoa o scroll
continua trocando o espaço da barra. Ao assumir o leme de
qualquer embarcação — mesmo vindo da primeira pessoa — entra a
câmera do veículo: afastada conforme o porte (barco 8 m,
jangada 9 m, motor 11 m, navio 19 m), orbitando a embarcação
com o mouse/arrastar e com zoom no scroll; o corpo aparece no
leme encarando a proa, sem girar com a órbita, e a vela do
navio aparece inteira (o pano translúcido fica só para a
primeira pessoa do leme). Começar a acelerar — remar, subir a
alavanca, motor/vela empurrando — centraliza a câmera atrás da
popa olhando a proa; orbitando com a embarcação em movimento,
ela só volta a centralizar depois que o jogador para de
orbitar e passam 2,5 s; parado, orbitar é livre. P no desktop
e o botão no celular voltam à primeira pessoa do jogador no
leme (e de novo à câmera do veículo), sem apagar a preferência
de fora: largar o leme restaura primeira/terceira pessoa como
estava. Selo Camada 7 · v25.

## Camada 7 · v26 — avatar no timão, navios importados e vela

Desenho do Thiago: ao assumir o controle do veículo, o avatar
fica segurando o comando físico indiferente da direção da
câmera — corpo encarando a proa, as duas mãos no timão/cana
por IK, e o comando girando conforme o controle virtual do
usuário (o timão da tela e o físico viram os mesmos ±135°;
barco a remo e jangada ganharam cana de leme física com
travessa, pá na água e rangido próprio no movimento real da
direção). Item da mão some no leme: mão ocupada não segura
ferramenta. Decisão dele também: os navios anteriores foram
removidos — o porto tem só o modelo importado, duplicado nas
duas vagas (save antigo migra: o importado vira o navio 0 com
tanque/marca dele, o duplicado nasce cheio). E a vela
desenrolada que não movia o navio foi corrigida: a zona morta
larga matava o empurrão justamente na rota de volta contra o
vento predominante; agora rumo fechado ainda navega devagar
orçando, só o olho do vento não empurra, o arranque é legível,
desenrolar recolhe a âncora junto (com som e aviso) e o leme
responde sob vela mesmo devagar. Motor mais rápido que a vela:
teto do pano abaixo da máxima da máquina e motor+vela sem
passar dela. Selo Camada 7 · v26.

## Camada 7 · v27 — casas maiores, cômodos e mobília individual

Desenho do Thiago antes do editor da vila: aperfeiçoar as
casas com modelos maiores, mais cômodos acessíveis e não
mobiliados, pesquisando e colocando as mobílias
individualmente como outros modelos. Pesquisa: os modelos
livres de casa encontrados nos kits são cascas de exterior,
sem interior nem cômodos entráveis — então a casca é
procedural do próprio jogo, maior (7,6×6,2 m) e
compartimentada, nascendo sem mobília embutida (a mesa/cama/
caixote procedurais antigos saíram), e a mobília entra peça a
peça de outro kit: Furniture Kit 2.0 de Kenney
(kenney.nl/assets/furniture-kit), licença CC0 conferida na
página do autor e no License.txt do pacote em 2026-12-27.
Trinta peças enxugadas por `scripts/enxugar-mobilia.py`
(228.124 bytes no total), cada uma um modelo individual posto
no cômodo pela planta (`villageFurniture` em `world.ts`),
dentro do grupo da casa — queimou a casa, a mobília some
junto. Cômodos em anel sem beco: sala (porta da frente
deslocada), cozinha, quarto e banheiro, divisórias com vão de
porta e folha aberta em cada vão, janelas de verdade em todos
os cômodos (acesas à noite só onde há lampião interno, regra
da v16), varanda maior com degrau na porta, empenas fechadas,
horta ao lado da sala e três conjuntos de mobília alternando
entre as dez casas, metade com a planta espelhada. Colisor e
apoio leem a mesma planta do visual: mobília sólida barra e
serve de apoio no topo, tapete/livro/luminária não barram,
vão nenhum tampado, bicho continua sem entrar pela porta.
Sons novos nascem com a modificação: passo no piso de
madeira da casa (`passo-piso-casa`, e a superfície construída
da vila passou a mandar no passo — varanda/degrau/ponte
madeira, praça/calçada/fundação pedra, horta terra) e o
assoalho rangendo ao cruzar o vão e trocar de cômodo andando
(`casa-assoalho-rangendo`). Selo Camada 7 · v27.

## Camada 7 · v28 — névoa na cor dominante da área

Desenho aprovado pelo Thiago: em vez de a ilha esbranquiçar
sempre para a mesma cor clara ao se afastar, a névoa de
distância toma gradualmente a cor dominante da área que ela
cobre na vista — olhando o mar puxa para o azul, a mata para o
verde, a areia para o quente e o céu para o horizonte da hora,
casando também com clima e crepúsculo. A avaliação é analítica
pelos dados do mundo à frente da câmera (grade pequena de
raios sobre terreno, mata, mar e céu, ilha de destino incluída
na travessia), repetida em intervalo curto e amortizada, sem
ler pixel da tela: a própria névoa não contamina a amostra e
não há leitura de volta da GPU travando o quadro. Suavização
em duas etapas (`fog-color.ts`): o alvo aceito anda só um
pedaço rumo a cada amostra nova e a cor vigente persegue o
alvo com constante de tempo bem longa, teto de velocidade de
mudança e zona morta — a própria cor da névoa muda
gradualmente, sem salto quando a dominante percebida muda de
repente, disfarçando a própria névoa. A dominante manda no
matiz e a paleta da hora segura a claridade; chuva, calor,
poeira do entardecer, mar aberto e a névoa debaixo d'água
continuam mandando como antes por cima dela. Selo Camada 7 ·
v28.

## Camada 7 · v29 — editor de mundo arrastar e soltar; névoa só do corpo ofuscado

Desenho aprovado pelo Thiago: **editor de mundo**
(`editor-mundo/`, HTML único em `publish/editor-mundo/` via
`scripts/build-editor-mundo.mjs`, lógica pura em
`src/world-editor.ts`) para arrastar e soltar casas, calçadas
e todos os itens da vila e das ilhas — alternando entre Vila,
Ilha da vila e Ilha do naufrágio, sobre o terreno real de
cada seed, com árvores/pedras procedurais nos pontos gerados
de verdade. Ferramentas: mover/selecionar arrastando (o item
assenta no nível do chão onde soltar; embarcação na água,
píer no convés), adicionar uma vez, adicionar continuamente
clicando/arrastando com espaçamento, câmera orbital, encaixe
opcional em 0,5 m/15°, duplicar, girar, redimensionar,
excluir, desfazer/refazer e restaurar o original. Catálogo
adicional de 50 itens: casas e barracos de madeira, itens de
vila/cidade (calçada, praça, poço, banca, poste, cerca,
portão, horta, píer, porto…), ruínas (parede, arco, torre,
coluna, casa caída, naufrágio, caverna), natureza (árvores,
palmeira, plantas, pedras, tronco), embarcações (canoa a
navio) e ilha/praia. Item colocado à mão guarda o id que já
tem no jogo (`vila:casa:0`…); item procedural guarda id
estável ilha+tipo+índice do sorteio
(`origem:procedural:arvore:17`), o mesmo índice do save.
Item com função avisa a ligação que a mudança quebra (casa
com dono leva porta/rotina/pets, calçada/praça são rota,
poço/banca são rotina, porto/navio, livro nos pontos de
exploração, árvore/pedra-fonte). A lista e a exportação
mostram **somente as informações modificadas (delta)** —
modificados de→para, adicionados e excluídos por área, área
sem mudança nem aparece — para copiar/baixar e colar no
chat. **Nada do delta está aplicado no jogo**: aplicar só
depois de o Thiago colar o JSON e mandar, com os sons
correspondentes nascendo junto se virar modificação
aplicável. O editor guarda o trabalho no navegador dele.

Correção do Thiago na névoa da v28: a avaliação considera
**apenas a cor original do corpo ofuscado pela névoa** —
raio que não acerta corpo (céu/horizonte claro) é descartado
em vez de dominar para branco, o peso de cada corpo é a
fração que a névoa de fato ofusca naquela distância (zero
antes de ela começar) e a cor final é a do corpo inteira,
sem mistura com a paleta clara da hora; sem corpo ofuscado
na vista, a cor vigente se mantém. Suavização em duas etapas
e teto de velocidade continuam: a cor muda gradualmente, sem
oscilar. Selo Camada 7 · v29.

## Camada 7 · v30 — delta do editor de mundo do Thiago aplicado

Delta colado por ele em 2026-12-27 (salvo em
`mundo-thiago-2026-12-27.json`): vila com 35 modificados e 6
excluídos, origem com 1 adicionado. Aplicado exatamente como
ele deixou, com fonte única em `src/world-layout.ts` lida por
visual, colisão, apoio, rotas dos moradores, fogo e pela base
do próprio editor (próximo delta parte do desenho novo).
Casas 2/4/5/8/9, bancas 1/2/3, hortas 2/4/5/8 separadas das
casas (visual/apoio/colisor de bicho próprios), calçadas
movidas, atalhos e caminhos das casas 1/4/8/9 excluídos,
postes/caixas/barris movidos (barris fora do píer assentam no
terreno), navios nas vagas novas (casco ainda atracado na
vaga antiga migra; casco já navegado não é teleportado),
quatro árvores procedurais movidas pelo índice estável depois
do sorteio (clareiras congeladas nas casas da v29 para não
res-sortear a mata) e ruína de casa entrável na origem em
(14,5; -8,5), com laje de pedra pisável (passo de pedra),
paredes com colisão e telhado caído de madeira inflamável.
Divergências declaradas da simplificação do editor: a casa lá
é a pegada 7,6×6,2 m e no jogo a varanda avança até ~4,45 m
do centro antes da escala; a calçada lá é trecho reto e no
jogo acompanha o terreno subdividida; a caixa empilhada
`vila:caixa:2` guarda a altura da pilha; a calçada da casa 2
e a horta da casa 9 não entraram no delta e ficaram onde
estavam; a árvore `vila:procedural:arvore:60` foi para
(219,5; 337,5), fora da ilha, aplicada exatamente. Leitura
visual/sensação aguardando o olho do Thiago. No mesmo lote,
a mira do rótulo de nome do morador ficou precisa: só com o
raio sobre o corpo (largura e altura reais), o mais próximo
na linha vence — cone largo de direção geral não acende mais
o nome (margem maior no toque). Selo Camada 7 · v30.

## Camada 7 · v31 — NPC contorna parede e calçada flexível

Apontado pelo Thiago: moradores ainda andando contra paredes
e calçadas (inclusive a central) cobertas pelo chão conforme a
topologia. NPC: sonda à frente no rumo desejado — colisão bem
em frente dentro do alcance escolhe o lado de contorno uma vez
(o de melhor saída) e o morador se compromete com ele até o
rumo liberar, recalculando a direção a cada passo dentro do
lado; lado fechado de vez com o outro livre recalcula, e
travamento andando vira o lado com escape aberto. Era o
equilíbrio repulsão radial × tangente por círculo que prendia
o morador na parede de colisores alinhados. Calçadas: fita
flexível com grade de vértices a cada ~0,6 m ao longo e
~0,55 m através da largura, cada vértice assentado no terreno
(+0,11 m), saia lateral/de topo descendo abaixo do chão;
praça em disco radial flexível pelo mesmo princípio (o
cilindro plano enterrava até ~0,28 m na borda). Desenho e
apoio do pé leem a mesma grade interpolada. Selo Camada 7 · v31.

## Camada 7 · v32 — portas comunicadas e base viva dos moradores

Desenho aprovado pelo Thiago, nesta ordem. 1) Construções
comunicam ao jogo as coordenadas das portas em relação à
posição/ângulo da construção (`src/building-doors.ts`): a casa
declara cinco portas na planta (frente rua↔sala e internas
sala↔cozinha, cozinha↔banheiro, quarto↔banheiro, sala↔quarto)
e o jogo identifica cada uma no mundo pela pose, escala e
espelho — centro do vão, largura, rumo de saída, ponto livre
dos dois lados e cômodos ligados. Vila, rotas dos moradores e
interação leem a mesma porta do registro; girar/mover a casa
move as portas junto. 2) Base viva dos NPCs: cada morador tem
personalidade (sociabilidade, curiosidade, cautela,
diligência), necessidades (fadiga, fome, sede, solidão,
insegurança), medo, memória (familiaridade/confiança no
jogador, conversas, último perigo, lugares frequentados) e
aprendizado (cautela por espécie, uso de portas e de abrigo),
tudo salvo no save. Percepção avalia o comportamento do bicho
— espécie, distância, aproximação, agitação, ataque, fuga —
não só a espécie: hostil calmo longe gera cautela/distância de
respeito, vindo ou atacando gera fuga para dentro da própria
casa pelas portas conhecidas. Chuva abriga dentro de casa,
noite recolhe até o quarto pelos cômodos, sede/fome/fadiga/
solidão viram ação corporal (beber no poço/cozinha, comer na
banca/cozinha, descansar, procurar outro morador). A
consciência aparece nas ações conforme estados e percepções,
não em falas. Corrigido o morador travado em "fugindo do
perigo" parado sem interação: conversa só é bloqueada com
ameaça fresca e forte sustentando o medo; perigo passado ou
abrigado parado volta a conversar, e o plano de fuga expira.
Sons novos no gesto real: alerta, porta cruzada, beber, comer
e descansar. Selo Camada 7 · v32.

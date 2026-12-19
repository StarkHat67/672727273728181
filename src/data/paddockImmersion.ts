import { CIRCUITS } from './circuits';
import { getRivalArcSocialQuote } from './livingWorld';
import { CareerState, RaceWeekendResult, SocialPost, SocialRole, Tier } from '../types/game';
import { getTierFeatures } from '../engine/tierFeatures';

export type PressContextTag =
  | 'vitoria'
  | 'podio'
  | 'meio'
  | 'dnf'
  | 'rival'
  | 'estrategia'
  | 'chuva'
  | 'campeonato';

export type PressTone = 'humilde' | 'confiante' | 'polêmico';

export interface PressOption {
  tone: PressTone;
  label: string;
  responsePreview: string;
  moral: number;
  popularidade: number;
  relacaoEquipe: number;
  rivalDelta?: number;
}

export interface PressQuestion {
  id: string;
  tag: PressContextTag;
  reporter: string;
  outlet: string;
  question: string;
  options: [PressOption, PressOption, PressOption];
}

export interface PressContext {
  finishPos: number;
  gridPos: number;
  dnf: boolean;
  wasWet: boolean;
  hasRival: boolean;
  rivalName: string;
  rivalIntensity: number;
  beatRival?: boolean;
  rivalControversy?: boolean;
  isTitleDecision?: boolean;
  hadStrategyIssue: boolean;
  champRank: number;
  gpName: string;
  circuitName: string;
  teamName: string;
  seed: number;
}

const makeOpts = (
  humilde: string,
  confiante: string,
  polemico: string,
  h: [number, number, number] = [2, 2, 7],
  c: [number, number, number] = [5, 5, 2],
  p: [number, number, number] = [-1, 10, -7]
): [PressOption, PressOption, PressOption] => [
  {
    tone: 'humilde',
    label: humilde,
    responsePreview: 'Elogia a equipe e mantém os pés no chão.',
    moral: h[0],
    popularidade: h[1],
    relacaoEquipe: h[2],
  },
  {
    tone: 'confiante',
    label: confiante,
    responsePreview: 'Postura firme de quem confia no próprio ritmo.',
    moral: c[0],
    popularidade: c[1],
    relacaoEquipe: c[2],
  },
  {
    tone: 'polêmico',
    label: polemico,
    responsePreview: 'Declaração forte que agita as redes e o paddock.',
    moral: p[0],
    popularidade: p[1],
    relacaoEquipe: p[2],
  },
];

// 45 perguntas contextuais únicas (mínimo exigido: 40)
export const PRESS_QUESTIONS: PressQuestion[] = [
  // VITÓRIA (6)
  {
    id: 'pq_win_1',
    tag: 'vitoria',
    reporter: 'Rafael Tavares',
    outlet: 'Paddock Brasil',
    question: 'Vitória dominante em {gp}! Qual foi o ponto de virada da sua corrida?',
    options: makeOpts(
      'O carro estava impecável, a equipe na fábrica merece esse troféu.',
      'Controlei o ritmo desde a largada e sabia a hora exata de atacar.',
      'Sem drama: quando eu entro em sintonia, o resto do grid só assiste.'
    ),
  },
  {
    id: 'pq_win_2',
    tag: 'vitoria',
    reporter: 'Camila Duarte',
    outlet: 'Velocidade TV',
    question: 'O que passou pela sua cabeça nas últimas voltas rumo à bandeirada?',
    options: makeOpts(
      'Só agradecia aos mecânicos pelo pit stop limpo e pelos pneus certos.',
      'Foco total em cada ponto de freada para não dar nenhuma brecha.',
      'Pensava no quanto os críticos falaram antes da largada. Silêncio agora.'
    ),
  },
  {
    id: 'pq_win_3',
    tag: 'vitoria',
    reporter: 'Lucas Andrade',
    outlet: 'Grid Diário',
    question: 'Essa vitória em {circuito} muda o patamar da sua temporada?',
    options: makeOpts(
      'É um grande passo, mas ainda temos muito trabalho pela frente.',
      'Mostramos que podemos vencer em qualquer tipo de traçado.',
      'O título é questão de tempo se o resto não acordar logo.'
    ),
  },
  {
    id: 'pq_win_4',
    tag: 'vitoria',
    reporter: 'Marina Costa',
    outlet: 'Telemetria News',
    question: 'Como lidar com a empolgação da arquibancada após subir ao lugar mais alto?',
    options: makeOpts(
      'Esse carinho é combustível, mas mantemos a cabeça fria para a próxima etapa.',
      'Adoro sentir essa energia — ela me faz tirar os últimos décimos.',
      'Eles vieram ver espetáculo, e eu entreguei exatamente o que prometeram.'
    ),
  },
  {
    id: 'pq_win_5',
    tag: 'vitoria',
    reporter: 'Thiago Mendes',
    outlet: 'Rádio Box',
    question: 'A {equipe} acertou em cheio na estratégia vencedora hoje?',
    options: makeOpts(
      'Cem por cento. Eu apenas executei o plano brilhante que eles montaram.',
      'Trabalhamos bem juntos e li a pista do jeito certo nos momentos-chave.',
      'Acertaram depois que eu insisti no rádio. Ainda bem que me ouviram.'
    ),
  },
  {
    id: 'pq_win_6',
    tag: 'vitoria',
    reporter: 'Beatriz Nogueira',
    outlet: 'Setor 3',
    question: 'Você dedicaria essa vitória a alguém especial no paddock?',
    options: makeOpts(
      'A cada mecânico que virou a madrugada preparando o carro na garagem.',
      'Aos fãs que acreditam no nosso projeto desde o começo da temporada.',
      'Dedico a quem duvidou que a gente chegaria aqui com esse ritmo.'
    ),
  },

  // PÓDIO (6)
  {
    id: 'pq_pod_1',
    tag: 'podio',
    reporter: 'Rafael Tavares',
    outlet: 'Paddock Brasil',
    question: 'Pódio sólido em {gp}! Sai satisfeito ou sentiu gosto de quero mais?',
    options: makeOpts(
      'Muito feliz pelos pontos valiosos para a equipe e pelo trabalho coletivo.',
      'Saio contente, mas já olho para a próxima etapa pensando na vitória.',
      'Pódio é legal, mas com um carro mais rápido essa corrida era minha.'
    ),
  },
  {
    id: 'pq_pod_2',
    tag: 'podio',
    reporter: 'Helena Rocha',
    outlet: 'Curva 1',
    question: 'A disputa pelas três primeiras posições foi intensa. Como avalia seu desempenho?',
    options: makeOpts(
      'Foi limpo e estratégico. Graças ao time conseguimos manter a regularidade.',
      'Extraí tudo que tinha na borracha e segurei a pressão até o fim.',
      'Se tivessem me deixado atacar livre desde o início, eu subia no topo.'
    ),
  },
  {
    id: 'pq_pod_3',
    tag: 'podio',
    reporter: 'Bruno Almeida',
    outlet: 'Fórmula Total',
    question: 'Faltou pouco para o P1 em {circuito}. Onde a vitória escapou?',
    options: makeOpts(
      'O vencedor fez um trabalho excelente hoje. Vamos analisar os dados juntos.',
      'Dois ou três décimos em pista limpa fariam a diferença no stint final.',
      'Perdemos tempo atrás de retardatários e numa janela tímida demais.'
    ),
  },
  {
    id: 'pq_pod_4',
    tag: 'podio',
    reporter: 'Juliana Freitas',
    outlet: 'Pit Lane BR',
    question: 'Mais um troféu na estante. A consistência é a chave da {equipe} este ano?',
    options: makeOpts(
      'Sem dúvida, somar pontos grandes todo domingo é mérito do grupo inteiro.',
      'Estou pilotando com maturidade e sabendo quando arriscar ou segurar.',
      'Consistência é bom, mas não quero ficar conhecido só por chegar em terceiro.'
    ),
  },
  {
    id: 'pq_pod_5',
    tag: 'podio',
    reporter: 'Diego Lima',
    outlet: 'Reta Oposta',
    question: 'Qual foi o momento mais tenso dessa corrida até garantir o pódio?',
    options: makeOpts(
      'A relargada exigiu calma, e o engenheiro me manteve muito tranquilo no rádio.',
      'Tive que defender por dentro nas últimas voltas sem travar os pneus.',
      'O momento mais tenso foi tentar convencer o pit wall a não perder tempo.'
    ),
  },
  {
    id: 'pq_pod_6',
    tag: 'podio',
    reporter: 'Sofia Pires',
    outlet: 'Asfalto Quente',
    question: 'O que a torcida pode esperar da {equipe} na próxima etapa?',
    options: makeOpts(
      'Muita dedicação na fábrica e pés no chão para repetir o bom resultado.',
      'Vamos brigar de igual para igual pela pole e pelo degrau mais alto.',
      'Se os rivais não trouxerem pacote novo rápido, vão ver nosso retrovisor.'
    ),
  },

  // MEIO DE PELOTÃO / FORA DO PÓDIO (6)
  {
    id: 'pq_mid_1',
    tag: 'meio',
    reporter: 'Lucas Andrade',
    outlet: 'Grid Diário',
    question: 'Terminar em P{posicao} no {gp} ficou dentro ou abaixo do esperado?',
    options: makeOpts(
      'Foi um dia de aprendizado. Vamos revisar cada dado com os engenheiros.',
      'Acredito que tirei o máximo possível do carro nas condições de hoje.',
      'Não vou maquiar: um carro desse tamanho não pode brigar tão atrás.'
    ),
  },
  {
    id: 'pq_mid_2',
    tag: 'meio',
    reporter: 'Camila Duarte',
    outlet: 'Velocidade TV',
    question: 'O tráfego no meio do pelotão atrapalhou seu ritmo em {circuito}?',
    options: makeOpts(
      'Faz parte da corrida. Precisamos classificar melhor para evitar o pelotão.',
      'Lutei cada curva e consegui fazer boas ultrapassagens mesmo no ar sujo.',
      'Teve gente defendendo como se valesse o campeonato na volta cinco.'
    ),
  },
  {
    id: 'pq_mid_3',
    tag: 'meio',
    reporter: 'Thiago Mendes',
    outlet: 'Rádio Box',
    question: 'Onde a {equipe} precisa evoluir urgentemente para entrar no top 3?',
    options: makeOpts(
      'Nos detalhes de acerto e gestão de pneus. Tenho confiança plena no time.',
      'Com um pouco mais de ritmo de classificação, já entramos na briga da frente.',
      'Precisamos de peças que funcionem na pista, não só no túnel de vento.'
    ),
  },
  {
    id: 'pq_mid_4',
    tag: 'meio',
    reporter: 'Marina Costa',
    outlet: 'Telemetria News',
    question: 'Como manter o moral alto depois de um domingo discreto?',
    options: makeOpts(
      'Fechando fileiras com a garagem. Temporada longa se constrói assim.',
      'Eu sei da minha velocidade. Amanhã já viro a chave para a próxima pista.',
      'Meu moral só baixa quando vejo potencial sendo desperdiçado toda corrida.'
    ),
  },
  {
    id: 'pq_mid_5',
    tag: 'meio',
    reporter: 'Bruno Almeida',
    outlet: 'Fórmula Total',
    question: 'O acerto do carro se comportou como você esperava nos treinos?',
    options: makeOpts(
      'Tivemos algum desequilíbrio, mas a equipe reagiu bem dentro do possível.',
      'Me adaptei rápido ao desgaste e mantive o carro na pista sem erros.',
      'Na sexta já avisei que o balanço estava errado, e o domingo provou isso.'
    ),
  },
  {
    id: 'pq_mid_6',
    tag: 'meio',
    reporter: 'Beatriz Nogueira',
    outlet: 'Setor 3',
    question: 'Qual ponto positivo você leva desse fim de semana?',
    options: makeOpts(
      'A união da garagem e a quilometragem importante para desenvolver o carro.',
      'Minha constância nos stints e a agressividade certa na largada.',
      'O único ponto positivo é que finalmente vamos sair desse circuito.'
    ),
  },

  // DNF (5)
  {
    id: 'pq_dnf_1',
    tag: 'dnf',
    reporter: 'Rafael Tavares',
    outlet: 'Paddock Brasil',
    question: 'Um abandono duro no {gp}. Como você está digerindo esse resultado?',
    options: makeOpts(
      'Faz parte do automobilismo. Vou apoiar o time para voltarmos mais fortes.',
      'Dói, mas minha cabeça já está na próxima corrida para recuperar esses pontos.',
      'Inaceitável abandonar assim quando tínhamos corrida na mão. Algo tem que mudar.'
    ),
  },
  {
    id: 'pq_dnf_2',
    tag: 'dnf',
    reporter: 'Helena Rocha',
    outlet: 'Curva 1',
    question: 'A confiabilidade preocupa a {equipe} para a sequência da temporada?',
    options: makeOpts(
      'Confio totalmente nos engenheiros para identificar a causa e corrigir.',
      'Aconteceu uma vez, não vai nos parar. Ainda temos ritmo para reagir.',
      'Se continuar quebrando assim, não tem piloto no mundo que salve o ano.'
    ),
  },
  {
    id: 'pq_dnf_3',
    tag: 'dnf',
    reporter: 'Diego Lima',
    outlet: 'Reta Oposta',
    question: 'Você ainda vê chances claras de recuperar o prejuízo no campeonato?',
    options: makeOpts(
      'Um passo de cada vez. Precisamos terminar bem as próximas provas juntos.',
      'Com certeza! Já virei situações mais difíceis e vou acelerar tudo.',
      'Depende se o carro vai me deixar chegar na bandeirada ou não.'
    ),
  },
  {
    id: 'pq_dnf_4',
    tag: 'dnf',
    reporter: 'Juliana Freitas',
    outlet: 'Pit Lane BR',
    question: 'Qual mensagem você deixa para os torcedores depois de abandonar em {circuito}?',
    options: makeOpts(
      'Obrigado pelo apoio sempre. Voltaremos ainda mais unidos na próxima etapa.',
      'Não desistam agora: o melhor da temporada ainda está por vir.',
      'Desculpa pelo espetáculo curto — prometo descontar na pista sem alívio.'
    ),
  },
  {
    id: 'pq_dnf_5',
    tag: 'dnf',
    reporter: 'Sofia Pires',
    outlet: 'Asfalto Quente',
    question: 'Você conseguiu conversar com a direção técnica logo após deixar o carro?',
    options: makeOpts(
      'Sim, com calma. Já estamos trabalhando em soluções para não repetir.',
      'Passei meu feedback imediato e confio numa resposta rápida na fábrica.',
      'Falei tudo o que eu pensava, sem filtro. Alguém precisava ouvir.'
    ),
  },

  // RIVAL (6)
  {
    id: 'pq_riv_1',
    tag: 'rival',
    reporter: 'Camila Duarte',
    outlet: 'Velocidade TV',
    question: 'A rivalidade com {rival} está esquentando. Isso ajuda ou atrapalha você?',
    options: makeOpts(
      'Respeito muito o trabalho dele. Foco sempre no que a nossa equipe pode controlar.',
      'Gosto de disputas em alto nível — isso eleva a barra dos dois lados.',
      'Atrapalha ele, não eu. Quanto mais ele tenta provocar, mais erra.'
    ),
  },
  {
    id: 'pq_riv_2',
    tag: 'rival',
    reporter: 'Rafael Tavares',
    outlet: 'Paddock Brasil',
    question: '{rival} vem mandando recados na mídia. Qual é a sua resposta hoje?',
    options: makeOpts(
      'Prefiro responder apenas com trabalho sério dentro da garagem e na pista.',
      'Respeito a opinião, mas o cronômetro sempre conta a verdade inteira.',
      'Deixa ele falar no microfone enquanto eu coleciono resultado no domingo.'
    ),
  },
  {
    id: 'pq_riv_3',
    tag: 'rival',
    reporter: 'Bruno Almeida',
    outlet: 'Fórmula Total',
    question: 'Como você avalia o espaço dado nas disputas roda a roda com {rival}?',
    options: makeOpts(
      'Corrida dura, mas dentro do limite que todos os pilotos conhecem.',
      'Sei me posicionar firme e nunca fecho a porta fora das regras.',
      'Se ele quer jogar no limite do muro, é bom estar pronto quando eu responder.'
    ),
  },
  {
    id: 'pq_riv_4',
    tag: 'rival',
    reporter: 'Marina Costa',
    outlet: 'Telemetria News',
    question: 'Essa batalha pessoal com {rival} é o grande enredo do campeonato?',
    options: makeOpts(
      'É legal para o público, mas o campeonato envolve muita gente além de nós dois.',
      'Duas equipes fortes e dois pilotos rápidos — é o que o esporte precisa.',
      'Eu sou o protagonista desse campeonato; ele só está tentando acompanhar.'
    ),
  },
  {
    id: 'pq_riv_5',
    tag: 'rival',
    reporter: 'Thiago Mendes',
    outlet: 'Rádio Box',
    question: 'Vocês se cumprimentaram no parque fechado após o {gp}?',
    options: makeOpts(
      'Sempre. A rivalidade acaba quando baixamos a viseira e voltamos ao paddock.',
      'Um aceno rápido, respeito mútuo. Na próxima curva a disputa recomeça.',
      'Não perdi meu tempo. Não vim ao paddock para fazer amizade.'
    ),
  },
  {
    id: 'pq_riv_6',
    tag: 'rival',
    reporter: 'Beatriz Nogueira',
    outlet: 'Setor 3',
    question: 'Quem sente mais pressão nessa altura da disputa contra {rival}?',
    options: makeOpts(
      'A pressão existe dos dois lados e nos mantém concentrados em evoluir.',
      'Eu lido bem com isso; confio no meu preparo e na equipe.',
      'Com certeza ele. Você vê nos rádios quando chego perto.'
    ),
  },

  // ESTRATÉGIA / PIT STOP (5)
  {
    id: 'pq_str_1',
    tag: 'estrategia',
    reporter: 'Lucas Andrade',
    outlet: 'Grid Diário',
    question: 'Houve um momento crítico nos boxes em {gp}. O que deu errado na estratégia?',
    options: makeOpts(
      'Acertamos muito mais do que erramos. Ganhamos e perdemos juntos como equipe.',
      'Decisão difícil sob pressão; aprendemos e vamos calibrar melhor a janela.',
      'Custou caro demais hoje. Uma chamada amadora jogou fora o nosso ritmo.'
    ),
  },
  {
    id: 'pq_str_2',
    tag: 'estrategia',
    reporter: 'Juliana Freitas',
    outlet: 'Pit Lane BR',
    question: 'Você achou que parou cedo ou tarde demais para trocar pneus?',
    options: makeOpts(
      'O pit wall tem mais dados que o cockpit, vou revisar tudo com calma.',
      'Ficou no limite, mas faz parte de arriscar para ganhar posições.',
      'Qualquer um na arquibancada viu a hora certa de parar, menos o nosso box.'
    ),
  },
  {
    id: 'pq_str_3',
    tag: 'estrategia',
    reporter: 'Diego Lima',
    outlet: 'Reta Oposta',
    question: 'A regra de compostos e a gestão de desgaste complicaram o domingo?',
    options: makeOpts(
      'Sim, exigiu leitura fina. Precisamos alinhar melhor os planos antes da largada.',
      'Foi um bom desafio tático — na próxima estaremos ainda mais afiados.',
      'É simples quando se ouve o piloto em vez de olhar só pra planilha.'
    ),
  },
  {
    id: 'pq_str_4',
    tag: 'estrategia',
    reporter: 'Helena Rocha',
    outlet: 'Curva 1',
    question: 'As punições ou atrasos de pit pesaram no resultado final de {circuito}?',
    options: makeOpts(
      'Todo mundo na garagem dá o máximo. Isso não abala minha confiança nos mecânicos.',
      'Perdemos segundos importantes, mas seguimos focados em melhorar o processo.',
      'Quando o cronômetro trava acima de quatro segundos, não há milagre na pista.'
    ),
  },
  {
    id: 'pq_str_5',
    tag: 'estrategia',
    reporter: 'Sofia Pires',
    outlet: 'Asfalto Quente',
    question: 'Na próxima corrida você quer ter voz mais ativa nas decisões de box?',
    options: makeOpts(
      'Vamos melhorar nossa comunicação no rádio mantendo total respeito ao time.',
      'Sempre troco ideia aberta com meu engenheiro — quanto mais alinhados, melhor.',
      'Com certeza. Se depender só de esperar ordem, vamos perder mais pontos.'
    ),
  },

  // CHUVA (5)
  {
    id: 'pq_wet_1',
    tag: 'chuva',
    reporter: 'Marina Costa',
    outlet: 'Telemetria News',
    question: 'Corrida molhada e visibilidade mínima em {gp}! Como você se sentiu no cockpit?',
    options: makeOpts(
      'O acerto da equipe me deu confiança para manter o carro no trilho.',
      'Eu adoro pista úmida — é onde o braço do piloto fala mais alto.',
      'Metade do grid tirou o pé quando pingou água. Aqui não se tira o pé.'
    ),
  },
  {
    id: 'pq_wet_2',
    tag: 'chuva',
    reporter: 'Camila Duarte',
    outlet: 'Velocidade TV',
    question: 'Como foi ler o momento exato de mudar entre pneus de pista seca e chuva?',
    options: makeOpts(
      'O feedback do engenheiro foi essencial para eu não cometer erros.',
      'Senti a aderência na ponta dos dedos e chamei a pista volta a volta.',
      'É fácil ler a pista quando você não entra em pânico com uma garoa leve.'
    ),
  },
  {
    id: 'pq_wet_3',
    tag: 'chuva',
    reporter: 'Bruno Almeida',
    outlet: 'Fórmula Total',
    question: 'As poças de água em {circuito} quase tiraram você da pista em algum momento?',
    options: makeOpts(
      'Todo mundo teve sustos hoje, o importante foi trazer o carro inteiro.',
      'Mantive o reflexo em dia e controlei a traseira nas saídas de curva.',
      'Se alguém escorregou, problema deles. Eu danço na chuva.'
    ),
  },
  {
    id: 'pq_wet_4',
    tag: 'chuva',
    reporter: 'Rafael Tavares',
    outlet: 'Paddock Brasil',
    question: 'A direção de prova acertou ao manter a bandeira em ação sob chuva?',
    options: makeOpts(
      'A segurança sempre vem primeiro, e eles tomaram decisões responsáveis.',
      'As condições estavam no limite, mas perfeitas para um grande espetáculo.',
      'Corrida de verdade é com spray na viseira — não dá pra parar por qualquer pingueira.'
    ),
  },
  {
    id: 'pq_wet_5',
    tag: 'chuva',
    reporter: 'Beatriz Nogueira',
    outlet: 'Setor 3',
    question: 'Você torce por mais corridas chuvosas no restante do calendário?',
    options: makeOpts(
      'Preferimos pista seca para validar upgrades, mas encaramos qualquer clima.',
      'Pode chover todo domingo — eu me sinto em casa com pouca aderência.',
      'Tragam a tempestade! Aí a gente vê quem tem coragem de verdade.'
    ),
  },

  // CAMPEONATO (6)
  {
    id: 'pq_chp_1',
    tag: 'campeonato',
    reporter: 'Thiago Mendes',
    outlet: 'Rádio Box',
    question: 'Você ocupa P{champ} na tabela neste momento. Dá para sonhar com o título?',
    options: makeOpts(
      'Não olho muito pra tabela ainda. Foco corrida a corrida com a equipe.',
      'Estamos vivos na disputa e vamos extrair cada ponto disponível.',
      'O troféu já está na minha mira. Os outros que tratem de fazer conta.'
    ),
  },
  {
    id: 'pq_chp_2',
    tag: 'campeonato',
    reporter: 'Helena Rocha',
    outlet: 'Curva 1',
    question: 'Como a {equipe} está gerenciando a pressão na tabela de construtores?',
    options: makeOpts(
      'Com calma e união. Cada mecânico e engenheiro sabe seu papel.',
      'Transformamos pressão em foco extra na preparação de cada GP.',
      'Quem deveria estar nervoso é quem está olhando o nosso nome subir.'
    ),
  },
  {
    id: 'pq_chp_3',
    tag: 'campeonato',
    reporter: 'Lucas Andrade',
    outlet: 'Grid Diário',
    question: 'Você se vê como o principal favorito ou o franco-atirador da temporada?',
    options: makeOpts(
      'Só um piloto trabalhando duro para ajudar a equipe a cumprir a meta.',
      'Prefiro provar na pista do que carregar rótulo antes da bandeirada final.',
      'Favorito é quem tem meu pé direito. O resto é conversa de bastidor.'
    ),
  },
  {
    id: 'pq_chp_4',
    tag: 'campeonato',
    reporter: 'Juliana Freitas',
    outlet: 'Pit Lane BR',
    question: 'A disputa pelos pontos extras na parte final do ano te preocupa?',
    options: makeOpts(
      'Vamos chegar preparados e sem desespero. Regularidade vence campeonatos.',
      'Eu gosto de decisões apertadas — é quando eu rendo ainda mais.',
      'Se continuar nesse ritmo, não vai nem ter disputa matemática no fim.'
    ),
  },
  {
    id: 'pq_chp_5',
    tag: 'campeonato',
    reporter: 'Diego Lima',
    outlet: 'Reta Oposta',
    question: 'O ritmo de desenvolvimento das outras equipes ameaça sua posição?',
    options: makeOpts(
      'Todo mundo evolui muito rápido. Confio na nossa fábrica para responder.',
      'Nosso pacote está equilibrado e continuamos somando boas ideias.',
      'Eles podem copiar metade do nosso carro que ainda vai faltar braço.'
    ),
  },
  {
    id: 'pq_chp_6',
    tag: 'campeonato',
    reporter: 'Sofia Pires',
    outlet: 'Asfalto Quente',
    question: 'Que nota você daria para sua campanha até aqui?',
    options: makeOpts(
      'Sete ou oito — sempre há margem para melhorar junto com a equipe.',
      'Nota alta pela entrega em cada volta e pela evolução constante.',
      'Dez pelo espetáculo que eu coloco na pista toda vez que abro o box.'
    ),
  },
];

function fillTemplate(text: string, vars: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (_, key: string) => String(vars[key] ?? ''));
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededPick<T>(arr: T[], seed: number): T {
  const rng = makeRng(seed);
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

// Per-question varied effect profiles so answers do NOT repeat the same static [2,2,7]/[5,5,2]/[-1,10,-7] deltas
const QUESTION_EFFECT_PROFILES: Record<
  PressContextTag,
  Array<{
    humilde: [number, number, number, number?];
    confiante: [number, number, number, number?];
    polemico: [number, number, number, number?];
  }>
> = {
  vitoria: [
    { humilde: [3, 4, 8], confiante: [7, 6, 1], polemico: [-2, 12, -5, 6] },
    { humilde: [1, 3, 10], confiante: [5, 8, 3], polemico: [2, 11, -8, 8] },
    { humilde: [4, 2, 6], confiante: [8, 4, 0], polemico: [-3, 9, -4, 5] },
  ],
  podio: [
    { humilde: [2, 3, 7], confiante: [6, 4, 2], polemico: [-1, 8, -5, 4] },
    { humilde: [4, 1, 6], confiante: [5, 6, 1], polemico: [-2, 10, -6, 6] },
    { humilde: [1, 4, 5], confiante: [7, 3, 0], polemico: [0, 7, -4, 5] },
  ],
  meio: [
    { humilde: [2, 1, 6], confiante: [4, 2, 1], polemico: [-3, 6, -5, 4] },
    { humilde: [3, 0, 5], confiante: [5, 3, 0], polemico: [-2, 8, -7, 5] },
  ],
  dnf: [
    { humilde: [3, 2, 9], confiante: [6, 1, -2], polemico: [-4, 9, -10, 4] },
    { humilde: [1, 4, 7], confiante: [4, 3, 0], polemico: [-2, 11, -8, 6] },
    { humilde: [5, 0, 5], confiante: [3, 2, -1], polemico: [-5, 7, -9, 3] },
  ],
  rival: [
    { humilde: [2, 2, 5, -4], confiante: [6, 4, 1, 3], polemico: [-1, 12, -4, 10] },
    { humilde: [1, 4, 6, -5], confiante: [5, 6, 0, 5], polemico: [2, 10, -6, 12] },
    { humilde: [3, 1, 4, -3], confiante: [7, 3, 1, 4], polemico: [-2, 9, -5, 9] },
  ],
  estrategia: [
    { humilde: [2, 1, 9], confiante: [5, 3, 1], polemico: [-3, 8, -9] },
    { humilde: [1, 3, 7], confiante: [4, 4, 2], polemico: [-2, 10, -7] },
  ],
  chuva: [
    { humilde: [3, 3, 6], confiante: [7, 5, 2], polemico: [-1, 9, -4] },
    { humilde: [2, 4, 7], confiante: [6, 6, 1], polemico: [1, 8, -6] },
  ],
  campeonato: [
    { humilde: [4, 4, 8], confiante: [8, 6, 2], polemico: [-2, 13, -6, 7] },
    { humilde: [2, 5, 7], confiante: [6, 8, 1], polemico: [0, 12, -7, 8] },
  ],
};

export function shouldTriggerPressConference(ctx: {
  finishPos: number;
  dnf: boolean;
  rivalControversy?: boolean;
  isTitleDecision?: boolean;
}): boolean {
  return Boolean(
    ctx.finishPos === 1 ||
      ctx.finishPos <= 3 ||
      ctx.dnf ||
      ctx.rivalControversy ||
      ctx.isTitleDecision
  );
}

function hydrateQuestionOptions(base: PressQuestion): PressQuestion['options'] {
  const profiles = QUESTION_EFFECT_PROFILES[base.tag];
  const prof = profiles[hashStr(base.id) % profiles.length];
  const apply = (opt: PressOption, vals: [number, number, number, number?]): PressOption => ({
    ...opt,
    moral: vals[0],
    popularidade: vals[1],
    relacaoEquipe: vals[2],
    rivalDelta: vals[3],
  });
  return [
    apply(base.options[0], prof.humilde),
    apply(base.options[1], prof.confiante),
    apply(base.options[2], prof.polemico),
  ];
}

export function pickPressQuestions(ctx: PressContext): PressQuestion[] {
  let primaryTag: PressContextTag;
  if (ctx.isTitleDecision) {
    primaryTag = 'campeonato';
  } else if (ctx.dnf) {
    primaryTag = 'dnf';
  } else if (ctx.finishPos === 1) {
    primaryTag = 'vitoria';
  } else if (ctx.rivalControversy && ctx.hasRival) {
    primaryTag = 'rival';
  } else if (ctx.finishPos <= 3) {
    primaryTag = 'podio';
  } else if (ctx.hasRival && ctx.rivalIntensity >= 70) {
    primaryTag = 'rival';
  } else {
    primaryTag = 'meio';
  }

  const vars = {
    gp: ctx.gpName,
    circuito: ctx.circuitName,
    equipe: ctx.teamName,
    posicao: ctx.finishPos,
    rival: ctx.rivalName || 'seu rival',
    champ: ctx.champRank,
  };

  const pool = PRESS_QUESTIONS.filter((q) => q.tag === primaryTag);
  const base = seededPick(pool, ctx.seed ^ hashStr(ctx.gpName) ^ (ctx.finishPos * 97));
  return [
    {
      ...base,
      question: fillTemplate(base.question, vars),
      options: hydrateQuestionOptions(base),
    },
  ];
}

// ==================== 2. REDE SOCIAL FICTÍCIA (66 templates) ====================
export interface SocialTemplate {
  id: string;
  role: SocialRole;
  context: 'vitoria' | 'podio' | 'meio' | 'dnf' | 'ultrapassagem' | 'rival_low' | 'rival_mid' | 'rival_high' | 'geral';
  text: string;
  provocative?: boolean;
}

const FAN_ACCOUNTS = [
  { name: 'Pedrinho F1', handle: '@pedrinhof1', initials: 'PF', color: '#E10600' },
  { name: 'Gabi na Arquibancada', handle: '@gabiarquibancada', initials: 'GA', color: '#0EA5E9' },
  { name: 'Curva do Sol Clube', handle: '@curvadosolbr', initials: 'CS', color: '#10B981' },
  { name: 'Mateus Telemetria', handle: '@mateustelemetria', initials: 'MT', color: '#8B5CF6' },
  { name: 'Torcida Apex BR', handle: '@torcidaapex', initials: 'TA', color: '#F59E0B' },
  { name: 'Léo Freio Tardio', handle: '@leofreiotardio', initials: 'LF', color: '#EC4899' },
  { name: 'Ana Interlagos', handle: '@anainterlagos', initials: 'AI', color: '#14B8A6' },
  { name: 'Bruno DRS Aberto', handle: '@brunodrs', initials: 'BD', color: '#F97316' },
];

const JOURNALIST_ACCOUNTS = [
  { name: 'Rafael Tavares', handle: '@rafaeltavares_f1', initials: 'RT', color: '#38BDF8' },
  { name: 'Camila Duarte', handle: '@camiladuartetv', initials: 'CD', color: '#A855F7' },
  { name: 'Lucas Andrade', handle: '@lucasandradepaddock', initials: 'LA', color: '#22C55E' },
  { name: 'Marina Costa', handle: '@marinacostadata', initials: 'MC', color: '#F43F5E' },
  { name: 'Thiago Mendes', handle: '@thiagoradiobox', initials: 'TM', color: '#EAB308' },
];

// 66 templates únicos: 20 Torcedor + 16 Jornalista + 12 Equipe + 18 Rival
export const SOCIAL_POST_TEMPLATES: SocialTemplate[] = [
  // TORCEDORES (20)
  { id: 'st_fan_1', role: 'Torcedor', context: 'vitoria', text: '{nome} simplesmente IMPOSSÍVEL hoje no {gp}! Vitória histórica!' },
  { id: 'st_fan_2', role: 'Torcedor', context: 'vitoria', text: 'Bandeira quadriculada pra {sobrenome} em {circuito}!! É festa na arquibancada!' },
  { id: 'st_fan_3', role: 'Torcedor', context: 'vitoria', text: 'Que aula de pilotagem de {nome} na {categoria}! Já quero a camiseta!' },
  { id: 'st_fan_4', role: 'Torcedor', context: 'vitoria', text: 'Ninguém segurou {sobrenome} hoje pela {equipe}. Domínio absoluto!' },
  { id: 'st_fan_5', role: 'Torcedor', context: 'podio', text: 'P{posicao} gigante de {nome} no {gp}! Mais um troféu pra conta!' },
  { id: 'st_fan_6', role: 'Torcedor', context: 'podio', text: 'O pódio em {circuito} ficou lindo demais com as cores da {equipe}! Bora {sobrenome}!' },
  { id: 'st_fan_7', role: 'Torcedor', context: 'podio', text: '{nome} entregou tudo do início ao fim. Pódio merecido demais!' },
  { id: 'st_fan_8', role: 'Torcedor', context: 'podio', text: 'Consistência de gente grande na {categoria}! {sobrenome} no top 3 de novo!' },
  { id: 'st_fan_9', role: 'Torcedor', context: 'meio', text: 'P{posicao} hoje em {circuito}, cabeça erguida {nome}! A próxima é nossa.' },
  { id: 'st_fan_10', role: 'Torcedor', context: 'meio', text: 'Corrida dura pro {sobrenome}, mas a {equipe} mostrou potencial no stint final.' },
  { id: 'st_fan_11', role: 'Torcedor', context: 'meio', text: 'Alguém explica o trânsito no meio do pelotão do {gp}? {nome} merecia mais!' },
  { id: 'st_fan_12', role: 'Torcedor', context: 'meio', text: 'Seguimos fechados com {nome} na {categoria}! Faz parte da caminhada.' },
  { id: 'st_fan_13', role: 'Torcedor', context: 'dnf', text: 'Coração partido com o abandono de {nome} no {gp}... volta mais forte!' },
  { id: 'st_fan_14', role: 'Torcedor', context: 'dnf', text: 'Não acredito que acabou assim em {circuito}! Torcida toda com você, {sobrenome}.' },
  { id: 'st_fan_15', role: 'Torcedor', context: 'dnf', text: 'A {equipe} precisa dar um carro confiável pra {nome} urgente!' },
  { id: 'st_fan_16', role: 'Torcedor', context: 'dnf', text: 'Desliga a TV que hoje não deu... cabeça boa pro próximo GP, {sobrenome}!' },
  { id: 'st_fan_17', role: 'Torcedor', context: 'ultrapassagem', text: 'Largou em P{grid} e escalou até P{posicao}! QUE CORRIDA de {nome}!' },
  { id: 'st_fan_18', role: 'Torcedor', context: 'ultrapassagem', text: '{sobrenome} passou todo mundo em {circuito} como se fosse videogame!' },
  { id: 'st_fan_19', role: 'Torcedor', context: 'geral', text: 'O clima da torcida pra {nome} na {categoria} só cresce a cada etapa!' },
  { id: 'st_fan_20', role: 'Torcedor', context: 'geral', text: 'Acordei cedo só pra ver {sobrenome} acelerar pela {equipe}. Valeu cada segundo!' },

  // JORNALISTAS (16)
  { id: 'st_jrn_1', role: 'Jornalista', context: 'vitoria', text: 'Análise pós-{gp}: {nome} soube gerenciar pneus e pressão com frieza de veterano.' },
  { id: 'st_jrn_2', role: 'Jornalista', context: 'vitoria', text: 'A vitória de {sobrenome} em {circuito} coloca a {equipe} no centro das atenções da {categoria}.' },
  { id: 'st_jrn_3', role: 'Jornalista', context: 'vitoria', text: 'Ritmo de corrida avassalador de {nome}. P1 incontestável no {gp}.' },
  { id: 'st_jrn_4', role: 'Jornalista', context: 'podio', text: '{nome} confirma boa fase com P{posicao} em {circuito}. O pacote da {equipe} evoluiu bem.' },
  { id: 'st_jrn_5', role: 'Jornalista', context: 'podio', text: 'Mais um pódio na {categoria} para {sobrenome}. Regularidade começa a pesar na tabela.' },
  { id: 'st_jrn_6', role: 'Jornalista', context: 'podio', text: 'Telemetria mostra {nome} fortíssimo nas freadas fortes do {gp}. Merecido P{posicao}.' },
  { id: 'st_jrn_7', role: 'Jornalista', context: 'meio', text: '{nome} fecha o {gp} em P{posicao} (largou em P{grid}). {equipe} ainda busca mais ritmo de prova.' },
  { id: 'st_jrn_8', role: 'Jornalista', context: 'meio', text: 'Fim de semana de dados importantes para {sobrenome} em {circuito}. Falta acertar a janela de pit.' },
  { id: 'st_jrn_9', role: 'Jornalista', context: 'meio', text: 'No pelotão intermediário da {categoria}, {nome} evitou confusão e trouxe o carro intacto em P{posicao}.' },
  { id: 'st_jrn_10', role: 'Jornalista', context: 'dnf', text: 'Baixa pesada no {gp}: {nome} abandona e perde pontos preciosos na {categoria}.' },
  { id: 'st_jrn_11', role: 'Jornalista', context: 'dnf', text: 'Investigações internas na {equipe} após o abandono de {sobrenome} em {circuito}.' },
  { id: 'st_jrn_12', role: 'Jornalista', context: 'dnf', text: 'Zero pontos pro lado de {nome} hoje. Pressão aumenta antes da próxima rodada.' },
  { id: 'st_jrn_13', role: 'Jornalista', context: 'ultrapassagem', text: 'Destaque do {gp}: recuperação impressionante de {nome}, saltando de P{grid} para P{posicao}!' },
  { id: 'st_jrn_14', role: 'Jornalista', context: 'ultrapassagem', text: 'Manobras limpas e corajosas de {sobrenome} renderam elogios no paddock de {circuito}.' },
  { id: 'st_jrn_15', role: 'Jornalista', context: 'geral', text: 'Bastidores da {categoria}: o nome de {nome} já circula com força entre chefes de equipe.' },
  { id: 'st_jrn_16', role: 'Jornalista', context: 'geral', text: 'Com a {equipe} trabalhando forte na fábrica, {sobrenome} virou presença fixa nas coletivas.' },

  // EQUIPE (12)
  { id: 'st_tm_1', role: 'Equipe', context: 'vitoria', text: 'P1!! VITÓRIA EM {circuito}! Trabalho incrível de {nome} e de cada pessoa na {equipe}!' },
  { id: 'st_tm_2', role: 'Equipe', context: 'vitoria', text: 'Traz o troféu pra garagem, {sobrenome}! Que domingo inesquecível no {gp}!' },
  { id: 'st_tm_3', role: 'Equipe', context: 'podio', text: 'PÓDIO! P{posicao} sólido de {nome} no {gp}. Orgulho demais de toda a equipe!' },
  { id: 'st_tm_4', role: 'Equipe', context: 'podio', text: 'Champanhe gelado na garagem da {equipe}! Valeu cada volta, {sobrenome}!' },
  { id: 'st_tm_5', role: 'Equipe', context: 'meio', text: 'Bandeirada em P{posicao} no {gp}. Obrigado pelo empenho, {nome} — já analisando dados!' },
  { id: 'st_tm_6', role: 'Equipe', context: 'meio', text: 'Aprendizado valioso em {circuito}. Seguimos juntos para voltar mais fortes na próxima!' },
  { id: 'st_tm_7', role: 'Equipe', context: 'dnf', text: 'Não era o final que queríamos em {circuito}, {nome}. A fábrica já está investigando o ocorrido.' },
  { id: 'st_tm_8', role: 'Equipe', context: 'dnf', text: 'Cabeça erguida, time. Dias difíceis fazem parte da {categoria}, voltaremos mais fortes.' },
  { id: 'st_tm_9', role: 'Equipe', context: 'ultrapassagem', text: 'De P{grid} para P{posicao}! Grande recuperação de {nome} hoje pela {equipe}!' },
  { id: 'st_tm_10', role: 'Equipe', context: 'ultrapassagem', text: 'Ritmo fortíssimo e coragem na freada! Bela escalada em {circuito}, {sobrenome}!' },
  { id: 'st_tm_11', role: 'Equipe', context: 'geral', text: 'Obrigado à torcida presente em {circuito} apoiando a {equipe} do início ao fim!' },
  { id: 'st_tm_12', role: 'Equipe', context: 'geral', text: 'Foco total na próxima etapa da {categoria}. Os carros já estão sendo preparados!' },

  // RIVAL (18: 6 low, 6 mid, 6 high intensity)
  { id: 'st_rv_l1', role: 'Rival', context: 'rival_low', text: 'Boa corrida hoje em {circuito}, {sobrenome}. Nos vemos na próxima etapa!' },
  { id: 'st_rv_l2', role: 'Rival', context: 'rival_low', text: 'Disputa limpa com {nome} na pista hoje. O campeonato da {categoria} está divertido.' },
  { id: 'st_rv_l3', role: 'Rival', context: 'rival_low', text: 'Parabéns pelo resultado no {gp}, {sobrenome}. Bora seguir trabalhando!' },
  { id: 'st_rv_l4', role: 'Rival', context: 'rival_low', text: 'Sempre bom medir forças com a {equipe} em traçados como {circuito}.' },
  { id: 'st_rv_l5', role: 'Rival', context: 'rival_low', text: 'Anotando uns detalhes de telemetria pro próximo duelo com {nome}.' },
  { id: 'st_rv_l6', role: 'Rival', context: 'rival_low', text: 'Semana intensa na {categoria}! Descansar agora e voltar mais rápido.' },

  { id: 'st_rv_m1', role: 'Rival', context: 'rival_mid', text: 'Interessante o ritmo de {sobrenome} em {circuito}. Da próxima vez eu venho mais perto.' },
  { id: 'st_rv_m2', role: 'Rival', context: 'rival_mid', text: 'A gente não terminou essa conversa na pista ainda, {nome}. Até a próxima!' },
  { id: 'st_rv_m3', role: 'Rival', context: 'rival_mid', text: 'P{posicao} no {gp}? Quero ver repetir isso quando nosso acerto encaixar.' },
  { id: 'st_rv_m4', role: 'Rival', context: 'rival_mid', text: 'Muita festa na {equipe} por causa de uma corrida. A temporada ainda tem chão!' },
  { id: 'st_rv_m5', role: 'Rival', context: 'rival_mid', text: 'Na próxima zona de freada não vou dar aquele centímetro de espaço, {sobrenome}.', provocative: true },
  { id: 'st_rv_m6', role: 'Rival', context: 'rival_mid', text: 'Aproveita a foto hoje, {nome}. O placar do ano ainda vai virar.', provocative: true },

  { id: 'st_rv_h1', role: 'Rival', context: 'rival_high', text: 'Que defesa suja de {sobrenome} no {gp}! Não vou esquecer disso na próxima curva.', provocative: true },
  { id: 'st_rv_h2', role: 'Rival', context: 'rival_high', text: 'Se {nome} acha que me intimida com microfone, é melhor olhar pro retrovisor em {circuito}.', provocative: true },
  { id: 'st_rv_h3', role: 'Rival', context: 'rival_high', text: 'Basta de conversa! Na {categoria} só respeita quem ganha no braço, {sobrenome}.', provocative: true },
  { id: 'st_rv_h4', role: 'Rival', context: 'rival_high', text: 'A sorte da {equipe} tem prazo de validade. Meu carro já está chegando.', provocative: true },
  { id: 'st_rv_h5', role: 'Rival', context: 'rival_high', text: 'Fale menos na coletiva e tenta me segurar sem usar o muro da próxima vez, {nome}.', provocative: true },
  { id: 'st_rv_h6', role: 'Rival', context: 'rival_high', text: 'Agora virou pessoal. Cada décimo na pista vai ter endereço certo, {sobrenome}.', provocative: true },
];

export function generateRaceSocialPosts(
  state: CareerState,
  result: RaceWeekendResult,
  seed: number
): SocialPost[] {
  const rng = makeRng((seed ^ (state.year * 7919) ^ (result.round * 104729) ^ hashStr(result.circuitId)) >>> 0);
  const team = state.teams.find((t) => t.id === (state.drivers.find((d) => d.id === state.player.id)?.teamId)) ?? state.teams[0];
  const circuit = CIRCUITS.find((c) => c.id === result.circuitId);
  const pop = state.player.stats.popularidade ?? 30;

  const vars: Record<string, string | number> = {
    nome: state.player.name,
    sobrenome: state.player.surname,
    circuito: circuit?.name ?? result.gpName,
    gp: result.gpName,
    posicao: result.finishPos,
    grid: result.gridPos,
    rival: state.rival?.name ?? 'o rival',
    equipe: team?.shortName ?? 'Equipe',
    categoria: state.tier,
  };

  const resCtx: SocialTemplate['context'] = result.dnf
    ? 'dnf'
    : result.finishPos === 1
      ? 'vitoria'
      : result.finishPos <= 3
        ? 'podio'
        : 'meio';

  const bigGain = !result.dnf && result.gridPos - result.finishPos >= 4;
  // 4–6 punchier posts per race
  const postCount = 4 + Math.floor(rng() * 3);

  const timeLabels = ['agora', 'há 14min', 'há 32min', 'há 1h', 'há 2h', 'há 3h'];
  const baseLikes = Math.max(40, Math.round(80 + pop * 18 + (result.finishPos === 1 ? 650 : result.finishPos <= 3 ? 320 : result.dnf ? 240 : 60)));

  // Avoid templates used in the last 25 posts so consecutive races never repeat the same lines
  const recentTemplateIds = new Set(
    (state.socialFeed ?? [])
      .slice(0, 25)
      .map((p) => p.templateId)
      .filter((id): id is string => Boolean(id))
  );
  const usedTemplateIds = new Set<string>();
  const posts: SocialPost[] = [];

  const pickTemplate = (role: SocialRole, preferCtx: SocialTemplate['context'][]): SocialTemplate => {
    const pickFrom = (pool: SocialTemplate[]) => pool[Math.floor(rng() * pool.length)];
    for (const c of preferCtx) {
      const fresh = SOCIAL_POST_TEMPLATES.filter(
        (t) => t.role === role && t.context === c && !usedTemplateIds.has(t.id) && !recentTemplateIds.has(t.id)
      );
      if (fresh.length > 0) {
        const chosen = pickFrom(fresh);
        usedTemplateIds.add(chosen.id);
        return chosen;
      }
      const anyUnused = SOCIAL_POST_TEMPLATES.filter(
        (t) => t.role === role && t.context === c && !usedTemplateIds.has(t.id)
      );
      if (anyUnused.length > 0) {
        const chosen = pickFrom(anyUnused);
        usedTemplateIds.add(chosen.id);
        return chosen;
      }
    }
    const fallbackFresh = SOCIAL_POST_TEMPLATES.filter(
      (t) => t.role === role && !usedTemplateIds.has(t.id) && !recentTemplateIds.has(t.id)
    );
    const fallback = SOCIAL_POST_TEMPLATES.filter((t) => t.role === role && !usedTemplateIds.has(t.id));
    const chosen = pickFrom(
      fallbackFresh.length > 0 ? fallbackFresh : fallback.length > 0 ? fallback : SOCIAL_POST_TEMPLATES
    );
    usedTemplateIds.add(chosen.id);
    return chosen;
  };

  let addedChoice = false;
  const mkPost = (tpl: SocialTemplate, author: { name: string; handle: string; initials: string; color: string }, idx: number): SocialPost => {
    const variance = 0.65 + rng() * 0.9;
    const roleMult = tpl.role === 'Equipe' ? 1.35 : tpl.role === 'Rival' ? (tpl.provocative ? 1.6 : 1.1) : tpl.role === 'Jornalista' ? 1.15 : 0.8;
    const post: SocialPost = {
      id: `soc_${state.year}_${result.round}_${idx}_${tpl.id}`,
      templateId: tpl.id,
      authorName: author.name,
      handle: author.handle,
      initials: author.initials,
      avatarColor: author.color,
      role: tpl.role,
      text: fillTemplate(tpl.text, vars),
      timeLabel: timeLabels[idx % timeLabels.length],
      likes: Math.round(baseLikes * roleMult * variance),
      gpName: result.gpName,
      year: state.year,
      round: result.round,
      provocative: tpl.provocative,
    };

    // Occasional player agency right inside the Paddock feed (1 choice at most per race)
    if (!addedChoice && tpl.role === 'Rival' && (tpl.provocative || rng() < 0.45)) {
      addedChoice = true;
      post.choice = {
        prompt: 'Como você responde nas redes?',
        options: [
          {
            id: 'provocar',
            label: 'Responder e provocar rival',
            effectSummary: 'Popularidade +3 · Rivalidade +6 · Moral +2',
            popDelta: 3,
            rivalDelta: 6,
            moralDelta: 2,
          },
          {
            id: 'ignorar',
            label: 'Ignorar e focar na pista',
            effectSummary: 'Equipe +2 · Rivalidade -2',
            teamRelDelta: 2,
            rivalDelta: -2,
          },
        ],
      };
    } else if (!addedChoice && tpl.role === 'Jornalista' && (result.dnf || result.finishPos <= 3 || rng() < 0.25)) {
      addedChoice = true;
      post.choice = {
        prompt: 'Quer comentar essa manchete?',
        options: [
          {
            id: 'responder',
            label: 'Responder com confiança',
            effectSummary: 'Popularidade +2 · Moral +2',
            popDelta: 2,
            moralDelta: 2,
          },
          {
            id: 'ignorar',
            label: 'Deixar passar em silêncio',
            effectSummary: 'Equipe +1',
            teamRelDelta: 1,
          },
        ],
      };
    }

    return post;
  };

  // Vary role composition & shuffle order so feeds feel genuinely alive across races
  const rolePool: SocialRole[] = ['Torcedor'];
  if (result.finishPos <= 3 || result.dnf || rng() < 0.72) rolePool.push('Equipe');
  if (rng() < 0.85 || result.dnf || result.finishPos <= 3) rolePool.push('Jornalista');
  if (state.rival && (result.beatRival !== undefined || state.rival.intensity >= 45 || rng() < 0.65)) {
    rolePool.push('Rival');
  }
  const extras: SocialRole[] = ['Torcedor', 'Jornalista', 'Torcedor', 'Equipe'];
  while (rolePool.length < postCount) {
    rolePool.push(extras[Math.floor(rng() * extras.length)]);
  }
  // Fisher-Yates shuffle on roles
  for (let i = rolePool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [rolePool[i], rolePool[j]] = [rolePool[j], rolePool[i]];
  }

  rolePool.slice(0, postCount).forEach((role, idx) => {
    if (role === 'Equipe') {
      const tpl = pickTemplate('Equipe', bigGain ? ['ultrapassagem', resCtx, 'geral'] : [resCtx, 'geral']);
      const teamInit = (team?.abbr ?? 'EQ').slice(0, 2).toUpperCase();
      posts.push(
        mkPost(
          tpl,
          {
            name: team?.shortName ?? 'Equipe Oficial',
            handle: `@${(team?.shortName ?? 'equipe').toLowerCase().replace(/[^a-z0-9]/g, '')}_oficial`,
            initials: teamInit,
            color: team?.primaryColor ?? '#E10600',
          },
          idx
        )
      );
    } else if (role === 'Rival' && state.rival) {
      const intensity = state.rival.intensity;
      const rCtx: SocialTemplate['context'] =
        intensity >= 70 ? 'rival_high' : intensity >= 38 ? 'rival_mid' : 'rival_low';
      const tpl = pickTemplate('Rival', [rCtx, 'rival_mid', 'rival_low']);
      const rTeam = state.teams.find((t) => t.id === state.rival!.teamId);
      const parts = state.rival.name.trim().split(' ');
      const initials = `${parts[0]?.[0] ?? 'R'}${parts[parts.length - 1]?.[0] ?? 'V'}`.toUpperCase();
      const arcQuote = getRivalArcSocialQuote(state);
      const post = mkPost(
        tpl,
        {
          name: state.rival.name,
          handle: `@${(parts[parts.length - 1] ?? 'rival').toLowerCase().replace(/[^a-z0-9]/g, '')}_f1`,
          initials,
          color: rTeam?.primaryColor ?? '#EF4444',
        },
        idx
      );
      if (arcQuote) {
        post.text = arcQuote;
        if (state.rival.arcResolution === 'guerra' || state.rival.arcChapter === 'climax') {
          post.provocative = true;
        }
      }
      posts.push(post);
    } else if (role === 'Jornalista') {
      const tpl = pickTemplate('Jornalista', bigGain ? ['ultrapassagem', resCtx, 'geral'] : [resCtx, 'geral']);
      const acct = JOURNALIST_ACCOUNTS[Math.floor(rng() * JOURNALIST_ACCOUNTS.length)];
      posts.push(mkPost(tpl, acct, idx));
    } else {
      const tpl = pickTemplate('Torcedor', bigGain ? ['ultrapassagem', resCtx, 'geral'] : [resCtx, 'geral']);
      const acct = FAN_ACCOUNTS[Math.floor(rng() * FAN_ACCOUNTS.length)];
      posts.push(mkPost(tpl, acct, idx));
    }
  });

  return posts;
}

// ==================== 3. RÁDIO DO ENGENHEIRO (54 falas contextuais) ====================
export type RadioSituation =
  | 'largada'
  | 'defendendo'
  | 'pneu_degradando'
  | 'janela_pit'
  | 'safety_car'
  | 'chuva_chegando'
  | 'ultima_volta'
  | 'vitoria'
  | 'dnf';

export type RadioTone = 'frio' | 'neutro' | 'parceiro';

export interface EngineerRadioLine {
  id: string;
  situation: RadioSituation;
  tone: RadioTone;
  text: string;
}

// 54 falas únicas: 9 situações × 6 falas (2 frio, 2 neutro, 2 parceiro)
export const ENGINEER_RADIO_LINES: EngineerRadioLine[] = [
  // LARGADA (6)
  { id: 'er_st_f1', situation: 'largada', tone: 'frio', text: 'Limpe os pneus. Apenas mantenha o carro na pista na curva 1.' },
  { id: 'er_st_f2', situation: 'largada', tone: 'frio', text: 'Luzes em breve. Sem movimentos arriscados hoje.' },
  { id: 'er_st_n1', situation: 'largada', tone: 'neutro', text: 'Boa largada! Tráfego limpo à frente, encontre seu ritmo.' },
  { id: 'er_st_n2', situation: 'largada', tone: 'neutro', text: 'Temperatura de pneus ok. Mantenha o plano para o primeiro stint.' },
  { id: 'er_st_p1', situation: 'largada', tone: 'parceiro', text: 'Bela reação! Estamos vivos demais hoje, vai pra cima com confiança!' },
  { id: 'er_st_p2', situation: 'largada', tone: 'parceiro', text: 'Show na saída! O carro tá na sua mão, confio cem por cento em você!' },

  // DEFENDENDO (6)
  { id: 'er_df_f1', situation: 'defendendo', tone: 'frio', text: 'Carro atrás em zona de DRS. Não cometa erro de freada.' },
  { id: 'er_df_f2', situation: 'defendendo', tone: 'frio', text: 'Diferença caindo. Preciso de voltas limpas e menos deslize.' },
  { id: 'er_df_n1', situation: 'defendendo', tone: 'neutro', text: 'Atenção no retrovisor, use a bateria na saída da reta.' },
  { id: 'er_df_n2', situation: 'defendendo', tone: 'neutro', text: 'Pressão atrás abaixo de um segundo. Feche a trajetória interna.' },
  { id: 'er_df_p1', situation: 'defendendo', tone: 'parceiro', text: 'Ele tá colando, mas ninguém passa de você nessa freada! Muro total!' },
  { id: 'er_df_p2', situation: 'defendendo', tone: 'parceiro', text: 'Liberei bateria extra pra você. Segura esse cara, a garagem tá vibrando!' },

  // PNEU DEGRADANDO (6)
  { id: 'er_ty_f1', situation: 'pneu_degradando', tone: 'frio', text: 'Borracha caindo rápido. Reduza o abuso nas zebras.' },
  { id: 'er_ty_f2', situation: 'pneu_degradando', tone: 'frio', text: 'Desgaste fora da curva planejada. Poupe agora ou vamos perder tempo.' },
  { id: 'er_ty_n1', situation: 'pneu_degradando', tone: 'neutro', text: 'Traseiros começando a esquentar. Segure o ritmo no setor 2.' },
  { id: 'er_ty_n2', situation: 'pneu_degradando', tone: 'neutro', text: 'Atenção ao desgaste dos compostos, estamos monitorando a queda.' },
  { id: 'er_ty_p1', situation: 'pneu_degradando', tone: 'parceiro', text: 'Seus pneus tão pedindo carinho, parceiro! Segura mais duas voltinhas que resolvemos.' },
  { id: 'er_ty_p2', situation: 'pneu_degradando', tone: 'parceiro', text: 'Tá perdendo um tiquinho de traseira, confio na sua mão pra esticar esse stint!' },

  // JANELA DE PIT (6)
  { id: 'er_pt_f1', situation: 'janela_pit', tone: 'frio', text: 'Janela de box aberta. Aguarde confirmação sem atrasar.' },
  { id: 'er_pt_f2', situation: 'janela_pit', tone: 'frio', text: 'Mecânicos prontos. Atenção ao limitador na entrada.' },
  { id: 'er_pt_n1', situation: 'janela_pit', tone: 'neutro', text: 'Janela de pit aberta! Oportunidade de undercut no pelotão.' },
  { id: 'er_pt_n2', situation: 'janela_pit', tone: 'neutro', text: 'Box box disponível nesta volta, me diga se quer entrar.' },
  { id: 'er_pt_p1', situation: 'janela_pit', tone: 'parceiro', text: 'Janela de ouro aberta! Os mecânicos estão afiados pra te soltar na frente!' },
  { id: 'er_pt_p2', situation: 'janela_pit', tone: 'parceiro', text: 'Box pronto quando você chamar — vamos fazer esse undercut perfeito!' },

  // SAFETY CAR (6)
  { id: 'er_sc_f1', situation: 'safety_car', tone: 'frio', text: 'Safety Car na pista. Siga o delta obrigatório.' },
  { id: 'er_sc_f2', situation: 'safety_car', tone: 'frio', text: 'Neutralização ativa. Mantenha temperatura e sem ultrapassar.' },
  { id: 'er_sc_n1', situation: 'safety_car', tone: 'neutro', text: 'Safety Car confirmado! Boa chance para avaliar troca de pneus.' },
  { id: 'er_sc_n2', situation: 'safety_car', tone: 'neutro', text: 'Pelotão agrupando. Aproveite para recuperar bateria e foco.' },
  { id: 'er_sc_p1', situation: 'safety_car', tone: 'parceiro', text: 'Safety Car caiu do céu! Respira fundo, vamos atacar forte na relargada!' },
  { id: 'er_sc_p2', situation: 'safety_car', tone: 'parceiro', text: 'Tudo zerado na pista! Hora do nosso show quando o verde voltar!' },

  // CHUVA CHEGANDO (6)
  { id: 'er_wt_f1', situation: 'chuva_chegando', tone: 'frio', text: 'Radar indica chuva próxima. Relate aderência.' },
  { id: 'er_wt_f2', situation: 'chuva_chegando', tone: 'frio', text: 'Pista mudando de condição. Evite erros até o box chamar.' },
  { id: 'er_wt_n1', situation: 'chuva_chegando', tone: 'neutro', text: 'Gotas detectadas no setor 1! Fique atento aos compostos de chuva.' },
  { id: 'er_wt_n2', situation: 'chuva_chegando', tone: 'neutro', text: 'Condição úmida confirmada. Prepare-se para ajustar pontos de freada.' },
  { id: 'er_wt_p1', situation: 'chuva_chegando', tone: 'parceiro', text: 'Chuva no radar! É o seu quintal, bora engolir quem tremer!' },
  { id: 'er_wt_p2', situation: 'chuva_chegando', tone: 'parceiro', text: 'Pista ficando traiçoeira, me avisa a volta exata que a gente troca!' },

  // ÚLTIMA VOLTA (6)
  { id: 'er_fl_f1', situation: 'ultima_volta', tone: 'frio', text: 'Última volta. Traga o carro inteiro até a linha.' },
  { id: 'er_fl_f2', situation: 'ultima_volta', tone: 'frio', text: 'Volta final. Sem riscos desnecessários.' },
  { id: 'er_fl_n1', situation: 'ultima_volta', tone: 'neutro', text: 'Última volta! Tudo que tem na bateria, foco até a bandeirada!' },
  { id: 'er_fl_n2', situation: 'ultima_volta', tone: 'neutro', text: 'Entrando na volta final! Mantenha o ritmo forte até a reta.' },
  { id: 'er_fl_p1', situation: 'ultima_volta', tone: 'parceiro', text: 'ÚLTIMA VOLTA! Dá tudo, traz esse resultado pra nossa família!' },
  { id: 'er_fl_p2', situation: 'ultima_volta', tone: 'parceiro', text: 'Só mais uma volta! Coração a mil aqui no pit wall, vai com tudo!' },

  // VITÓRIA (6)
  { id: 'er_wn_f1', situation: 'vitoria', tone: 'frio', text: 'Bandeirada. P1 confirmado. Bom trabalho.' },
  { id: 'er_wn_f2', situation: 'vitoria', tone: 'frio', text: 'Vitória registrada. Procedimento de retorno aos boxes.' },
  { id: 'er_wn_n1', situation: 'vitoria', tone: 'neutro', text: 'É P1! Vitória sólida do começo ao fim, parabéns!' },
  { id: 'er_wn_n2', situation: 'vitoria', tone: 'neutro', text: 'Bandeira quadriculada em primeiro! Resultado excelente para o campeonato.' },
  { id: 'er_wn_p1', situation: 'vitoria', tone: 'parceiro', text: 'É NOSSA!! QUE CORRIDA MONSTRUOSA! A garagem inteira tá gritando!' },
  { id: 'er_wn_p2', situation: 'vitoria', tone: 'parceiro', text: 'HISTÓRICO!! Pode comemorar, você é gigante! Obrigado por esse domingo!' },

  // DNF (6)
  { id: 'er_dn_f1', situation: 'dnf', tone: 'frio', text: 'Desligue o carro e saia pela área segura. Fim de prova.' },
  { id: 'er_dn_f2', situation: 'dnf', tone: 'frio', text: 'Abandono confirmado. Veremos o problema nos boxes.' },
  { id: 'er_dn_n1', situation: 'dnf', tone: 'neutro', text: 'Infelizmente acabou por hoje. Está tudo bem com você aí no cockpit?' },
  { id: 'er_dn_n2', situation: 'dnf', tone: 'neutro', text: 'Fim de corrida para nós. Vamos investigar e corrigir para a próxima.' },
  { id: 'er_dn_p1', situation: 'dnf', tone: 'parceiro', text: 'Me diz que tá tudo bem! Que dor perder essa corrida, vamos virar isso juntos!' },
  { id: 'er_dn_p2', situation: 'dnf', tone: 'parceiro', text: 'Desculpa por isso, parceiro... você merecia muito mais hoje. Voltaremos voando!' },
];

export function getRadioToneFromRelation(teamRelation: number): RadioTone {
  if (teamRelation < 40) return 'frio';
  if (teamRelation > 75) return 'parceiro';
  return 'neutro';
}

export function pickEngineerRadioLine(
  situation: RadioSituation,
  teamRelation: number,
  champCtx: { rank: number; round: number; totalRounds: number },
  rng: () => number,
  opts?: { tier?: Tier; posDelta?: number }
): { tone: RadioTone; line: string } {
  const tone = getRadioToneFromRelation(teamRelation);
  const tier = opts?.tier ?? 'F1';
  const feats = getTierFeatures(tier);

  // Strict factual check on start radio: never praise a start that lost positions!
  if (situation === 'largada' && typeof opts?.posDelta === 'number') {
    if (opts.posDelta <= -2) {
      return {
        tone,
        line: 'Largada complicada — perdemos posições. Respira fundo e recupera no ritmo.',
      };
    }
    if (opts.posDelta === -1 || opts.posDelta === 0) {
      const neutralStartLines = [
        'Manteve posição na saída. Foco na primeira sequência de curvas.',
        'Largada limpa e sem sustos. Encontre seu ritmo no pelotão.',
      ];
      return {
        tone,
        line: neutralStartLines[Math.floor(rng() * neutralStartLines.length)],
      };
    }
  }

  let pool = ENGINEER_RADIO_LINES.filter((l) => l.situation === situation && l.tone === tone);
  // Gate out-of-tier terminology (no DRS below F2, no ERS/bateria below F1, no pit/composto in Kart)
  const isAllowedForTier = (text: string): boolean => {
    const low = text.toLowerCase();
    if (!feats.hasDrs && low.includes('drs')) return false;
    if (!feats.hasErs && (low.includes('bateria') || low.includes('ers'))) return false;
    if (!feats.hasPitStop && (low.includes('box') || low.includes('pit') || low.includes('composto'))) return false;
    return true;
  };
  const filtered = pool.filter((l) => isAllowedForTier(l.text));
  if (filtered.length > 0) {
    pool = filtered;
  } else {
    const anySituationAllowed = ENGINEER_RADIO_LINES.filter(
      (l) => l.situation === situation && isAllowedForTier(l.text)
    );
    if (anySituationAllowed.length > 0) pool = anySituationAllowed;
  }

  const chosen = pool[Math.floor(rng() * pool.length)] ?? pool[0] ?? ENGINEER_RADIO_LINES[0];
  let line = chosen.text;
  if (!isAllowedForTier(line)) {
    if (situation === 'defendendo') {
      line = 'Pressão atrás. Feche a trajetória interna e seja limpo na freada.';
    } else if (situation === 'ultima_volta') {
      line = 'Última volta! Foco total até a bandeira quadriculada!';
    } else if (situation === 'pneu_degradando') {
      line = 'Aderência caindo. Evite deslizar demais nas saídas de curva.';
    }
  }

  let suffix = '';
  if (champCtx.round >= Math.max(2, champCtx.totalRounds - 2)) {
    if (champCtx.rank === 1 && (situation === 'ultima_volta' || situation === 'vitoria')) {
      suffix = ' (Estamos liderando o campeonato!)';
    } else if (champCtx.rank <= 3 && situation === 'defendendo') {
      suffix = ' (Cada ponto vale o título!)';
    }
  } else if (champCtx.rank === 1 && situation === 'largada') {
    suffix = ' Líder na pista.';
  }

  return { tone, line: `${line}${suffix}` };
}

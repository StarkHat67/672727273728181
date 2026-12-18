import { NarrativeEvent } from '../types/game';

export const NARRATIVE_EVENTS: NarrativeEvent[] = [
  // ==================== 1. IMPRENSA E MÍDIA (11) ====================
  {
    id: 'ev_press_1',
    category: 'Imprensa e Mídia',
    title: 'Coletiva de Imprensa Tensa',
    description: 'Um jornalista pergunta se você acha que o carro atual da equipe está abaixo do seu talento.',
    options: [
      { id: 'a', label: 'Defender o trabalho da fábrica e dos mecânicos', riskTag: 'Seguro', rewardHint: '+Relação Equipe, +Moral', effects: { stats: { relacaoEquipe: 6, confiancaEngenheiro: 4, moral: 3 }, setFlag: 'defended_factory' }, outcomeText: 'A garagem aplaude sua lealdade nos bastidores.' },
      { id: 'b', label: 'Cobrar publicamente atualizações mais rápidas', riskTag: 'Médio Risco', rewardHint: '+Fama, -Relação Equipe', effects: { stats: { fama: 6, relacaoEquipe: -7, reputacao: 3 }, setFlag: 'public_critic' }, outcomeText: 'As manchetes fervem e a diretoria sente a pressão.' },
      { id: 'c', label: 'Desviar com humor e elogiar a torcida', riskTag: 'Carisma', rewardHint: '+Fãs, +Fama', effects: { stats: { fama: 4, fas: 8000, moral: 4 } }, outcomeText: 'O vídeo da sua resposta viraliza nas redes sociais.' },
    ],
  },
  {
    id: 'ev_press_2',
    category: 'Imprensa e Mídia',
    title: 'Convite para Documentário de Bastidores',
    description: 'Uma grande plataforma de streaming quer acompanhar sua rotina privada durante os próximos três GPs.',
    options: [
      { id: 'a', label: 'Aceitar acesso total às reuniões e treinos', riskTag: 'Alto Risco', rewardHint: '++Fama, +Fãs, -Foco', effects: { stats: { fama: 10, fas: 22000, foco: -6, relacaoEquipe: -3 }, balance: 150, setFlag: 'doc_star' }, outcomeText: 'Você vira o rosto da temporada, mas câmeras no briefing incomodam.' },
      { id: 'b', label: 'Aceitar apenas entrevistas controladas fora da garagem', riskTag: 'Equilibrado', rewardHint: '+Fama, +Fãs', effects: { stats: { fama: 5, fas: 9000 }, balance: 60 }, outcomeText: 'Exposição na medida certa sem distrair os engenheiros.' },
      { id: 'c', label: 'Recusar para manter 100% de foco na pista', riskTag: 'Foco Total', rewardHint: '+Foco, +Confiança Eng.', effects: { stats: { foco: 7, confiancaEngenheiro: 5, fama: -2 } }, outcomeText: 'Seu engenheiro agradece a privacidade na sala de telemetria.' },
    ],
  },
  {
    id: 'ev_press_3',
    category: 'Imprensa e Mídia',
    title: 'Polêmica nas Redes Sociais',
    description: 'Um corte fora de contexto de um podcast antigo seu voltou a circular com críticas de torcedores rivais.',
    options: [
      { id: 'a', label: 'Publicar vídeo sincero explicando o contexto', riskTag: 'Seguro', rewardHint: '+Reputação, +Fãs', effects: { stats: { reputacao: 4, fas: 6000, foco: -2 } }, outcomeText: 'A transparência acalma o paddock rapidamente.' },
      { id: 'b', label: 'Ignorar completamente e responder na pista', riskTag: 'Frio', rewardHint: '+Foco, +Moral', effects: { stats: { foco: 5, moral: 3 } }, outcomeText: 'Em dois dias, o assunto desaparece diante dos treinos.' },
      { id: 'c', label: 'Rebater com ironia afiada', riskTag: 'Alto Risco', rewardHint: '++Fama, +Rivalidade', effects: { stats: { fama: 8, reputacao: -3 }, rivalDelta: 12, unlockTrait: 'Queridinho da Mídia' }, outcomeText: 'Metade do público adora sua autenticidade, a outra metade ferve.' },
    ],
  },
  {
    id: 'ev_press_4',
    category: 'Imprensa e Mídia',
    title: 'Cartas de Jovens Fãs',
    description: 'Um projeto social enviou dezenas de cartas de crianças que sonham em correr de kart.',
    options: [
      { id: 'a', label: 'Doar um capacete autografado e gravar vídeo', riskTag: 'Generoso', rewardHint: '++Fãs, +Moral', effects: { stats: { fas: 14000, moral: 7, fama: 4 }, balance: -20 }, outcomeText: 'As imagens emocionam o país e fortalecem sua imagem.' },
      { id: 'b', label: 'Visitar um kartódromo local antes da corrida', riskTag: 'Cansaço', rewardHint: '+++Fãs, -Forma Física', effects: { stats: { fas: 24000, fama: 6, formaFisica: -4 }, setFlag: 'grassroots_hero' }, outcomeText: 'Você passa a tarde ensinando traçado para garotos extasiados.' },
    ],
  },
  {
    id: 'ev_press_5',
    category: 'Imprensa e Mídia',
    title: 'Comparação com Lendas do Passado',
    description: 'Um ex-campeão mundial afirmou na TV que seu estilo lembra os grandes nomes da era clássica.',
    options: [
      { id: 'a', label: 'Agradecer com humildade e citar seus ídolos', riskTag: 'Seguro', rewardHint: '+Reputação, +Fama', effects: { stats: { reputacao: 6, fama: 4, fas: 8000 } }, outcomeText: 'O gesto elegante conquista respeito unânime no paddock.' },
      { id: 'b', label: 'Dizer que quer escrever sua própria história', riskTag: 'Ousado', rewardHint: '+Moral, +Fama', effects: { stats: { moral: 6, fama: 6, reputacao: 2 } }, outcomeText: 'Frase estampada nas capas de revistas especializadas.' },
    ],
  },
  {
    id: 'ev_press_6',
    category: 'Imprensa e Mídia',
    title: 'Pergunta sobre o Rival',
    description: 'Um repórter provoca: você realmente respeita seu principal rival ou acha que ele só tem carro melhor?',
    options: [
      { id: 'a', label: 'Elogiar o talento dele e prometer duelo limpo', riskTag: 'Esportivo', rewardHint: '+Reputação, -Rivalidade', effects: { stats: { reputacao: 5, foco: 3 }, rivalDelta: -8 }, outcomeText: 'A tensão baixa um grau, mas o respeito mútuo cresce.' },
      { id: 'b', label: 'Provocar: "Com carros iguais, eu estaria na frente"', riskTag: 'Agressivo', rewardHint: '+Fama, ++Rivalidade', effects: { stats: { fama: 7, moral: 4 }, rivalDelta: 18 }, outcomeText: 'O rival lê a entrevista e promete resposta na freada da curva 1.' },
    ],
  },
  {
    id: 'ev_press_7',
    category: 'Imprensa e Mídia',
    title: 'Capa de Revista Internacional',
    description: 'Uma revista de negócios e esportes oferece a capa da edição de gala antes do fim de semana.',
    options: [
      { id: 'a', label: 'Fazer o ensaio fotográfico completo', riskTag: 'Mídia', rewardHint: '++Fama, +Dinheiro, -Forma', effects: { stats: { fama: 9, fas: 15000, formaFisica: -3 }, balance: 90 }, outcomeText: 'Você brilha na capa global e atrai novos patrocinadores.' },
      { id: 'b', label: 'Pedir para agendar apenas após a temporada', riskTag: 'Foco', rewardHint: '+Foco, +Reputação', effects: { stats: { foco: 5, reputacao: 3 } }, outcomeText: 'A revista adia, mas seu chefe elogia sua prioridade.' },
    ],
  },
  {
    id: 'ev_press_8',
    category: 'Imprensa e Mídia',
    title: 'Análise Técnica em Transmissão',
    description: 'Você é convidado para explicar em vídeo como faz o controle de tração e uso de zebras.',
    options: [
      { id: 'a', label: 'Entrar em detalhes técnicos de telemetria', riskTag: 'Técnico', rewardHint: '+Reputação, +Confiança Eng.', effects: { stats: { reputacao: 5, confiancaEngenheiro: 4, fas: 7000 }, xp: 45 }, outcomeText: 'Fãs hardcore e engenheiros elogiam seu conhecimento.' },
      { id: 'b', label: 'Manter a explicação simples e carismática', riskTag: 'Popular', rewardHint: '+Fãs, +Fama', effects: { stats: { fama: 5, fas: 12000 } }, outcomeText: 'O público casual se conecta imediatamente com você.' },
    ],
  },
  {
    id: 'ev_press_9',
    category: 'Imprensa e Mídia',
    title: 'Vazamento de Áudio do Rádio',
    description: 'Um áudio irritado seu reclamando do equilíbrio do carro foi exibido na transmissão oficial.',
    options: [
      { id: 'a', label: 'Pedir desculpas à equipe pelo calor do momento', riskTag: 'Maduro', rewardHint: '+Relação Equipe, +Confiança', effects: { stats: { relacaoEquipe: 6, confiancaEngenheiro: 6 } }, outcomeText: 'Os mecânicos entendem a adrenalina e fecham fileiras com você.' },
      { id: 'b', label: 'Reafirmar que os problemas precisam de solução real', riskTag: 'Duro', rewardHint: '+Fama, -Relação Equipe', effects: { stats: { fama: 4, relacaoEquipe: -5, foco: 3 } }, outcomeText: 'A equipe acelera revisões no assoalho, mas o clima fica frio.' },
    ],
  },
  {
    id: 'ev_press_10',
    category: 'Imprensa e Mídia',
    title: 'Boatos de Mercado',
    description: 'Um jornalista renomado crava que você já assinou pré-contrato com uma equipe rival.',
    options: [
      { id: 'a', label: 'Negar categoricamente e jurar foco no projeto atual', riskTag: 'Leal', rewardHint: '+Relação Equipe', effects: { stats: { relacaoEquipe: 7, confiancaEngenheiro: 4 } }, outcomeText: 'O chefe da equipe respira aliviado nos boxes.' },
      { id: 'b', label: 'Deixar no ar: "No automobilismo tudo muda rápido"', riskTag: 'Estratégico', rewardHint: '+Reputação, +Fama, -Relação', effects: { stats: { fama: 6, reputacao: 4, relacaoEquipe: -6 }, setFlag: 'open_market_signal' }, outcomeText: 'Outras equipes aumentam o interesse no seu passe.' },
    ],
  },
  {
    id: 'ev_press_11',
    category: 'Imprensa e Mídia',
    title: 'Entrevista em Casa',
    description: 'A imprensa do seu país organiza uma mesa redonda especial sobre sua ascensão.',
    options: [
      { id: 'a', label: 'Compartilhar histórias difíceis do começo no kart', riskTag: 'Emocional', rewardHint: '++Fãs, +Moral', effects: { stats: { fas: 20000, moral: 6, fama: 5 } }, outcomeText: 'A audiência bate recorde e seu nome domina os assuntos.' },
      { id: 'b', label: 'Focar apenas nas metas esportivas deste ano', riskTag: 'Profissional', rewardHint: '+Foco, +Reputação', effects: { stats: { foco: 5, reputacao: 4 } }, outcomeText: 'Imagem de competidor implacável reforçada.' },
    ],
  },

  // ==================== 2. COMPANHEIRO DE EQUIPE (11) ====================
  {
    id: 'ev_mate_1',
    category: 'Companheiro de Equipe',
    title: 'Compartilhar Telemetria do Setor 2',
    description: 'Você encontrou 0.25s preciosos numa curva de alta. Seu companheiro pede para estudar seus traços de freio.',
    options: [
      { id: 'a', label: 'Compartilhar todos os dados abertamente', riskTag: 'Colaborativo', rewardHint: '+Relação Equipe, +Confiança Eng.', effects: { stats: { relacaoEquipe: 8, confiancaEngenheiro: 6 }, setFlag: 'shared_data_mate' }, outcomeText: 'A equipe evolui junto, embora seu companheiro fique mais rápido.' },
      { id: 'b', label: 'Esconder o detalhe chave da freada', riskTag: 'Individualista', rewardHint: '+Vantagem Quali, -Relação', effects: { stats: { relacaoEquipe: -7, foco: 4 }, nextRaceBonus: 0.12, setFlag: 'hid_data_mate' }, outcomeText: 'Você protege sua vantagem interna, mas a tensão cresce na garagem.' },
    ],
  },
  {
    id: 'ev_mate_2',
    category: 'Companheiro de Equipe',
    title: 'Toque nos Treinos Livres',
    description: 'Seu companheiro fechou sua volta rápida no TL2 e vocês quase colidiram na entrada dos boxes.',
    options: [
      { id: 'a', label: 'Resolver a portas fechadas com aperto de mão', riskTag: 'Diplomático', rewardHint: '+Moral, +Relação Equipe', effects: { stats: { relacaoEquipe: 6, moral: 3 } }, outcomeText: 'O episódio morre na sala dos engenheiros.' },
      { id: 'b', label: 'Exigir punição interna ao chefe de equipe', riskTag: 'Confronto', rewardHint: '+Moral, -Relação Equipe', effects: { stats: { fama: 3, relacaoEquipe: -8, foco: 2 } }, outcomeText: 'Os dois lados da garagem agora mal se falam.' },
    ],
  },
  {
    id: 'ev_mate_3',
    category: 'Companheiro de Equipe',
    title: 'Vácuo na Classificação',
    description: 'A equipe planeja um jogo de vácuo na reta principal no Q3, mas alguém precisa ir na frente sem benefício.',
    options: [
      { id: 'a', label: 'Oferecer-se para dar o vácuo primeiro desta vez', riskTag: 'Equipe', rewardHint: '++Relação Equipe, +Reputação', effects: { stats: { relacaoEquipe: 9, reputacao: 4, confiancaEngenheiro: 4 } }, outcomeText: 'O gesto de liderança marca pontos valiosos com a diretoria.' },
      { id: 'b', label: 'Exigir ser o beneficiado no último stint', riskTag: 'Egoísta', rewardHint: '+Ritmo Sábado, -Relação', effects: { stats: { relacaoEquipe: -6, moral: 3 }, nextRaceBonus: 0.1 }, outcomeText: 'Você garante pista limpa, mas seu companheiro fecha a cara.' },
    ],
  },
  {
    id: 'ev_mate_4',
    category: 'Companheiro de Equipe',
    title: 'Jantar Fora das Pistas',
    description: 'Seu companheiro de equipe convida você para um kart indoor descontraído e jantar antes da corrida.',
    options: [
      { id: 'a', label: 'Ir e construir amizade verdadeira', riskTag: 'Leve', rewardHint: '+Moral, +Relação Equipe', effects: { stats: { moral: 7, relacaoEquipe: 7, formaFisica: -1 } }, outcomeText: 'Vocês dão risada por horas e o ambiente na garagem fica leve.' },
      { id: 'b', label: 'Recusar educadamente para estudar dados no hotel', riskTag: 'Focado', rewardHint: '+Foco, +XP', effects: { stats: { foco: 6 }, xp: 40 }, outcomeText: 'Noite produtiva analisando degradação de pneus.' },
    ],
  },
  {
    id: 'ev_mate_5',
    category: 'Companheiro de Equipe',
    title: 'Nova Asa Dianteira Única',
    description: 'A fábrica só conseguiu produzir uma unidade da nova asa dianteira para este GP.',
    options: [
      { id: 'a', label: 'Reivindicar a peça pelos seus resultados recentes', riskTag: 'Firme', rewardHint: '+Vantagem Carro, -Relação', effects: { stats: { relacaoEquipe: -4, moral: 5 }, nextRaceBonus: 0.18, setFlag: 'got_single_upgrade' }, outcomeText: 'O chefe concorda e instala a novidade no seu carro.' },
      { id: 'b', label: 'Sugerir sorteio justo ou alternância entre etapas', riskTag: 'Justo', rewardHint: '+Relação Equipe, +Reputação', effects: { stats: { relacaoEquipe: 8, reputacao: 5 } }, outcomeText: 'A imprensa elogia o espírito esportivo raro na categoria.' },
    ],
  },
  {
    id: 'ev_mate_6',
    category: 'Companheiro de Equipe',
    title: 'Erro Estratégico na Garagem Vizinha',
    description: 'Os mecânicos do outro lado da garagem cometeram um erro grave e seu companheiro culpa a estrutura.',
    options: [
      { id: 'a', label: 'Apoiar os mecânicos publicamente', riskTag: 'União', rewardHint: '+Relação Equipe, +Confiança', effects: { stats: { relacaoEquipe: 7, confiancaEngenheiro: 5 } }, outcomeText: 'Sua equipe de pit stop promete dar a vida por você no domingo.' },
      { id: 'b', label: 'Ficar em silêncio e focar apenas no seu lado', riskTag: 'Neutro', rewardHint: '+Foco', effects: { stats: { foco: 4 } }, outcomeText: 'Você evita se envolver em crises que não são suas.' },
    ],
  },
  {
    id: 'ev_mate_7',
    category: 'Companheiro de Equipe',
    title: 'Aposta de Volta Rápida',
    description: 'No simulador da sede, vocês apostam quem bate o tempo de referência em pista molhada.',
    options: [
      { id: 'a', label: 'Aceitar o desafio e treinar 3 horas extras', riskTag: 'Esforço', rewardHint: '+XP, +Moral, -Forma', effects: { stats: { moral: 5, formaFisica: -3 }, xp: 75 }, outcomeText: 'Seu tempo no molhado impressiona o chefe de engenharia.' },
      { id: 'b', label: 'Fazer apenas duas voltas de reconhecimento', riskTag: 'Conservador', rewardHint: '+Forma Física', effects: { stats: { formaFisica: 4, foco: 2 } }, outcomeText: 'Você poupa energia para o fim de semana real.' },
    ],
  },
  {
    id: 'ev_mate_8',
    category: 'Companheiro de Equipe',
    title: 'Declaração Ácida do Companheiro',
    description: 'Em entrevista, seu companheiro insinuou que a equipe favorece seu acerto de carro.',
    options: [
      { id: 'a', label: 'Chamá-lo para mostrar que os acertos são livres', riskTag: 'Transparente', rewardHint: '+Relação Equipe, +Reputação', effects: { stats: { relacaoEquipe: 6, reputacao: 4 } }, outcomeText: 'A tensão diminui após a conversa franca.' },
      { id: 'b', label: 'Ironizar: "Os números na pista explicam tudo"', riskTag: 'Provocação', rewardHint: '+Fama, -Relação Equipe', effects: { stats: { fama: 6, relacaoEquipe: -7, moral: 3 } }, outcomeText: 'A rivalidade interna vira a maior história da semana.' },
    ],
  },
  {
    id: 'ev_mate_9',
    category: 'Companheiro de Equipe',
    title: 'Ajuda no Tráfego do Q1',
    description: 'Seu companheiro está em risco de cair no Q1 e pede uma referência de pista no último setor.',
    options: [
      { id: 'a', label: 'Passar feedback de aderência pelo engenheiro', riskTag: 'Solidário', rewardHint: '+Relação Equipe, +Confiança', effects: { stats: { relacaoEquipe: 6, confiancaEngenheiro: 4 } }, outcomeText: 'Ele avança ao Q2 e agradece pessoalmente.' },
      { id: 'b', label: 'Priorizar sua própria preparação de pneus', riskTag: 'Frio', rewardHint: '+Foco', effects: { stats: { foco: 5, relacaoEquipe: -3 } }, outcomeText: 'Cada um por si no cronômetro.' },
    ],
  },
  {
    id: 'ev_mate_10',
    category: 'Companheiro de Equipe',
    title: 'Disputa por Patrocinador Pessoal',
    description: 'Uma marca de bebidas quer apenas um dos dois pilotos da equipe como embaixador.',
    options: [
      { id: 'a', label: 'Apresentar proposta agressiva com sua base de fãs', riskTag: 'Negócios', rewardHint: '+Dinheiro, +Fama, -Relação', effects: { balance: 180, stats: { fama: 5, relacaoEquipe: -4 } }, outcomeText: 'Você leva o contrato milionário para casa.' },
      { id: 'b', label: 'Propor campanha dupla dividindo o cachê', riskTag: 'Harmonia', rewardHint: '+Dinheiro moderado, +Relação', effects: { balance: 95, stats: { relacaoEquipe: 6, fas: 6000 } }, outcomeText: 'A marca adora a química da dupla e aprova a campanha.' },
    ],
  },
  {
    id: 'ev_mate_11',
    category: 'Companheiro de Equipe',
    title: 'Conselho de Veterano',
    description: 'Antes de uma etapa difícil, seu companheiro aponta uma armadilha escondida na zebra da curva 7.',
    options: [
      { id: 'a', label: 'Agradecer e ajustar o traçado imediatamente', riskTag: 'Humilde', rewardHint: '+XP, +Relação', effects: { xp: 55, stats: { relacaoEquipe: 5, confiancaEngenheiro: 3 } }, outcomeText: 'Você evita danos no assoalho durante os treinos.' },
      { id: 'b', label: 'Confiar apenas no seu próprio instinto', riskTag: 'Orgulho', rewardHint: '+Moral', effects: { stats: { moral: 3, foco: 2 } }, outcomeText: 'Você prefere sentir o limite por conta própria.' },
    ],
  },

  // ==================== 3. POLÍTICA DE EQUIPE (11) ====================
  {
    id: 'ev_pol_1',
    category: 'Política de Equipe',
    title: 'Ultimato do Chefe de Equipe',
    description: 'O conselho diretor está impaciente e cobra resultados sólidos imediatamente nas próximas corridas.',
    minTier: 'F3',
    minAge: 16,
    options: [
      { id: 'a', label: 'Prometer entrega total e pedir voto de confiança', riskTag: 'Compromisso', rewardHint: '+Relação, Pressão', effects: { stats: { relacaoEquipe: 5, foco: 6 }, setFlag: 'board_ultimatum' }, outcomeText: 'Você assume a responsabilidade diante da diretoria.' },
      { id: 'b', label: 'Cobrar investimento imediato em desenvolvimento do carro', riskTag: 'Risco Alto', rewardHint: '+Pontos P&D, -Relação', effects: { resourcePoints: 180, stats: { relacaoEquipe: -8, reputacao: 4 } }, outcomeText: 'A diretoria libera verba extra, mas exige retorno na pista.' },
    ],
  },
  {
    id: 'ev_pol_2',
    category: 'Política de Equipe',
    title: 'Conflito entre Engenheiro e Estrategista',
    description: 'Seu engenheiro quer carro com mais asa para ritmo de corrida; o estrategista quer menos arrasto para ultrapassar.',
    minTier: 'F3',
    minAge: 16,
    options: [
      { id: 'a', label: 'Apoiar o Engenheiro (ritmo consistente e menos desgaste)', riskTag: 'Técnico', rewardHint: '+Confiança Eng., +Pneus', effects: { stats: { confiancaEngenheiro: 8 }, nextRaceBonus: 0.08 }, outcomeText: 'Seu engenheiro ganha autonomia total no acerto.' },
      { id: 'b', label: 'Apoiar o Estrategista (velocidade máxima nas retas)', riskTag: 'Ofensivo', rewardHint: '+Ultrapassagem, -Confiança Eng.', effects: { stats: { confiancaEngenheiro: -4, foco: 4 }, xp: 40 }, outcomeText: 'O carro fica arisco nas curvas, mas um foguete nas retas.' },
    ],
  },
  {
    id: 'ev_pol_3',
    category: 'Política de Equipe',
    title: 'Reunião Secreta no Paddock',
    description: 'Um emissário de uma equipe concorrente convida você para um café discreto no motorhome deles.',
    minTier: 'F2',
    minAge: 17,
    options: [
      { id: 'a', label: 'Ir à reunião para ouvir números e planos', riskTag: 'Sigilo', rewardHint: '+Contratos futuros, -Relação se vazar', effects: { stats: { reputacao: 6, relacaoEquipe: -5 }, setFlag: 'secret_meeting_done' }, outcomeText: 'Você sai com uma carta na manga para as negociações.' },
      { id: 'b', label: 'Recusar e avisar seu chefe atual sobre o assédio', riskTag: 'Fidelidade', rewardHint: '++Relação Equipe', effects: { stats: { relacaoEquipe: 10, moral: 4 } }, outcomeText: 'Sua lealdade fortalece seu status dentro da equipe.' },
    ],
  },
  {
    id: 'ev_pol_4',
    category: 'Política de Equipe',
    title: 'Troca de Engenheiro de Corrida',
    description: 'A equipe oferece um engenheiro mais experiente, mas isso significa dispensar seu parceiro atual.',
    minTier: 'F3',
    minAge: 16,
    options: [
      { id: 'a', label: 'Manter seu engenheiro atual por confiança', riskTag: 'Lealdade', rewardHint: '++Confiança Eng., +Moral', effects: { stats: { confiancaEngenheiro: 12, moral: 5 } }, outcomeText: 'A dupla comemora e ajusta cada detalhe em sintonia.' },
      { id: 'b', label: 'Aceitar o engenheiro veterano para buscar décimos extras', riskTag: 'Frio', rewardHint: '+Pontos P&D, Reset Confiança', effects: { resourcePoints: 150, stats: { confiancaEngenheiro: -10, foco: 6 } }, outcomeText: 'O novo engenheiro traz métodos modernos, mas exige adaptação.' },
    ],
  },
  {
    id: 'ev_pol_5',
    category: 'Política de Equipe',
    title: 'Favoritismo na Fábrica',
    description: 'Você descobre que parte do orçamento foi desviada para peças de reserva em vez de atualizações de motor.',
    minTier: 'F2',
    minAge: 17,
    options: [
      { id: 'a', label: 'Pressionar por mais P&D aerodinâmico', riskTag: 'Visão', rewardHint: '+Pontos P&D', effects: { resourcePoints: 200, stats: { relacaoEquipe: -3 } }, outcomeText: 'A fábrica realoca horas de túnel de vento para o seu pacote.' },
      { id: 'b', label: 'Aceitar o foco em confiabilidade para não abandonar', riskTag: 'Prudente', rewardHint: '+Relação Equipe, +Moral', effects: { stats: { relacaoEquipe: 6, moral: 4 } }, outcomeText: 'Menos quebras significam pontos garantidos aos domingos.' },
    ],
  },
  {
    id: 'ev_pol_6',
    category: 'Política de Equipe',
    title: 'Cláusula de Desempenho Ativada',
    description: 'Seu empresário lembra que você tem uma janela de saída caso não termine no Top 5 este ano.',
    minTier: 'F2',
    minAge: 17,
    options: [
      { id: 'a', label: 'Deixar claro à imprensa que analisa opções', riskTag: 'Pressão', rewardHint: '+Reputação, -Relação Equipe', effects: { stats: { reputacao: 5, relacaoEquipe: -6 }, setFlag: 'exit_clause_active' }, outcomeText: 'A equipe passa a tratá-lo com urgência máxima.' },
      { id: 'b', label: 'Renovar confiança no projeto de longo prazo', riskTag: 'Estável', rewardHint: '+Relação Equipe, +Foco', effects: { stats: { relacaoEquipe: 8, foco: 5 } }, outcomeText: 'A diretoria destrava bônus de desenvolvimento.' },
    ],
  },
  {
    id: 'ev_pol_7',
    category: 'Política de Equipe',
    title: 'Demissão na Chefia Técnica',
    description: 'O diretor técnico saiu de repente. O paddock comenta que o projeto do próximo ano pode atrasar.',
    minTier: 'F2',
    minAge: 17,
    options: [
      { id: 'a', label: 'Assumir papel ativo nos testes de simulador', riskTag: 'Liderança', rewardHint: '+XP, +Pontos P&D, -Forma', effects: { xp: 80, resourcePoints: 160, stats: { formaFisica: -4, confiancaEngenheiro: 7 } }, outcomeText: 'Os engenheiros passam a ver você como líder técnico.' },
      { id: 'b', label: 'Deixar a gerência resolver e focar na pilotagem', riskTag: 'Seguro', rewardHint: '+Foco, +Forma Física', effects: { stats: { foco: 5, formaFisica: 4 } }, outcomeText: 'Você preserva sua energia física para as corridas.' },
    ],
  },
  {
    id: 'ev_pol_8',
    category: 'Política de Equipe',
    title: 'Visita dos Acionistas na Garagem',
    description: 'Grandes investidores visitam o box na sexta-feira e querem uma apresentação pessoal sua.',
    minTier: 'F3',
    minAge: 16,
    options: [
      { id: 'a', label: 'Fazer apresentação brilhante sobre metas e ambição', riskTag: 'Carisma', rewardHint: '+Relação Equipe, +Pontos P&D', effects: { stats: { relacaoEquipe: 7, fama: 4 }, resourcePoints: 140 }, outcomeText: 'Os investidores aprovam verba extra imediata.' },
      { id: 'b', label: 'Ser breve e voltar para o debriefing técnico', riskTag: 'Direto', rewardHint: '+Confiança Eng., +Foco', effects: { stats: { confiancaEngenheiro: 6, foco: 4 } }, outcomeText: 'Menos tapete vermelho, mais telemetria.' },
    ],
  },
  {
    id: 'ev_pol_9',
    category: 'Política de Equipe',
    title: 'Polêmica do Teto Orçamentário',
    description: 'Auditoria interna aponta que a equipe está perto do limite financeiro para o restante da temporada.',
    minTier: 'F1',
    minAge: 18,
    options: [
      { id: 'a', label: 'Comprometer-se a evitar riscos desnecessários e batidas', riskTag: 'Maduro', rewardHint: '+Relação Equipe, +Moral', effects: { stats: { relacaoEquipe: 8, foco: 4 } }, outcomeText: 'O diretor financeiro respira aliviado.' },
      { id: 'b', label: 'Exigir que a equipe priorize performance acima de tudo', riskTag: 'Agressivo', rewardHint: '+Ritmo, -Relação Equipe', effects: { nextRaceBonus: 0.12, stats: { relacaoEquipe: -6 } }, outcomeText: 'Você força o ritmo máximo com as últimas peças disponíveis.' },
    ],
  },
  {
    id: 'ev_pol_10',
    category: 'Política de Equipe',
    title: 'Proposta de Academia Júnior',
    description: 'Um chefe de equipe da F1 observa seus treinos e oferece suporte de academia em troca de exclusividade.',
    maxTier: 'F2',
    options: [
      { id: 'a', label: 'Assinar com a academia de jovens pilotos', riskTag: 'Apoio', rewardHint: '+Reputação, +Dinheiro, +XP', effects: { stats: { reputacao: 10, moral: 6 }, balance: 120, xp: 100, setFlag: 'f1_academy_member' }, outcomeText: 'Você ganha acesso a simuladores de F1 e visibilidade direta.' },
      { id: 'b', label: 'Seguir carreira independente sem amarras', riskTag: 'Livre', rewardHint: '+Liberdade contratual, +Foco', effects: { stats: { foco: 6, reputacao: 4 } }, outcomeText: 'Você mantém todas as portas abertas no futuro.' },
    ],
  },
  {
    id: 'ev_pol_11',
    category: 'Política de Equipe',
    title: 'Prioridade de Estratégia no Box',
    description: 'O chefe pergunta quem deve ter prioridade de pit stop em caso de Safety Car duplo.',
    minTier: 'F3',
    minAge: 16,
    options: [
      { id: 'a', label: 'Quem estiver à frente na pista no momento', riskTag: 'Meritocracia', rewardHint: '+Relação Equipe, +Reputação', effects: { stats: { relacaoEquipe: 6, reputacao: 5 } }, outcomeText: 'Regra clara e justa para ambos os lados da garagem.' },
      { id: 'b', label: 'Pedir prioridade como líder de projeto', riskTag: 'Político', rewardHint: '+Vantagem tática, -Relação', effects: { stats: { relacaoEquipe: -5, moral: 4 }, setFlag: 'pit_priority' }, outcomeText: 'Você assume o posto de referência estratégica.' },
    ],
  },

  // ==================== 4. PATROCINADORES E DINHEIRO (10) ====================
  {
    id: 'ev_sp_1',
    category: 'Patrocinadores e Dinheiro',
    title: 'Patrocínio com Cláusula de Pódio',
    description: 'Uma marca de relógios oferece bônus gordo, mas cobra meta rígida de resultados nas próximas etapas.',
    minTier: 'F3',
    minAge: 16,
    options: [
      { id: 'a', label: 'Aceitar o contrato agressivo de performance', riskTag: 'Alto Risco', rewardHint: '++Dinheiro, Pressão', effects: { balance: 280, stats: { fama: 5, foco: -3 }, setFlag: 'watch_sponsor' }, outcomeText: 'O dinheiro entra na conta e o logotipo brilha no seu macacão.' },
      { id: 'b', label: 'Negociar valor fixo menor sem metas rígidas', riskTag: 'Seguro', rewardHint: '+Dinheiro seguro', effects: { balance: 110, stats: { moral: 3 } }, outcomeText: 'Contrato tranquilo sem dor de cabeça fora da pista.' },
    ],
  },
  {
    id: 'ev_sp_2',
    category: 'Patrocinadores e Dinheiro',
    title: 'Marca de Capacete Personalizada',
    description: 'Uma empresa de tecnologia quer estampar a viseira do seu capacete por toda a temporada.',
    options: [
      { id: 'a', label: 'Fechar parceria mantendo seu design clássico', riskTag: 'Equilibrado', rewardHint: '+Dinheiro, +Fama', effects: { balance: 160, stats: { fama: 4, fas: 5000 } }, outcomeText: 'Seu capacete continua icônico e bem pago.' },
      { id: 'b', label: 'Permitir pintura especial da marca em 3 GPs', riskTag: 'Comercial', rewardHint: '++Dinheiro, +Fama', effects: { balance: 260, stats: { fama: 7 } }, outcomeText: 'As edições limitadas do capacete esgotam nas lojas.' },
    ],
  },
  {
    id: 'ev_sp_3',
    category: 'Patrocinadores e Dinheiro',
    title: 'Patrocinador Controverso',
    description: 'Uma plataforma cripto suspeita oferece o maior cheque pessoal da sua carreira até agora.',
    minTier: 'F2',
    minAge: 18,
    options: [
      { id: 'a', label: 'Aceitar o acordo milionário', riskTag: 'Polêmico', rewardHint: '+++Dinheiro, -Reputação, -Fãs', effects: { balance: 450, stats: { reputacao: -7, fas: -8000, fama: 4 }, setFlag: 'crypto_deal' }, outcomeText: 'Sua conta bancária dispara, mas parte da imprensa critica.' },
      { id: 'b', label: 'Recusar por ética e reputação', riskTag: 'Íntegro', rewardHint: '+Reputação, +Fãs', effects: { stats: { reputacao: 8, fas: 10000, moral: 5 } }, outcomeText: 'Marcas tradicionais elogiam seu critério e seriedade.' },
    ],
  },
  {
    id: 'ev_sp_4',
    category: 'Patrocinadores e Dinheiro',
    title: 'Linha Própria de Bonés e Merchandising',
    description: 'Seu empresário propõe lançar sua própria marca de bonés e camisetas antes da etapa principal.',
    options: [
      { id: 'a', label: 'Investir do próprio bolso na coleção premium', riskTag: 'Empreendedor', rewardHint: '-Saldo agora, ++Fama e Fãs', effects: { balance: -120, stats: { fama: 9, fas: 25000 }, unlockTrait: 'Piloto de Ouro' }, outcomeText: 'As arquibancadas ficam tomadas pela sua cor!' },
      { id: 'b', label: 'Licenciar com baixo risco via equipe', riskTag: 'Seguro', rewardHint: '+Dinheiro pequeno, +Fãs', effects: { balance: 75, stats: { fas: 8000 } }, outcomeText: 'Lucro garantido sem esforço logístico.' },
    ],
  },
  {
    id: 'ev_sp_5',
    category: 'Patrocinadores e Dinheiro',
    title: 'Evento Corporativo em Dia de Folga',
    description: 'Um patrocinador principal exige sua presença em um jantar corporativo na véspera dos treinos.',
    options: [
      { id: 'a', label: 'Comparecer e encantar os executivos', riskTag: 'Cansaço', rewardHint: '+Dinheiro, +Relação, -Forma', effects: { balance: 130, stats: { relacaoEquipe: 6, formaFisica: -5, foco: -2 } }, outcomeText: 'O patrocinador renova o apoio financeiro com entusiasmo.' },
      { id: 'b', label: 'Mandar vídeo gravado e ficar descansando', riskTag: 'Foco', rewardHint: '+Forma Física, -Relação', effects: { stats: { formaFisica: 4, foco: 4, relacaoEquipe: -4 } }, outcomeText: 'Você dorme cedo e chega inteiro para o TL1.' },
    ],
  },
  {
    id: 'ev_sp_6',
    category: 'Patrocinadores e Dinheiro',
    title: 'Bônus de Desempenho da Equipe',
    description: 'Você superou a meta do trimestre e pode escolher como aplicar o bônus contratual.',
    options: [
      { id: 'a', label: 'Dividir metade do bônus com seus mecânicos', riskTag: 'Líder', rewardHint: '++Relação Equipe, +Moral', effects: { balance: 80, stats: { relacaoEquipe: 12, confiancaEngenheiro: 7, moral: 6 } }, outcomeText: 'A garagem inteira trabalha com um sorriso no rosto.' },
      { id: 'b', label: 'Guardar 100% e investir em preparação física privada', riskTag: 'Pessoal', rewardHint: '+Dinheiro, +Forma Física', effects: { balance: 180, stats: { formaFisica: 8 }, xp: 40 }, outcomeText: 'Você contrata um fisioterapeuta exclusivo.' },
    ],
  },
  {
    id: 'ev_sp_7',
    category: 'Patrocinadores e Dinheiro',
    title: 'Comercial de TV Global',
    description: 'Uma montadora mundial quer gravar um comercial com você pilotando um supercarro.',
    options: [
      { id: 'a', label: 'Gravar o comercial nas férias de meio de ano', riskTag: 'Fama', rewardHint: '++Dinheiro, ++Fama', effects: { balance: 320, stats: { fama: 10, fas: 18000, formaFisica: -3 } }, outcomeText: 'O anúncio passa no intervalo das corridas no mundo todo.' },
      { id: 'b', label: 'Negociar participação rápida sem pilotagem arriscada', riskTag: 'Seguro', rewardHint: '+Dinheiro, +Fama', effects: { balance: 140, stats: { fama: 5, fas: 7000 } }, outcomeText: 'Gravação rápida em estúdio em apenas uma manhã.' },
    ],
  },
  {
    id: 'ev_sp_8',
    category: 'Patrocinadores e Dinheiro',
    title: 'Proposta de Empresário Novo',
    description: 'Um superagente famoso oferece representar sua carreira cobrando comissão maior, mas prometendo vagas de topo.',
    options: [
      { id: 'a', label: 'Contratar o superagente', riskTag: 'Ambição', rewardHint: '+Reputação, -Saldo', effects: { balance: -150, stats: { reputacao: 9, fama: 5 }, setFlag: 'super_agent' }, outcomeText: 'Ele já começa a marcar reuniões nos bastidores da F1.' },
      { id: 'b', label: 'Permanecer com seu empresário de confiança', riskTag: 'Leal', rewardHint: '+Moral, +Foco', effects: { stats: { moral: 6, foco: 4 } }, outcomeText: 'Você valoriza quem esteve com você desde o kart.' },
    ],
  },
  {
    id: 'ev_sp_9',
    category: 'Patrocinadores e Dinheiro',
    title: 'Leilão Beneficente do Paddock',
    description: 'Um evento de caridade leiloa macacões usados pelos pilotos da temporada.',
    options: [
      { id: 'a', label: 'Doar seu macacão da melhor corrida do ano', riskTag: 'Nobre', rewardHint: '+Fãs, +Reputação', effects: { stats: { fas: 15000, reputacao: 6, moral: 5 } }, outcomeText: 'O item atinge um valor recorde e ganha elogios gerais.' },
      { id: 'b', label: 'Doar réplica autografada e fazer doação discreta', riskTag: 'Discreto', rewardHint: '+Reputação, -Saldo', effects: { balance: -40, stats: { reputacao: 4, fas: 6000 } }, outcomeText: 'Gesto simples e respeitado nos bastidores.' },
    ],
  },
  {
    id: 'ev_sp_10',
    category: 'Patrocinadores e Dinheiro',
    title: 'Investimento em Academia de Kart',
    description: 'Surgiu a oportunidade de comprar parte de uma equipe de base para revelar novos talentos.',
    options: [
      { id: 'a', label: 'Investir no projeto de formação', riskTag: 'Legado', rewardHint: '-Saldo, ++Reputação, +Fãs', effects: { balance: -200, stats: { reputacao: 10, fas: 18000, moral: 7 }, setFlag: 'kart_academy_investor' }, outcomeText: 'Seu nome agora ajuda jovens pilotos a dar as primeiras voltas.' },
      { id: 'b', label: 'Focar apenas na sua própria carreira por enquanto', riskTag: 'Prático', rewardHint: '+Foco', effects: { stats: { foco: 5 } }, outcomeText: 'Você guarda recursos para o futuro.' },
    ],
  },

  // ==================== 5. VIDA PESSOAL (10) ====================
  {
    id: 'ev_life_1',
    category: 'Vida Pessoal',
    title: 'Sinais de Esgotamento (Burnout)',
    description: 'Viagens seguidas e fusos horários estão cobrando o preço. Você sente cansaço mental acumulado.',
    options: [
      { id: 'a', label: 'Tirar 4 dias offline na natureza com a família', riskTag: 'Recuperação', rewardHint: '++Moral, ++Forma, ++Foco', effects: { stats: { moral: 12, formaFisica: 10, foco: 8, fama: -2 } }, outcomeText: 'Você volta ao paddock renovado e com a mente leve.' },
      { id: 'b', label: 'Ignorar e dobrar horas no simulador', riskTag: 'Perigoso', rewardHint: '+XP, --Forma Física, -Moral', effects: { xp: 90, stats: { formaFisica: -12, moral: -8, foco: -5 } }, outcomeText: 'Você ganha ritmo técnico, mas seu corpo acende alerta amarelo.' },
    ],
  },
  {
    id: 'ev_life_2',
    category: 'Vida Pessoal',
    title: 'Torneio Beneficente de Sim-Racing',
    description: 'Pilotos reais e streamers convidam você para uma corrida virtual transmitida ao vivo.',
    options: [
      { id: 'a', label: 'Participar e levar a sério pela vitória', riskTag: 'Diversão', rewardHint: '+XP, +Fãs, +Moral', effects: { xp: 60, stats: { fas: 14000, moral: 6, fama: 4 } }, outcomeText: 'Você dá show no simulador e conquista o público jovem.' },
      { id: 'b', label: 'Descansar e assistir apenas como convidado', riskTag: 'Calmo', rewardHint: '+Forma Física', effects: { stats: { formaFisica: 5, fas: 4000 } }, outcomeText: 'Interação leve sem desgaste de reflexos.' },
    ],
  },
  {
    id: 'ev_life_3',
    category: 'Vida Pessoal',
    title: 'Lesão Leve no Treino de Ciclismo',
    description: 'Durante um treino de resistência na estrada, você caiu de bicicleta e sentiu o ombro esquerdo.',
    options: [
      { id: 'a', label: 'Fazer tratamento intensivo e fisioterapia', riskTag: 'Cuidado', rewardHint: '-Saldo, Recupera Forma', effects: { balance: -60, stats: { formaFisica: 6, foco: 3 } }, outcomeText: 'A equipe médica libera você 100% apto para o cockpit.' },
      { id: 'b', label: 'Esconder a dor e correr no sacrifício', riskTag: 'Risco', rewardHint: '+Reputação, --Forma Física', effects: { stats: { formaFisica: -10, reputacao: 4, moral: -3 } }, outcomeText: 'Você suporta a dor nas curvas de alta, mas perde resistência no fim.' },
    ],
  },
  {
    id: 'ev_life_4',
    category: 'Vida Pessoal',
    title: 'Visita Especial da Família aos Boxes',
    description: 'Seus pais e amigos de infância viajaram de surpresa para acompanhar este Grande Prêmio.',
    options: [
      { id: 'a', label: 'Passar a sexta-feira à noite celebrando com eles', riskTag: 'Coração', rewardHint: '++Moral, +Foco', effects: { stats: { moral: 14, foco: 4 } }, outcomeText: 'O abraço antes de colocar o capacete vale segundos na pista.' },
      { id: 'b', label: 'Combinar encontro só após a bandeirada de domingo', riskTag: 'Disciplina', rewardHint: '+Foco, +Confiança Eng.', effects: { stats: { foco: 8, confiancaEngenheiro: 4 } }, outcomeText: 'Concentração blindada durante todo o fim de semana.' },
    ],
  },
  {
    id: 'ev_life_5',
    category: 'Vida Pessoal',
    title: 'Treino Extremo no Calor',
    description: 'Seu preparador físico sugere uma semana em câmara térmica para enfrentar etapas tropicais.',
    options: [
      { id: 'a', label: 'Completar o protocolo extremo de sauna e cardio', riskTag: 'Duro', rewardHint: '++Forma Física, +XP', effects: { stats: { formaFisica: 12, moral: 3 }, xp: 55 }, outcomeText: 'Você sai pronto para suportar 55°C dentro do cockpit.' },
      { id: 'b', label: 'Fazer treino moderado padrão', riskTag: 'Leve', rewardHint: '+Forma Física', effects: { stats: { formaFisica: 5, foco: 3 } }, outcomeText: 'Manutenção física segura sem estresse.' },
    ],
  },
  {
    id: 'ev_life_6',
    category: 'Vida Pessoal',
    title: 'Convite para Evento de Gala',
    description: 'Celebridades e astros de outros esportes convidam você para uma festa de luxo na cidade do GP.',
    options: [
      { id: 'a', label: 'Ir por 1 hora, fazer contatos e sair cedo', riskTag: 'Equilibrado', rewardHint: '+Fama, +Fãs', effects: { stats: { fama: 6, fas: 9000, formaFisica: -2 } }, outcomeText: 'Fotos elegantes nos jornais sem comprometer o sono.' },
      { id: 'b', label: 'Ficar até tarde aproveitando a vida de astro', riskTag: 'Risco Alto', rewardHint: '++Fama, -Foco, -Forma', effects: { stats: { fama: 11, fas: 16000, foco: -9, formaFisica: -8, confiancaEngenheiro: -5 } }, outcomeText: 'Você vira manchete social, mas chega lento na sexta.' },
      { id: 'c', label: 'Ficar no hotel lendo anotações da pista', riskTag: 'Monge', rewardHint: '+Foco, +Confiança Eng.', effects: { stats: { foco: 8, confiancaEngenheiro: 4 } }, outcomeText: 'Totalmente imerso nos pontos de freada.' },
    ],
  },
  {
    id: 'ev_life_7',
    category: 'Vida Pessoal',
    title: 'Meditação e Treino Cognitivo',
    description: 'Um psicólogo esportivo oferece sessões de reflexo visual e controle de respiração.',
    options: [
      { id: 'a', label: 'Adotar o treinamento mental na rotina', riskTag: 'Evolução', rewardHint: '++Foco, +XP', effects: { stats: { foco: 10, moral: 5 }, xp: 70 }, outcomeText: 'Seu tempo de reação nas luzes vermelhas melhora visivelmente.' },
      { id: 'b', label: 'Agradecer, mas manter seus rituais próprios', riskTag: 'Clássico', rewardHint: '+Moral', effects: { stats: { moral: 4 } }, outcomeText: 'Você confia na sua rotina de sempre.' },
    ],
  },
  {
    id: 'ev_life_8',
    category: 'Vida Pessoal',
    title: 'Mudança de Base na Europa',
    description: 'Mudar-se para mais perto da fábrica reduziria viagens e aumentaria dias no simulador.',
    options: [
      { id: 'a', label: 'Mudar-se para perto da sede da equipe', riskTag: 'Dedicação', rewardHint: '-Saldo, +Relação, +Confiança', effects: { balance: -90, stats: { relacaoEquipe: 9, confiancaEngenheiro: 8, formaFisica: 4 } }, outcomeText: 'Você passa a frequentar a fábrica toda semana.' },
      { id: 'b', label: 'Manter residência em Mônaco/casa com privacidade', riskTag: 'Conforto', rewardHint: '+Moral, +Fama', effects: { stats: { moral: 7, fama: 3 } }, outcomeText: 'Sua paz pessoal continua intacta.' },
    ],
  },
  {
    id: 'ev_life_9',
    category: 'Vida Pessoal',
    title: 'Apoio de um Ídolo Nacional',
    description: 'Um grande piloto histórico do seu país manda mensagem privada dando dicas de carreira.',
    options: [
      { id: 'a', label: 'Marcar conversa longa para absorver tudo', riskTag: 'Sabedoria', rewardHint: '+XP, +Reputação, +Moral', effects: { xp: 85, stats: { reputacao: 6, moral: 8 } }, outcomeText: 'Conselhos valiosos que mudam sua leitura de campeonato.' },
      { id: 'b', label: 'Agradecer com carinho e seguir seu ritmo', riskTag: 'Rápido', rewardHint: '+Moral', effects: { stats: { moral: 5, foco: 3 } }, outcomeText: 'Incentivo extra para o próximo fim de semana.' },
    ],
  },
  {
    id: 'ev_life_10',
    category: 'Vida Pessoal',
    title: 'Pressão da Torcida Local',
    description: 'A expectativa sobre seus ombros atingiu um novo patamar após uma sequência forte.',
    options: [
      { id: 'a', label: 'Usar a energia da torcida como combustível', riskTag: 'Inspirado', rewardHint: '+Moral, +Fãs', effects: { stats: { moral: 8, fas: 12000 } }, outcomeText: 'Você sente o apoio em cada curva.' },
      { id: 'b', label: 'Desligar notificações do celular durante o GP', riskTag: 'Blindado', rewardHint: '++Foco', effects: { stats: { foco: 9 } }, outcomeText: 'Silêncio absoluto entre você, o engenheiro e o volante.' },
    ],
  },

  // ==================== 6. DILEMAS DE CORRIDA (11) ====================
  {
    id: 'ev_race_1',
    category: 'Dilemas de Corrida',
    title: 'Acerto na Área Cinzenta do Regulamento',
    description: 'Seu engenheiro descobriu uma flexibilidade de asa que dá 0.20s, mas está no limite da inspeção da FIA.',
    minTier: 'F2',
    minAge: 17,
    options: [
      { id: 'a', label: 'Usar a peça arriscada buscando o máximo desempenho', riskTag: 'Alto Risco', rewardHint: '++Ritmo, Risco Político', effects: { nextRaceBonus: 0.22, stats: { reputacao: -4, confiancaEngenheiro: 6 }, setFlag: 'gray_area_wing' }, outcomeText: 'O carro voa nas retas enquanto adversários protestam nos boxes.' },
      { id: 'b', label: 'Recusar e correr 100% dentro da margem segura', riskTag: 'Limpo', rewardHint: '+Reputação, +Segurança', effects: { stats: { reputacao: 6, foco: 4 } }, outcomeText: 'Você dorme tranquilo sem medo de desclassificação técnica.' },
    ],
  },
  {
    id: 'ev_race_2',
    category: 'Dilemas de Corrida',
    title: 'Protesto Pós-Corrida',
    description: 'Um rival ganhou vantagem cortando a chicane na volta final. A equipe pergunta se deve protocolar protesto oficial.',
    options: [
      { id: 'a', label: 'Protocolar o protesto junto aos comissários', riskTag: 'Rígido', rewardHint: '+Pontos/Rivalidade, -Fama', effects: { rivalDelta: 15, stats: { reputacao: 2, fama: -3, relacaoEquipe: 4 } }, outcomeText: 'Os comissários analisam as câmeras e o clima esquenta no paddock.' },
      { id: 'b', label: 'Aceitar o resultado da pista sem tribunais', riskTag: 'Esportivo', rewardHint: '+Fama, +Fãs, +Reputação', effects: { stats: { fama: 5, fas: 9000, reputacao: 6 }, rivalDelta: -5 }, outcomeText: 'Sua postura esportiva ganha aplausos até do rival.' },
    ],
  },
  {
    id: 'ev_race_3',
    category: 'Dilemas de Corrida',
    title: 'Devolver a Posição na Pista?',
    description: 'Em simulação de duelo roda a roda, os comissários investigam uma manobra sua por fora da pista.',
    options: [
      { id: 'a', label: 'Devolver a posição imediatamente e atacar depois', riskTag: 'Seguro', rewardHint: 'Evita Punição, +Reputação', effects: { stats: { reputacao: 5, foco: 4 } }, outcomeText: 'Direção de prova elogia e encerra a investigação sem punir.' },
      { id: 'b', label: 'Manter o pé embaixo e tentar abrir 5 segundos', riskTag: 'Ousado', rewardHint: '+Ritmo, +Rivalidade', effects: { nextRaceBonus: 0.1, rivalDelta: 14, stats: { fama: 4 } }, outcomeText: 'Você mostra agressividade pura para todo o grid.' },
    ],
  },
  {
    id: 'ev_race_4',
    category: 'Dilemas de Corrida',
    title: 'Aposta em Chuva no Setup',
    description: 'A previsão aponta 50% de chance de tempestade no domingo. Você trava o acerto agora (Parc Fermé).',
    options: [
      { id: 'a', label: 'Configurar suspensão macia e mais asa para chuva', riskTag: 'Aposta', rewardHint: '+Chuva, -Velocidade no Seco', effects: { xp: 45, stats: { confiancaEngenheiro: 4 }, setFlag: 'wet_setup_gamble' }, outcomeText: 'Se chover, você terá o melhor carro da pista.' },
      { id: 'b', label: 'Manter acerto equilibrado padrão', riskTag: 'Seguro', rewardHint: 'Equilíbrio total', effects: { stats: { foco: 4, moral: 3 } }, outcomeText: 'Carro previsível em qualquer condição.' },
    ],
  },
  {
    id: 'ev_race_5',
    category: 'Dilemas de Corrida',
    title: 'Motor no Limite de Quilometragem',
    description: 'Sua unidade de potência já tem alto desgaste. Trocar agora gera punição no grid; segurar arrisca quebra.',
    options: [
      { id: 'a', label: 'Segurar o motor velho e gerenciar rotações', riskTag: 'Alto Risco', rewardHint: 'Sem punição, Risco DNF', effects: { stats: { confiancaEngenheiro: 3, foco: 4 } }, outcomeText: 'Os engenheiros monitoram cada grau de temperatura.' },
      { id: 'b', label: 'Instalar motor novo e cumprir penalidade estratégica', riskTag: 'Estratégico', rewardHint: '+Ritmo próxima prova, +XP', effects: { nextRaceBonus: 0.16, xp: 40, stats: { relacaoEquipe: 4 } }, outcomeText: 'Motor zero quilômetro pronto para render potência máxima.' },
    ],
  },
  {
    id: 'ev_race_6',
    category: 'Dilemas de Corrida',
    title: 'Atualização Experimental na Sexta',
    description: 'Um novo assoalho chegou de madrugada, sem testes prévios em túnel de vento.',
    options: [
      { id: 'a', label: 'Instalar no carro e testar diretamente no TL1', riskTag: 'Ousado', rewardHint: '+Pontos P&D, Risco Acerto', effects: { resourcePoints: 190, stats: { confiancaEngenheiro: 5 } }, outcomeText: 'Seus feedbacks detalhados rendem ouro para a engenharia.' },
      { id: 'b', label: 'Deixar para os testes privados e manter pacote estável', riskTag: 'Seguro', rewardHint: '+Foco, +Moral', effects: { stats: { foco: 5, moral: 4 } }, outcomeText: 'Carro na mão desde a primeira volta.' },
    ],
  },
  {
    id: 'ev_race_7',
    category: 'Dilemas de Corrida',
    title: 'Debate sobre Limites de Pista',
    description: 'Na reunião dos pilotos com a FIA, vários competidores reclamam das linhas brancas rígidas.',
    options: [
      { id: 'a', label: 'Defender regras claras e brita nas saídas', riskTag: 'Raiz', rewardHint: '+Reputação, +Fãs', effects: { stats: { reputacao: 6, fas: 8000 } }, outcomeText: 'Pilotos clássicos e fãs apoiam sua posição.' },
      { id: 'b', label: 'Pedir mais tolerância em disputas lado a lado', riskTag: 'Show', rewardHint: '+Fama, +Moral', effects: { stats: { fama: 5, moral: 4 } }, outcomeText: 'Você quer liberdade para duelos épicos.' },
    ],
  },
  {
    id: 'ev_race_8',
    category: 'Dilemas de Corrida',
    title: 'Treino Extra de Largada',
    description: 'Após os treinos livres, você tem tempo para mais simulações de embreagem ou ajustar o diferencial.',
    options: [
      { id: 'a', label: 'Praticar 10 largadas seguidas no fim da reta', riskTag: 'Reflexo', rewardHint: '+XP Largada', effects: { xp: 65, unlockTrait: 'Especialista em Largadas' }, outcomeText: 'O ponto de mordida da embreagem fica gravado na memória.' },
      { id: 'b', label: 'Ajustar mapeamento de freio-motor com engenheiro', riskTag: 'Técnico', rewardHint: '+Confiança Eng., +XP', effects: { stats: { confiancaEngenheiro: 7 }, xp: 50 }, outcomeText: 'Entrada de curva muito mais estável.' },
    ],
  },
  {
    id: 'ev_race_9',
    category: 'Dilemas de Corrida',
    title: 'Pressão do Rival na Curva 1',
    description: 'Seu rival deu declarações dizendo que não vai tirar o pé se você tentar passar por fora.',
    options: [
      { id: 'a', label: 'Responder que espaço na pista se conquista com respeito', riskTag: 'Firme', rewardHint: '+Reputação, +Moral', effects: { stats: { reputacao: 5, moral: 5 } }, outcomeText: 'Você não recua um milímetro psicologicamente.' },
      { id: 'b', label: 'Prometer que vai frear ainda mais tarde que ele', riskTag: 'Agressivo', rewardHint: '+Fama, ++Rivalidade', effects: { stats: { fama: 6 }, rivalDelta: 15 }, outcomeText: 'O clima de decisão paira sobre o grid.' },
    ],
  },
  {
    id: 'ev_race_10',
    category: 'Dilemas de Corrida',
    title: 'Análise de Pneus Pós-Treino',
    description: 'A Pirelli alerta para bolhas no pneu dianteiro esquerdo caso o carro ataque demais as zebras.',
    options: [
      { id: 'a', label: 'Adaptar sua linha para poupar a borracha', riskTag: 'Estratégico', rewardHint: '+Gestão Pneus, +XP', effects: { xp: 60, nextRaceBonus: 0.06, stats: { confiancaEngenheiro: 5 } }, outcomeText: 'Você estende a janela de pit stop em várias voltas.' },
      { id: 'b', label: 'Manter linha agressiva e apostar em duas paradas', riskTag: 'Ataque', rewardHint: '+Moral, +Foco', effects: { stats: { moral: 5, foco: 3 } }, outcomeText: 'Ritmo máximo de classificação durante toda a prova.' },
    ],
  },
  {
    id: 'ev_race_11',
    category: 'Dilemas de Corrida',
    title: 'Bandeira Vermelha nos Treinos',
    description: 'Um acidente interrompeu o treino decisivo. Restam apenas 4 minutos para fechar volta rápida.',
    options: [
      { id: 'a', label: 'Sair na fila imediatamente para pegar pista livre', riskTag: 'Decisivo', rewardHint: '+Quali bônus', effects: { nextRaceBonus: 0.1, stats: { foco: 5 } }, outcomeText: 'Estratégia cirúrgica no relógio do pit lane.' },
      { id: 'b', label: 'Esperar 40 segundos para pegar vácuo e pista emborrachada', riskTag: 'Risco Tráfego', rewardHint: '+XP, +Moral', effects: { xp: 50, stats: { moral: 4 } }, outcomeText: 'Você crava os setores com confiança.' },
    ],
  },
  {
    id: 'ev_pop_sponsor_gala',
    category: 'Patrocinadores e Dinheiro',
    title: 'Convite VIP: Gala Mundial de Marcas',
    description: 'Sua popularidade em alta abriu portas para uma noite exclusiva com diretores globais de grandes patrocinadores.',
    minPopularity: 70,
    options: [
      { id: 'a', label: 'Fazer discurso carismático e estreitar laços', riskTag: 'Mídia', rewardHint: '+Popularidade, +Dinheiro', effects: { stats: { popularidade: 6, fama: 5, fas: 20000 }, balance: 280 }, outcomeText: 'Seu nome vira o assunto principal entre executivos do paddock.' },
      { id: 'b', label: 'Apresentar proposta técnica e focar em credibilidade', riskTag: 'Seguro', rewardHint: '+Reputação, +Relação Equipe', effects: { stats: { reputacao: 6, relacaoEquipe: 4, popularidade: 2 }, balance: 180 }, outcomeText: 'As marcas elogiam sua postura profissional e fecham parcerias.' },
    ],
  },
  {
    id: 'ev_pop_global_campaign',
    category: 'Imprensa e Mídia',
    title: 'Campanha Global de TV',
    description: 'Uma emissora internacional quer fazer de você o rosto oficial da transmissão da próxima temporada.',
    minPopularity: 70,
    options: [
      { id: 'a', label: 'Gravar comercial completo durante a folga', riskTag: 'Médio Risco', rewardHint: '++Popularidade, ++Dinheiro, -Físico', effects: { stats: { popularidade: 8, fama: 7, fas: 30000, formaFisica: -4 }, balance: 350 }, outcomeText: 'O comercial passa em 40 países e multiplica sua torcida.' },
      { id: 'b', label: 'Negociar versão curta para não cansar antes do GP', riskTag: 'Equilibrado', rewardHint: '+Popularidade, +Foco', effects: { stats: { popularidade: 4, foco: 4, fas: 12000 }, balance: 150 }, outcomeText: 'Exposição certeira sem comprometer a preparação.' },
    ],
  },
  {
    id: 'ev_pop_charity_match',
    category: 'Imprensa e Mídia',
    title: 'Corrida Beneficente de Estrelas',
    description: 'Você foi escolhido capitão de uma prova beneficente exibida ao vivo para milhões de espectadores.',
    minPopularity: 70,
    options: [
      { id: 'a', label: 'Promover grande festa com fãs e ex-campeões', riskTag: 'Popular', rewardHint: '++Popularidade, +Moral', effects: { stats: { popularidade: 7, moral: 8, fas: 28000 } }, outcomeText: 'O evento bate recorde de audiência e arrecadação.' },
      { id: 'b', label: 'Chamar jovens do kart para dividir os holofotes', riskTag: 'Inspirador', rewardHint: '+Reputação, +Popularidade, +XP', effects: { stats: { reputacao: 6, popularidade: 5, moral: 5 }, xp: 50 }, outcomeText: 'Todo o paddock aplaude seu gesto com a nova geração.' },
    ],
  },
  {
    id: 'ev_pop_rival_special',
    category: 'Patrocinadores e Dinheiro',
    title: 'Oferta de Documentário sobre sua Rivalidade',
    description: 'Uma produtora quer gravar um episódio especial focado diretamente na sua disputa de bastidores no campeonato.',
    minPopularity: 70,
    options: [
      { id: 'a', label: 'Abrir o jogo e incendiar a audiência', riskTag: 'Alto Risco', rewardHint: '++Popularidade, +Rivalidade, +Dinheiro', effects: { stats: { popularidade: 9, fama: 6, relacaoEquipe: -3 }, rivalDelta: 15, balance: 240 }, outcomeText: 'O episódio viraliza no mundo inteiro e aquece a próxima curva 1.' },
      { id: 'b', label: 'Destacar respeito esportivo pela disputa', riskTag: 'Esportivo', rewardHint: '+Reputação, +Moral, -Rivalidade', effects: { stats: { reputacao: 7, moral: 5, popularidade: 3 }, rivalDelta: -10, balance: 140 }, outcomeText: 'A crítica elogia a maturidade e o público respeita ambos os lados.' },
    ],
  },
];

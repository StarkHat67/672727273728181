import { CareerState, PersonalSponsor, RegulationPreset, RivalArcChapter, Tier } from '../types/game';

export type RumorKind = 'ai_move' | 'player_interest' | 'veteran_retire';

export interface RumorTemplate {
  id: string;
  kind: RumorKind;
  headline: string;
  template: string;
}

// 30 modelos únicos de rumor de transferência (mínimo exigido: 25)
export const RUMOR_TEMPLATES: RumorTemplate[] = [
  // IA -> outra equipe (12)
  {
    id: 'rm_ai_1',
    kind: 'ai_move',
    headline: 'Bastidores quentes: {piloto} na mira da {destino}',
    template: 'Fontes do paddock apontam conversas avançadas entre {piloto} ({equipe}) e a {destino} para {ano}.',
  },
  {
    id: 'rm_ai_2',
    kind: 'ai_move',
    headline: '{destino} observa situação contratual de {piloto}',
    template: 'Com a {categoria} entrando na fase decisiva, a {destino} avalia tirar {piloto} da {equipe}.',
  },
  {
    id: 'rm_ai_3',
    kind: 'ai_move',
    headline: 'Reunião reservada entre {piloto} e cúpula da {destino}',
    template: 'O empresário de {piloto} teria sido visto nos boxes da {destino} após o último treino da {categoria}.',
  },
  {
    id: 'rm_ai_4',
    kind: 'ai_move',
    headline: 'Clima tenso pode levar {piloto} para a {destino}',
    template: 'Divergências estratégicas na {equipe} reacendem boatos de mudança de {piloto} rumo à {destino} em {ano}.',
  },
  {
    id: 'rm_ai_5',
    kind: 'ai_move',
    headline: 'Mercado agitado: {piloto} cotado para assumir carro da {destino}',
    template: 'Analistas europeus colocam {piloto} como favorito absoluto para uma vaga na {destino} na próxima temporada.',
  },
  {
    id: 'rm_ai_6',
    kind: 'ai_move',
    headline: 'Pacote financeiro atrai {piloto} para a {destino}',
    template: 'Patrocinadores da {destino} pressionam pela contratação de {piloto}, hoje em P{posicao} na {categoria}.',
  },
  {
    id: 'rm_ai_7',
    kind: 'ai_move',
    headline: 'Troca de cadeiras: {equipe} e {destino} negociam nos bastidores',
    template: 'Uma permuta direta envolvendo {piloto} pode sacudir o grid da {categoria} já em {ano}.',
  },
  {
    id: 'rm_ai_8',
    kind: 'ai_move',
    headline: 'Projeto de longo prazo seduz {piloto} na {destino}',
    template: 'A {destino} apresentou seu plano técnico de {ano} para convencer {piloto} a deixar a {equipe}.',
  },
  {
    id: 'rm_ai_9',
    kind: 'ai_move',
    headline: 'Imprensa crava pré-acordo de {piloto} com a {destino}',
    template: 'Apesar do silêncio oficial da {equipe}, jornalistas indicam que {piloto} negocia cláusula de saída para {destino}.',
  },
  {
    id: 'rm_ai_10',
    kind: 'ai_move',
    headline: '{piloto} evita negar interesse da {destino}',
    template: 'Em zona mista, {piloto} sorriu ao ouvir o nome da {destino} e disse que "todas as portas seguem abertas".',
  },
  {
    id: 'rm_ai_11',
    kind: 'ai_move',
    headline: 'Engenheiro-chefe da {destino} elogia ritmo de {piloto}',
    template: 'Os elogios públicos da {destino} reforçam a tese de que {piloto} deixará a {equipe} em {ano}.',
  },
  {
    id: 'rm_ai_12',
    kind: 'ai_move',
    headline: 'Valorização em alta coloca {piloto} na lista da {destino}',
    template: 'Ocupando P{posicao} na tabela da {categoria}, {piloto} virou prioridade de mercado da {destino}.',
  },

  // Equipe interessada no jogador (10)
  {
    id: 'rm_pl_1',
    kind: 'player_interest',
    headline: '{destino} abre sondagem por {jogador}',
    template: 'Impressionada com o desempenho em P{posicao}, a {destino} acompanha de perto o contrato de {jogador} na {equipe}.',
  },
  {
    id: 'rm_pl_2',
    kind: 'player_interest',
    headline: 'Mercado ferve: {jogador} no topo da lista da {destino}',
    template: 'Com o vínculo perto do fim, {jogador} virou alvo principal da {destino} para a temporada {ano}.',
  },
  {
    id: 'rm_pl_3',
    kind: 'player_interest',
    headline: 'Chefe da {destino} elogia {jogador} após últimas provas',
    template: 'Os números de telemetria de {jogador} chamaram a atenção da {destino}, que busca reforço de peso em {ano}.',
  },
  {
    id: 'rm_pl_4',
    kind: 'player_interest',
    headline: 'Leilão de bastidor por {jogador} na {categoria}',
    template: 'A {destino} teria preparado proposta robusta para tirar {jogador} da {equipe} na próxima janela.',
  },
  {
    id: 'rm_pl_5',
    kind: 'player_interest',
    headline: 'Rumor: {jogador} recebeu convite confidencial da {destino}',
    template: 'Fontes indicam que a {destino} quer acelerar o acordo com {jogador} antes do encerramento do campeonato.',
  },
  {
    id: 'rm_pl_6',
    kind: 'player_interest',
    headline: 'Vitórias recentes disparam cotação de {jogador}',
    template: 'O bom momento na {equipe} colocou {jogador} sob os holofotes da {destino} visando {ano}.',
  },
  {
    id: 'rm_pl_7',
    kind: 'player_interest',
    headline: 'Futuro em aberto: {destino} monitora renovação de {jogador}',
    template: 'Caso não renove cedo com a {equipe}, {jogador} é apontado como nome certo nos planos da {destino}.',
  },
  {
    id: 'rm_pl_8',
    kind: 'player_interest',
    headline: 'Patrocinadores pedem {jogador} no cockpit da {destino}',
    template: 'O apelo midiático e a fase em P{posicao} fizeram a {destino} consultar a disponibilidade de {jogador}.',
  },
  {
    id: 'rm_pl_9',
    kind: 'player_interest',
    headline: 'Especialistas apostam em salto de {jogador} para {destino}',
    template: 'Em mesa-redonda da {categoria}, comentaristas cravaram que {jogador} deixará a {equipe} rumo à {destino}.',
  },
  {
    id: 'rm_pl_10',
    kind: 'player_interest',
    headline: 'Estratégia de {ano}: {destino} busca o talento de {jogador}',
    template: 'A diretoria da {destino} quer um piloto jovem e competitivo e mantém {jogador} no radar oficial.',
  },

  // Veterano pensando em aposentar (8)
  {
    id: 'rm_vt_1',
    kind: 'veteran_retire',
    headline: '{piloto} avalia aposentadoria ao fim de {ano}',
    template: 'Aos {idade} anos, {piloto} ({equipe}) admite conversar com a família sobre encerrar o ciclo na {categoria}.',
  },
  {
    id: 'rm_vt_2',
    kind: 'veteran_retire',
    headline: 'Despedida à vista? {piloto} adia resposta sobre {ano}',
    template: 'O veterano {piloto}, de {idade} anos, evita garantir presença no grid da {equipe} na próxima temporada.',
  },
  {
    id: 'rm_vt_3',
    kind: 'veteran_retire',
    headline: 'Paddock especula última temporada de {piloto}',
    template: 'Com {idade} anos e grande bagagem na {categoria}, {piloto} pode abrir uma vaga cobiçada na {equipe}.',
  },
  {
    id: 'rm_vt_4',
    kind: 'veteran_retire',
    headline: 'Cansaço da agenda pesa para {piloto}',
    template: 'Pessoas próximas afirmam que {piloto} ({idade} anos) considera deixar os cockpits após defender a {equipe}.',
  },
  {
    id: 'rm_vt_5',
    kind: 'veteran_retire',
    headline: '{equipe} já estuda sucessor para {piloto}',
    template: 'Diante da dúvida sobre a aposentadoria de {piloto} ({idade} anos), a {equipe} mapeia nomes para {ano}.',
  },
  {
    id: 'rm_vt_6',
    kind: 'veteran_retire',
    headline: 'Legado completo: {piloto} fala em "hora de passar o bastão"',
    template: 'Aos {idade} anos, {piloto} deixou no ar que esta pode ser sua despedida definitiva da {categoria}.',
  },
  {
    id: 'rm_vt_7',
    kind: 'veteran_retire',
    headline: 'Fim de uma era? {piloto} pondera pendurar o capacete',
    template: 'Após anos na elite, {piloto} ({equipe}) analisa projetos fora das pistas a partir de {ano}.',
  },
  {
    id: 'rm_vt_8',
    kind: 'veteran_retire',
    headline: 'Vaga histórica pode abrir com saída de {piloto}',
    template: 'Se {piloto} confirmar aposentadoria aos {idade} anos, o efeito dominó no mercado da {categoria} será imediato.',
  },
];

// 3 Marcas fictícias de Patrocinador Pessoal (F3+ e Popularidade >= 50)
export const PERSONAL_SPONSORS: PersonalSponsor[] = [
  {
    id: 'sp_veloce_energy',
    name: 'Veloce Energy',
    tagline: 'Energia extrema no limite da frenagem',
    color: '#F59E0B',
    initials: 'VE',
    basePayK: 0, // computed dynamically by tier/popularity in helper
    goalType: 'podiums',
    goalValue: 3,
    goalLabel: 'Conquistar 3 pódios na temporada',
  },
  {
    id: 'sp_krono_watch',
    name: 'Krono Atelier',
    tagline: 'Precisão suíça em cada milésimo',
    color: '#38BDF8',
    initials: 'KA',
    basePayK: 0,
    goalType: 'top5',
    goalValue: 5,
    goalLabel: 'Terminar o campeonato no Top 5',
  },
  {
    id: 'sp_solaris_tech',
    name: 'Solaris Dynamics',
    tagline: 'Telemetria e inovação rumo à vitória',
    color: '#A855F7',
    initials: 'SD',
    basePayK: 0,
    goalType: 'wins',
    goalValue: 1,
    goalLabel: 'Vencer pelo menos 1 corrida na temporada',
  },
];

export function generateSponsorOffers(tier: Tier, popularity: number): PersonalSponsor[] {
  const tierMult = tier === 'F1' ? 1400 : tier === 'F2' ? 360 : 120;
  const popMult = 0.8 + Math.min(100, Math.max(50, popularity)) * 0.01;
  return PERSONAL_SPONSORS.map((sp, idx) => ({
    ...sp,
    basePayK: Math.round(tierMult * popMult * (idx === 2 ? 1.15 : idx === 1 ? 1.0 : 0.95)),
  }));
}

export function getPopularityTitle(pop: number): { title: string; color: string; nextAt: number | null } {
  if (pop >= 75) return { title: 'Ícone', color: '#FACC15', nextAt: null };
  if (pop >= 50) return { title: 'Estrela', color: '#A855F7', nextAt: 75 };
  if (pop >= 25) return { title: 'Promessa', color: '#38BDF8', nextAt: 50 };
  return { title: 'Desconhecido', color: '#94A3B8', nextAt: 25 };
}

export const RIVAL_ARC_META: Record<
  RivalArcChapter,
  { label: string; shortDesc: string; color: string }
> = {
  provocacao: {
    label: 'Cap. 1 · Provocação na Imprensa',
    shortDesc: 'Farpas públicas esquentam o clima antes do encontro na pista.',
    color: '#F59E0B',
  },
  duelo: {
    label: 'Cap. 2 · Duelo em Pista',
    shortDesc: 'A rivalidade se decide curva a curva no braço.',
    color: '#F97316',
  },
  coletiva: {
    label: 'Cap. 3 · Resposta na Coletiva',
    shortDesc: 'Microfones ligados: cada declaração inflama ou acalma a briga.',
    color: '#A855F7',
  },
  climax: {
    label: 'Cap. 4 · Clímax do Campeonato',
    shortDesc: 'Reta final decisiva: cada posição pode definir a história do ano.',
    color: '#E10600',
  },
  desfecho: {
    label: 'Cap. 5 · Desfecho',
    shortDesc: 'O veredito da rivalidade ecoa por todo o paddock.',
    color: '#10B981',
  },
};

export const REGULATION_PRESETS: RegulationPreset[] = [
  {
    id: 'reg_lightweight',
    kind: 'major',
    title: 'Carros Mais Leves e Ágeis',
    summary: 'Redução de 35 kg no peso mínimo e pneus mais macios priorizam freadas tardias e rigidez estrutural.',
    effectLine: 'Ritmo +0,2s/volta · Desgaste de pneus +10%',
    paceDeltaSec: -0.2,
    wearMult: 1.1,
    deptWeights: { chassi: 0.34, suspensao: 0.24, aero: 0.22, motor: 0.1, confiabilidade: 0.1 },
  },
  {
    id: 'reg_active_aero',
    kind: 'major',
    title: 'Aerodinâmica Ativa de Baixo Arrasto',
    summary: 'Asas móveis dianteiras e traseiras transformam retas longas em zonas de ultrapassagem e exigem correlação impecável.',
    effectLine: 'Ritmo +0,15s/volta · Desgaste de pneus +5%',
    paceDeltaSec: -0.15,
    wearMult: 1.05,
    deptWeights: { aero: 0.4, motor: 0.22, suspensao: 0.16, chassi: 0.12, confiabilidade: 0.1 },
  },
  {
    id: 'reg_eco_hybrid',
    kind: 'major',
    title: 'Nova Era Híbrida Sustentável',
    summary: 'Unidade de potência com 50% de energia elétrica exige gestão extrema de bateria, refrigeração e confiabilidade.',
    effectLine: 'Ritmo -0,1s/volta · Desgaste de pneus -8%',
    paceDeltaSec: 0.1,
    wearMult: 0.92,
    deptWeights: { motor: 0.42, confiabilidade: 0.22, aero: 0.16, chassi: 0.1, suspensao: 0.1 },
  },
  {
    id: 'reg_ground_effect_v2',
    kind: 'major',
    title: 'Assoalho de Nova Geração',
    summary: 'Revisão profunda do efeito solo reduz o ar sujo e embaralha completamente a hierarquia aerodinâmica e de suspensão.',
    effectLine: 'Ritmo +0,1s/volta · Desgaste de pneus +6%',
    paceDeltaSec: -0.1,
    wearMult: 1.06,
    deptWeights: { aero: 0.36, suspensao: 0.32, chassi: 0.16, motor: 0.08, confiabilidade: 0.08 },
  },
];

export const DIRECTIVE_PRESETS: RegulationPreset[] = [
  {
    id: 'dt_flexi_wings',
    kind: 'directive',
    title: 'Diretiva: Rigidez de Asas Flexíveis',
    summary: 'Novos testes estáticos mais severos limitam a flexão de asas dianteiras e traseiras em alta velocidade.',
    effectLine: 'Ritmo -0,05s/volta · Foco em Aerodinâmica',
    paceDeltaSec: 0.05,
    wearMult: 1.0,
    deptWeights: { aero: 0.55, chassi: 0.2, suspensao: 0.15, motor: 0.05, confiabilidade: 0.05 },
  },
  {
    id: 'dt_floor_edge',
    kind: 'directive',
    title: 'Diretiva: Altura Mínima de Assoalho',
    summary: 'Elevação de borda para conter quiques (porpoising) redefine a janela ideal de suspensão e efeito solo.',
    effectLine: 'Ritmo -0,08s/volta · Desgaste de pneus +2%',
    paceDeltaSec: 0.08,
    wearMult: 1.02,
    deptWeights: { suspensao: 0.45, aero: 0.35, chassi: 0.1, motor: 0.05, confiabilidade: 0.05 },
  },
  {
    id: 'dt_ers_thermal',
    kind: 'directive',
    title: 'Diretiva: Arrefecimento & Limite ERS',
    summary: 'Revisão térmica das baterias penaliza projetos agressivos de empacotamento e premia confiabilidade.',
    effectLine: 'Ritmo neutro · Exige eficiência de PU e refrigeração',
    paceDeltaSec: 0.0,
    wearMult: 0.99,
    deptWeights: { motor: 0.4, confiabilidade: 0.35, chassi: 0.15, aero: 0.05, suspensao: 0.05 },
  },
  {
    id: 'dt_brake_ducts',
    kind: 'directive',
    title: 'Diretiva: Dutos de Freio e Controle Térmico',
    summary: 'Restrição no uso de aberturas para aquecimento de pneus desafia o equilíbrio mecânico em stints longos.',
    effectLine: 'Desgaste de pneus +3% · Foco em Chassi e Suspensão',
    paceDeltaSec: 0.03,
    wearMult: 1.03,
    deptWeights: { chassi: 0.4, suspensao: 0.35, aero: 0.15, confiabilidade: 0.05, motor: 0.05 },
  },
];

export function fillRumorTemplate(text: string, vars: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));
}

export function getRivalArcSocialQuote(state: CareerState): string | null {
  if (!state.rival?.arcChapter) return null;
  const r = state.rival;
  const pName = state.player.surname;
  if (r.arcIsProtege) {
    if (r.arcResolution === 'respeito') return `Aprendi muito com você, ${pName}. Uma honra dividir a elite da F1.`;
    if (r.arcResolution === 'guerra') return `O aluno superou o mestre, ${pName}. Agora não tem mais conselho na pista!`;
    return `Estar na F1 ao lado do meu mentor ${pName} é um sonho — e quero bater seu tempo!`;
  }
  if (r.arcResolution === 'guerra') {
    return `Guerra declarada com ${pName}: sem trégua nos boxes nem nas freadas.`;
  }
  if (r.arcResolution === 'respeito') {
    return `Respeito máximo pelo trabalho de ${pName} nesta temporada. Grande rivalidade!`;
  }
  switch (r.arcChapter) {
    case 'provocacao':
      return `Quero ver se ${pName} sustenta o discurso quando as luzes se apagarem.`;
    case 'duelo':
      return `Nosso duelo roda a roda está longe de acabar, ${pName}!`;
    case 'coletiva':
      return `O que ${pName} falou na coletiva só me deu ainda mais combustível.`;
    case 'climax':
      return `Tudo em jogo na reta final contra ${pName}. Quem piscar primeiro perde.`;
    default:
      return null;
  }
}

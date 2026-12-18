import { DriverStats, Personality, SkillKey } from '../types/game';

export interface SkillDef {
  key: SkillKey;
  label: string;
  shortDesc: string;
  effectText: string;
  unlockTraitAt7: string;
}

export const SKILL_TREE: SkillDef[] = [
  {
    key: 'ritmo',
    label: 'Ritmo de Corrida',
    shortDesc: 'Velocidade pura volta após volta em ritmo de prova.',
    effectText: '-0.06s por nível no tempo base de volta.',
    unlockTraitAt7: 'Máquina de Ritmo',
  },
  {
    key: 'qualificacao',
    label: 'Qualificação',
    shortDesc: 'Extrai 101% do carro em volta única no Q1/Q2/Q3.',
    effectText: '-0.09s por nível nas sessões de classificação.',
    unlockTraitAt7: 'Senhor Sábado',
  },
  {
    key: 'racecraft',
    label: 'Racecraft',
    shortDesc: 'Leitura de tráfego, posicionamento e disputas roda a roda.',
    effectText: 'Reduz erros sob pressão e melhora duelos.',
    unlockTraitAt7: 'Cirúrgico no Tráfego',
  },
  {
    key: 'pneus',
    label: 'Gestão de Pneus',
    shortDesc: 'Preserva borracha em stints longos sem perder tempo.',
    effectText: '-5% de desgaste de pneus por nível.',
    unlockTraitAt7: 'Mestre dos Pneus',
  },
  {
    key: 'chuva',
    label: 'Pilotagem na Chuva',
    shortDesc: 'Aderência e sensibilidade no molhado e pista secando.',
    effectText: 'Vantagem massiva em garoa e chuva forte.',
    unlockTraitAt7: 'Rei da Chuva',
  },
  {
    key: 'largada',
    label: 'Largada & Reflexo',
    shortDesc: 'Reação às 5 luzes vermelhas e tração na curva 1.',
    effectText: 'Maior chance de ganhar posições na volta 1.',
    unlockTraitAt7: 'Especialista em Largadas',
  },
  {
    key: 'defesa',
    label: 'Defesa de Posição',
    shortDesc: 'Posicionamento defensivo limpo contra carros mais rápidos.',
    effectText: '+6% de sucesso em defesas sem punição.',
    unlockTraitAt7: 'Muro de Aço',
  },
  {
    key: 'ultrapassagem',
    label: 'Ultrapassagem',
    shortDesc: 'Frenagem tardia e leitura de vácuo / DRS.',
    effectText: '+6% de sucesso em manobras ofensivas.',
    unlockTraitAt7: 'Frenagem Tardia',
  },
  {
    key: 'resistencia',
    label: 'Resistência Física',
    shortDesc: 'Mantém foco no terço final da corrida e evita fadiga.',
    effectText: 'Evita perda de ritmo nas últimas voltas e lesões.',
    unlockTraitAt7: 'Atleta de Elite',
  },
];

export const PERSONALITIES: Record<
  Personality,
  {
    title: string;
    subtitle: string;
    bonusDesc: string;
    startingSkills: Partial<Record<SkillKey, number>>;
    startingStats: Partial<DriverStats>;
    startingTrait: string;
  }
> = {
  Agressivo: {
    title: 'Agressivo',
    subtitle: 'Freia por último, ataca todo espaço e intimida rivais no retrovisor.',
    bonusDesc: '+2 Ultrapassagem · +2 Largada · +1 Ritmo · Traço: "Piloto Sem Medo"',
    startingSkills: { ultrapassagem: 4, largada: 4, ritmo: 3 },
    startingStats: { fama: 24, reputacao: 18, relacaoEquipe: 55 },
    startingTrait: 'Piloto Sem Medo',
  },
  Equilibrado: {
    title: 'Equilibrado',
    subtitle: 'Consistência cirúrgica, baixa taxa de erros e ótima leitura técnica.',
    bonusDesc: '+2 Racecraft · +2 Gestão de Pneus · +1 Resistência · Traço: "Mente Fria"',
    startingSkills: { racecraft: 4, pneus: 4, resistencia: 3 },
    startingStats: { confiancaEngenheiro: 65, foco: 78, moral: 72 },
    startingTrait: 'Mente Fria',
  },
  Estrategico: {
    title: 'Estratégico',
    subtitle: 'Pensa três stints à frente e transforma telemetria em vitórias.',
    bonusDesc: '+2 Gestão de Pneus · +2 Qualificação · +1 Chuva · Traço: "Cérebro de Box"',
    startingSkills: { pneus: 4, qualificacao: 4, chuva: 3 },
    startingStats: { confiancaEngenheiro: 72, foco: 80, reputacao: 20 },
    startingTrait: 'Cérebro de Box',
  },
  Carismatico: {
    title: 'Carismático',
    subtitle: 'Querido pelo público, imã de patrocinadores e mestre nos microfones.',
    bonusDesc: '+2 Qualificação · +2 Defesa · +15 Fama · Traço: "Ídolo da Arquibancada"',
    startingSkills: { qualificacao: 4, defesa: 3, ultrapassagem: 3 },
    startingStats: { fama: 35, moral: 76, relacaoEquipe: 70, fas: 15000 },
    startingTrait: 'Ídolo da Arquibancada',
  },
};

export const STAT_TOOLTIPS: Record<keyof DriverStats, string> = {
  reputacao: 'Como chefes de equipe e o paddock avaliam seu valor esportivo. Abre portas em equipes de ponta.',
  fama: 'Visibilidade global na mídia. Aumenta valores de patrocínio e convites para eventos.',
  popularidade: 'Apoio direto do público e engajamento nas redes. Declarações polêmicas aumentam popularidade e futuras propostas de patrocínio.',
  moral: 'Seu estado mental atual. Moral alta protege contra erros sob pressão.',
  confiancaEngenheiro: 'Sintonia com seu engenheiro de corrida. Desbloqueia acertos mais agressivos e pit calls precisos.',
  relacaoEquipe: 'Apoio da garagem e da diretoria. Abaixo de 30 atrasa pit stops (+0,3s); acima de 80 acelera (-0,2s).',
  formaFisica: 'Condicionamento para suportar forças G elevadas e corridas longas no calor.',
  foco: 'Concentração fora das pistas. Foco baixo aumenta chance de erro na classificação e largada.',
  fas: 'Base de torcedores acompanhando sua trajetória pelo mundo.',
};

export const TRAIT_DESCRIPTIONS: Record<string, string> = {
  'Piloto Sem Medo': '+8% de êxito em ultrapassagens arriscadas, mas gera atrito mais fácil com rivais.',
  'Mente Fria': 'Reduz pela metade a penalidade de moral após abandonos ou erros.',
  'Cérebro de Box': 'Recebe previsão climática mais precisa e bônus de undercut nos pit stops.',
  'Ídolo da Arquibancada': '+25% de ganho de fãs e propostas de patrocínio mais valiosas.',
  'Rei da Chuva': 'Ganha +0.45s por volta de vantagem em condições de garoa ou chuva forte.',
  'Especialista em Largadas': 'Quase elimina largadas ruins e ganha em média +2 posições na volta 1.',
  'Mestre dos Pneus': 'Reduz em 15% a degradação térmica de compostos macios e médios.',
  'Piloto de Ouro': 'Aumenta em +20% todas as ofertas salariais na renovação de contratos.',
  'Máquina de Ritmo': 'Mantém voltas consistentes mesmo com combustível baixo ou tráfego.',
  'Senhor Sábado': 'Desbloqueia 0.20s extras na volta decisiva do Q3.',
  'Cirúrgico no Tráfego': 'Perde muito menos tempo ao passar retardatários ou sair dos boxes no pelotão.',
  'Muro de Aço': 'Rivais têm 20% menos chance de completar ultrapassagens contra você.',
  'Frenagem Tardia': 'Bônus decisivo nas curvas de alta freada e duelos de DRS.',
  'Atleta de Elite': 'Recupera forma física mais rápido entre etapas seguidas.',
  'Queridinho da Mídia': 'Declarações polêmicas viram elogios e atraem grandes marcas.',
  'Engenheiro Honorário': 'Desenvolvimento de peças de P&D custa 15% menos pontos de recurso.',
};

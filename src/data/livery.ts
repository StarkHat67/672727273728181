import { CarLivery, HelmetPattern, HelmetVisorStyle, LiveryFinish, LiveryPattern, PlayerProfile, TeamData } from '../types/game';

export const CURATED_LIVERY_COLORS: { hex: string; name: string }[] = [
  { hex: '#E10600', name: 'Vermelho Apex' },
  { hex: '#DC0000', name: 'Rosso Corsa' },
  { hex: '#991B1B', name: 'Borgonha' },
  { hex: '#FF8000', name: 'Papaya' },
  { hex: '#F97316', name: 'Laranja Solar' },
  { hex: '#FACC15', name: 'Amarelo Senna' },
  { hex: '#EAB308', name: 'Ouro Pódio' },
  { hex: '#84CC16', name: 'Lima Neon' },
  { hex: '#22C55E', name: 'Verde Corrida' },
  { hex: '#006F62', name: 'Verde Britânico' },
  { hex: '#14B8A6', name: 'Teal' },
  { hex: '#27F4D2', name: 'Ciano Petronas' },
  { hex: '#38BDF8', name: 'Azul Céu' },
  { hex: '#0090FF', name: 'Azul Alpine' },
  { hex: '#3671C6', name: 'Azul RBR' },
  { hex: '#1E3A8A', name: 'Azul Marinho' },
  { hex: '#6366F1', name: 'Índigo' },
  { hex: '#A855F7', name: 'Roxo Noturno' },
  { hex: '#EC4899', name: 'Rosa BWT' },
  { hex: '#FFFFFF', name: 'Branco Puro' },
  { hex: '#CBD5E1', name: 'Prata Flecha' },
  { hex: '#64748B', name: 'Titânio' },
  { hex: '#1F2937', name: 'Grafite' },
  { hex: '#0B0D12', name: 'Preto Carbono' },
];

export const LIVERY_PATTERNS: { id: LiveryPattern; label: string; isSpecial: boolean }[] = [
  { id: 'nenhuma', label: 'Sem faixa', isSpecial: false },
  { id: 'central', label: 'Central', isSpecial: false },
  { id: 'lateral', label: 'Lateral', isSpecial: false },
  { id: 'diagonal', label: 'Diagonal', isSpecial: false },
  { id: 'carbono', label: 'Carbono', isSpecial: true },
];

export const LIVERY_FINISHES: { id: LiveryFinish; label: string; isSpecial: boolean }[] = [
  { id: 'brilhante', label: 'Brilhante', isSpecial: false },
  { id: 'fosco', label: 'Fosco', isSpecial: false },
  { id: 'cromado', label: 'Cromado', isSpecial: true },
];

export const HELMET_PATTERNS: { id: HelmetPattern; label: string }[] = [
  { id: 'stripes', label: 'Listras' },
  { id: 'half', label: 'Metade' },
  { id: 'flame', label: 'Chama' },
  { id: 'geometric', label: 'Geométrico' },
];

export const HELMET_VISOR_STYLES: { id: HelmetVisorStyle; label: string }[] = [
  { id: 'transparente', label: 'Transparente' },
  { id: 'fume', label: 'Fumê' },
  { id: 'espelhada', label: 'Espelhada' },
];

/**
 * Special livery patterns/finishes (Carbono / Cromado) cost 1% of annual salary (in $k),
 * with a $5k minimum when salary is 0 (e.g., rookie Kart).
 */
export function getSpecialLiveryCostK(annualSalaryK: number): number {
  const safe = Number.isFinite(annualSalaryK) && annualSalaryK > 0 ? annualSalaryK : 0;
  return safe > 0 ? Math.max(1, Math.round(safe * 0.01)) : 5;
}

export function getDefaultTeamLivery(
  team: TeamData,
  driverNumber: number,
  driverSurname: string
): CarLivery {
  return {
    primaryColor: team.primaryColor,
    secondaryColor: team.secondaryColor,
    pattern: 'lateral',
    wheelColor: team.primaryColor,
    finish: 'brilhante',
    carNumber: driverNumber,
    driverSurname,
  };
}

export function resolvePlayerLivery(player: PlayerProfile, team: TeamData): CarLivery {
  const base = getDefaultTeamLivery(team, player.number, player.surname);
  if (!player.livery) return base;
  return {
    ...base,
    ...player.livery,
    carNumber:
      typeof player.livery.carNumber === 'number' && Number.isFinite(player.livery.carNumber)
        ? Math.max(1, Math.min(99, Math.round(player.livery.carNumber)))
        : player.number,
    driverSurname:
      typeof player.livery.driverSurname === 'string' && player.livery.driverSurname.trim()
        ? player.livery.driverSurname.trim()
        : player.surname,
  };
}

export function formatMoneyKShort(k: number): string {
  if (k >= 1000) return `US$ ${(k / 1000).toFixed(2).replace('.', ',')}M`;
  return `US$ ${k.toLocaleString('pt-BR')}k`;
}

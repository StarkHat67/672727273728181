import { formatDamageAreaLabel, getIdealTyreTempRange } from './racePhysics';
import type { RaceCarState } from './raceEngine';
import type { CircuitData, ErsMode, FlagState, PaceMode, TireCompound, WeatherCondition, WeatherForecast } from '../types/game';

export type RadioTopic =
  | 'tyre_wear'
  | 'tyre_temp'
  | 'weather_rain'
  | 'weather_drying'
  | 'damage'
  | 'mechanical'
  | 'fuel_low'
  | 'ers_low'
  | 'ers_full'
  | 'gap_attack'
  | 'gap_defend'
  | 'strategy_undercut'
  | 'strategy_overcut'
  | 'strategy_pit_now'
  | 'incident_flag'
  | 'rival_duel'
  | 'race_start'
  | 'final_lap'
  | 'win'
  | 'dnf';

export type RadioCommandId =
  | 'PUSH'
  | 'SAVE_TYRES'
  | 'SAVE_FUEL'
  | 'CYCLE_PLAN'
  | 'BOX_NOW'
  | 'ERS_SAVE'
  | 'ERS_ATTACK'
  | 'STATUS';

export type StrategyPlanCode = 'A' | 'B' | 'C';

export const STRATEGY_PLAN_META: Record<
  StrategyPlanCode,
  { label: string; shortLabel: string; description: string }
> = {
  A: {
    label: 'Plano A',
    shortLabel: 'Plano A · Base',
    description: 'Equilíbrio entre desgaste e posição de pista.',
  },
  B: {
    label: 'Plano B',
    shortLabel: 'Plano B · Undercut',
    description: 'Ritmo agressivo e janela de box antecipada.',
  },
  C: {
    label: 'Plano C',
    shortLabel: 'Plano C · Overcut',
    description: 'Estender o stint para ganhar posição com pista limpa.',
  },
};

export interface RadioMessageRecord {
  id: string;
  lap: number;
  speaker: 'PILOTO' | 'ENGENHEIRO';
  senderName: string;
  text: string;
  topic?: RadioTopic | 'command';
  urgency?: 'low' | 'medium' | 'high';
}

export interface RadioMemoryState {
  usedIds: Record<string, true>;
  lastLapByTopic: Partial<Record<RadioTopic, number>>;
  lastTopic?: RadioTopic;
  lastGlobalRadioLap: number;
}

export function createRadioMemory(): RadioMemoryState {
  return {
    usedIds: {},
    lastLapByTopic: {},
    lastGlobalRadioLap: -99,
  };
}

export interface EvaluateRadioContext {
  lap: number;
  totalLaps: number;
  playerCar: RaceCarState;
  cars: RaceCarState[];
  prevWeather: WeatherCondition;
  newWeather: WeatherCondition;
  prevFlag: FlagState;
  newFlag: FlagState;
  forecast?: WeatherForecast;
  circuit: CircuitData;
  engineerName: string;
  hasPitStop: boolean;
  hasErs: boolean;
  isKart: boolean;
  isSprint: boolean;
  fuelSave: boolean;
  paceMode: PaceMode;
  ersMode: ErsMode;
  strategyPlan: StrategyPlanCode;
  rivalId: string | null;
  stintAge: number;
  memory: RadioMemoryState;
  rng: () => number;
}

interface RadioCandidate {
  topic: RadioTopic;
  priority: number;
  cooldownLaps: number;
  urgency: 'low' | 'medium' | 'high';
  lines: { id: string; text: string }[];
}

function getCompLabel(cmp: TireCompound): string {
  if (cmp === 'MACIO') return 'macio';
  if (cmp === 'MEDIO') return 'médio';
  if (cmp === 'DURO') return 'duro';
  if (cmp === 'INTER') return 'intermediário';
  return 'chuva';
}

function pickUniqueLine(
  topic: RadioTopic,
  lines: { id: string; text: string }[],
  memory: RadioMemoryState,
  rng: () => number
): { id: string; text: string } {
  const unused = lines.filter((l) => !memory.usedIds[l.id]);
  const pool = unused.length > 0 ? unused : lines;
  // Reset used ids for this topic if pool recycled
  if (unused.length === 0) {
    for (const l of lines) {
      delete memory.usedIds[l.id];
    }
  }
  const idx = Math.floor(rng() * pool.length);
  return pool[Math.max(0, Math.min(pool.length - 1, idx))];
}

function computeFuelMarginLaps(car: RaceCarState, lap: number, totalLaps: number): number {
  const remaining = Math.max(0, totalLaps - lap);
  if (remaining === 0) return 0;
  const burnPerLap = 100 / Math.max(8, totalLaps + 1);
  const estLapsInTank = Math.max(0, (car.fuelKg - 2) / burnPerLap);
  return Number((estLapsInTank - remaining).toFixed(1));
}

function computeProjectedPitPos(playerCar: RaceCarState, cars: RaceCarState[], flag: FlagState): number {
  const estLoss = flag === 'SC' || flag === 'VSC' ? 11.0 : 21.0;
  return cars.filter((c) => !c.dnf && !c.isPlayer && c.totalTimeSec < playerCar.totalTimeSec + estLoss).length + 1;
}

/**
 * Evaluates all live telemetry signals and emits at most ONE high-value, non-repetitive
 * engineer radio message per lap (respecting per-topic cooldowns and unique line history).
 */
export function evaluateContextualEngineerRadio(
  ctx: EvaluateRadioContext
): { message: RadioMessageRecord; updatedMemory: RadioMemoryState } | null {
  const {
    lap,
    totalLaps,
    playerCar,
    cars,
    prevWeather,
    newWeather,
    prevFlag,
    newFlag,
    forecast,
    engineerName,
    hasPitStop,
    hasErs,
    isKart,
    isSprint,
    fuelSave,
    paceMode,
    ersMode,
    strategyPlan,
    rivalId,
    stintAge,
    memory,
    rng,
  } = ctx;

  const remaining = totalLaps - lap;
  const pIdx = cars.findIndex((c) => c.driverId === playerCar.driverId);
  const carAhead = pIdx > 0 ? cars[pIdx - 1] : undefined;
  const carBehind = pIdx >= 0 && pIdx < cars.length - 1 ? cars[pIdx + 1] : undefined;
  const gapAhead = carAhead && !carAhead.dnf ? Math.max(0, playerCar.totalTimeSec - carAhead.totalTimeSec) : 99;
  const gapBehind = carBehind && !carBehind.dnf ? Math.max(0, carBehind.totalTimeSec - playerCar.totalTimeSec) : 99;
  const fuelMargin = computeFuelMarginLaps(playerCar, lap, totalLaps);
  const projPos = computeProjectedPitPos(playerCar, cars, newFlag);
  const compLabel = getCompLabel(playerCar.compound);
  const tyrePct = Math.round(playerCar.tyreHealth);
  const tempRange = getIdealTyreTempRange(playerCar.compound, isKart);
  const tyreTemp = Math.round(playerCar.tyreTempC ?? tempRange.base);
  const isOnSlicks = playerCar.compound === 'MACIO' || playerCar.compound === 'MEDIO' || playerCar.compound === 'DURO';
  const isOnWets = !isOnSlicks;

  const candidates: RadioCandidate[] = [];

  // Critical DNF
  if (playerCar.dnf && playerCar.dnfLap === lap) {
    candidates.push({
      topic: 'dnf',
      priority: 100,
      cooldownLaps: 99,
      urgency: 'high',
      lines: [
        { id: 'dnf_1', text: `Desliga o carro, ${playerCar.surname}. ${playerCar.dnfReason ?? 'Problema grave'}. Você está bem?` },
        { id: 'dnf_2', text: `Fim de prova para nós: ${playerCar.dnfReason ?? 'abandono'}. Cabeça erguida, voltamos mais fortes.` },
        { id: 'dnf_3', text: `Infelizmente paramos por ${playerCar.dnfReason ?? 'falha mecânica'}. Saia do carro em segurança.` },
      ],
    });
  } else if (lap === 1) {
    const startDelta = playerCar.gridPos - playerCar.position;
    candidates.push({
      topic: 'race_start',
      priority: 95,
      cooldownLaps: 99,
      urgency: 'medium',
      lines:
        startDelta >= 2
          ? [
              { id: 'start_g1', text: `Largada espetacular! Subimos para P${playerCar.position}. Mantém foco e aquece os pneus ${compLabel}.` },
              { id: 'start_g2', text: `Ótima reação nas luzes, ganhamos ${startDelta} posições. Agora constrói ritmo no ${compLabel}.` },
            ]
          : startDelta <= -2
            ? [
                { id: 'start_l1', text: `Perdemos ${Math.abs(startDelta)} posições na largada, calma — corrida longa. Estabiliza o ritmo.` },
                { id: 'start_l2', text: `Respira, ${playerCar.surname}. Estamos em P${playerCar.position}, vamos recuperar uma a uma.` },
              ]
            : [
                { id: 'start_n1', text: `Boa saída, mantivemos P${playerCar.position}. Cuida das freadas nesse pelotão apertado.` },
                { id: 'start_n2', text: `Largada limpa em P${playerCar.position}. Seguimos no Plano ${strategyPlan}, mantém a cabeça fria.` },
              ],
    });
  } else if (lap === totalLaps && !playerCar.dnf && playerCar.position === 1) {
    candidates.push({
      topic: 'win',
      priority: 98,
      cooldownLaps: 99,
      urgency: 'high',
      lines: [
        { id: 'win_1', text: `Bandeira quadriculada! P1! Que corrida absurda, ${playerCar.surname}!` },
        { id: 'win_2', text: `VENCEMOS! Você guiou como campeão do início ao fim!` },
      ],
    });
  } else if (lap === totalLaps - 1 && !playerCar.dnf) {
    candidates.push({
      topic: 'final_lap',
      priority: 90,
      cooldownLaps: 99,
      urgency: 'high',
      lines: [
        { id: 'fin_1', text: `Última volta! P${playerCar.position}. Tudo ou nada até a bandeirada.` },
        { id: 'fin_2', text: `Penúltima passagem feita, agora é a volta final. Garante a saída das curvas!` },
        {
          id: 'fin_3',
          text:
            gapAhead < 1.5 && carAhead
              ? `Última volta e ${carAhead.surname} está a ${gapAhead.toFixed(1)}s! Ataca!`
              : `Última volta em P${playerCar.position}. Traz o carro inteiro para casa.`,
        },
      ],
    });
  }

  // Flag / SC / VSC / Red Flag
  if (!playerCar.dnf && newFlag !== prevFlag && (newFlag === 'SC' || newFlag === 'VSC' || newFlag === 'VERMELHA')) {
    if (newFlag === 'VERMELHA') {
      candidates.push({
        topic: 'incident_flag',
        priority: 92,
        cooldownLaps: 2,
        urgency: 'high',
        lines: [
          { id: 'rf_1', text: `Bandeira vermelha! Volta devagar aos boxes — troca de pneus grátis liberada.` },
          { id: 'rf_2', text: `Sessão paralisada! Reduz ritmo imediatamente e alinha no pit lane.` },
        ],
      });
    } else if (newFlag === 'SC') {
      candidates.push({
        topic: 'incident_flag',
        priority: 88,
        cooldownLaps: 3,
        urgency: 'high',
        lines: [
          {
            id: 'sc_1',
            text: hasPitStop
              ? `Safety Car na pista! Parada agora cai para P${projPos}. Quer entrar no box?`
              : `Safety Car na pista! Mantém temperatura nos pneus e se prepara para relargada.`,
          },
          {
            id: 'sc_2',
            text: hasPitStop
              ? `SC confirmado! Janela descontada aberta — pneus em ${tyrePct}%. Decida no rádio.`
              : `Safety Car! Aproveita para respirar e focar na relargada.`,
          },
        ],
      });
    } else {
      candidates.push({
        topic: 'incident_flag',
        priority: 84,
        cooldownLaps: 3,
        urgency: 'medium',
        lines: [
          {
            id: 'vsc_1',
            text: hasPitStop
              ? `Virtual Safety Car! Delta positivo, box descontado projeta P${projPos}.`
              : `Virtual Safety Car ativo. Respeita o delta e poupa equipamento.`,
          },
          {
            id: 'vsc_2',
            text: `VSC na tela! Mantém o ritmo seguro${hasErs ? ' e aproveita para carregar ERS' : ''}.`,
          },
        ],
      });
    }
  }

  // Weather transitions (rain arriving / track drying)
  if (!playerCar.dnf && newWeather !== prevWeather) {
    if ((newWeather === 'GAROA' || newWeather === 'CHUVA_FORTE') && isOnSlicks) {
      candidates.push({
        topic: 'weather_rain',
        priority: 89,
        cooldownLaps: 2,
        urgency: 'high',
        lines: [
          {
            id: 'wet_1',
            text:
              newWeather === 'CHUVA_FORTE'
                ? `Chuva apertou forte! Slicks não seguram — recomendo box para pneu de chuva agora!`
                : `Primeiras gotas em vários setores! Avalia entrar para intermediário se a pista escorregar.`,
          },
          {
            id: 'wet_2',
            text:
              newWeather === 'CHUVA_FORTE'
                ? `Muita água na pista! Pneu ${compLabel} sem aderência, chama o box!`
                : `Radar confirmou garoa! Fica atento à freada e me diz se quer INTER.`,
          },
        ],
      });
    } else if ((newWeather === 'SECANDO' || newWeather === 'SECO') && isOnWets) {
      candidates.push({
        topic: 'weather_drying',
        priority: 86,
        cooldownLaps: 3,
        urgency: 'medium',
        lines: [
          { id: 'dry_1', text: `Trilho começando a secar! Pneu de chuva vai superaquecer logo — pensa no crossover para slicks.` },
          { id: 'dry_2', text: `Pista evoluindo rápido para o seco. Se quiser arriscar ${hasPitStop ? 'macio ou médio' : 'ataque'}, agora é a hora.` },
        ],
      });
    }
  } else if (
    !playerCar.dnf &&
    !isSprint &&
    forecast?.willActuallyRain &&
    forecast.rainStartLapTrue !== null &&
    newWeather === 'SECO'
  ) {
    const lapsToRain = forecast.rainStartLapTrue - lap;
    if (lapsToRain >= 1 && lapsToRain <= 2 && isOnSlicks) {
      candidates.push({
        topic: 'weather_rain',
        priority: 80,
        cooldownLaps: 4,
        urgency: 'medium',
        lines: [
          { id: 'rain_adv_1', text: `Chuva chegando em ${lapsToRain} ${lapsToRain === 1 ? 'volta' : 'voltas'} no radar! Prepara o carro e pensa no box.` },
          { id: 'rain_adv_2', text: `Nuvens bem carregadas no setor 2 — chuva prevista em cerca de ${lapsToRain} ${lapsToRain === 1 ? 'volta' : 'voltas'}.` },
        ],
      });
    }
  }

  // Damage & mechanical issues
  if (!playerCar.dnf && (playerCar.carDamagePct ?? 0) >= 15) {
    const dmgArea = formatDamageAreaLabel(playerCar.damageArea);
    candidates.push({
      topic: 'damage',
      priority: 85,
      cooldownLaps: 5,
      urgency: (playerCar.carDamagePct ?? 0) >= 30 ? 'high' : 'medium',
      lines: [
        {
          id: 'dmg_1',
          text: `Atenção: dano de ${playerCar.carDamagePct}% em ${dmgArea}. ${
            playerCar.damageArea === 'ASA' && hasPitStop
              ? 'Podemos trocar o bico na próxima parada.'
              : 'Evita zebras altas e protege o equilíbrio.'
          }`,
        },
        {
          id: 'dmg_2',
          text: `Telemetria confirma perda em ${dmgArea} (${playerCar.carDamagePct}%). Ajusta os pontos de freada.`,
        },
      ],
    });
  }

  if (!playerCar.dnf && playerCar.mechanicalIssueLabel) {
    candidates.push({
      topic: 'mechanical',
      priority: 83,
      cooldownLaps: 6,
      urgency: 'high',
      lines: [
        { id: 'mech_1', text: `Alerta no carro: ${playerCar.mechanicalIssueLabel}. Reduz a exigência até a bandeirada!` },
        { id: 'mech_2', text: `Estamos vendo ${playerCar.mechanicalIssueLabel} nos sensores. Evita zebra e prioriza chegar ao fim.` },
      ],
    });
  }

  // Low fuel warning
  if (!playerCar.dnf && remaining >= 2 && fuelMargin < -0.2 && !fuelSave) {
    candidates.push({
      topic: 'fuel_low',
      priority: 81,
      cooldownLaps: 5,
      urgency: 'high',
      lines: [
        { id: 'fuel_1', text: `Combustível apertado! Déficit estimado de ${Math.abs(fuelMargin).toFixed(1)}v. Ativa Lift & Coast no rádio!` },
        { id: 'fuel_2', text: `Estamos no vermelho de combustível (${Math.round(playerCar.fuelKg)}% no tanque). Recomendo economizar já.` },
        { id: 'fuel_3', text: `Precisamos aliviar o pé no fim das retas — faltam ${Math.abs(fuelMargin).toFixed(1)}v de margem no tanque.` },
        { id: 'fuel_4', text: `Consumo acima da meta com ${remaining}v restantes. Aciona economia de combustível para não ficar sem!` },
      ],
    });
  }

  // Tyre wear & thermal warnings
  if (!playerCar.dnf && hasPitStop && tyrePct <= 34 && remaining >= 2) {
    candidates.push({
      topic: 'tyre_wear',
      priority: 76,
      cooldownLaps: 6,
      urgency: tyrePct <= 24 ? 'high' : 'medium',
      lines: [
        { id: 'wear_1', text: `Borracha no limite: ${compLabel} em ${tyrePct}% com ${stintAge}v. Recomendo entrar para trocar.` },
        { id: 'wear_2', text: `Degradação acentuada (${tyrePct}%). Se continuarmos, risco real de perder ritmo ou furar.` },
        { id: 'wear_3', text: `Pneu ${compLabel} está acabando (${tyrePct}%). Podemos parar e sair em P${projPos}.` },
        { id: 'wear_4', text: `Tração caindo bastante no ${compLabel} (${tyrePct}%). Box está pronto se você quiser antecipar.` },
        { id: 'wear_5', text: `Curva de desgaste entrou no cliff (${tyrePct}% após ${stintAge}v). Fala no rádio se quiser parar.` },
      ],
    });
  } else if (!playerCar.dnf && tyreTemp > tempRange.max + 2 && paceMode === 'ATACAR') {
    candidates.push({
      topic: 'tyre_temp',
      priority: 66,
      cooldownLaps: 6,
      urgency: 'medium',
      lines: [
        { id: 'temp_1', text: `Temperatura do ${compLabel} em ${tyreTemp}°C — superaquecendo. Alivia duas voltas ou segura o ritmo.` },
        { id: 'temp_2', text: `Pneus fritando (${tyreTemp}°C). Poupar pneus agora vai te dar vantagem no final do stint.` },
        { id: 'temp_3', text: `Traseira deslizando e ${tyreTemp}°C no composto ${compLabel}. Tira um pouco de pressão nas entradas.` },
      ],
    });
  }

  // ERS battery alerts (F1 only)
  if (!playerCar.dnf && hasErs) {
    if (playerCar.ersPercent <= 16 && ersMode === 'ATACAR') {
      candidates.push({
        topic: 'ers_low',
        priority: 64,
        cooldownLaps: 6,
        urgency: 'low',
        lines: [
          { id: 'ers_l1', text: `Bateria em ${Math.round(playerCar.ersPercent)}%. Sugiro colher energia por algumas voltas.` },
          { id: 'ers_l2', text: `ERS quase zerado (${Math.round(playerCar.ersPercent)}%). Salva para a próxima zona de DRS.` },
          { id: 'ers_l3', text: `Pouca carga elétrica (${Math.round(playerCar.ersPercent)}%). Passa o ERS para Colher nas frenagens.` },
          { id: 'ers_l4', text: `Estamos sem margem de bateria no momento. Vale recarregar antes do próximo ataque.` },
        ],
      });
    } else if (playerCar.ersPercent >= 95 && ersMode === 'COLHER' && gapAhead < 2.2 && carAhead) {
      candidates.push({
        topic: 'ers_full',
        priority: 58,
        cooldownLaps: 7,
        urgency: 'low',
        lines: [
          { id: 'ers_f1', text: `Bateria cheia (${Math.round(playerCar.ersPercent)}%)! Temos ${carAhead.surname} a ${gapAhead.toFixed(1)}s — pode liberar potência.` },
          { id: 'ers_f2', text: `ERS no topo! Boa janela para atacar ${carAhead.surname} na reta principal.` },
          { id: 'ers_f3', text: `Energia 100% pronta no volante. Se quiser engolir ${carAhead.surname}, libera o modo Atacar.` },
        ],
      });
    }
  }

  // Strategic undercut / overcut callouts tied to active strategy plan & real opponent state
  if (!playerCar.dnf && hasPitStop && newFlag === 'VERDE' && remaining >= 4 && lap >= 4 && playerCar.pitStops === 0) {
    if (strategyPlan === 'B' && carAhead && !carAhead.dnf && gapAhead < 2.4 && tyrePct < 68) {
      candidates.push({
        topic: 'strategy_undercut',
        priority: 70,
        cooldownLaps: 7,
        urgency: 'medium',
        lines: [
          { id: 'uc_1', text: `Plano B ativo: ${carAhead.surname} está a ${gapAhead.toFixed(1)}s. Undercut agora projeta P${projPos}!` },
          { id: 'uc_2', text: `Janela de undercut aberta sobre ${carAhead.surname}. Se entrarmos agora, temos ar limpo.` },
          { id: 'uc_3', text: `Parar antes de ${carAhead.surname} faz sentido com o ${compLabel} em ${tyrePct}%. Quer puxar o gatilho?` },
          { id: 'uc_4', text: `Se fizermos o undercut nesta volta, saímos livres para forçar no primeiro setor.` },
        ],
      });
    } else if (strategyPlan === 'C' && carAhead?.inPit) {
      candidates.push({
        topic: 'strategy_overcut',
        priority: 72,
        cooldownLaps: 7,
        urgency: 'medium',
        lines: [
          { id: 'oc_1', text: `${carAhead.surname} foi aos boxes! Plano C: aperta o ritmo agora para tentar o overcut!` },
          { id: 'oc_2', text: `Ar limpo à frente depois da parada de ${carAhead.surname}. Vamos estender e ganhar na pista.` },
          { id: 'oc_3', text: `Pista liberada! Duas voltas de classificação agora e cobrimos ${carAhead.surname} na saída.` },
          { id: 'oc_4', text: `Hora do Plano C: ${carAhead.surname} está preso no pit lane, acelera tudo no setor central.` },
        ],
      });
    }
  }

  // Rival / close battle / defense
  if (!playerCar.dnf && newFlag === 'VERDE' && lap >= 2 && remaining >= 2) {
    const isRivalAhead = Boolean(rivalId && carAhead?.driverId === rivalId);
    const isRivalBehind = Boolean(rivalId && carBehind?.driverId === rivalId);
    if (gapAhead <= 1.15 && carAhead && !carAhead.dnf) {
      candidates.push({
        topic: isRivalAhead ? 'rival_duel' : 'gap_attack',
        priority: isRivalAhead ? 74 : 52,
        cooldownLaps: 8,
        urgency: isRivalAhead ? 'medium' : 'low',
        lines: isRivalAhead
          ? [
              { id: 'riv_a1', text: `Nosso rival ${carAhead.surname} está a ${gapAhead.toFixed(2)}s! Se tiver bateria, força na freada.` },
              { id: 'riv_a2', text: `Duelo direto com ${carAhead.surname} (${gapAhead.toFixed(2)}s). Mantém pressão total!` },
              { id: 'riv_a3', text: `${carAhead.surname} na mira! Cada ponto contra ele vale ouro — prepara o bote no fim da reta.` },
              { id: 'riv_a4', text: `Está colado no câmbio de ${carAhead.surname} (${gapAhead.toFixed(2)}s). Força ele ao erro.` },
            ]
          : [
              { id: 'att_1', text: `Você está no vácuo de ${carAhead.surname} (+${gapAhead.toFixed(2)}s). Prepara saída da curva.` },
              { id: 'att_2', text: `Diferença caiu para ${gapAhead.toFixed(2)}s atrás de ${carAhead.surname}. Boa chance de ataque.` },
              { id: 'att_3', text: `Ritmo superior ao de ${carAhead.surname}. Busca tração melhor na curva anterior à reta.` },
              { id: 'att_4', text: `Janela aberta contra ${carAhead.surname} (${gapAhead.toFixed(2)}s). Aproxima no miolo e passa na reta.` },
              { id: 'att_5', text: `Temos ${carAhead.surname} ao alcance! Se quiser arriscar, agora é o momento.` },
            ],
      });
    } else if (gapBehind <= 1.0 && carBehind && !carBehind.dnf) {
      candidates.push({
        topic: isRivalBehind ? 'rival_duel' : 'gap_defend',
        priority: isRivalBehind ? 73 : 50,
        cooldownLaps: 8,
        urgency: isRivalBehind ? 'medium' : 'low',
        lines: isRivalBehind
          ? [
              { id: 'riv_d1', text: `${carBehind.surname} está colado a ${gapBehind.toFixed(2)}s! Defende o traçado interno.` },
              { id: 'riv_d2', text: `Rival no espelho (${gapBehind.toFixed(2)}s)! Sai forte nas retas para cortar o vácuo.` },
              { id: 'riv_d3', text: `Olho em ${carBehind.surname}: apenas ${gapBehind.toFixed(2)}s atrás. Segura a freada no ápice.` },
              { id: 'riv_d4', text: `Disputa quente com ${carBehind.surname}! Prioriza velocidade de saída para mantê-lo para trás.` },
            ]
          : [
              { id: 'def_1', text: `Pressão de ${carBehind.surname} a ${gapBehind.toFixed(2)}s. Fecha a linha de dentro sem errar.` },
              { id: 'def_2', text: `${carBehind.surname} encostou (+${gapBehind.toFixed(2)}s). Prioriza tração nas saídas de curva.` },
              { id: 'def_3', text: `Atenção no retrovisor: ${carBehind.surname} vem forte a ${gapBehind.toFixed(2)}s. Foca na freada limpa.` },
              { id: 'def_4', text: `Mantém o carro largo na entrada — ${carBehind.surname} está tentando o mergulho (${gapBehind.toFixed(2)}s).` },
              { id: 'def_5', text: `Não deixa ${carBehind.surname} pegar o vácuo na reta principal. Posiciona bem antes da zona rápida.` },
            ],
      });
    }
  }

  // Filter by per-topic cooldown & avoid non-urgent spam on consecutive laps
  const eligible = candidates.filter((c) => {
    const lastLap = memory.lastLapByTopic[c.topic];
    if (typeof lastLap === 'number' && lap - lastLap < c.cooldownLaps) return false;
    if (c.priority < 78 && lap - memory.lastGlobalRadioLap < 2) return false;
    return true;
  });

  if (eligible.length === 0) return null;

  eligible.sort((a, b) => b.priority - a.priority);
  const chosen = eligible[0];
  const line = pickUniqueLine(chosen.topic, chosen.lines, memory, rng);

  const updatedMemory: RadioMemoryState = {
    usedIds: { ...memory.usedIds, [line.id]: true },
    lastLapByTopic: { ...memory.lastLapByTopic, [chosen.topic]: lap },
    lastTopic: chosen.topic,
    lastGlobalRadioLap: lap,
  };

  return {
    message: {
      id: `rad-${lap}-${chosen.topic}-${line.id}`,
      lap,
      speaker: 'ENGENHEIRO',
      senderName: engineerName,
      text: line.text,
      topic: chosen.topic,
      urgency: chosen.urgency,
    },
    updatedMemory,
  };
}

/**
 * Generates an authentic two-way Pilot Order + Engineer Telemetry Reply pair.
 */
export function buildDriverCommandExchange(params: {
  command: RadioCommandId;
  lap: number;
  totalLaps: number;
  playerCar: RaceCarState;
  cars: RaceCarState[];
  engineerName: string;
  flag: FlagState;
  weather: WeatherCondition;
  forecast?: WeatherForecast;
  hasPitStop: boolean;
  hasErs: boolean;
  isKart: boolean;
  nextFuelSave?: boolean;
  nextStrategyPlan?: StrategyPlanCode;
  stintAge: number;
}): { pilotMessage: RadioMessageRecord; engineerReply: RadioMessageRecord } {
  const {
    command,
    lap,
    totalLaps,
    playerCar,
    cars,
    engineerName,
    flag,
    weather,
    forecast,
    hasPitStop,
    hasErs,
    isKart,
    nextFuelSave = false,
    nextStrategyPlan = 'A',
    stintAge,
  } = params;

  const remaining = Math.max(0, totalLaps - lap);
  const pIdx = cars.findIndex((c) => c.driverId === playerCar.driverId);
  const carAhead = pIdx > 0 ? cars[pIdx - 1] : undefined;
  const carBehind = pIdx >= 0 && pIdx < cars.length - 1 ? cars[pIdx + 1] : undefined;
  const gapAhead = carAhead && !carAhead.dnf ? `${Math.max(0, playerCar.totalTimeSec - carAhead.totalTimeSec).toFixed(2)}s` : null;
  const gapBehind = carBehind && !carBehind.dnf ? `${Math.max(0, carBehind.totalTimeSec - playerCar.totalTimeSec).toFixed(2)}s` : null;
  const fuelMargin = computeFuelMarginLaps(playerCar, lap, totalLaps);
  const projPos = computeProjectedPitPos(playerCar, cars, flag);
  const tyrePct = Math.round(playerCar.tyreHealth);
  const tempRange = getIdealTyreTempRange(playerCar.compound, isKart);
  const tempC = Math.round(playerCar.tyreTempC ?? tempRange.base);

  let pilotText = '';
  let engText = '';
  let urgency: 'low' | 'medium' | 'high' = 'low';

  switch (command) {
    case 'PUSH':
      pilotText = 'Vou partir para o ataque agora!';
      engText = carAhead && gapAhead
        ? `Copiado! Ritmo liberado. ${carAhead.surname} está a ${gapAhead}. Atenção: pneu em ${tyrePct}% e combustível ${fuelMargin >= 0 ? `+${fuelMargin.toFixed(1)}v` : `${fuelMargin.toFixed(1)}v`}.`
        : `Copiado! Mapa de ataque ativo. Foca em manter a borracha viva (${tyrePct}%, ${tempC}°C).`;
      urgency = tyrePct < 38 || fuelMargin < 0 ? 'medium' : 'low';
      break;
    case 'SAVE_TYRES':
      pilotText = 'Vou economizar pneus nesse trecho.';
      engText = `Entendido. Foca em saída suave das curvas — ${getCompLabel(playerCar.compound)} em ${tyrePct}% (${stintAge}v, ${tempC}°C).`;
      break;
    case 'SAVE_FUEL':
      if (nextFuelSave) {
        pilotText = 'Ativando economia de combustível.';
        engText = `Copiado, Lift & Coast ativo! -34% consumo (custo ~0,26s/v). Margem atual: ${fuelMargin >= 0 ? `+${fuelMargin.toFixed(1)}v` : `${fuelMargin.toFixed(1)}v`}.`;
        urgency = 'medium';
      } else {
        pilotText = 'Desligando economia de combustível.';
        engText = `Certo, consumo normal restaurado (${Math.round(playerCar.fuelKg)}% no tanque, ${remaining}v restantes).`;
      }
      break;
    case 'CYCLE_PLAN': {
      const meta = STRATEGY_PLAN_META[nextStrategyPlan];
      pilotText = `Quero mudar para o ${meta.label}!`;
      engText =
        nextStrategyPlan === 'B'
          ? `Recebido! ${meta.label} (undercut agressivo). Box agora projeta P${projPos}.`
          : nextStrategyPlan === 'C'
            ? `Recebido! ${meta.label} (overcut). Vamos estender o stint com ar limpo e atacar no fim.`
            : `Recebido! Voltamos ao ${meta.label} equilibrado. Monitorando pneus (${tyrePct}%).`;
      urgency = 'medium';
      break;
    }
    case 'BOX_NOW':
      pilotText = 'Box nesta volta! Prepara os pneus!';
      engText = hasPitStop
        ? flag === 'SC' || flag === 'VSC'
          ? `BOX, BOX! Janela de ${flag} excelente — projeção de retorno em P${projPos}! Mecânicos prontos.`
          : `BOX, BOX! Equipe posicionada no pit lane. Retorno estimado em P${projPos}.`
        : 'Sem pit stops nesta categoria — segue na pista!';
      urgency = 'high';
      break;
    case 'ERS_SAVE':
      pilotText = 'Vou recarregar a bateria ERS.';
      engText = hasErs
        ? `Copiado, modo Colher ativo. Bateria atual: ${Math.round(playerCar.ersPercent)}%.`
        : 'Sistema ERS indisponível nesta categoria.';
      break;
    case 'ERS_ATTACK':
      pilotText = 'Liberando potência total do ERS!';
      engText = hasErs
        ? `Copiado, ERS em Atacar! Carga disponível: ${Math.round(playerCar.ersPercent)}%.`
        : 'Sistema ERS indisponível nesta categoria.';
      urgency = playerCar.ersPercent < 25 ? 'medium' : 'low';
      break;
    case 'STATUS': {
      const weatherNote =
        forecast?.willActuallyRain && forecast.rainStartLapTrue !== null && weather === 'SECO'
          ? `Chuva em ${Math.max(0, forecast.rainStartLapTrue - lap)}v.`
          : weather === 'SECO'
            ? 'Pista seca.'
            : `Pista ${weather.toLowerCase().replace('_', ' ')}.`;
      const dmgNote = (playerCar.carDamagePct ?? 0) > 0 ? ` Dano ${playerCar.carDamagePct}% (${formatDamageAreaLabel(playerCar.damageArea)}).` : '';
      pilotText = 'Qual é o status completo da prova?';
      engText = `P${playerCar.position}${gapAhead ? ` · ${gapAhead} atrás de ${carAhead?.surname}` : ' (Líder)'}${gapBehind ? ` · +${gapBehind} sobre ${carBehind?.surname}` : ''}. Pneu ${getCompLabel(playerCar.compound)} ${tyrePct}% (${tempC}°C). Comb: ${fuelMargin >= 0 ? `+${fuelMargin.toFixed(1)}v` : `${fuelMargin.toFixed(1)}v`}. ${STRATEGY_PLAN_META[nextStrategyPlan].label}. ${weatherNote}${dmgNote}`;
      break;
    }
  }

  return {
    pilotMessage: {
      id: `drv-cmd-${lap}-${command}-${Math.random().toString(36).slice(2, 6)}`,
      lap,
      speaker: 'PILOTO',
      senderName: playerCar.abbr,
      text: pilotText,
      topic: 'command',
      urgency: 'low',
    },
    engineerReply: {
      id: `eng-cmd-${lap}-${command}-${Math.random().toString(36).slice(2, 6)}`,
      lap,
      speaker: 'ENGENHEIRO',
      senderName: engineerName,
      text: engText,
      topic: 'command',
      urgency,
    },
  };
}

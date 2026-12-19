import React, { useMemo, useState } from 'react';
import { Check, Lock, Palette, RotateCcw, Shield, Sparkles, Users, Wrench } from 'lucide-react';
import { CIRCUITS } from '../data/circuits';
import {
  CURATED_LIVERY_COLORS,
  formatMoneyKShort,
  getDefaultTeamLivery,
  getSpecialLiveryCostK,
  HELMET_PATTERNS,
  HELMET_VISOR_STYLES,
  LIVERY_FINISHES,
  LIVERY_PATTERNS,
  resolvePlayerLivery,
} from '../data/livery';
import { getPlayerTeam, getTeammate } from '../engine/careerEngine';
import {
  CareerState,
  CarLivery,
  HelmetConfig,
  HelmetPattern,
  HelmetVisorStyle,
  LiveryFinish,
  LiveryPattern,
  MainTab,
} from '../types/game';
import { CarCenterpiece } from './CarCenterpiece';
import { HelmetSVG } from './HelmetSVG';

interface GarageViewProps {
  state: CareerState;
  animationsEnabled: boolean;
  onSaveLivery: (livery: CarLivery, costK: number) => void;
  onSaveHelmet: (helmet: HelmetConfig, number: number) => void;
  onSaveNationality?: (nationality: string, flag: string) => void;
  onNavigate: (tab: MainTab) => void;
  embedded?: boolean;
}

const GARAGE_NATIONALITIES = [
  { name: 'Brasil', flag: '🇧🇷' },
  { name: 'Itália', flag: '🇮🇹' },
  { name: 'Reino Unido', flag: '🇬🇧' },
  { name: 'Portugal', flag: '🇵🇹' },
  { name: 'Espanha', flag: '🇪🇸' },
  { name: 'França', flag: '🇫🇷' },
  { name: 'Alemanha', flag: '🇩🇪' },
  { name: 'Japão', flag: '🇯🇵' },
  { name: 'Argentina', flag: '🇦🇷' },
  { name: 'Estados Unidos', flag: '🇺🇸' },
];

const ColorRow: React.FC<{
  label: string;
  value: string;
  onChange: (hex: string) => void;
}> = ({ label, value, onChange }) => (
  <div className="space-y-2">
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs font-semibold text-slate-200">{label}</span>
      <label className="flex items-center gap-2 text-xs font-mono text-slate-300 cursor-pointer">
        <span>{value.toUpperCase()}</span>
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-8 h-8 rounded border border-white/20 bg-transparent cursor-pointer"
          aria-label={`${label} (seletor livre)`}
        />
      </label>
    </div>
    <div className="grid grid-cols-8 sm:grid-cols-12 gap-1.5">
      {CURATED_LIVERY_COLORS.map((c) => {
        const active = value.toLowerCase() === c.hex.toLowerCase();
        return (
          <button
            key={c.hex}
            type="button"
            title={c.name}
            aria-label={`${label}: ${c.name}`}
            onClick={() => onChange(c.hex)}
            className={`h-8 rounded-md border transition-transform active:scale-[0.92] cursor-pointer ${
              active ? 'border-white ring-2 ring-white/60 scale-105' : 'border-white/15'
            }`}
            style={{ backgroundColor: c.hex }}
          />
        );
      })}
    </div>
  </div>
);

export const GarageView: React.FC<GarageViewProps> = ({
  state,
  animationsEnabled,
  onSaveLivery,
  onSaveHelmet,
  onSaveNationality,
  onNavigate,
  embedded = false,
}) => {
  const team = getPlayerTeam(state);
  const teammate = getTeammate(state);
  const nextCircuit = CIRCUITS.find((c) => c.id === state.calendar[state.round]);
  const officialLivery = useMemo(
    () => getDefaultTeamLivery(team, state.player.number, state.player.surname),
    [team, state.player.number, state.player.surname]
  );
  const initialLivery = useMemo(() => resolvePlayerLivery(state.player, team), [state.player, team]);

  const [editorTab, setEditorTab] = useState<'livery' | 'helmet'>('livery');
  const [previewMode, setPreviewMode] = useState<'player' | 'teammate'>('player');
  const [draftLivery, setDraftLivery] = useState<CarLivery>(initialLivery);
  const [draftHelmet, setDraftHelmet] = useState<HelmetConfig>({
    ...state.player.helmet,
    visorStyle: state.player.helmet.visorStyle ?? 'espelhada',
    number: state.player.helmet.number ?? state.player.number,
  });
  const [notice, setNotice] = useState<string>('');

  const specialCostK = getSpecialLiveryCostK(state.player.salary);
  const hasCarbonUnlocked = Boolean(state.player.livery?.unlockedCarbon);
  const hasChromeUnlocked = Boolean(state.player.livery?.unlockedChrome);

  const pendingCarbonFee = draftLivery.pattern === 'carbono' && !hasCarbonUnlocked ? specialCostK : 0;
  const pendingChromeFee = draftLivery.finish === 'cromado' && !hasChromeUnlocked ? specialCostK : 0;
  const totalFeeK = pendingCarbonFee + pendingChromeFee;
  const canAffordTotal = state.player.balance >= totalFeeK;

  const canAffordSingle = (item: 'carbono' | 'cromado') => {
    if (item === 'carbono' && hasCarbonUnlocked) return true;
    if (item === 'cromado' && hasChromeUnlocked) return true;
    const otherFee =
      item === 'carbono'
        ? draftLivery.finish === 'cromado' && !hasChromeUnlocked
          ? specialCostK
          : 0
        : draftLivery.pattern === 'carbono' && !hasCarbonUnlocked
          ? specialCostK
          : 0;
    return state.player.balance >= specialCostK + otherFee;
  };

  const handleSelectPattern = (id: LiveryPattern) => {
    if (id === 'carbono' && !canAffordSingle('carbono')) {
      setNotice(`Saldo insuficiente para Carbono (custa ${formatMoneyKShort(specialCostK)} — 1% do salário anual).`);
      return;
    }
    setNotice('');
    setPreviewMode('player');
    setDraftLivery((prev) => ({ ...prev, pattern: id }));
  };

  const handleSelectFinish = (id: LiveryFinish) => {
    if (id === 'cromado' && !canAffordSingle('cromado')) {
      setNotice(`Saldo insuficiente para Cromado (custa ${formatMoneyKShort(specialCostK)} — 1% do salário anual).`);
      return;
    }
    setNotice('');
    setPreviewMode('player');
    setDraftLivery((prev) => ({ ...prev, finish: id }));
  };

  const handleRestoreTeam = () => {
    setNotice('Pintura restaurada para o padrão oficial da equipe.');
    setPreviewMode('player');
    setDraftLivery({
      ...officialLivery,
      unlockedCarbon: hasCarbonUnlocked,
      unlockedChrome: hasChromeUnlocked,
    });
  };

  const handleApplyLivery = () => {
    if (!canAffordTotal) {
      setNotice(`Saldo insuficiente (${formatMoneyKShort(totalFeeK)} necessários).`);
      return;
    }
    const finalLivery: CarLivery = {
      ...draftLivery,
      carNumber: Math.max(1, Math.min(99, Math.round(draftLivery.carNumber || state.player.number))),
      driverSurname: draftLivery.driverSurname.trim() || state.player.surname,
      unlockedCarbon: hasCarbonUnlocked || draftLivery.pattern === 'carbono',
      unlockedChrome: hasChromeUnlocked || draftLivery.finish === 'cromado',
    };
    onSaveLivery(finalLivery, totalFeeK);
    setNotice(
      totalFeeK > 0
        ? `Pintura aplicada! Investimento de ${formatMoneyKShort(totalFeeK)}.`
        : 'Pintura salva no carro!'
    );
  };

  const handleApplyHelmet = () => {
    const num = Math.max(1, Math.min(99, Math.round(draftHelmet.number ?? state.player.number)));
    onSaveHelmet({ ...draftHelmet, number: num }, num);
    setNotice('Capacete atualizado!');
  };

  const previewLivery: CarLivery =
    previewMode === 'teammate'
      ? getDefaultTeamLivery(team, teammate?.number ?? 2, teammate?.surname ?? 'RESERVA')
      : draftLivery;

  return (
    <div className={embedded ? 'space-y-5' : 'max-w-[1440px] mx-auto px-3 sm:px-6 pb-8 space-y-5'}>
      {/* Header & clean car metadata */}
      {!embedded && (
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="text-xs font-medium text-slate-400">
              Box {team.abbr} · Temporada {state.year}
            </span>
            <h1 className="apex-screen-title text-white">
              Garagem 2.5D
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('car')}
              className="min-h-[44px] px-4 rounded-lg bg-white/5 hover:bg-white/10 active:scale-[0.97] border border-white/10 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <Wrench className="w-4 h-4" /> P&amp;D
            </button>
            <span className="min-h-[44px] px-3.5 rounded-lg bg-emerald-500/10 border border-emerald-400/30 text-emerald-300 font-mono text-xs font-bold flex items-center">
              Saldo: {formatMoneyKShort(state.player.balance)}
            </span>
          </div>
        </div>
      )}

      {/* 2.5D Pit-Box Stage + Player vs Teammate Toggle */}
      <div className="apex-hero-card p-3 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setPreviewMode('player')}
              className={`min-h-[44px] px-4 rounded-lg text-xs font-semibold border active:scale-[0.97] cursor-pointer ${
                previewMode === 'player'
                  ? 'text-white border-white/30 bg-white/15'
                  : 'text-slate-400 border-white/10 bg-white/[0.03]'
              }`}
            >
              Meu Carro (#{draftLivery.carNumber})
            </button>
            {teammate && (
              <button
                type="button"
                onClick={() => setPreviewMode('teammate')}
                className={`min-h-[44px] px-4 rounded-lg text-xs font-semibold border flex items-center gap-1.5 active:scale-[0.97] cursor-pointer ${
                  previewMode === 'teammate'
                    ? 'text-white border-white/30 bg-white/15'
                    : 'text-slate-400 border-white/10 bg-white/[0.03]'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                {teammate.surname} (Oficial)
              </button>
            )}
          </div>
          {previewMode === 'teammate' && (
            <span className="text-xs font-mono text-slate-400">
              Companheiro mantém a pintura oficial da equipe
            </span>
          )}
        </div>

        <CarCenterpiece
          team={team}
          driverNumber={previewMode === 'teammate' ? teammate?.number ?? 2 : draftLivery.carNumber}
          driverSurname={previewMode === 'teammate' ? teammate?.surname ?? 'RESERVA' : draftLivery.driverSurname}
          livery={previewLivery}
          helmet={previewMode === 'player' ? draftHelmet : undefined}
          animationsEnabled={animationsEnabled}
          garageMode
        />

        {/* Clean surrounding telemetry bar (no clutter) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-white/10">
          <div className="px-3 py-2 rounded-lg bg-white/[0.03] border border-white/10">
            <span className="text-xs font-mono text-slate-400 block">EQUIPE</span>
            <span className="text-sm font-bold text-white truncate block">{team.shortName}</span>
          </div>
          <div className="px-3 py-2 rounded-lg bg-white/[0.03] border border-white/10">
            <span className="text-xs font-mono text-slate-400 block">MOTOR</span>
            <span className="text-sm font-bold text-white truncate block">{team.engine}</span>
          </div>
          <div className="px-3 py-2 rounded-lg bg-white/[0.03] border border-white/10">
            <span className="text-xs font-mono text-slate-400 block">RATING DO CARRO</span>
            <span className="font-mono text-sm font-bold text-white block">{team.carRating}/100</span>
          </div>
          <div className="px-3 py-2 rounded-lg bg-white/[0.03] border border-white/10">
            <span className="text-xs font-mono text-slate-400 block">PRÓXIMO GP</span>
            <span className="text-sm font-bold text-white truncate block">
              {nextCircuit ? `${nextCircuit.flag} ${nextCircuit.gpName}` : 'Fim da temporada'}
            </span>
          </div>
        </div>
      </div>

      {/* Editor Tabs */}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => {
            setEditorTab('livery');
            setNotice('');
          }}
          className={`min-h-[46px] px-5 rounded-lg text-sm font-semibold border flex items-center gap-2 active:scale-[0.97] cursor-pointer ${
            editorTab === 'livery'
              ? 'text-white border-transparent shadow-md'
              : 'bg-white/5 border-white/10 text-slate-300'
          }`}
          style={editorTab === 'livery' ? { backgroundColor: team.primaryColor } : undefined}
        >
          <Palette className="w-4 h-4" />
          Editor de Pintura
        </button>
        <button
          type="button"
          onClick={() => {
            setEditorTab('helmet');
            setNotice('');
          }}
          className={`min-h-[46px] px-5 rounded-lg text-sm font-semibold border flex items-center gap-2 active:scale-[0.97] cursor-pointer ${
            editorTab === 'helmet'
              ? 'text-white border-transparent shadow-md'
              : 'bg-white/5 border-white/10 text-slate-300'
          }`}
          style={editorTab === 'helmet' ? { backgroundColor: team.primaryColor } : undefined}
        >
          <Shield className="w-4 h-4" />
          Capacete
        </button>
      </div>

      {notice && (
        <div className="px-4 py-2.5 rounded-lg bg-white/[0.05] border border-white/15 text-xs font-medium text-slate-100">
          {notice}
        </div>
      )}

      {/* ==================== LIVERY EDITOR ==================== */}
      {editorTab === 'livery' && (
        <div className="apex-card p-5 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">Pintura Personalizada</h2>
              <p className="text-xs text-slate-400">
                Cores básicas grátis. Padrão Carbono e acabamento Cromado custam{' '}
                <strong className="text-white">{formatMoneyKShort(specialCostK)}</strong> cada (1% do salário anual).
              </p>
            </div>
            <button
              type="button"
              onClick={handleRestoreTeam}
              className="min-h-[44px] px-4 rounded-lg bg-white/5 hover:bg-white/10 active:scale-[0.97] border border-white/15 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Pintura da equipe
            </button>
          </div>

          <ColorRow
            label="Cor Primária"
            value={draftLivery.primaryColor}
            onChange={(hex) => {
              setPreviewMode('player');
              setDraftLivery((p) => ({ ...p, primaryColor: hex }));
            }}
          />

          <ColorRow
            label="Cor Secundária"
            value={draftLivery.secondaryColor}
            onChange={(hex) => {
              setPreviewMode('player');
              setDraftLivery((p) => ({ ...p, secondaryColor: hex }));
            }}
          />

          <ColorRow
            label="Cor das Rodas"
            value={draftLivery.wheelColor}
            onChange={(hex) => {
              setPreviewMode('player');
              setDraftLivery((p) => ({ ...p, wheelColor: hex }));
            }}
          />

          {/* Stripe pattern */}
          <div className="space-y-2">
            <span className="text-xs font-semibold text-slate-200 block">Padrão de Faixas</span>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {LIVERY_PATTERNS.map((pat) => {
                const active = draftLivery.pattern === pat.id;
                const locked = pat.id === 'carbono' && !hasCarbonUnlocked && !canAffordSingle('carbono');
                return (
                  <button
                    key={pat.id}
                    type="button"
                    onClick={() => handleSelectPattern(pat.id)}
                    className={`min-h-[48px] px-3 py-2 rounded-lg border text-xs font-semibold flex flex-col items-center justify-center gap-0.5 active:scale-[0.97] cursor-pointer ${
                      active
                        ? 'bg-white text-black border-white'
                        : locked
                          ? 'bg-white/[0.02] border-white/10 text-slate-500'
                          : 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <span className="flex items-center gap-1">
                      {locked && <Lock className="w-3 h-3 text-white" />}
                      {pat.label}
                    </span>
                    {pat.isSpecial && (
                      <span className={`text-xs font-mono ${active ? 'text-slate-700' : hasCarbonUnlocked ? 'text-emerald-400' : 'text-white'}`}>
                        {hasCarbonUnlocked ? 'Liberado' : formatMoneyKShort(specialCostK)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Finish */}
          <div className="space-y-2">
            <span className="text-xs font-semibold text-slate-200 block">Acabamento da Pintura</span>
            <div className="grid grid-cols-3 gap-2">
              {LIVERY_FINISHES.map((fin) => {
                const active = draftLivery.finish === fin.id;
                const locked = fin.id === 'cromado' && !hasChromeUnlocked && !canAffordSingle('cromado');
                return (
                  <button
                    key={fin.id}
                    type="button"
                    onClick={() => handleSelectFinish(fin.id)}
                    className={`min-h-[48px] px-3 py-2 rounded-lg border text-xs font-semibold flex flex-col items-center justify-center gap-0.5 active:scale-[0.97] cursor-pointer ${
                      active
                        ? 'bg-white text-black border-white'
                        : locked
                          ? 'bg-white/[0.02] border-white/10 text-slate-500'
                          : 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <span className="flex items-center gap-1">
                      {locked && <Lock className="w-3 h-3 text-white" />}
                      {fin.label}
                    </span>
                    {fin.isSpecial && (
                      <span className={`text-xs font-mono ${active ? 'text-slate-700' : hasChromeUnlocked ? 'text-emerald-400' : 'text-white'}`}>
                        {hasChromeUnlocked ? 'Liberado' : formatMoneyKShort(specialCostK)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Number & Surname */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-200 block mb-1.5" htmlFor="livery-num">
                Número no Carro (1–99)
              </label>
              <input
                id="livery-num"
                type="number"
                min={1}
                max={99}
                value={draftLivery.carNumber}
                onChange={(e) => {
                  const v = Math.max(1, Math.min(99, Number(e.target.value) || 1));
                  setPreviewMode('player');
                  setDraftLivery((p) => ({ ...p, carNumber: v }));
                }}
                className="min-h-[46px] w-full px-3.5 rounded-lg bg-[#0B0D12] border border-white/15 text-white font-mono text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-200 block mb-1.5" htmlFor="livery-surname">
                Sobrenome no Carro
              </label>
              <input
                id="livery-surname"
                type="text"
                maxLength={14}
                value={draftLivery.driverSurname}
                onChange={(e) => {
                  setPreviewMode('player');
                  setDraftLivery((p) => ({ ...p, driverSurname: e.target.value }));
                }}
                className="min-h-[46px] w-full px-3.5 rounded-lg bg-[#0B0D12] border border-white/15 text-white text-sm uppercase"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/10">
            <span className="text-xs text-slate-300 font-mono">
              {totalFeeK > 0
                ? `Custo especial: ${formatMoneyKShort(totalFeeK)}`
                : 'Alteração gratuita'}
            </span>
            <button
              type="button"
              disabled={!canAffordTotal}
              onClick={handleApplyLivery}
              className="min-h-[48px] px-7 rounded-lg text-white font-semibold text-sm flex items-center gap-2 active:scale-[0.97] disabled:opacity-45 cursor-pointer"
              style={{ backgroundColor: team.primaryColor }}
            >
              <Check className="w-4 h-4" />
              {totalFeeK > 0 ? `Aplicar (${formatMoneyKShort(totalFeeK)})` : 'Salvar Pintura'}
            </button>
          </div>
        </div>
      )}

      {/* ==================== EXPANDED HELMET EDITOR ==================== */}
      {editorTab === 'helmet' && (
        <div className="apex-card p-5 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-4 border-b border-white/10">
            <div className="p-4 rounded-2xl bg-[#0B0D12] border border-white/10 flex items-center justify-center shrink-0 self-start">
              <HelmetSVG helmet={draftHelmet} number={draftHelmet.number} size={116} />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-display text-2xl font-bold text-white flex items-center gap-2">
                <Sparkles className="w-5 h-5" style={{ color: team.primaryColor }} />
                Capacete Expandido
              </h2>
              <p className="text-xs text-slate-400">
                Padrão em camadas SVG, acabamento da viseira e número personalizado — salvo junto ao seu perfil.
              </p>
            </div>
          </div>

          <ColorRow
            label="Cor Principal"
            value={draftHelmet.primary}
            onChange={(hex) => setDraftHelmet((h) => ({ ...h, primary: hex }))}
          />
          <ColorRow
            label="Cor Secundária"
            value={draftHelmet.secondary}
            onChange={(hex) => setDraftHelmet((h) => ({ ...h, secondary: hex }))}
          />
          <ColorRow
            label="Cor da Viseira"
            value={draftHelmet.visor}
            onChange={(hex) => setDraftHelmet((h) => ({ ...h, visor: hex }))}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="space-y-2">
              <span className="text-xs font-semibold text-slate-200 block">Padrão do Capacete</span>
              <div className="grid grid-cols-2 gap-2">
                {HELMET_PATTERNS.map((pat) => (
                  <button
                    key={pat.id}
                    type="button"
                    onClick={() => setDraftHelmet((h) => ({ ...h, pattern: pat.id as HelmetPattern }))}
                    className={`min-h-[44px] rounded-lg border text-xs font-semibold active:scale-[0.97] cursor-pointer ${
                      draftHelmet.pattern === pat.id
                        ? 'bg-white text-black border-white'
                        : 'bg-white/5 border-white/10 text-slate-200'
                    }`}
                  >
                    {pat.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-xs font-semibold text-slate-200 block">Tipo de Viseira</span>
              <div className="grid grid-cols-3 gap-2">
                {HELMET_VISOR_STYLES.map((vs) => (
                  <button
                    key={vs.id}
                    type="button"
                    onClick={() => setDraftHelmet((h) => ({ ...h, visorStyle: vs.id as HelmetVisorStyle }))}
                    className={`min-h-[44px] px-2 rounded-lg border text-xs font-semibold active:scale-[0.97] cursor-pointer ${
                      (draftHelmet.visorStyle ?? 'espelhada') === vs.id
                        ? 'bg-white text-black border-white'
                        : 'bg-white/5 border-white/10 text-slate-200'
                    }`}
                  >
                    {vs.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-200 block mb-1.5" htmlFor="helmet-num">
                Número no Capacete (1–99)
              </label>
              <input
                id="helmet-num"
                type="number"
                min={1}
                max={99}
                value={draftHelmet.number ?? state.player.number}
                onChange={(e) => {
                  const v = Math.max(1, Math.min(99, Number(e.target.value) || 1));
                  setDraftHelmet((h) => ({ ...h, number: v }));
                }}
                className="min-h-[46px] w-full px-3.5 rounded-lg bg-[#0B0D12] border border-white/15 text-white font-mono text-sm"
              />
            </div>

            {onSaveNationality && (
              <div>
                <label className="text-xs font-semibold text-slate-200 block mb-1.5" htmlFor="garage-nat">
                  Nacionalidade & Bandeira
                </label>
                <select
                  id="garage-nat"
                  value={state.player.nationality}
                  onChange={(e) => {
                    const found = GARAGE_NATIONALITIES.find((n) => n.name === e.target.value);
                    if (found) {
                      onSaveNationality(found.name, found.flag);
                      setNotice(`Nacionalidade atualizada para ${found.flag} ${found.name}.`);
                    }
                  }}
                  className="min-h-[46px] w-full px-3.5 rounded-lg bg-[#0B0D12] border border-white/15 text-white text-sm"
                >
                  {GARAGE_NATIONALITIES.map((n) => (
                    <option key={n.name} value={n.name} className="bg-[#111318]">
                      {n.flag} {n.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex justify-end pt-3 border-t border-white/10">
            <button
              type="button"
              onClick={handleApplyHelmet}
              className="min-h-[48px] px-7 rounded-lg text-white font-semibold text-sm flex items-center gap-2 active:scale-[0.97] cursor-pointer"
              style={{ backgroundColor: team.primaryColor }}
            >
              <Check className="w-4 h-4" />
              Salvar Capacete
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

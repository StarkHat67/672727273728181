import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Check,
  FolderOpen,
  Lock,
  Play,
  ShieldAlert,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  Zap,
} from 'lucide-react';
import titleBackdrop from '../assets/images/f1_apex_title_backdrop_1797588711272.jpg';
import { PERSONALITIES } from '../data/skills';
import { createNewCareer } from '../engine/careerEngine';
import { deleteSaveSlot, importSaveJSON, listSaveMeta, loadCareerState, SaveSlotMeta } from '../engine/storage';
import { CareerState, Difficulty, HelmetConfig, Personality } from '../types/game';
import { HelmetSVG } from './HelmetSVG';

interface TitleAndCreateProps {
  onStartCareer: (state: CareerState) => void;
  onOpenExperimentalMode?: (tab: 'challenges' | 'daily' | 'sandbox') => void;
}

const NATIONALITIES = [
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

const HELMET_COLORS = ['#E10600', '#FF8000', '#27F4D2', '#3671C6', '#FACC15', '#52E252', '#A855F7', '#F8FAFC'];
const VISOR_COLORS = ['#38BDF8', '#F59E0B', '#EF4444', '#10B981', '#A855F7'];

export const TitleAndCreate: React.FC<TitleAndCreateProps> = ({
  onStartCareer,
  onOpenExperimentalMode,
}) => {
  const [mode, setMode] = useState<'TITLE' | 'CREATE' | 'SLOTS'>('TITLE');
  const [saves, setSaves] = useState<SaveSlotMeta[]>([]);
  const [importError, setImportError] = useState('');

  // Creator form
  const [name, setName] = useState('Gabriel Senna');
  const [number, setNumber] = useState(12);
  const [natIdx, setNatIdx] = useState(0);
  const [personality, setPersonality] = useState<Personality>('Estrategico');
  const [difficulty, setDifficulty] = useState<Difficulty>('Piloto');
  const [ironman, setIronman] = useState(false);
  const [slotId, setSlotId] = useState('slot_1');
  const [helmet, setHelmet] = useState<HelmetConfig>({
    primary: '#E10600',
    secondary: '#FACC15',
    visor: '#38BDF8',
    pattern: 'stripes',
    visorStyle: 'espelhada',
  });

  const [numberInput, setNumberInput] = useState('12');
  const [confirmDeleteMeta, setConfirmDeleteMeta] = useState<SaveSlotMeta | null>(null);
  const [pendingOverwriteCareer, setPendingOverwriteCareer] = useState<{
    career: CareerState;
    existing: SaveSlotMeta;
  } | null>(null);

  useEffect(() => {
    setSaves(listSaveMeta());
  }, [mode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmDeleteMeta) {
          setConfirmDeleteMeta(null);
          return;
        }
        if (pendingOverwriteCareer) {
          setPendingOverwriteCareer(null);
          return;
        }
      }
      if (mode !== 'TITLE') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT' || tag === 'SELECT') return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (saves.length > 0) {
          const loaded = loadCareerState(saves[0].slotId);
          if (loaded) onStartCareer(loaded);
        } else {
          setMode('CREATE');
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, saves, onStartCareer, confirmDeleteMeta, pendingOverwriteCareer]);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const nat = NATIONALITIES[natIdx];
    const career = createNewCareer({
      name: name.trim(),
      number: Math.max(1, Math.min(99, number)),
      nationality: nat.name,
      flag: nat.flag,
      personality,
      helmet,
      difficulty,
      ironman,
      saveSlotId: slotId,
    });

    const targetId = career.saveSlotId;
    const existing = saves.find((s) => s.slotId === targetId);
    if (existing) {
      setPendingOverwriteCareer({ career, existing });
      return;
    }
    onStartCareer(career);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError('');
    const reader = new FileReader();
    reader.onload = () => {
      const result = importSaveJSON(String(reader.result ?? ''));
      if (result.ok) {
        onStartCareer(result.state);
      } else {
        setImportError(result.error);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="min-h-screen w-full relative overflow-hidden bg-[#08090C] flex flex-col justify-center">
      {/* Cinematic Backdrop */}
      <img
        src={titleBackdrop}
        alt="Carro de Fórmula 1 no pit lane ao entardecer"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover opacity-55 scale-105 transition-transform duration-[12s] ease-out"
      />
      <div className="absolute inset-0 bg-gradient-to-r from-[#08090C] via-[#08090C]/80 to-[#08090C]/45" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#08090C] via-transparent to-[#08090C]/70" />

      {mode === 'TITLE' && (
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="relative z-10 max-w-6xl w-full mx-auto px-5 sm:px-6 py-10 flex flex-col items-start justify-center min-h-[82vh]"
        >
          {/* Bespoke inline SVG Title Lockup */}
          <motion.div
            initial={{ opacity: 0, x: -24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="mb-6"
          >
            <svg viewBox="0 0 310 78" className="w-full max-w-[310px] h-auto overflow-visible">
              <defs>
                <linearGradient id="apexRed" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#FF2E26" />
                  <stop offset="100%" stopColor="#B80000" />
                </linearGradient>
              </defs>
              <path d="M4 54 L36 14 L88 14 L74 30 L42 30 L34 40 L64 40 L52 54 Z" fill="url(#apexRed)" />
              <path d="M96 14 L118 14 L98 54 L76 54 Z" fill="#FFFFFF" />
              <text
                x="130"
                y="52"
                fill="#FFFFFF"
                fontSize="50"
                fontWeight="800"
                fontStyle="italic"
                fontFamily="Barlow Condensed, sans-serif"
                letterSpacing="3"
              >
                APEX
              </text>
              <path d="M4 64 L276 64" stroke="#E10600" strokeWidth="3" strokeLinecap="round" />
            </svg>
          </motion.div>

          <p className="text-base sm:text-xl text-slate-300 max-w-xl leading-relaxed mb-8">
            Do kart aos 14 anos até o topo da Fórmula 1. Controle cada volta, gerencie pneus e clima dinâmico, negocie contratos e construa seu legado no paddock.
          </p>

          <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
            {saves.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const loaded = loadCareerState(saves[0].slotId);
                  if (loaded) onStartCareer(loaded);
                }}
                className="min-h-[48px] w-full sm:w-auto justify-center px-7 py-3 rounded-lg bg-[#E10600] hover:bg-[#ff1c14] active:scale-[0.97] active:opacity-90 text-white font-semibold text-sm flex items-center gap-2.5 shadow-[0_12px_30px_rgba(225,6,0,0.4)] transition-all cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Continuar Carreira ({saves[0].driverName})
              </button>
            )}

            <button
              type="button"
              onClick={() => setMode('CREATE')}
              className={`min-h-[48px] w-full sm:w-auto justify-center px-7 py-3 rounded-lg font-semibold text-sm flex items-center gap-2.5 active:scale-[0.97] active:opacity-90 transition-all cursor-pointer ${
                saves.length === 0
                  ? 'bg-[#E10600] hover:bg-[#ff1c14] text-white shadow-[0_12px_30px_rgba(225,6,0,0.4)]'
                  : 'bg-white/10 hover:bg-white/15 text-white border border-white/15'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              Nova Carreira
            </button>

            <button
              type="button"
              onClick={() => setMode('SLOTS')}
              className="min-h-[48px] w-full sm:w-auto justify-center px-6 py-3 rounded-lg bg-white/5 hover:bg-white/10 active:scale-[0.97] text-slate-200 border border-white/10 font-medium text-sm flex items-center gap-2 transition-all cursor-pointer"
            >
              <FolderOpen className="w-4 h-4" />
              Slots & Importar
            </button>
          </div>

          {onOpenExperimentalMode && (
            <div className="mt-4 flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => onOpenExperimentalMode('challenges')}
                className="min-h-[44px] flex-1 sm:flex-initial justify-center px-4 py-2 rounded-lg bg-[#11131A]/85 hover:bg-white/10 active:scale-[0.97] text-slate-200 border border-white/10 font-medium text-xs sm:text-sm flex items-center gap-2 transition-all cursor-pointer"
              >
                <Trophy className="w-4 h-4 text-yellow-400" />
                Desafios
              </button>
              <button
                type="button"
                onClick={() => onOpenExperimentalMode('daily')}
                className="min-h-[44px] flex-1 sm:flex-initial justify-center px-4 py-2 rounded-lg bg-[#11131A]/85 hover:bg-white/10 active:scale-[0.97] text-slate-200 border border-white/10 font-medium text-xs sm:text-sm flex items-center gap-2 transition-all cursor-pointer"
              >
                <Calendar className="w-4 h-4 text-sky-400" />
                Corrida do Dia
              </button>
              <button
                type="button"
                onClick={() => onOpenExperimentalMode('sandbox')}
                className="min-h-[44px] w-full sm:w-auto justify-center px-4 py-2 rounded-lg bg-[#11131A]/85 hover:bg-white/10 active:scale-[0.97] text-slate-200 border border-white/10 font-medium text-xs sm:text-sm flex items-center gap-2 transition-all cursor-pointer"
              >
                <Zap className="w-4 h-4 text-[#E10600]" />
                Corrida Rápida
              </button>
            </div>
          )}

          <p className="hidden sm:block mt-7 text-xs text-slate-400 tracking-wide">
            Atalhos em corrida: Espaço Avançar volta · 1 / 2 / 3 Ritmo · P Pit stop · Enter Iniciar
          </p>
        </motion.div>
      )}

      {mode === 'SLOTS' && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative z-10 max-w-3xl w-full mx-auto px-4 sm:px-6 py-8"
        >
          <div className="apex-hero-card p-5 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
              <div>
                <h2 className="font-display text-3xl font-bold text-white">Carreiras Salvas</h2>
                <p className="text-sm text-slate-300">Escolha um slot salvo automaticamente ou importe um arquivo JSON.</p>
              </div>
              <button
                type="button"
                onClick={() => setMode('TITLE')}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 active:scale-[0.97] text-xs font-semibold text-white cursor-pointer"
              >
                Voltar
              </button>
            </div>

            {saves.length === 0 ? (
              <div className="py-10 px-4 text-center border border-dashed border-white/15 rounded-xl mb-6 flex flex-col items-center gap-3">
                <FolderOpen className="w-9 h-9 text-slate-400" />
                <p className="text-sm text-slate-300">
                  Nenhuma carreira salva ainda. Crie um piloto para começar sua trajetória do Kart até a F1.
                </p>
                <button
                  type="button"
                  onClick={() => setMode('CREATE')}
                  className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#E10600] hover:bg-[#ff1c14] active:scale-[0.97] text-white text-sm font-semibold cursor-pointer"
                >
                  Criar Novo Piloto
                </button>
              </div>
            ) : (
              <div className="rounded-xl bg-white/[0.02] border border-white/10 divide-y divide-white/[0.08] mb-6">
                {saves.map((s) => (
                  <div
                    key={s.slotId}
                    className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 p-4"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-base text-white truncate">{s.driverName}</span>
                        {s.ironman && (
                          <span className="text-xs font-semibold text-amber-400 shrink-0">· Ironman</span>
                        )}
                      </div>
                      <p className="text-xs text-slate-300 mt-0.5">
                        {s.label} · {s.tier} · {s.teamName} · Temporada {s.year}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          const loaded = loadCareerState(s.slotId);
                          if (loaded) onStartCareer(loaded);
                        }}
                        className="min-h-[44px] flex-1 sm:flex-initial px-5 py-2 rounded-lg bg-[#E10600] hover:bg-[#ff1c14] active:scale-[0.97] active:opacity-90 text-white text-xs font-semibold cursor-pointer"
                      >
                        Carregar
                      </button>
                      {s.ironman ? (
                        <span
                          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg bg-amber-500/10 text-amber-400"
                          title="Save Ironman permanente não pode ser apagado manualmente"
                          aria-label="Ironman bloqueado para exclusão"
                        >
                          <Lock className="w-4 h-4" />
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteMeta(s)}
                          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg bg-white/5 hover:bg-red-500/20 active:scale-[0.97] text-slate-300 hover:text-red-400 cursor-pointer"
                          aria-label={`Excluir slot de ${s.driverName}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/10">
              <label className="min-h-[44px] px-5 py-2.5 rounded-lg bg-white/10 hover:bg-white/15 active:scale-[0.97] text-white text-xs font-semibold flex items-center gap-2 cursor-pointer">
                <Upload className="w-4 h-4" />
                Importar Save (.json)
                <input type="file" accept=".json,application/json" onChange={handleImportFile} className="hidden" />
              </label>
              {importError && <span className="text-xs text-red-400">{importError}</span>}
              <button
                type="button"
                onClick={() => setMode('CREATE')}
                className="min-h-[44px] px-5 py-2.5 rounded-lg bg-white text-black hover:bg-slate-200 active:scale-[0.97] text-xs font-semibold cursor-pointer"
              >
                Criar Novo Piloto
              </button>
            </div>
          </div>
        </motion.div>
      )}

      {mode === 'CREATE' && (
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative z-10 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8"
        >
          <form onSubmit={handleCreateSubmit} className="apex-hero-card p-5 sm:p-8">
            <div className="flex items-center justify-between gap-4 mb-6">
              <div>
                <h2 className="font-display text-3xl font-bold text-white">Criação do Piloto</h2>
                <p className="text-sm text-slate-300">
                  Você começa no Mundial de Kart aos 14 anos. Suas escolhas moldam o caminho até a F1.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMode('TITLE')}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 active:scale-[0.97] text-xs font-semibold text-white shrink-0 cursor-pointer"
              >
                Voltar
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left: Identity & Helmet */}
              <div className="lg:col-span-5 space-y-5">
                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <label htmlFor="pilot-name" className="block text-xs text-slate-300 mb-1.5">Nome Completo</label>
                    <input
                      id="pilot-name"
                      type="text"
                      required
                      maxLength={32}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-black/50 border border-white/15 text-white text-sm focus:outline-none focus:border-red-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="pilot-number" className="block text-xs text-slate-300 mb-1.5">Número (1-99)</label>
                    <input
                      id="pilot-number"
                      type="number"
                      min={1}
                      max={99}
                      value={numberInput}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setNumberInput(raw);
                        const val = parseInt(raw, 10);
                        if (!Number.isNaN(val)) {
                          setNumber(Math.max(1, Math.min(99, val)));
                        }
                      }}
                      onBlur={() => {
                        const val = parseInt(numberInput, 10);
                        const clamped = Number.isNaN(val) ? 12 : Math.max(1, Math.min(99, val));
                        setNumber(clamped);
                        setNumberInput(String(clamped));
                      }}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-black/50 border border-white/15 text-white font-mono-num text-sm focus:outline-none focus:border-red-500"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="pilot-nat" className="block text-xs text-slate-300 mb-1.5">Nacionalidade</label>
                  <select
                    id="pilot-nat"
                    value={natIdx}
                    onChange={(e) => setNatIdx(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-black/50 border border-white/15 text-white text-sm focus:outline-none focus:border-red-500"
                  >
                    {NATIONALITIES.map((n, idx) => (
                      <option key={n.name} value={idx} className="bg-[#111318]">
                        {n.flag} {n.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Helmet Studio */}
                <div className="p-4 rounded-xl bg-white/[0.03] border border-white/10">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                    <div className="p-2 rounded-xl bg-black/40 border border-white/10 shrink-0 self-start">
                      <HelmetSVG helmet={helmet} number={number} size={84} />
                    </div>
                    <div className="flex-1 space-y-3">
                      <div className="text-xs font-semibold text-white">Cor Principal & Secundária</div>
                      <div className="flex flex-wrap gap-2">
                        {HELMET_COLORS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setHelmet((h) => ({ ...h, primary: c }))}
                            className={`w-10 h-10 rounded-full border cursor-pointer transition-transform active:scale-[0.95] ${
                              helmet.primary === c ? 'border-white scale-105 ring-2 ring-white/50' : 'border-white/25'
                            }`}
                            style={{ backgroundColor: c }}
                            aria-label={`Cor principal ${c}`}
                          />
                        ))}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {HELMET_COLORS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setHelmet((h) => ({ ...h, secondary: c }))}
                            className={`w-10 h-10 rounded-lg border cursor-pointer transition-transform active:scale-[0.95] ${
                              helmet.secondary === c ? 'border-white scale-105 ring-2 ring-white/50' : 'border-white/25'
                            }`}
                            style={{ backgroundColor: c }}
                            aria-label={`Cor secundária ${c}`}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col gap-3 mt-4 pt-3 border-t border-white/10">
                    <div className="grid grid-cols-4 gap-1.5">
                      {(['stripes', 'half', 'flame', 'geometric'] as const).map((pat) => (
                        <button
                          key={pat}
                          type="button"
                          onClick={() => setHelmet((h) => ({ ...h, pattern: pat }))}
                          className={`min-h-[44px] px-2 py-2 rounded-lg text-xs font-semibold active:scale-[0.97] cursor-pointer ${
                            helmet.pattern === pat ? 'bg-white text-black' : 'bg-white/5 text-slate-200'
                          }`}
                        >
                          {pat === 'stripes' ? 'Listras' : pat === 'half' ? 'Metade' : pat === 'flame' ? 'Chama' : 'Geom.'}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['transparente', 'fume', 'espelhada'] as const).map((vs) => (
                        <button
                          key={vs}
                          type="button"
                          onClick={() => setHelmet((h) => ({ ...h, visorStyle: vs }))}
                          className={`min-h-[44px] px-2 py-1.5 rounded-lg text-xs font-semibold active:scale-[0.97] cursor-pointer ${
                            (helmet.visorStyle ?? 'espelhada') === vs ? 'bg-white text-black' : 'bg-white/5 text-slate-200'
                          }`}
                        >
                          {vs === 'transparente' ? 'Transp.' : vs === 'fume' ? 'Fumê' : 'Espelhada'}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-slate-300 font-medium">Cor da viseira</span>
                      <div className="flex flex-wrap gap-2">
                        {VISOR_COLORS.map((v) => (
                          <button
                            key={v}
                            type="button"
                            onClick={() => setHelmet((h) => ({ ...h, visor: v }))}
                            className={`w-10 h-10 rounded-full border cursor-pointer transition-transform active:scale-[0.95] ${
                              helmet.visor === v ? 'border-white scale-105 ring-2 ring-white/50' : 'border-white/25'
                            }`}
                            style={{ backgroundColor: v }}
                            aria-label={`Viseira ${v}`}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right: Personality, Difficulty, Slot */}
              <div className="lg:col-span-7 space-y-5">
                <div>
                  <label className="block text-xs text-slate-300 mb-2">Personalidade & Perfil</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(Object.keys(PERSONALITIES) as Personality[]).map((key) => {
                      const p = PERSONALITIES[key];
                      const active = personality === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setPersonality(key)}
                          className={`min-h-[44px] p-3.5 rounded-xl text-left border active:scale-[0.98] transition-all cursor-pointer ${
                            active
                              ? 'bg-[#E10600]/15 border-[#E10600] text-white'
                              : 'bg-white/[0.03] border-white/10 text-slate-200 hover:border-white/25'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-sm">{p.title}</span>
                            {active && <Check className="w-4 h-4 text-[#E10600]" />}
                          </div>
                          <p className="text-xs text-slate-300 mt-1 leading-snug">{p.subtitle}</p>
                          <p className="text-xs text-white mt-1.5 font-medium">{p.bonusDesc}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-slate-300 mb-2">Dificuldade da IA</label>
                    <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-black/40 border border-white/10">
                      {(['Casual', 'Piloto', 'Lenda'] as Difficulty[]).map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setDifficulty(d)}
                          className={`min-h-[44px] py-2 rounded-lg text-xs font-semibold active:scale-[0.97] transition-colors cursor-pointer ${
                            difficulty === d ? 'bg-white text-black' : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {d}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-300 mb-2">Slot de Salvamento</label>
                    <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-black/40 border border-white/10">
                      {['slot_1', 'slot_2', 'slot_3'].map((sl, i) => (
                        <button
                          key={sl}
                          type="button"
                          disabled={ironman}
                          onClick={() => setSlotId(sl)}
                          className={`min-h-[44px] py-2 rounded-lg text-xs font-semibold active:scale-[0.97] transition-colors cursor-pointer ${
                            !ironman && slotId === sl
                              ? 'bg-white text-black'
                              : 'text-slate-300 hover:text-white disabled:opacity-40'
                          }`}
                        >
                          Slot {i + 1}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => setIronman((v) => !v)}
                    className={`min-h-[44px] w-full sm:w-auto px-4 py-2.5 rounded-lg border text-xs font-semibold flex items-center justify-center gap-2 active:scale-[0.97] transition-colors cursor-pointer ${
                      ironman
                        ? 'bg-amber-500/15 border-amber-500/60 text-amber-300'
                        : 'bg-white/[0.03] border-white/10 text-slate-200'
                    }`}
                  >
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    Modo Ironman (save único): {ironman ? 'Ativado' : 'Desativado'}
                  </button>

                  <button
                    type="submit"
                    className="min-h-[48px] w-full sm:w-auto px-7 py-3 rounded-lg bg-[#E10600] hover:bg-[#ff1c14] active:scale-[0.97] active:opacity-90 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-[0_10px_28px_rgba(225,6,0,0.4)] transition-all cursor-pointer"
                  >
                    Assinar no Kart & Começar
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </form>
        </motion.div>
      )}

      {/* Confirmation Dialog: Delete Save Slot */}
      {confirmDeleteMeta && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setConfirmDeleteMeta(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-slot-title"
            className="apex-card p-6 max-w-md w-full"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-red-400 text-xs font-bold uppercase mb-2">
              <AlertTriangle className="w-4 h-4" />
              Confirmar Exclusão
            </div>
            <h3 id="delete-slot-title" className="font-display text-2xl font-bold text-white mb-2">
              Apagar carreira de {confirmDeleteMeta.driverName}?
            </h3>
            <p className="text-sm text-slate-300 leading-relaxed mb-5">
              Isso removerá permanentemente o {confirmDeleteMeta.label} ({confirmDeleteMeta.tier} · Temporada{' '}
              {confirmDeleteMeta.year}). Essa ação não pode ser desfeita.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteMeta(null)}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 active:scale-[0.97] text-xs font-semibold text-white cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteSaveSlot(confirmDeleteMeta.slotId);
                  setSaves(listSaveMeta());
                  setConfirmDeleteMeta(null);
                }}
                className="min-h-[44px] px-5 py-2 rounded-lg bg-red-600 hover:bg-red-500 active:scale-[0.97] text-xs font-semibold text-white cursor-pointer"
              >
                Sim, Apagar Slot
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog: Overwrite Occupied Slot */}
      {pendingOverwriteCareer && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPendingOverwriteCareer(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="overwrite-slot-title"
            className="apex-card p-6 max-w-md w-full"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-amber-400 text-xs font-bold uppercase mb-2">
              <AlertTriangle className="w-4 h-4" />
              Slot Ocupado
            </div>
            <h3 id="overwrite-slot-title" className="font-display text-2xl font-bold text-white mb-2">
              Sobrescrever {pendingOverwriteCareer.existing.label}?
            </h3>
            <p className="text-sm text-slate-300 leading-relaxed mb-5">
              Já existe uma carreira salva neste slot ({pendingOverwriteCareer.existing.driverName} ·{' '}
              {pendingOverwriteCareer.existing.tier} {pendingOverwriteCareer.existing.year}). Deseja substituí-la pela
              nova carreira?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingOverwriteCareer(null)}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 active:scale-[0.97] text-xs font-semibold text-white cursor-pointer"
              >
                Escolher Outro Slot
              </button>
              <button
                type="button"
                onClick={() => {
                  const toStart = pendingOverwriteCareer.career;
                  setPendingOverwriteCareer(null);
                  onStartCareer(toStart);
                }}
                className="min-h-[44px] px-5 py-2 rounded-lg bg-[#E10600] hover:bg-[#ff1c14] active:scale-[0.97] text-xs font-semibold text-white cursor-pointer"
              >
                Sobrescrever e Iniciar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

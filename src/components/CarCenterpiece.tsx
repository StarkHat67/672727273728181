import React, { useEffect, useId, useRef, useState } from 'react';
import { getDefaultTeamLivery } from '../data/livery';
import { CarLivery, CarUpgrades, HelmetConfig, TeamData, Tier } from '../types/game';
import { getTierFeatures } from '../engine/tierFeatures';

interface CarCenterpieceProps {
  team: TeamData;
  driverNumber: number;
  driverSurname: string;
  livery?: CarLivery;
  helmet?: HelmetConfig;
  tier?: Tier;
  animationsEnabled?: boolean;
  garageMode?: boolean;
  heroMode?: boolean;
  onInspectPart?: (part: keyof CarUpgrades) => void;
}

interface PartHotspot {
  key: keyof CarUpgrades;
  label: string;
  x: string;
  y: string;
  desc: string;
}

const HOTSPOTS: PartHotspot[] = [
  { key: 'aero', label: 'Asa Dianteira', x: '16%', y: '56%', desc: 'Downforce dianteiro e estabilidade em curva.' },
  { key: 'chassi', label: 'Assoalho & Chassi', x: '46%', y: '62%', desc: 'Efeito solo e equilíbrio mecânico.' },
  { key: 'motor', label: 'Unidade de Potência', x: '63%', y: '44%', desc: 'Velocidade final e recuperação de ERS.' },
  { key: 'pneus', label: 'Asa Traseira & Pneus', x: '84%', y: '38%', desc: 'Eficiência de DRS e controle térmico.' },
];

export const CarCenterpiece: React.FC<CarCenterpieceProps> = ({
  team,
  driverNumber,
  driverSurname,
  livery,
  helmet,
  tier,
  animationsEnabled = true,
  garageMode = false,
  heroMode = false,
  onInspectPart,
}) => {
  const effectiveTier: Tier = tier ?? team.tier;
  const isKart = effectiveTier === 'KART';
  const tierFeat = getTierFeatures(effectiveTier);
  const activeHotspots: PartHotspot[] = isKart
    ? [
        { key: 'chassi', label: 'Chassi Tubular', x: '42%', y: '66%', desc: 'Rigidez de curva e tração mecânica.' },
        { key: 'motor', label: 'Motor 2T', x: '64%', y: '48%', desc: 'Aceleração, carburador e relação de corrente.' },
        { key: 'pneus', label: 'Pneus Slick', x: '80%', y: '64%', desc: 'Aderência lateral e desgaste de pista.' },
      ]
    : HOTSPOTS.map((spot) => {
        if (spot.key === 'motor' && !tierFeat.hasErs) {
          return { ...spot, label: 'Motor & Câmbio', desc: 'Potência em reta e confiabilidade mecânica.' };
        }
        if (spot.key === 'pneus' && !tierFeat.hasDrs) {
          return { ...spot, label: 'Asa Traseira & Pneus', desc: 'Tração traseira e controle térmico.' };
        }
        return spot;
      });
  const uid = useId().replace(/:/g, '');
  const [hoveredPart, setHoveredPart] = useState<PartHotspot | null>(null);
  const [motionAllowed, setMotionAllowed] = useState(animationsEnabled);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setMotionAllowed(animationsEnabled && !prefersReduced);
  }, [animationsEnabled]);

  // Direct DOM refs for zero-re-render 2.5D drag parallax
  const stageRef = useRef<HTMLDivElement | null>(null);
  const bgConeRef = useRef<HTMLDivElement | null>(null);
  const bgReflectionRef = useRef<SVGGElement | null>(null);
  const layerWingsRef = useRef<SVGGElement | null>(null);
  const layerBodyRef = useRef<SVGGElement | null>(null);
  const layerStripesRef = useRef<SVGGElement | null>(null);
  const layerHaloRef = useRef<SVGGElement | null>(null);
  const layerWheelsRef = useRef<SVGGElement | null>(null);
  const layerNumberRef = useRef<SVGGElement | null>(null);

  const dragging = useRef(false);
  const startX = useRef(0);
  const startY = useRef(0);
  const curNormX = useRef(0);
  const curNormY = useRef(0);
  const rafRef = useRef<number | null>(null);

  const applyParallax = (nx: number, ny: number, instant: boolean) => {
    const trans = instant ? 'none' : 'transform 0.55s cubic-bezier(0.22, 1, 0.36, 1)';

    if (stageRef.current) {
      const rotY = nx * 16;
      const rotX = -ny * 9;
      stageRef.current.style.transition = trans;
      stageRef.current.style.transform = `perspective(1000px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg)`;
    }
    if (bgConeRef.current) {
      bgConeRef.current.style.transition = trans;
      bgConeRef.current.style.transform = `translate3d(${(-nx * 18).toFixed(1)}px, ${(-ny * 8).toFixed(1)}px, 0)`;
    }
    const shift = (el: SVGGElement | null, mx: number, my: number) => {
      if (!el) return;
      el.style.transition = trans;
      el.style.transform = `translate3d(${(nx * mx).toFixed(2)}px, ${(ny * my).toFixed(2)}px, 0)`;
    };
    shift(bgReflectionRef.current, -5, 2);
    shift(layerWingsRef.current, -6, -3);
    shift(layerBodyRef.current, 2, 1);
    shift(layerStripesRef.current, 5, 2.5);
    shift(layerHaloRef.current, 9, 4.5);
    shift(layerWheelsRef.current, 11, 4);
    shift(layerNumberRef.current, 13, 5);
  };

  const scheduleApply = (instant: boolean) => {
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      applyParallax(curNormX.current, curNormY.current, instant);
    });
  };

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent) => {
    if (!motionAllowed) return;
    dragging.current = true;
    startX.current = e.clientX;
    startY.current = e.clientY;
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // ignore synthetic events
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragging.current || !motionAllowed) return;
    const dx = e.clientX - startX.current;
    const dy = e.clientY - startY.current;
    curNormX.current = Math.max(-1, Math.min(1, dx / 120));
    curNormY.current = Math.max(-1, Math.min(1, dy / 90));
    scheduleApply(true);
  };

  const handlePointerUp = () => {
    if (!dragging.current) return;
    dragging.current = false;
    curNormX.current = 0;
    curNormY.current = 0;
    scheduleApply(false);
  };

  const activeLivery: CarLivery = livery ?? getDefaultTeamLivery(team, driverNumber, driverSurname);
  const pCol = activeLivery.primaryColor;
  const sCol = activeLivery.secondaryColor;
  const wCol = activeLivery.wheelColor;
  const finish = activeLivery.finish;
  const pattern = activeLivery.pattern;
  const displayNum = activeLivery.carNumber;
  const displaySurname = activeLivery.driverSurname;
  const helmetPrimary = helmet?.primary ?? sCol;
  const helmetVisor = helmet?.visor ?? '#0B0D12';

  const bodyGradId = `carBody_${uid}`;
  const noseGradId = `carNose_${uid}`;
  const floorGradId = `carFloor_${uid}`;
  const tyreGradId = `carTyre_${uid}`;
  const carbonPatId = `carCarbon_${uid}`;
  const reflGradId = `carRefl_${uid}`;
  const sheenGradId = `carSheen_${uid}`;

  const showCarbon = pattern === 'carbono';

  const particles = [
    { left: '15%', top: '65%', delay: '0s' },
    { left: '32%', top: '78%', delay: '1.2s' },
    { left: '54%', top: '70%', delay: '2.4s' },
    { left: '72%', top: '60%', delay: '0.8s' },
    { left: '84%', top: '74%', delay: '3.1s' },
    { left: '24%', top: '38%', delay: '1.9s' },
  ];

  const renderCarSvg = (isReflection: boolean) => (
    <g>
      {/* Rear Wing */}
      <g ref={isReflection ? undefined : layerWingsRef}>
        <path d="M518 76 L576 74 L582 142 L536 146 Z" fill="#141720" stroke="rgba(255,255,255,0.18)" strokeWidth="1.5" />
        <path d="M524 84 L574 82 L572 95 L522 97 Z" fill={`url(#${bodyGradId})`} />
        <path d="M522 98 L572 96 L571 102 L521 104 Z" fill={sCol} opacity="0.9" />
        {!isReflection && (
          <text x="531" y="119" fill="#FFFFFF" fontSize="11" fontWeight="800" fontFamily="Barlow Condensed, sans-serif" opacity="0.88">
            {team.abbr}
          </text>
        )}
      </g>

      {/* Bodywork / Engine Cover / Sidepod / Nose */}
      <g ref={isReflection ? undefined : layerBodyRef}>
        {/* Engine Cover & Airbox */}
        <path
          d="M275 110 C320 92, 395 86, 485 116 L525 148 L265 155 Z"
          fill={`url(#${bodyGradId})`}
          stroke="rgba(255,255,255,0.16)"
        />
        {/* Sidepod undercut */}
        <path
          d="M225 146 C275 128, 385 128, 482 144 L478 175 L215 176 Z"
          fill={`url(#${bodyGradId})`}
          stroke="rgba(255,255,255,0.12)"
        />
        {/* Nose Cone */}
        <path
          d="M65 166 C115 146, 195 136, 265 138 L255 168 L70 176 Z"
          fill={`url(#${noseGradId})`}
          stroke="rgba(255,255,255,0.16)"
        />
        {/* Finish sheen overlay */}
        {finish !== 'fosco' && (
          <path
            d="M80 158 C165 134, 345 102, 475 122 L470 132 C345 112, 165 146, 82 166 Z"
            fill={`url(#${sheenGradId})`}
            opacity={finish === 'cromado' ? 0.85 : 0.45}
          />
        )}
        {/* Exposed carbon weave texture overlay */}
        {showCarbon && (
          <>
            <path d="M275 110 C320 92, 395 86, 485 116 L525 148 L265 155 Z" fill={`url(#${carbonPatId})`} opacity="0.65" />
            <path d="M225 146 C275 128, 385 128, 482 144 L478 175 L215 176 Z" fill={`url(#${carbonPatId})`} opacity="0.58" />
            <path d="M65 166 C115 146, 195 136, 265 138 L255 168 L70 176 Z" fill={`url(#${carbonPatId})`} opacity="0.48" />
          </>
        )}
      </g>

      {/* Livery Stripe Patterns */}
      <g ref={isReflection ? undefined : layerStripesRef}>
        {pattern === 'lateral' && (
          <>
            <path d="M355 95 L495 118 L480 124 L350 105 Z" fill={sCol} opacity="0.92" />
            <path d="M235 157 L455 154 L445 164 L230 166 Z" fill={sCol} opacity="0.92" />
          </>
        )}
        {pattern === 'central' && (
          <>
            <path d="M74 162 L262 144 L478 134 L486 142 L264 152 L72 170 Z" fill={sCol} opacity="0.95" />
            <path d="M318 99 L472 119 L466 125 L314 106 Z" fill={sCol} opacity="0.88" />
          </>
        )}
        {pattern === 'diagonal' && (
          <>
            <path d="M280 112 L338 98 L402 172 L352 174 Z" fill={sCol} opacity="0.9" />
            <path d="M372 104 L406 106 L456 172 L426 173 Z" fill={sCol} opacity="0.72" />
            <path d="M180 144 L208 140 L236 172 L208 173 Z" fill={sCol} opacity="0.75" />
          </>
        )}
        {pattern === 'carbono' && (
          <path d="M235 158 L465 154 L456 161 L232 165 Z" fill={sCol} opacity="0.92" />
        )}
      </g>

      {/* Front Wing */}
      <path d="M40 175 L125 168 L132 184 L38 186 Z" fill="#181B22" stroke="rgba(255,255,255,0.22)" />
      <path d="M44 176 L112 171 L114 177 L43 181 Z" fill={`url(#${bodyGradId})`} />
      <path d="M46 182 L106 179" stroke={sCol} strokeWidth="2.5" />

      {/* Cockpit + Halo */}
      <g ref={isReflection ? undefined : layerHaloRef}>
        <path d="M250 122 C280 112, 330 115, 345 135" fill="none" stroke="#181B23" strokeWidth="7" strokeLinecap="round" />
        <path d="M250 122 C280 112, 330 115, 345 135" fill="none" stroke={pCol} strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="305" cy="123" r="11" fill={helmetPrimary} stroke="#FFFFFF" strokeWidth="1.5" />
        <path d="M298 121 L314 120" stroke={helmetVisor} strokeWidth="4" strokeLinecap="round" />
      </g>

      {/* Sponsor, Number & Surname */}
      {!isReflection && (
        <g ref={layerNumberRef}>
          <text
            x="312"
            y="151"
            fill="#FFFFFF"
            fontSize="12"
            fontWeight="800"
            fontFamily="Barlow Condensed, sans-serif"
            letterSpacing="1.2"
            opacity="0.95"
            stroke="rgba(0,0,0,0.35)"
            strokeWidth="0.6"
            paintOrder="stroke"
          >
            {(team.sponsors[0] || team.shortName).toUpperCase().slice(0, 11)}
          </text>
          <text
            x="162"
            y="162"
            fill="#FFFFFF"
            fontSize="21"
            fontWeight="800"
            fontFamily="Barlow Condensed, sans-serif"
            stroke="rgba(0,0,0,0.5)"
            strokeWidth="0.8"
            paintOrder="stroke"
          >
            {displayNum}
          </text>
          <text
            x="398"
            y="138"
            fill="#FFFFFF"
            fontSize="10"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
            letterSpacing="0.8"
            opacity="0.88"
            stroke="rgba(0,0,0,0.4)"
            strokeWidth="0.5"
            paintOrder="stroke"
          >
            {displaySurname.toUpperCase().slice(0, 10)}
          </text>
        </g>
      )}

      {/* Front & Rear Wheels */}
      <g ref={isReflection ? undefined : layerWheelsRef}>
        <g transform="translate(152, 166)">
          <circle cx="0" cy="0" r="34" fill={`url(#${tyreGradId})`} stroke="rgba(255,255,255,0.14)" strokeWidth="2" />
          <circle cx="0" cy="0" r="24" fill="none" stroke={wCol} strokeWidth="3" opacity="0.92" />
          <circle cx="0" cy="0" r="15" fill="#12141B" stroke="rgba(255,255,255,0.22)" strokeWidth="1.5" />
          <circle cx="0" cy="0" r="4.5" fill={sCol} />
        </g>
        <g transform="translate(495, 162)">
          <circle cx="0" cy="0" r="38" fill={`url(#${tyreGradId})`} stroke="rgba(255,255,255,0.14)" strokeWidth="2" />
          <circle cx="0" cy="0" r="27" fill="none" stroke={wCol} strokeWidth="3" opacity="0.92" />
          <circle cx="0" cy="0" r="17" fill="#12141B" stroke="rgba(255,255,255,0.22)" strokeWidth="1.5" />
          <circle cx="0" cy="0" r="5" fill={sCol} />
        </g>
      </g>
    </g>
  );

  const renderKartSvg = (isReflection: boolean) => (
    <g>
      {/* Rear bumper & engine bay */}
      <g ref={isReflection ? undefined : layerWingsRef}>
        <path d="M475 162 L528 160 L534 182 L470 184 Z" fill="#181B22" stroke="rgba(255,255,255,0.2)" strokeWidth="1.5" />
        {/* 2T Engine block + exhaust pipe */}
        <rect x="378" y="132" width="66" height="42" rx="6" fill="#232833" stroke="rgba(255,255,255,0.18)" strokeWidth="1.5" />
        <path d="M392 138 L434 138 M392 146 L434 146 M392 154 L434 154" stroke="#64748B" strokeWidth="2" opacity="0.65" />
        <path d="M442 146 C468 134, 495 130, 522 142" fill="none" stroke="#94A3B8" strokeWidth="7" strokeLinecap="round" />
        <path d="M442 146 C468 134, 495 130, 522 142" fill="none" stroke="#CBD5E1" strokeWidth="2" strokeLinecap="round" opacity="0.55" />
      </g>

      {/* Tubular chassis floor & sidepods */}
      <g ref={isReflection ? undefined : layerBodyRef}>
        {/* Main steel rail */}
        <path d="M126 174 L486 172 L486 184 L126 186 Z" fill="#1B202A" stroke="rgba(255,255,255,0.2)" strokeWidth="1.4" />
        {/* Sidepod fairing */}
        <path
          d="M214 146 C234 138, 358 138, 384 148 L392 178 L208 180 Z"
          fill={`url(#${bodyGradId})`}
          stroke="rgba(255,255,255,0.2)"
          strokeWidth="1.5"
        />
        {/* Front nose fairing & Nassau panel */}
        <path
          d="M112 162 C132 142, 168 136, 196 142 L212 178 L112 180 Z"
          fill={`url(#${noseGradId})`}
          stroke="rgba(255,255,255,0.2)"
          strokeWidth="1.5"
        />
        <path
          d="M196 122 L226 108 L236 144 L204 148 Z"
          fill={`url(#${bodyGradId})`}
          stroke="rgba(255,255,255,0.22)"
          strokeWidth="1.3"
        />
        {finish !== 'fosco' && (
          <path
            d="M128 158 C195 144, 305 140, 382 150 L376 158 C302 149, 195 153, 130 166 Z"
            fill={`url(#${sheenGradId})`}
            opacity={finish === 'cromado' ? 0.85 : 0.4}
          />
        )}
        {showCarbon && (
          <path d="M214 146 C234 138, 358 138, 384 148 L392 178 L208 180 Z" fill={`url(#${carbonPatId})`} opacity="0.58" />
        )}
      </g>

      {/* Livery Accent */}
      <g ref={isReflection ? undefined : layerStripesRef}>
        <path d="M218 160 L382 158 L385 167 L215 169 Z" fill={sCol} opacity="0.94" />
        <path d="M122 169 L198 164 L200 171 L122 175 Z" fill={sCol} opacity="0.9" />
      </g>

      {/* Steering column, bucket seat & driver silhouette */}
      <g ref={isReflection ? undefined : layerHaloRef}>
        {/* Bucket seat */}
        <path d="M286 116 L318 118 L328 168 L280 168 Z" fill="#10131A" stroke="rgba(255,255,255,0.16)" strokeWidth="1.4" />
        {/* Steering column */}
        <line x1="210" y1="158" x2="246" y2="122" stroke="#CBD5E1" strokeWidth="4" strokeLinecap="round" />
        <line x1="242" y1="118" x2="254" y2="129" stroke="#181B22" strokeWidth="6" strokeLinecap="round" />
        {/* Driver torso & arm */}
        <path d="M278 124 C294 114, 314 116, 322 134 L318 166 L268 166 Z" fill={pCol} stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" />
        <path d="M294 128 L250 124" stroke="#E2E8F0" strokeWidth="8" strokeLinecap="round" />
        <path d="M294 128 L250 124" stroke={sCol} strokeWidth="4" strokeLinecap="round" />
        {/* Driver helmet (open cockpit — NO Halo!) */}
        <circle cx="298" cy="96" r="19" fill={helmetPrimary} stroke="#FFFFFF" strokeWidth="2" />
        <path d="M281 94 L311 91" stroke={helmetVisor} strokeWidth="6.5" strokeLinecap="round" />
        <path d="M286 86 C296 80, 308 82, 312 90" fill="none" stroke={sCol} strokeWidth="2.5" opacity="0.9" />
      </g>

      {/* Number plate & surname */}
      {!isReflection && (
        <g ref={layerNumberRef}>
          <rect x="200" y="114" width="32" height="24" rx="4" fill="#FFFFFF" opacity="0.96" />
          <text
            x="216"
            y="132"
            textAnchor="middle"
            fill="#0B0D12"
            fontSize="16"
            fontWeight="800"
            fontFamily="Barlow Condensed, sans-serif"
          >
            {displayNum}
          </text>
          <text
            x="298"
            y="165"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="11"
            fontWeight="800"
            fontFamily="Barlow Condensed, sans-serif"
            letterSpacing="0.8"
            stroke="rgba(0,0,0,0.5)"
            strokeWidth="0.6"
            paintOrder="stroke"
          >
            {displaySurname.toUpperCase().slice(0, 10)}
          </text>
        </g>
      )}

      {/* Exposed wide kart slicks */}
      <g ref={isReflection ? undefined : layerWheelsRef}>
        <g transform="translate(174, 174)">
          <circle cx="0" cy="0" r="24" fill={`url(#${tyreGradId})`} stroke="rgba(255,255,255,0.16)" strokeWidth="2" />
          <circle cx="0" cy="0" r="16" fill="none" stroke={wCol} strokeWidth="2.5" opacity="0.92" />
          <circle cx="0" cy="0" r="10" fill="#12141B" stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" />
          <circle cx="0" cy="0" r="3.5" fill={sCol} />
        </g>
        <g transform="translate(446, 172)">
          <circle cx="0" cy="0" r="27" fill={`url(#${tyreGradId})`} stroke="rgba(255,255,255,0.16)" strokeWidth="2" />
          <circle cx="0" cy="0" r="18" fill="none" stroke={wCol} strokeWidth="2.8" opacity="0.92" />
          <circle cx="0" cy="0" r="11" fill="#12141B" stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" />
          <circle cx="0" cy="0" r="4" fill={sCol} />
        </g>
      </g>
    </g>
  );

  if (heroMode) {
    return (
      <div className="relative w-full h-full flex items-center justify-end pointer-events-none select-none">
        <svg
          viewBox={isKart ? '96 66 456 150' : '30 62 570 156'}
          className="w-full h-auto drop-shadow-[0_28px_36px_rgba(0,0,0,0.92)]"
          aria-hidden="true"
        >
          <defs>
            {finish === 'cromado' ? (
              <linearGradient id={bodyGradId} x1="0" y1="0" x2="1" y2="0.8">
                <stop offset="0%" stopColor="#E2E8F0" />
                <stop offset="22%" stopColor={pCol} />
                <stop offset="50%" stopColor="#FFFFFF" />
                <stop offset="76%" stopColor={pCol} />
                <stop offset="100%" stopColor="#1E293B" />
              </linearGradient>
            ) : finish === 'fosco' ? (
              <linearGradient id={bodyGradId} x1="0" y1="0" x2="1" y2="0.5">
                <stop offset="0%" stopColor={pCol} stopOpacity="0.92" />
                <stop offset="80%" stopColor={pCol} stopOpacity="0.84" />
                <stop offset="100%" stopColor="#141720" />
              </linearGradient>
            ) : (
              <linearGradient id={bodyGradId} x1="0" y1="0" x2="1" y2="0.4">
                <stop offset="0%" stopColor={pCol} />
                <stop offset="68%" stopColor={pCol} />
                <stop offset="100%" stopColor="#141720" />
              </linearGradient>
            )}
            <linearGradient id={noseGradId} x1="0" y1="0" x2="1" y2="0.25">
              <stop offset="0%" stopColor={finish === 'cromado' ? '#F8FAFC' : pCol} />
              <stop offset="55%" stopColor={pCol} />
              <stop offset="100%" stopColor="#141720" />
            </linearGradient>
            <linearGradient id={sheenGradId} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.0" />
              <stop offset="35%" stopColor="#FFFFFF" stopOpacity="0.45" />
              <stop offset="75%" stopColor="#FFFFFF" stopOpacity="0.05" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={floorGradId} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#1E222D" />
              <stop offset="50%" stopColor="#0D0F14" />
              <stop offset="100%" stopColor="#1E222D" />
            </linearGradient>
            <linearGradient id={tyreGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2D313C" />
              <stop offset="50%" stopColor="#111318" />
              <stop offset="100%" stopColor="#07080B" />
            </linearGradient>
            <pattern id={carbonPatId} width="8" height="8" patternUnits="userSpaceOnUse">
              <rect width="8" height="8" fill="#0B0D12" fillOpacity="0.38" />
              <path d="M0 0 L4 4 M4 0 L8 4 M0 4 L4 8 M4 4 L8 8" stroke="rgba(255,255,255,0.16)" strokeWidth="1" />
            </pattern>
          </defs>
          {isKart ? (
            <>
              <ellipse cx="320" cy="200" rx="188" ry="11" fill="rgba(0,0,0,0.78)" />
              {renderKartSvg(false)}
            </>
          ) : (
            <>
              <ellipse cx="325" cy="204" rx="255" ry="13" fill="rgba(0,0,0,0.78)" />
              <path d="M125 178 L530 176 L545 186 L108 186 Z" fill={`url(#${floorGradId})`} stroke="rgba(255,255,255,0.12)" />
              {renderCarSvg(false)}
            </>
          )}
        </svg>
      </div>
    );
  }

  return (
    <div
      className={`relative w-full ${
        garageMode
          ? 'h-[36vh] min-h-[220px] max-h-[45vh] sm:h-[340px] sm:max-h-none md:h-[380px] border border-white/10'
          : 'h-[200px] max-h-[220px] md:max-h-none md:h-[370px] lg:h-[420px]'
      } flex flex-col items-center justify-center select-none overflow-hidden rounded-xl ${
        motionAllowed ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
      }`}
      style={{
        touchAction: 'none',
        background: garageMode
          ? `linear-gradient(180deg, #07080B 0%, #0F1219 48%, #0A0C11 52%, #050608 100%)`
          : undefined,
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={handlePointerUp}
    >
      {/* Pit-box depth walls & ceiling light bars (Garage mode) */}
      {garageMode && (
        <div className="absolute inset-0 pointer-events-none">
          {/* Subtle architectural perspective lines */}
          <div
            className="absolute inset-x-0 top-0 h-[52%] opacity-35"
            style={{
              backgroundImage:
                'linear-gradient(90deg, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(0deg, rgba(255,255,255,0.04) 1px, transparent 1px)',
              backgroundSize: '48px 40px',
            }}
          />
          {/* Overhead LED light strips */}
          <div className="absolute top-3 left-1/2 -translate-x-1/2 flex gap-6 sm:gap-10">
            <div className="w-16 sm:w-28 h-1 rounded-full bg-white/75 shadow-[0_0_24px_rgba(255,255,255,0.65)]" />
            <div className="w-16 sm:w-28 h-1 rounded-full bg-white/75 shadow-[0_0_24px_rgba(255,255,255,0.65)]" />
          </div>
          {/* Pit wall subtle team stripe */}
          <div
            className="absolute top-[51%] inset-x-0 h-[2px] opacity-55"
            style={{
              background: `linear-gradient(90deg, transparent 0%, ${pCol} 50%, transparent 100%)`,
            }}
          />
          {/* Side dark vignette */}
          <div
            className="absolute inset-0"
            style={{
              background: 'radial-gradient(ellipse 80% 75% at 50% 48%, transparent 35%, rgba(4,5,8,0.88) 100%)',
            }}
          />
        </div>
      )}

      {/* Colored light cone & floor glow (shifts counter to drag) */}
      <div
        ref={bgConeRef}
        className="absolute inset-0 pointer-events-none will-change-transform"
        style={{
          background: garageMode
            ? `conic-gradient(from 180deg at 50% -10%, transparent 34%, ${pCol}28 46%, rgba(255,255,255,0.12) 50%, ${pCol}28 54%, transparent 66%)`
            : `radial-gradient(ellipse 72% 48% at 50% 62%, ${pCol}33 0%, ${pCol}10 45%, transparent 75%)`,
        }}
      />
      <div
        className="absolute bottom-5 md:bottom-8 w-[84%] h-14 md:h-24 rounded-full pointer-events-none blur-2xl opacity-55"
        style={{
          background: `radial-gradient(ellipse at center, ${pCol}66 0%, transparent 72%)`,
        }}
      />

      {/* Drifting dust particles (only when animations allowed) */}
      {motionAllowed &&
        particles.map((p, i) => (
          <span
            key={i}
            className="hidden sm:block absolute w-1.5 h-1.5 rounded-full pointer-events-none animate-dust"
            style={{
              left: p.left,
              top: p.top,
              animationDelay: p.delay,
              backgroundColor: i % 2 === 0 ? pCol : '#FFFFFF',
              opacity: 0.4,
            }}
          />
        ))}

      {/* 2.5D layered SVG F1 car stage (direct DOM transform via stageRef) */}
      <div
        ref={stageRef}
        className={`relative w-full ${garageMode ? 'max-w-[460px] sm:max-w-[620px]' : 'max-w-[360px] md:max-w-[540px]'} px-2 md:px-4 will-change-transform`}
      >
        <div className={motionAllowed && !garageMode ? 'relative animate-float-car' : 'relative'}>
          <svg
            viewBox={garageMode ? '0 0 640 285' : '0 0 640 250'}
            className={`w-full h-auto ${garageMode ? 'max-h-[30vh] sm:max-h-[300px]' : 'max-h-[168px] md:max-h-none'} drop-shadow-[0_24px_26px_rgba(0,0,0,0.85)]`}
            aria-label={`Carro ${team.carModel} #${displayNum} ${displaySurname}`}
          >
            <defs>
              {finish === 'cromado' ? (
                <linearGradient id={bodyGradId} x1="0" y1="0" x2="1" y2="0.8">
                  <stop offset="0%" stopColor="#E2E8F0" />
                  <stop offset="22%" stopColor={pCol} />
                  <stop offset="50%" stopColor="#FFFFFF" />
                  <stop offset="76%" stopColor={pCol} />
                  <stop offset="100%" stopColor="#1E293B" />
                </linearGradient>
              ) : finish === 'fosco' ? (
                <linearGradient id={bodyGradId} x1="0" y1="0" x2="1" y2="0.5">
                  <stop offset="0%" stopColor={pCol} stopOpacity="0.9" />
                  <stop offset="80%" stopColor={pCol} stopOpacity="0.82" />
                  <stop offset="100%" stopColor="#141720" />
                </linearGradient>
              ) : (
                <linearGradient id={bodyGradId} x1="0" y1="0" x2="1" y2="0.4">
                  <stop offset="0%" stopColor={pCol} />
                  <stop offset="68%" stopColor={pCol} />
                  <stop offset="100%" stopColor="#141720" />
                </linearGradient>
              )}

              <linearGradient id={noseGradId} x1="0" y1="0" x2="1" y2="0.25">
                <stop offset="0%" stopColor={finish === 'cromado' ? '#F8FAFC' : pCol} />
                <stop offset="55%" stopColor={pCol} />
                <stop offset="100%" stopColor="#141720" />
              </linearGradient>

              <linearGradient id={sheenGradId} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.0" />
                <stop offset="35%" stopColor="#FFFFFF" stopOpacity="0.45" />
                <stop offset="75%" stopColor="#FFFFFF" stopOpacity="0.05" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </linearGradient>

              <linearGradient id={floorGradId} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#1E222D" />
                <stop offset="50%" stopColor="#0D0F14" />
                <stop offset="100%" stopColor="#1E222D" />
              </linearGradient>

              <linearGradient id={tyreGradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2D313C" />
                <stop offset="50%" stopColor="#111318" />
                <stop offset="100%" stopColor="#07080B" />
              </linearGradient>

              <pattern id={carbonPatId} width="8" height="8" patternUnits="userSpaceOnUse">
                <rect width="8" height="8" fill="#0B0D12" fillOpacity="0.38" />
                <path d="M0 0 L4 4 M4 0 L8 4 M0 4 L4 8 M4 4 L8 8" stroke="rgba(255,255,255,0.16)" strokeWidth="1" />
              </pattern>

              <linearGradient id={reflGradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Glossy floor reflection in garage mode */}
            {garageMode && (
              <g ref={bgReflectionRef} opacity="0.22" transform="translate(0, 405) scale(1, -0.58)">
                {isKart ? renderKartSvg(true) : renderCarSvg(true)}
              </g>
            )}

            {/* Floor shadow */}
            <ellipse cx="325" cy={isKart ? 202 : 210} rx={isKart ? 185 : 255} ry="15" fill="rgba(0,0,0,0.75)" />

            {/* Floor / Venturi plank (formula cars only) */}
            {!isKart && (
              <path d="M125 178 L530 176 L545 186 L108 186 Z" fill={`url(#${floorGradId})`} stroke="rgba(255,255,255,0.1)" />
            )}

            {/* Main vehicle layered groups */}
            {isKart ? renderKartSvg(false) : renderCarSvg(false)}

            {/* Subtle team caption on floor */}
            <text
              x="320"
              y={garageMode ? 242 : 228}
              textAnchor="middle"
              fill={pCol}
              fontSize="12"
              fontWeight="700"
              fontFamily="Barlow Condensed, sans-serif"
              letterSpacing="4"
              opacity="0.72"
            >
              {team.carModel.toUpperCase()} · #{displayNum} {displaySurname.toUpperCase()}
            </text>
          </svg>

          {/* Interactive part inspection hotspots (Hub only) */}
          {!garageMode &&
            activeHotspots.map((spot) => {
              const level = team.upgrades[spot.key];
              const isHovered = hoveredPart?.key === spot.key;
              return (
                <button
                  key={spot.key}
                  type="button"
                  onMouseEnter={() => setHoveredPart(spot)}
                  onMouseLeave={() => setHoveredPart(null)}
                  onClick={(e) => {
                    e.stopPropagation();
                    setHoveredPart(spot);
                    onInspectPart?.(spot.key);
                  }}
                  style={{ left: spot.x, top: spot.y }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center active:scale-[0.95] transition-transform cursor-pointer"
                  aria-label={`Inspecionar ${spot.label}`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-white/85 shadow-md"
                    style={{ backgroundColor: isHovered ? '#FFFFFF' : pCol }}
                  />
                  {isHovered && (
                    <div className="hidden md:block absolute bottom-10 left-1/2 -translate-x-1/2 z-30 w-52 p-3 rounded-xl bg-[#0D0F15]/95 border border-white/15 text-left shadow-2xl pointer-events-none">
                      <div className="flex items-center justify-between text-xs font-semibold text-white">
                        <span>{spot.label}</span>
                        <span className="font-mono-num" style={{ color: pCol }}>
                          Nv. {level}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 mt-1 leading-snug">{spot.desc}</p>
                    </div>
                  )}
                </button>
              );
            })}
        </div>
      </div>

      <div className="absolute bottom-1.5 inset-x-0 text-center text-xs text-slate-400 pointer-events-none px-2">
        {garageMode
          ? motionAllowed
            ? 'Arraste para inclinar (paralaxe 2.5D) · Solte para centralizar'
            : 'Visualização estática (animações reduzidas)'
          : 'Arraste para girar · Toque nos pontos para P&D'}
      </div>
    </div>
  );
};

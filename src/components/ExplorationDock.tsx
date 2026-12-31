import { ChevronDown, ChevronUp, Dices, Layers, Sparkles } from 'lucide-react';
import { formatSeedHex, normalizeSeed } from '../engine/prng';
import {
  CELESTIAL_FORCES,
  type ExplorationConfig,
  type ForceId,
  type ParticleInteractionMode,
  type QualityTier,
} from '../engine/types';

interface ExplorationDockProps {
  config: ExplorationConfig;
  onChange: (next: ExplorationConfig) => void;
  qualityTier: QualityTier;
  onQualityChange: (tier: QualityTier) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  metamorphosisLabel?: string;
  metamorphosisProgress?: number;
  metamorphosisIntensity?: number;
}

export function ExplorationDock({
  config,
  onChange,
  qualityTier,
  onQualityChange,
  collapsed,
  onToggleCollapse,
  metamorphosisLabel = 'EQUILIBRIUM',
  metamorphosisProgress = 0,
  metamorphosisIntensity = 0,
}: ExplorationDockProps) {
  const handleForceClick = (id: ForceId) => {
    if (!config.combineMode) {
      onChange({ ...config, activeForces: [id] });
      return;
    }
    const exists = config.activeForces.includes(id);
    if (exists && config.activeForces.length > 1) {
      onChange({
        ...config,
        activeForces: config.activeForces.filter((f) => f !== id),
      });
    } else if (!exists) {
      onChange({
        ...config,
        activeForces: [...config.activeForces, id],
      });
    }
  };

  const handleRandomSeed = () => {
    const nextSeed = normalizeSeed(Math.floor(Math.random() * 999983) + 1);
    onChange({ ...config, seed: nextSeed });
  };

  const interactions: Array<{ id: ParticleInteractionMode; label: string }> = [
    { id: 'attract', label: 'Attract' },
    { id: 'repel', label: 'Repel' },
    { id: 'orbit', label: 'Vortex' },
  ];

  const qualities: QualityTier[] = ['auto', 'high', 'balanced', 'lite'];
  const showMorphBar = metamorphosisIntensity > 0.03 && metamorphosisLabel !== 'EQUILIBRIUM';

  return (
    <div className="fixed bottom-3 sm:bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(1020px,95vw)] flex flex-col items-center pointer-events-auto">
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-label={collapsed ? 'Show Exploration Controls' : 'Hide Exploration Controls'}
        className="flex items-center gap-1.5 px-3 py-1 bg-[#07070B]/90 border border-b-0 border-[#EAECEF]/14 text-[10px] font-mono-tech tracking-[0.16em] uppercase text-[#EAECEF]/65 hover:text-[#EAECEF] transition-colors cursor-pointer"
      >
        {collapsed ? (
          <>
            <ChevronUp className="w-3 h-3" />
            <span>Exploration Controls</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-3 h-3" />
            <span>Hide</span>
          </>
        )}
      </button>

      {!collapsed && (
        <div className="w-full bg-[#07070B]/92 border border-[#EAECEF]/14 px-3 sm:px-4 py-2.5 sm:py-3 flex flex-col gap-2">
          {/* Subtle hairline metamorphosis indicator while an organic transformation is in flight */}
          {showMorphBar && (
            <div className="flex items-center gap-2.5 text-[10px] font-mono-tech tracking-[0.14em] text-[#F2D59B]">
              <span className="whitespace-nowrap shrink-0">{metamorphosisLabel}</span>
              <div className="flex-1 h-px bg-[#EAECEF]/12 relative overflow-hidden">
                <div
                  className="absolute inset-y-0 left-0 bg-[#D4AF6A]"
                  style={{ width: `${Math.round(metamorphosisProgress * 100)}%` }}
                />
              </div>
              <span className="w-8 text-right text-[#EAECEF]/70 shrink-0">
                {Math.round(metamorphosisProgress * 100)}%
              </span>
            </div>
          )}

          {/* Row 1: Single-line on desktop, smooth horizontal scroll on narrow mobile */}
          <div className="flex items-center justify-between gap-2 overflow-x-auto null-scroll pb-0.5">
            <div
              role="group"
              aria-label="Seven Celestial Forces"
              className="flex items-center gap-1 shrink-0"
            >
              {CELESTIAL_FORCES.map((f) => {
                const active = config.activeForces.includes(f.id);
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => handleForceClick(f.id)}
                    aria-label={`${f.roman} ${f.name}`}
                    aria-pressed={active}
                    className={`px-2 sm:px-2.5 py-1.5 text-[10px] sm:text-[11px] font-mono-tech tracking-[0.08em] border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'border-[#D4AF6A]/75 bg-[#D4AF6A]/15 text-[#F2D59B]'
                        : 'border-[#EAECEF]/12 bg-transparent text-[#EAECEF]/65 hover:text-[#EAECEF] hover:border-[#EAECEF]/28'
                    }`}
                  >
                    <span className="text-[#EAECEF]/40 mr-1">{f.roman}</span>
                    {f.name}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 shrink-0 pl-2 border-l border-[#EAECEF]/10">
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...config,
                    combineMode: !config.combineMode,
                    activeForces: config.combineMode
                      ? [config.activeForces[0] ?? 'solaris']
                      : config.activeForces,
                  })
                }
                aria-pressed={config.combineMode}
                className={`flex items-center gap-1 px-2 py-1.5 text-[10px] font-mono-tech tracking-[0.1em] uppercase border transition-colors cursor-pointer whitespace-nowrap ${
                  config.combineMode
                    ? 'border-[#D4AF6A]/70 text-[#F2D59B] bg-[#D4AF6A]/14'
                    : 'border-[#EAECEF]/14 text-[#EAECEF]/65 hover:text-[#EAECEF]'
                }`}
              >
                <Layers className="w-3 h-3" />
                <span>Combine</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onChange({ ...config, show2027Sculpture: !config.show2027Sculpture })
                }
                aria-pressed={config.show2027Sculpture}
                className={`flex items-center gap-1 px-2 py-1.5 text-[10px] font-mono-tech tracking-[0.1em] uppercase border transition-colors cursor-pointer whitespace-nowrap ${
                  config.show2027Sculpture
                    ? 'border-[#D4AF6A]/70 text-[#F2D59B] bg-[#D4AF6A]/14'
                    : 'border-[#EAECEF]/14 text-[#EAECEF]/65 hover:text-[#EAECEF]'
                }`}
              >
                <Sparkles className="w-3 h-3" />
                <span>2027</span>
              </button>
            </div>
          </div>

          <div className="h-px bg-[#EAECEF]/10" />

          {/* Row 2: Field, Time, Morph Duration, Pointer Field, Seed & Quality */}
          <div className="grid grid-cols-2 lg:grid-cols-12 gap-2 sm:gap-2.5 items-center text-[10px] sm:text-[11px] font-mono-tech">
            {/* Field Intensity */}
            <div className="lg:col-span-2 flex items-center gap-1.5">
              <label htmlFor="exp-field" className="text-[#EAECEF]/55 whitespace-nowrap">
                FIELD
              </label>
              <input
                id="exp-field"
                type="range"
                aria-label="Field Intensity"
                min={0.1}
                max={2.2}
                step={0.05}
                value={config.fieldIntensity}
                onChange={(e) =>
                  onChange({ ...config, fieldIntensity: parseFloat(e.target.value) })
                }
                className="null-slider flex-1 min-w-0"
              />
              <span className="w-7 text-right text-[#EAECEF]/80 shrink-0">
                {config.fieldIntensity.toFixed(1)}
              </span>
            </div>

            {/* Time Scale */}
            <div className="lg:col-span-2 flex items-center gap-1.5">
              <label htmlFor="exp-time" className="text-[#EAECEF]/55 whitespace-nowrap">
                TIME
              </label>
              <input
                id="exp-time"
                type="range"
                aria-label="Time Scale"
                min={-2.0}
                max={3.0}
                step={0.1}
                value={config.timeScale}
                onChange={(e) =>
                  onChange({ ...config, timeScale: parseFloat(e.target.value) })
                }
                className="null-slider flex-1 min-w-0"
              />
              <span className="w-8 text-right text-[#EAECEF]/80 shrink-0">
                {config.timeScale.toFixed(1)}×
              </span>
            </div>

            {/* Metamorphosis Duration */}
            <div className="lg:col-span-2 flex items-center gap-1.5">
              <label htmlFor="exp-morph" className="text-[#EAECEF]/55 whitespace-nowrap">
                MORPH
              </label>
              <input
                id="exp-morph"
                type="range"
                aria-label="Transition Duration"
                min={1.0}
                max={7.0}
                step={0.2}
                value={config.transitionDuration}
                onChange={(e) =>
                  onChange({ ...config, transitionDuration: parseFloat(e.target.value) })
                }
                className="null-slider flex-1 min-w-0"
              />
              <span className="w-8 text-right text-[#EAECEF]/80 shrink-0">
                {config.transitionDuration.toFixed(1)}s
              </span>
            </div>

            {/* Particle Interaction Mode */}
            <div className="lg:col-span-3 flex items-center gap-1">
              <span className="hidden xl:inline text-[#EAECEF]/45 mr-1 text-[10px]">CURSOR</span>
              {interactions.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChange({ ...config, interactionMode: m.id })}
                  aria-pressed={config.interactionMode === m.id}
                  className={`px-1.5 sm:px-2 py-1 text-[10px] tracking-[0.06em] uppercase border transition-colors cursor-pointer whitespace-nowrap ${
                    config.interactionMode === m.id
                      ? 'border-[#EAECEF]/50 text-[#EAECEF] bg-[#EAECEF]/12'
                      : 'border-[#EAECEF]/12 text-[#EAECEF]/55 hover:text-[#EAECEF]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Deterministic Seed & Quality */}
            <div className="col-span-2 lg:col-span-3 flex items-center justify-end gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={handleRandomSeed}
                aria-label="Randomize Deterministic Seed"
                title="Generate new deterministic universe seed"
                className="flex items-center gap-1 px-2 py-1 border border-[#EAECEF]/14 text-[10px] text-[#EAECEF]/80 hover:border-[#D4AF6A]/60 hover:text-[#F2D59B] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Dices className="w-3 h-3" />
                <span>{formatSeedHex(config.seed)}</span>
              </button>

              <select
                aria-label="Render Quality Tier"
                value={qualityTier}
                onChange={(e) => onQualityChange(e.target.value as QualityTier)}
                className="bg-[#0B0B11] border border-[#EAECEF]/15 text-[#EAECEF]/80 text-[10px] uppercase tracking-[0.08em] px-1.5 py-1 cursor-pointer focus:outline-none focus:border-[#D4AF6A]"
              >
                {qualities.map((q) => (
                  <option key={q} value={q}>
                    {q.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

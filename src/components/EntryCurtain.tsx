import type { ExperienceMode } from '../engine/types';

interface EntryCurtainProps {
  onEnter: (mode: ExperienceMode, withAudio: boolean) => void;
}

export function EntryCurtain({ onEnter }: EntryCurtainProps) {
  return (
    <div
      className="fixed inset-0 z-30 flex flex-col items-center justify-between px-6 py-10 sm:py-14 pointer-events-auto transition-opacity duration-700"
      style={{
        background:
          'radial-gradient(circle at 50% 49%, rgba(3,3,5,0.68) 0%, rgba(3,3,5,0.58) 38%, rgba(3,3,5,0.88) 100%)',
      }}
    >
      <div className="text-[11px] font-mono-tech tracking-[0.28em] text-[#EAECEF]/70">
        CELESTIAL RITUAL · 2026 — 2027
      </div>

      <div className="flex flex-col items-center text-center max-w-xl">
        <h1
          className="font-display font-light text-5xl sm:text-7xl md:text-[84px] tracking-[0.26em] text-[#EAECEF] pl-[0.26em] leading-none"
          style={{ textShadow: '0 4px 28px rgba(3,3,5,0.95)' }}
        >
          NULL:2027
        </h1>
        <div className="w-16 h-px bg-[#D4AF6A]/75 my-6" />
        <p className="text-xs sm:text-sm tracking-[0.22em] text-[#EAECEF]/85 font-light">
          THE REBIRTH PROTOCOL
        </p>

        <div className="mt-10 flex flex-col sm:flex-row items-center gap-3.5">
          <button
            type="button"
            onClick={() => onEnter('cinematic', true)}
            className="min-w-[196px] px-8 py-3 border border-[#D4AF6A]/80 bg-[#07070B]/92 text-[#EAECEF] text-xs tracking-[0.22em] uppercase hover:bg-[#D4AF6A]/20 hover:border-[#F2D59B] transition-colors cursor-pointer whitespace-nowrap"
          >
            Enter Experience
          </button>
          <button
            type="button"
            onClick={() => onEnter('cinematic', false)}
            className="px-6 py-3 border border-[#EAECEF]/22 bg-[#07070B]/85 text-[#EAECEF]/85 hover:text-[#EAECEF] hover:border-[#EAECEF]/45 text-xs tracking-[0.18em] uppercase transition-colors cursor-pointer whitespace-nowrap"
          >
            Enter Silent
          </button>
        </div>

        <nav
          aria-label="Direct mode entry"
          className="mt-7 flex items-center gap-5 px-4 py-1.5 bg-[#07070B]/75 border border-[#EAECEF]/10 text-[11px] font-mono-tech tracking-[0.16em] text-[#EAECEF]/75"
        >
          <button
            type="button"
            onClick={() => onEnter('exploration', true)}
            className="hover:text-[#F2D59B] transition-colors cursor-pointer whitespace-nowrap"
          >
            Exploration
          </button>
          <span aria-hidden="true" className="text-[#EAECEF]/30">
            /
          </span>
          <button
            type="button"
            onClick={() => onEnter('code', true)}
            className="hover:text-[#F2D59B] transition-colors cursor-pointer whitespace-nowrap"
          >
            Code View
          </button>
        </nav>
      </div>

      <div className="text-[11px] font-mono-tech tracking-[0.18em] text-[#EAECEF]/55">
        REAL-TIME PROCEDURAL WEBGL · AUDIO RECOMMENDED
      </div>
    </div>
  );
}

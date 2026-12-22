import { useState } from 'react';
import { ChevronDownIcon, GamepadIcon, GlobeIcon, PaletteIcon, SparklesIcon } from './ui/icons.js';
import { SegmentedControl, Switch } from './ui/Primitives.js';

export interface GameConfigPanelProps {
  gameType: 'auto' | '2d' | '3d-prototype';
  onGameTypeChange: (next: 'auto' | '2d' | '3d-prototype') => void;
  mechanic: string;
  onMechanicChange: (next: string) => void;
  artStyle: string;
  onArtStyleChange: (next: string) => void;
  difficulty: 'easy' | 'medium' | 'hard';
  onDifficultyChange: (next: 'easy' | 'medium' | 'hard') => void;
  languageMode: 'en' | 'hi' | 'both';
  onLanguageModeChange: (next: 'en' | 'hi' | 'both') => void;
  audioEnabled: boolean;
  onAudioEnabledChange: (next: boolean) => void;
  animationEnabled: boolean;
  onAnimationEnabledChange: (next: boolean) => void;
  visualPolishEnabled: boolean;
  onVisualPolishEnabledChange: (next: boolean) => void;
}

const MECHANICS: Array<{ id: string; label: string; desc: string }> = [
  { id: 'auto', label: 'Auto Director', desc: 'AI chooses best fit' },
  { id: 'quiz', label: 'Quiz', desc: 'Timed trivia & streaks' },
  { id: 'guess', label: 'Guess', desc: 'Progressive clues' },
  { id: 'match', label: 'Match', desc: 'Memory & card pairs' },
  { id: 'dodge', label: 'Dodge', desc: 'Falling arcade reflex' },
  { id: 'stack', label: 'Stack', desc: 'Precision tower timing' },
  { id: 'draw', label: 'Draw', desc: 'Solo sketch prompt' },
];

const ART_STYLES: Array<{ id: string; label: string; colors: [string, string, string] }> = [
  { id: 'auto', label: 'Auto (AI)', colors: ['#0f172a', '#f59e0b', '#38bdf8'] },
  { id: 'cartoon', label: 'Cartoon', colors: ['#1e1b4b', '#f97316', '#facc15'] },
  { id: 'pixel', label: 'Pixel Art', colors: ['#090d16', '#22c55e', '#eab308'] },
  { id: 'minimalist', label: 'Minimal', colors: ['#f8fafc', '#0f172a', '#0284c7'] },
  { id: 'fantasy', label: 'Fantasy', colors: ['#1a1033', '#9333ea', '#f59e0b'] },
  { id: 'futuristic', label: 'Futuristic', colors: ['#020617', '#06b6d4', '#a855f7'] },
  { id: 'casual', label: 'Casual', colors: ['#0f172a', '#ea580c', '#0ea5e9'] },
];

function ConfigSection({
  title,
  icon,
  defaultOpen = true,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="config-group">
      <button
        type="button"
        className="config-group-head"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="row-wrap">
          {icon}
          <span>{title}</span>
        </span>
        <ChevronDownIcon
          size={15}
          style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 150ms ease' }}
        />
      </button>
      {open && <div className="config-group-body">{children}</div>}
    </div>
  );
}

export function GameConfigPanel(props: GameConfigPanelProps) {
  const activeMechanic =
    props.gameType === '3d-prototype'
      ? '3D Prototype (Three.js)'
      : (MECHANICS.find((m) => m.id === props.mechanic)?.label ?? props.mechanic);
  const activeArt = ART_STYLES.find((a) => a.id === props.artStyle)?.label ?? props.artStyle;
  const activeLang =
    props.languageMode === 'both' ? 'EN + HI' : props.languageMode === 'hi' ? 'Hindi' : 'English';

  return (
    <section className="panel create-config-sticky" aria-label="Game configuration">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Studio Configuration</h2>
          <p className="panel-subtitle">Tune engine, art direction, and specialist polish.</p>
        </div>
      </div>

      <div className="stack-sm">
        <ConfigSection title="Engine & Mechanic" icon={<GamepadIcon size={15} />}>
          <div>
            <span className="field-label">Engine Mode</span>
            <SegmentedControl
              ariaLabel="Game type"
              value={props.gameType}
              onChange={props.onGameTypeChange}
              options={[
                { value: 'auto', label: 'Auto (AI)' },
                { value: '2d', label: '2D Phaser' },
                { value: '3d-prototype', label: '3D Three.js' },
              ]}
            />
          </div>

          <div>
            <span className="field-label">Genre / Mechanic</span>
            <div className="mechanic-card-grid" role="radiogroup" aria-label="Game mechanic">
              {MECHANICS.map((m) => {
                const selected = props.gameType !== '3d-prototype' && props.mechanic === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={props.gameType === '3d-prototype'}
                    className={`mechanic-option-btn${selected ? ' selected' : ''}`}
                    onClick={() => props.onMechanicChange(m.id)}
                  >
                    <div>
                      <strong className="small-text" style={{ display: 'block' }}>
                        {m.label}
                      </strong>
                      <span className="caption-text muted">{m.desc}</span>
                    </div>
                  </button>
                );
              })}
            </div>
            {props.gameType === '3d-prototype' && (
              <p className="field-hint">3D mode uses the Three.js runtime.</p>
            )}
          </div>
        </ConfigSection>

        <ConfigSection title="Look & Sound" icon={<PaletteIcon size={15} />}>
          <div>
            <span className="field-label">Art Direction</span>
            <div className="swatch-grid" role="radiogroup" aria-label="Art style">
              {ART_STYLES.map((st) => {
                const selected = props.artStyle === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`swatch-card${selected ? ' selected' : ''}`}
                    onClick={() => props.onArtStyleChange(st.id)}
                  >
                    <div className="swatch-preview" aria-hidden="true">
                      <span style={{ background: st.colors[0] }} />
                      <span style={{ background: st.colors[1] }} />
                      <span style={{ background: st.colors[2] }} />
                    </div>
                    <span className="caption-text" style={{ fontWeight: 600 }}>
                      {st.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="stack-xs">
            <span className="field-label">Specialist Polish</span>
            <Switch
              label="Music & Sound Effects"
              hint="WebAudio SFX + looping BGM"
              checked={props.audioEnabled}
              onChange={props.onAudioEnabledChange}
            />
            <Switch
              label="Animations & Tweens"
              hint="Screen shake, pops & transitions"
              checked={props.animationEnabled}
              onChange={props.onAnimationEnabledChange}
            />
            <Switch
              label="Themed Backdrops & UI"
              hint="Layered scenes + SVG/FLUX sprites"
              checked={props.visualPolishEnabled}
              onChange={props.onVisualPolishEnabledChange}
            />
          </div>
        </ConfigSection>

        <ConfigSection title="Difficulty & Language" icon={<GlobeIcon size={15} />}>
          <div>
            <span className="field-label">Difficulty</span>
            <SegmentedControl
              ariaLabel="Difficulty"
              value={props.difficulty}
              onChange={props.onDifficultyChange}
              options={[
                { value: 'easy', label: 'Easy' },
                { value: 'medium', label: 'Medium' },
                { value: 'hard', label: 'Hard' },
              ]}
            />
          </div>

          <div>
            <span className="field-label">Language</span>
            <SegmentedControl
              ariaLabel="Language"
              value={props.languageMode}
              onChange={props.onLanguageModeChange}
              options={[
                { value: 'en', label: 'English' },
                { value: 'hi', label: 'Hindi' },
                { value: 'both', label: 'Both' },
              ]}
            />
          </div>
        </ConfigSection>

        <div className="summary-strip" aria-label="Selected build summary">
          <div className="row-wrap caption-text" style={{ fontWeight: 700, color: 'var(--accent)' }}>
            <SparklesIcon size={13} />
            <span>Build Summary</span>
          </div>
          <div className="row-wrap">
            <span className="badge">{activeMechanic}</span>
            <span className="badge">{activeArt}</span>
            <span className="badge">{props.difficulty}</span>
            <span className="badge">{activeLang}</span>
          </div>
        </div>
      </div>
    </section>
  );
}

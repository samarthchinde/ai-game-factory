import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { createProject, fetchTemplates, type TemplateSummary } from '../api.js';
import { Button } from '../components/ui/Button.js';
import {
  ChevronDownIcon,
  CpuIcon,
  GamepadIcon,
  GlobeIcon,
  HistoryIcon,
  LayersIcon,
  PaletteIcon,
  PlayIcon,
  RocketIcon,
  ShieldCheckIcon,
  SparklesIcon,
  MECHANIC_GRADIENTS,
  MechanicArt,
} from '../components/ui/icons.js';
import { useToast } from '../components/ui/Toast.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';

const STEPS = [
  {
    num: '01',
    title: 'Describe your idea',
    desc: 'Write a prompt in English or Hindi, choose a mechanic and art style, or pick a verified blueprint.',
    icon: <SparklesIcon size={18} />,
  },
  {
    num: '02',
    title: 'Specialist agents author GDL',
    desc: 'The Game Director and 3 specialist agents craft a strict, schema-validated GDL 1.0 specification.',
    icon: <CpuIcon size={18} />,
  },
  {
    num: '03',
    title: 'Deterministic build & QA',
    desc: 'A static Phaser 3 or Three.js HTML5 bundle is compiled and scored across 7 automated QA gates.',
    icon: <ShieldCheckIcon size={18} />,
  },
  {
    num: '04',
    title: 'Approve & export everywhere',
    desc: 'Playtest in an isolated sandbox, approve the version, and export ready-to-upload platform ZIPs.',
    icon: <RocketIcon size={18} />,
  },
];

const FEATURES = [
  {
    title: '6 2D Mechanics + 3D Prototype',
    desc: 'Quiz, Guess, Match, Dodge, Stack, Draw (Phaser 3) plus an experimental Three.js WebGL arena.',
    icon: <GamepadIcon size={18} />,
  },
  {
    title: 'Three Specialist Agents',
    desc: 'Dedicated Art & UI, Audio & Animation (WebAudio BGM/SFX), and Gameplay Polish agents.',
    icon: <PaletteIcon size={18} />,
  },
  {
    title: '7 Automated QA Gates',
    desc: 'Schema, semantic, SHA-256 integrity, safety/PII, asset rights, audio, and optional Playwright smoke tests.',
    icon: <ShieldCheckIcon size={18} />,
  },
  {
    title: 'Immutable Version History',
    desc: 'Every AI revision or manual JSON edit creates a new tracked version with diffing and one-click restore.',
    icon: <HistoryIcon size={18} />,
  },
  {
    title: 'English + Hindi Localization',
    desc: 'Generate single-language or bilingual EN + HI games with built-in in-game language switching.',
    icon: <GlobeIcon size={18} />,
  },
  {
    title: '100% Local & Private',
    desc: 'Runs on your machine via Unsloth, Ollama, llama.cpp, or offline Mock mode. Zero cloud lock-in.',
    icon: <CpuIcon size={18} />,
  },
];

const PLATFORMS = [
  'Own Portal (Parivestra)',
  'Static Web (Netlify / Pages)',
  'itch.io HTML5',
  'Telegram Mini App',
  'Discord Activity',
  'CrazyGames Kit',
  'Poki Kit',
  'YouTube Playables Kit',
];

const FAQS = [
  {
    q: 'Does AI Game Factory generate raw JavaScript code?',
    a: 'No. AI agents write a strict GDL 1.0 JSON specification that is validated with Ajv and compiled deterministically with the prebuilt Phaser 3 / Three.js runtime. This prevents broken syntax and keeps builds safe.',
  },
  {
    q: 'Can I use the studio without a GPU or live LLM?',
    a: 'Yes. All 8 starter templates compile and play immediately with zero LLM calls, and setting LLM_PROVIDER=mock in .env enables full offline prompt-to-game generation.',
  },
  {
    q: 'How are generated games isolated during preview?',
    a: 'Compiled static builds are served from a separate origin (port 8788) with strict Content-Security-Policy headers and rendered inside a sandboxed iframe.',
  },
  {
    q: 'Are generated assets safe for commercial publishing?',
    a: 'Procedural SVG sprites and WebAudio tracks carry CC0-1.0 provenance logged in the assets table. Optional FLUX.2-klein-4B images are tracked separately with rights notices before export.',
  },
];

export function LandingPage() {
  useDocumentTitle('Game Creation Studio');
  const navigate = useNavigate();
  const { notify } = useToast();
  const [templates, setTemplates] = useState<TemplateSummary[]>([]);
  const [launchingId, setLaunchingId] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    let cancelled = false;
    fetchTemplates()
      .then((res) => {
        if (!cancelled) setTemplates(res.templates);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleLaunchTemplate(tpl: TemplateSummary) {
    setLaunchingId(tpl.id);
    try {
      const res = await createProject({ templateId: tpl.id });
      notify({ title: `Launched "${tpl.name}"`, tone: 'ok' });
      navigate(`/projects/${res.project.id}?job=${res.jobId}`);
    } catch (err) {
      notify({
        title: 'Unable to launch template',
        description: err instanceof Error ? err.message : 'Check that the backend API is running.',
        tone: 'err',
      });
    } finally {
      setLaunchingId(null);
    }
  }

  return (
    <div className="landing-wrap page-enter">
      {/* Hero */}
      <section className="landing-hero">
        <div className="landing-hero-grid">
          <div>
            <span className="landing-eyebrow">
              <SparklesIcon size={14} />
              <span>Local-First Spec-Driven AI Game Studio</span>
            </span>
            <h1 className="landing-headline">
              Describe a game.{' '}
              <span className="landing-headline-accent">Play it in minutes.</span>
            </h1>
            <p className="landing-sub">
              Turn plain-language prompts into validated, QA-scored HTML5 games. Powered by a Game
              Director, three specialist agents, deterministic Phaser 3 &amp; Three.js compilation,
              and one-click multi-platform export — running completely on your machine.
            </p>
            <div className="row-wrap">
              <Link to="/create" className="btn btn-lg">
                <SparklesIcon size={17} />
                <span>Start Creating</span>
              </Link>
              <Link to="/create#templates" className="btn btn-secondary btn-lg">
                <LayersIcon size={17} />
                <span>Browse Templates</span>
              </Link>
            </div>

            <div className="landing-metrics-row">
              <div>
                <span className="landing-metric-num">7</span>
                <span className="caption-text muted">2D &amp; 3D Mechanics</span>
              </div>
              <div>
                <span className="landing-metric-num">7 Gates</span>
                <span className="caption-text muted">Automated QA Scoring</span>
              </div>
              <div>
                <span className="landing-metric-num">8 Targets</span>
                <span className="caption-text muted">Platform ZIP Exporters</span>
              </div>
            </div>
          </div>

          <div className="hero-visual-card" aria-label="Studio pipeline preview">
            <div className="hero-visual-bar">
              <div className="hero-dots" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
              <span className="mono caption-text">studio://pipeline/live</span>
              <span className="badge tone-ok">QA 98/100</span>
            </div>
            <div className="hero-visual-body">
              <div className="row-between">
                <div>
                  <strong className="small-text">Neon Space Dodge</strong>
                  <div className="caption-text muted">Phaser 3 · Futuristic · EN + HI</div>
                </div>
                <span className="badge">v1 · 1.9 MB</span>
              </div>

              <div className="hero-stage-list">
                <div className="hero-stage-pill">
                  <span>1. Game Director Plan</span>
                  <span className="badge tone-ok">Done · 2.1s</span>
                </div>
                <div className="hero-stage-pill">
                  <span>2. Art, Audio &amp; Gameplay Agents</span>
                  <span className="badge tone-ok">6 Assets</span>
                </div>
                <div className="hero-stage-pill">
                  <span>3. Deterministic Phaser Build</span>
                  <span className="badge tone-ok">SHA-256 Verified</span>
                </div>
                <div className="hero-stage-pill">
                  <span>4. Automated QA Gates</span>
                  <span className="badge tone-ok">Ready to Publish</span>
                </div>
              </div>

              <div className="row-between">
                <span className="caption-text subtle">Isolated Sandbox · :8788</span>
                <Link to="/create" className="btn btn-sm">
                  <PlayIcon size={13} />
                  <span>Build Yours</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="landing-section">
        <p className="section-kicker">Workflow</p>
        <h2 className="section-heading">From idea to publishable HTML5 in four stages</h2>
        <p className="muted">
          No brittle generated code. Every step is persisted, observable via live SSE, and backed by
          immutable versions.
        </p>

        <div className="steps-grid">
          {STEPS.map((s) => (
            <div key={s.num} className="feature-card">
              <div className="row-between">
                <div className="feature-icon-box">{s.icon}</div>
                <span className="mono caption-text subtle">{s.num}</span>
              </div>
              <strong>{s.title}</strong>
              <p className="muted small-text" style={{ margin: 0 }}>
                {s.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Feature Grid */}
      <section className="landing-section">
        <p className="section-kicker">Capabilities</p>
        <h2 className="section-heading">Everything a game factory needs out of the box</h2>
        <div className="feature-grid">
          {FEATURES.map((f) => (
            <div key={f.title} className="feature-card">
              <div className="feature-icon-box">{f.icon}</div>
              <strong>{f.title}</strong>
              <p className="muted small-text" style={{ margin: 0 }}>
                {f.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Templates Showcase */}
      {templates.length > 0 && (
        <section className="landing-section">
          <div className="row-between">
            <div>
              <p className="section-kicker">Instant Blueprints</p>
              <h2 className="section-heading">Launch a verified starter template</h2>
            </div>
            <Link to="/create#templates" className="btn btn-secondary btn-sm">
              View all {templates.length} templates
            </Link>
          </div>
          <div className="template-carousel">
            {templates.slice(0, 4).map((tpl) => (
              <div key={tpl.id} className="template-card">
                <div
                  className="template-thumb"
                  style={{
                    background:
                      MECHANIC_GRADIENTS[tpl.mechanic] ?? MECHANIC_GRADIENTS.quiz,
                  }}
                >
                  <MechanicArt mechanic={tpl.mechanic} className="template-art-bg" />
                  <div className="row-between">
                    <span className="badge">{tpl.mechanic}</span>
                    <span className="caption-text muted">{tpl.locales.join(' · ')}</span>
                  </div>
                </div>
                <div className="template-body">
                  <strong>{tpl.name}</strong>
                  <p className="muted small-text clamp-2" style={{ margin: 0, flex: 1 }}>
                    {tpl.description}
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={launchingId === tpl.id}
                    onClick={() => void handleLaunchTemplate(tpl)}
                  >
                    Launch Template
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Platforms & Local Models */}
      <section className="landing-section">
        <div className="panel">
          <p className="section-kicker">Distribution &amp; Privacy</p>
          <h2 className="section-heading">Ship to 8 platforms. Keep every model local.</h2>
          <p className="muted">
            Connect Unsloth, Ollama, or llama.cpp over OpenAI-compatible HTTP — or develop offline
            with Mock mode and procedural SVG/WebAudio assets.
          </p>
          <div className="platforms-strip">
            {PLATFORMS.map((p) => (
              <span key={p} className="platform-chip">
                <RocketIcon size={14} />
                <span>{p}</span>
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="landing-section">
        <p className="section-kicker">FAQ</p>
        <h2 className="section-heading">Common questions</h2>
        <div className="faq-list">
          {FAQS.map((item, idx) => {
            const expanded = openFaq === idx;
            return (
              <div key={item.q} className="faq-item">
                <button
                  type="button"
                  className="faq-trigger"
                  aria-expanded={expanded}
                  onClick={() => setOpenFaq(expanded ? null : idx)}
                >
                  <span>{item.q}</span>
                  <ChevronDownIcon
                    size={16}
                    style={{
                      transform: expanded ? 'rotate(180deg)' : 'none',
                      transition: 'transform 160ms ease',
                    }}
                  />
                </button>
                {expanded && <div className="faq-body">{item.a}</div>}
              </div>
            );
          })}
        </div>
      </section>

      {/* Final CTA */}
      <section className="landing-section">
        <div className="cta-band">
          <h2 className="section-heading">Ready to build your next playable game?</h2>
          <p className="muted" style={{ maxWidth: 480, margin: 0 }}>
            Jump into the Creator Studio, type a prompt or launch a starter template, and test your
            compiled game in seconds.
          </p>
          <div className="row-wrap">
            <Link to="/create" className="btn btn-lg">
              <SparklesIcon size={17} />
              <span>Open Create Studio</span>
            </Link>
            <Link to="/projects" className="btn btn-secondary btn-lg">
              <span>Browse My Projects</span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Link } from 'react-router-dom';
import { fetchDoctor, type DoctorResponse } from '../api.js';
import { LlmConnectionForm } from './LlmConnectionForm.js';
import { Button, CopyButton } from './ui/Button.js';
import { CpuIcon, RefreshIcon, SettingsIcon } from './ui/icons.js';

export type ModelCheckState =
  | { status: 'checking'; info: DoctorResponse | null; error: string | null }
  | { status: 'connected'; info: DoctorResponse; lastOkAt: string }
  | { status: 'disconnected'; info: DoctorResponse | null; reason: string; lastOkAt: string | null };

interface ModelStatusContextValue {
  state: ModelCheckState;
  refresh: () => Promise<void>;
  applyDoctor: (doc: DoctorResponse) => void;
}

const ModelStatusContext = createContext<ModelStatusContextValue | null>(null);

function useModelStatusInternal(): ModelStatusContextValue {
  const [state, setState] = useState<ModelCheckState>({
    status: 'checking',
    info: null,
    error: null,
  });

  const applyDoctor = useCallback((doc: DoctorResponse) => {
    if (doc.llmReachable) {
      setState({
        status: 'connected',
        info: doc,
        lastOkAt: doc.checkedAt || new Date().toISOString(),
      });
    } else {
      setState((prev) => ({
        status: 'disconnected',
        info: doc,
        reason: doc.llmError || 'Unable to reach the local LLM endpoint.',
        lastOkAt: prev.status === 'connected' ? prev.lastOkAt : null,
      }));
    }
  }, []);

  const refresh = useCallback(async () => {
    setState((prev) => ({
      status: 'checking',
      info: prev.info,
      error: null,
    }));
    try {
      const doc = await fetchDoctor();
      applyDoctor(doc);
    } catch (err) {
      setState((prev) => ({
        status: 'disconnected',
        info: prev.info,
        reason: err instanceof Error ? err.message : 'Unable to reach backend /api/doctor.',
        lastOkAt: prev.status === 'connected' ? prev.lastOkAt : null,
      }));
    }
  }, [applyDoctor]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 30_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  return useMemo(() => ({ state, refresh, applyDoctor }), [state, refresh, applyDoctor]);
}

export function ModelStatusProvider({ children }: { children: ReactNode }) {
  const value = useModelStatusInternal();
  return <ModelStatusContext.Provider value={value}>{children}</ModelStatusContext.Provider>;
}

export function useModelStatus(): ModelStatusContextValue {
  const ctx = useContext(ModelStatusContext);
  if (!ctx) {
    throw new Error('useModelStatus must be used inside ModelStatusProvider');
  }
  return ctx;
}

export function ModelStatusBar() {
  const ctx = useContext(ModelStatusContext);
  const fallback = useModelStatusInternal();
  const { state, refresh, applyDoctor } = ctx ?? fallback;

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const info = state.info;
  const providerName = info?.providerLabel ?? 'LLM';
  const statusLabel =
    state.status === 'connected'
      ? 'Connected'
      : state.status === 'checking'
        ? 'Checking...'
        : 'Offline';

  return (
    <div className="model-pill-anchor" ref={wrapRef}>
      <button
        type="button"
        className={`model-pill-btn state-${state.status}`}
        onClick={() => {
          setOpen((v) => {
            const next = !v;
            if (next && state.status === 'disconnected') {
              setEditing(true);
            }
            return next;
          });
        }}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Model connectivity status"
      >
        <span className="status-dot" aria-hidden="true" />
        <CpuIcon size={14} />
        <span>{providerName}</span>
        <span className="model-pill-sub">· {statusLabel}</span>
      </button>

      {open && (
        <div className="model-popover stack-sm" role="dialog" aria-label="Model connection details">
          <div className="row-between">
            <strong className="small-text">Local AI Model Status</strong>
            <span
              className={`badge ${
                state.status === 'connected'
                  ? 'tone-ok'
                  : state.status === 'disconnected'
                    ? 'tone-warn'
                    : ''
              }`}
            >
              Status:{' '}
              {state.status === 'connected'
                ? 'Connected'
                : state.status === 'checking'
                  ? 'Checking...'
                  : 'Disconnected'}
            </span>
          </div>

          <dl className="model-kv-grid" style={{ margin: 0 }}>
            <dt className="model-kv-key">Provider</dt>
            <dd className="model-kv-val">{info?.providerLabel ?? 'Checking...'}</dd>
            <dt className="model-kv-key">Model</dt>
            <dd className="model-kv-val">
              <code>{info?.mainModel ?? '...'}</code>
            </dd>
            <dt className="model-kv-key">Endpoint</dt>
            <dd className="model-kv-val row-wrap">
              <code>{info?.endpoint ?? '...'}</code>
              {info?.endpoint && <CopyButton text={info.endpoint} label="Copy" />}
            </dd>
            <dt className="model-kv-key">API Key</dt>
            <dd className="model-kv-val">
              {info?.provider === 'mock'
                ? 'Not required (Mock)'
                : info?.hasMainKey
                  ? 'Configured (hidden)'
                  : 'Not set'}
            </dd>
            {state.status === 'connected' && (
              <>
                <dt className="model-kv-key">Last check</dt>
                <dd className="model-kv-val muted">
                  {new Date(state.lastOkAt).toLocaleTimeString()}
                </dd>
              </>
            )}
          </dl>

          {state.status === 'disconnected' && (
            <div className="model-fix-box" style={{ marginBottom: 0 }}>
              <strong className="text-warn" style={{ display: 'block', marginBottom: 4 }}>
                {state.reason}
              </strong>
              <span>
                Enter your local endpoint &amp; API key below (or switch to Mock mode) to connect
                immediately — no server restart required.
              </span>
            </div>
          )}

          {editing ? (
            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 12 }}>
              <LlmConnectionForm
                doctor={info}
                compact
                onSaved={(updated) => {
                  applyDoctor(updated);
                  if (updated.llmReachable) {
                    setEditing(false);
                  }
                }}
              />
            </div>
          ) : (
            <div className="row-between">
              <div className="row-wrap">
                <Button
                  size="sm"
                  variant="secondary"
                  leftIcon={<SettingsIcon size={13} />}
                  onClick={() => setEditing(true)}
                >
                  Configure Key
                </Button>
                <Link to="/settings" className="chip-btn" onClick={() => setOpen(false)}>
                  Diagnostics
                </Link>
              </div>
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<RefreshIcon size={13} />}
                loading={state.status === 'checking'}
                onClick={() => void refresh()}
              >
                Refresh
              </Button>
            </div>
          )}

          {editing && (
            <div className="row-between" style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 10 }}>
              <Link to="/settings" className="chip-btn" onClick={() => setOpen(false)}>
                Full Settings
              </Link>
              <Button
                size="sm"
                variant="ghost"
                loading={state.status === 'checking'}
                leftIcon={<RefreshIcon size={13} />}
                onClick={() => void refresh()}
              >
                Refresh
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { fetchDoctor, type DoctorResponse } from '../api.js';

type ModelCheckState =
  | { status: 'checking'; info: DoctorResponse | null; error: string | null }
  | { status: 'connected'; info: DoctorResponse; lastOkAt: string }
  | { status: 'disconnected'; info: DoctorResponse | null; reason: string; lastOkAt: string | null };

export function ModelStatusBar() {
  const [state, setState] = useState<ModelCheckState>({
    status: 'checking',
    info: null,
    error: null,
  });

  const refresh = useCallback(async () => {
    setState((prev) => ({
      status: 'checking',
      info: prev.info,
      error: null,
    }));
    try {
      const doc = await fetchDoctor();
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
    } catch (err) {
      setState((prev) => ({
        status: 'disconnected',
        info: prev.info,
        reason: err instanceof Error ? err.message : 'Unable to reach backend /api/doctor.',
        lastOkAt: prev.status === 'connected' ? prev.lastOkAt : null,
      }));
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 30_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const info = state.info;
  const statusLabel =
    state.status === 'connected'
      ? 'Connected'
      : state.status === 'checking'
        ? 'Checking...'
        : 'Disconnected';

  return (
    <div className="model-status-bar" role="region" aria-label="Model connectivity status">
      <div className="model-status-inner">
        <div className="model-status-meta">
          <span className="model-status-title">MODEL STATUS</span>
          <span>
            <strong>Provider:</strong> {info?.providerLabel ?? 'Checking...'}
          </span>
          <span>
            <strong>Model:</strong> <code>{info?.mainModel ?? '...'}</code>
          </span>
          <span>
            <strong>Endpoint:</strong> <code>{info?.endpoint ?? '...'}</code>
          </span>
          <span className={`badge model-badge-${state.status}`}>
            Status: {statusLabel}
          </span>
          {state.status === 'connected' && (
            <span className="muted small-text">
              Last check: {new Date(state.lastOkAt).toLocaleTimeString()}
            </span>
          )}
          {state.status === 'disconnected' && (
            <span className="text-err small-text">Reason: {state.reason}</span>
          )}
        </div>
        <button
          type="button"
          className="chip-btn"
          onClick={() => void refresh()}
          disabled={state.status === 'checking'}
        >
          {state.status === 'checking' ? 'Checking...' : 'Refresh'}
        </button>
      </div>
    </div>
  );
}


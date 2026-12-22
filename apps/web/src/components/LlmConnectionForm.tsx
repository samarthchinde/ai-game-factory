import { useEffect, useState, type FormEvent } from 'react';
import {
  resetLlmSettings,
  saveLlmSettings,
  testLlmConnection,
  type DoctorResponse,
  type LlmTestResponse,
} from '../api.js';
import { Button } from './ui/Button.js';
import { CheckIcon, RefreshIcon } from './ui/icons.js';
import { SegmentedControl, Switch } from './ui/Primitives.js';
import { useToast } from './ui/Toast.js';

interface PresetSpec {
  id: string;
  label: string;
  provider: 'openai' | 'mock';
  baseUrl: string;
  model: string;
  defaultKeyPlaceholder: string;
}

const LOCAL_PRESETS: PresetSpec[] = [
  {
    id: 'unsloth',
    label: 'Unsloth (:8888)',
    provider: 'openai',
    baseUrl: 'http://localhost:8888/v1',
    model: 'unsloth/Qwen3.5-4B-GGUF',
    defaultKeyPlaceholder: 'Paste Unsloth key (e.g. sk-unsloth-...)',
  },
  {
    id: 'ollama',
    label: 'Ollama (:11434)',
    provider: 'openai',
    baseUrl: 'http://localhost:11434/v1',
    model: 'qwen3.5:4b',
    defaultKeyPlaceholder: 'Usually "ollama" or leave blank',
  },
  {
    id: 'llamacpp',
    label: 'llama.cpp (:8080)',
    provider: 'openai',
    baseUrl: 'http://localhost:8080/v1',
    model: 'local-model',
    defaultKeyPlaceholder: 'Optional local Bearer token',
  },
  {
    id: 'mock',
    label: 'Mock (Offline)',
    provider: 'mock',
    baseUrl: '',
    model: 'mock-qwen3.5',
    defaultKeyPlaceholder: 'No API key required',
  },
];

export interface LlmConnectionFormProps {
  doctor: DoctorResponse | null;
  compact?: boolean;
  onSaved: (updated: DoctorResponse) => void;
}

export function LlmConnectionForm({ doctor, compact = false, onSaved }: LlmConnectionFormProps) {
  const { notify } = useToast();

  const [provider, setProvider] = useState<'openai' | 'mock'>(
    doctor?.provider === 'mock' ? 'mock' : 'openai',
  );
  const [baseUrl, setBaseUrl] = useState(
    doctor?.mainUrl || (doctor?.endpoint && doctor.endpoint !== 'mock' ? `http://${doctor.endpoint}` : 'http://localhost:8888/v1'),
  );
  const [model, setModel] = useState(doctor?.mainModel || 'unsloth/Qwen3.5-4B-GGUF');
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);

  const [reviewEnabled, setReviewEnabled] = useState(Boolean(doctor?.reviewerIndependent));
  const [reviewUrl, setReviewUrl] = useState(doctor?.reviewUrl || '');
  const [reviewModel, setReviewModel] = useState(doctor?.reviewModel || '');
  const [reviewApiKey, setReviewApiKey] = useState('');

  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [testResult, setTestResult] = useState<LlmTestResponse | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!doctor) return;
    setProvider(doctor.provider === 'mock' ? 'mock' : 'openai');
    if (doctor.mainUrl) {
      setBaseUrl(doctor.mainUrl);
    } else if (doctor.endpoint && doctor.endpoint !== 'mock') {
      setBaseUrl(doctor.endpoint.startsWith('http') ? doctor.endpoint : `http://${doctor.endpoint}`);
    }
    if (doctor.mainModel) setModel(doctor.mainModel);
    setReviewEnabled(Boolean(doctor.reviewerIndependent));
    if (doctor.reviewUrl) setReviewUrl(doctor.reviewUrl);
    if (doctor.reviewModel) setReviewModel(doctor.reviewModel);
  }, [doctor]);

  function applyPreset(preset: PresetSpec) {
    setProvider(preset.provider);
    if (preset.baseUrl) setBaseUrl(preset.baseUrl);
    setModel(preset.model);
    setTestResult(null);
    setFormError(null);
  }

  async function handleTest() {
    setTesting(true);
    setFormError(null);
    setTestResult(null);
    try {
      const res = await testLlmConnection({
        provider,
        baseUrl: provider === 'openai' ? baseUrl.trim() : undefined,
        model: model.trim() || 'local-model',
        apiKey: apiKey.trim() || undefined,
        useSavedKey: true,
      });
      setTestResult(res);
      if (res.reachable && res.availableModels.length > 0 && !res.availableModels.includes(model.trim())) {
        setModel(res.availableModels[0]!);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Connection test failed');
    } finally {
      setTesting(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (provider === 'openai' && !baseUrl.trim()) {
      setFormError('Enter your local OpenAI-compatible Endpoint URL (e.g. http://localhost:8888/v1).');
      return;
    }
    if (!model.trim()) {
      setFormError('Enter a model identifier.');
      return;
    }

    setSaving(true);
    try {
      const updated = await saveLlmSettings({
        provider,
        baseUrl: provider === 'openai' ? baseUrl.trim() : undefined,
        model: model.trim(),
        apiKey: apiKey.trim() || undefined,
        keepExistingKey: true,
        ...(compact
          ? {}
          : {
              review: {
                enabled: reviewEnabled && provider === 'openai',
                baseUrl: reviewUrl.trim() || undefined,
                model: reviewModel.trim() || undefined,
                apiKey: reviewApiKey.trim() || undefined,
                keepExistingKey: true,
              },
            }),
      });
      setApiKey('');
      setReviewApiKey('');
      setTestResult(null);
      onSaved(updated);
      notify({
        title: updated.llmReachable
          ? `Connected to ${updated.providerLabel}`
          : 'LLM settings saved',
        description: updated.llmReachable
          ? `Active model: ${updated.mainModel}`
          : updated.llmError ?? 'Endpoint saved, but server is currently unreachable.',
        tone: updated.llmReachable ? 'ok' : 'warn',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save LLM settings';
      setFormError(msg);
      notify({ title: 'Could not save LLM settings', description: msg, tone: 'err' });
    } finally {
      setSaving(false);
    }
  }

  async function handleReset() {
    setResetting(true);
    setFormError(null);
    try {
      const updated = await resetLlmSettings();
      setApiKey('');
      setReviewApiKey('');
      setTestResult(null);
      onSaved(updated);
      notify({ title: 'Reset LLM configuration to .env defaults', tone: 'info' });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to reset settings');
    } finally {
      setResetting(false);
    }
  }

  const discoveredModels = Array.from(
    new Set([...(testResult?.availableModels ?? []), ...(doctor?.availableModels ?? [])]),
  );

  return (
    <form className="stack-sm" onSubmit={(e) => void handleSubmit(e)}>
      <div className="stack-xs">
        <span className="caption-text muted" style={{ fontWeight: 600 }}>
          Quick Local Presets
        </span>
        <div className="row-wrap">
          {LOCAL_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`chip-btn${
                provider === p.provider &&
                (p.provider === 'mock' || baseUrl.replace(/\/+$/, '') === p.baseUrl)
                  ? ' active-chip'
                  : ''
              }`}
              onClick={() => applyPreset(p)}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <span className="field-label">Provider Mode</span>
        <SegmentedControl
          ariaLabel="LLM Provider Mode"
          value={provider}
          onChange={(v) => {
            setProvider(v);
            setTestResult(null);
            setFormError(null);
          }}
          options={[
            { value: 'openai', label: 'Local OpenAI API' },
            { value: 'mock', label: 'Mock (Offline)' },
          ]}
        />
      </div>

      {provider === 'openai' && (
        <>
          <div>
            <label htmlFor={`llm-url-${compact ? 'pop' : 'page'}`} className="field-label">
              Local Endpoint URL
            </label>
            <input
              id={`llm-url-${compact ? 'pop' : 'page'}`}
              type="url"
              className="studio-input mono"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="http://localhost:8888/v1"
              required
            />
          </div>

          <div>
            <label htmlFor={`llm-key-${compact ? 'pop' : 'page'}`} className="field-label">
              Local API Key (Bearer Token)
            </label>
            <div className="secret-input-row">
              <input
                id={`llm-key-${compact ? 'pop' : 'page'}`}
                type={showKey ? 'text' : 'password'}
                className="studio-input mono"
                autoComplete="off"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={
                  doctor?.hasMainKey
                    ? 'Saved key on file — paste new key to replace'
                    : 'Paste your local API key (e.g. sk-unsloth-...)'
                }
              />
              <button
                type="button"
                className="chip-btn"
                onClick={() => setShowKey((s) => !s)}
                aria-label={showKey ? 'Hide API key' : 'Show API key'}
              >
                {showKey ? 'Hide' : 'Show'}
              </button>
            </div>
            <p className="field-hint">
              Stored locally in <code>data/llm-config.json</code> on this machine and never sent back
              to the browser.
            </p>
          </div>
        </>
      )}

      <div>
        <label htmlFor={`llm-model-${compact ? 'pop' : 'page'}`} className="field-label">
          Author Model Name
        </label>
        <input
          id={`llm-model-${compact ? 'pop' : 'page'}`}
          type="text"
          className="studio-input mono"
          value={model}
          onChange={(e) => setModel(e.target.value)}
          placeholder="unsloth/Qwen3.5-4B-GGUF"
          required
        />
        {discoveredModels.length > 0 && (
          <div className="row-wrap" style={{ marginTop: 6 }}>
            <span className="caption-text subtle">Detected:</span>
            {discoveredModels.slice(0, 5).map((m) => (
              <button
                key={m}
                type="button"
                className={`chip-btn${model === m ? ' active-chip' : ''}`}
                onClick={() => setModel(m)}
              >
                {m}
              </button>
            ))}
          </div>
        )}
      </div>

      {!compact && provider === 'openai' && (
        <div className="stack-sm">
          <Switch
            label="Use Independent Reviewer Model"
            hint="Optionally route AI Design Review to a second model (e.g. Phi-4-mini)"
            checked={reviewEnabled}
            onChange={setReviewEnabled}
          />
          {reviewEnabled && (
            <div className="diag-card stack-sm">
              <div>
                <label htmlFor="llm-review-url" className="field-label">
                  Reviewer Endpoint URL (optional)
                </label>
                <input
                  id="llm-review-url"
                  type="url"
                  className="studio-input mono"
                  value={reviewUrl}
                  onChange={(e) => setReviewUrl(e.target.value)}
                  placeholder={baseUrl || 'http://localhost:11434/v1'}
                />
              </div>
              <div>
                <label htmlFor="llm-review-model" className="field-label">
                  Reviewer Model Name
                </label>
                <input
                  id="llm-review-model"
                  type="text"
                  className="studio-input mono"
                  value={reviewModel}
                  onChange={(e) => setReviewModel(e.target.value)}
                  placeholder="phi4-mini"
                />
              </div>
              <div>
                <label htmlFor="llm-review-key" className="field-label">
                  Reviewer API Key (optional)
                </label>
                <input
                  id="llm-review-key"
                  type="password"
                  className="studio-input mono"
                  autoComplete="off"
                  value={reviewApiKey}
                  onChange={(e) => setReviewApiKey(e.target.value)}
                  placeholder={
                    doctor?.hasReviewKey
                      ? 'Leave blank to keep existing reviewer key'
                      : 'Leave blank to reuse author API key'
                  }
                />
              </div>
            </div>
          )}
        </div>
      )}

      {testResult && (
        <div
          className={`banner ${testResult.reachable ? 'banner-ok' : 'banner-err'}`}
          role="status"
        >
          <span>
            {testResult.reachable
              ? `Connected in ${testResult.latencyMs}ms · ${testResult.availableModels.length} model(s) available`
              : testResult.error || 'Unable to reach endpoint'}
          </span>
        </div>
      )}

      {formError && (
        <p className="error-banner" role="alert">
          {formError}
        </p>
      )}

      <div className="row-between">
        <div className="row-wrap">
          <Button
            variant="secondary"
            size="sm"
            loading={testing}
            leftIcon={<RefreshIcon size={13} />}
            onClick={() => void handleTest()}
          >
            Test
          </Button>
          {doctor?.overrideActive && (
            <Button
              variant="ghost"
              size="sm"
              loading={resetting}
              onClick={() => void handleReset()}
            >
              Reset .env
            </Button>
          )}
        </div>
        <Button
          type="submit"
          size="sm"
          loading={saving}
          leftIcon={<CheckIcon size={13} />}
        >
          Save &amp; Connect
        </Button>
      </div>
    </form>
  );
}

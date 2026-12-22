import { useMemo } from 'react';
import { Button } from '../ui/Button.js';
import { CodeIcon } from '../ui/icons.js';

export function validateSpecText(rawText: string): string[] {
  const issues: string[] = [];
  try {
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return ['Spec must be a JSON object'];
    }
    if (parsed.gdlVersion !== '1.0') issues.push('gdlVersion must be "1.0"');
    if (!parsed.identity || typeof parsed.identity !== 'object') {
      issues.push('Missing identity section');
    }
    if (!parsed.mechanic || typeof parsed.mechanic !== 'object') {
      issues.push('Missing mechanic section');
    }
    if (!parsed.theme || typeof parsed.theme !== 'object') {
      issues.push('Missing theme section');
    }
  } catch (err) {
    issues.push(err instanceof Error ? err.message : 'Invalid JSON syntax');
  }
  return issues;
}

export interface SpecTabProps {
  specText: string;
  originalSpecText: string;
  savingSpec: boolean;
  serverError: string | null;
  onChangeSpecText: (next: string) => void;
  onSaveSpec: () => Promise<void>;
}

export function SpecTab({
  specText,
  originalSpecText,
  savingSpec,
  serverError,
  onChangeSpecText,
  onSaveSpec,
}: SpecTabProps) {
  const specIssues = useMemo(() => (specText ? validateSpecText(specText) : []), [specText]);
  const isDirty = specText !== originalSpecText;
  const lineCount = Math.max(18, specText.split('\n').length);

  function handleFormat() {
    try {
      const parsed = JSON.parse(specText);
      onChangeSpecText(JSON.stringify(parsed, null, 2));
    } catch {
      // validation errors already shown
    }
  }

  return (
    <div className="stack-sm">
      <div className="row-between">
        <div>
          <label htmlFor="spec-editor" className="field-label" style={{ marginBottom: 0 }}>
            GDL Spec JSON (editing creates a new immutable version)
          </label>
          <span className="caption-text muted">
            {isDirty ? 'Unsaved changes' : 'In sync with selected version'} · {lineCount} lines
          </span>
        </div>
        <div className="row-wrap">
          <Button variant="secondary" size="sm" leftIcon={<CodeIcon size={13} />} onClick={handleFormat}>
            Format JSON
          </Button>
          {isDirty && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onChangeSpecText(originalSpecText)}
            >
              Discard changes
            </Button>
          )}
        </div>
      </div>

      <div className="code-editor-shell">
        <div className="code-gutter" aria-hidden="true">
          {Array.from({ length: lineCount }, (_, i) => (
            <div key={i + 1}>{i + 1}</div>
          ))}
        </div>
        <textarea
          id="spec-editor"
          className="code-textarea"
          spellCheck={false}
          value={specText}
          onChange={(e) => onChangeSpecText(e.target.value)}
        />
      </div>

      {specIssues.length > 0 && (
        <ul className="error-banner" role="alert">
          {specIssues.map((iss) => (
            <li key={iss}>{iss}</li>
          ))}
        </ul>
      )}

      {serverError && (
        <p className="error-banner" role="alert">
          {serverError}
        </p>
      )}

      <div className="row-between">
        <span className="caption-text muted">
          {specIssues.length === 0 ? 'Valid GDL 1.0 structure' : `${specIssues.length} validation issue(s)`}
        </span>
        <Button
          loading={savingSpec}
          disabled={savingSpec || specIssues.length > 0}
          onClick={() => void onSaveSpec()}
        >
          {savingSpec ? 'Saving...' : 'Save as New Version'}
        </Button>
      </div>
    </div>
  );
}

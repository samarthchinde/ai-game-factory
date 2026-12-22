import { useState } from 'react';
import type { VersionItem } from '../../api.js';
import { Button } from '../ui/Button.js';
import { SparklesIcon } from '../ui/icons.js';

const SUGGESTIONS = [
  'Make the game harder and faster',
  'Switch to futuristic neon art style with arcade audio',
  'Add Hindi translations alongside English',
  'Add 3 more challenging items and boost streak bonus',
];

export interface RefineTabProps {
  versions: VersionItem[];
  revising: boolean;
  onRevise: (instruction: string) => Promise<void>;
}

export function RefineTab({ versions, revising, onRevise }: RefineTabProps) {
  const [instruction, setInstruction] = useState('');
  const agentRevisions = versions.filter((v) => v.source === 'agent' && v.parentVersionId !== null);

  async function handleApply() {
    const trimmed = instruction.trim();
    if (!trimmed) return;
    await onRevise(trimmed);
    setInstruction('');
  }

  return (
    <div className="stack-gap">
      <div>
        <label htmlFor="refine-input" className="field-label">
          Describe changes in plain words
        </label>
        <textarea
          id="refine-input"
          className="studio-textarea"
          placeholder="Example: Make it harder, switch palette to neon cyan, and change audio to arcade"
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
        />
        <div className="row-wrap" style={{ marginTop: 8 }}>
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              className="chip-btn"
              onClick={() => setInstruction(s)}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      <div className="row-between">
        <span className="caption-text muted">
          Revisions create a new immutable version and re-run compilation + QA.
        </span>
        <Button
          loading={revising}
          disabled={!instruction.trim()}
          leftIcon={<SparklesIcon size={14} />}
          onClick={() => void handleApply()}
        >
          {revising ? 'Revising...' : 'Apply Refinement'}
        </Button>
      </div>

      {agentRevisions.length > 0 && (
        <div className="stack-xs">
          <strong className="small-text">Past AI Revisions ({agentRevisions.length})</strong>
          {agentRevisions.map((v) => (
            <div key={v.id} className="gate-card row-between">
              <span className="small-text">
                <strong>v{v.number}</strong> · Agent revision
              </span>
              <span className="caption-text muted">
                {v.createdAt ? new Date(v.createdAt).toLocaleString() : ''}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

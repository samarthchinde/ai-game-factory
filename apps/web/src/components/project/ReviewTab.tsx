import { useMemo, useState } from 'react';
import type { ReviewItem } from '../../api.js';
import { Button } from '../ui/Button.js';
import { CheckIcon } from '../ui/icons.js';
import { ConfirmDialog } from '../ui/Modal.js';
import { StatusPill } from '../ui/StatusPill.js';

export interface ReviewTabProps {
  reviews: ReviewItem[];
  submitting: boolean;
  onSubmitReview: (decision: 'approve' | 'changes_requested', notes: string) => Promise<void>;
}

export function ReviewTab({ reviews, submitting, onSubmitReview }: ReviewTabProps) {
  const [notes, setNotes] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);

  const aiReview = useMemo(() => {
    const found = reviews.find((r) => r.decision === 'ai_review');
    if (!found?.notes) return null;
    try {
      return JSON.parse(found.notes) as {
        score: number;
        strengths: string[];
        problems: string[];
        suggestions: string[];
        reviewerIndependent?: boolean;
      };
    } catch {
      return null;
    }
  }, [reviews]);

  const humanReviews = reviews.filter((r) => r.decision !== 'ai_review');

  async function handleConfirmApprove() {
    setConfirmOpen(false);
    await onSubmitReview('approve', notes);
    setNotes('');
  }

  return (
    <div className="stack-gap">
      {aiReview && (
        <div className="panel panel-elevated stack-sm">
          <div className="row-between">
            <strong className="small-text">AI Design Review</strong>
            <div className="row-wrap">
              <span className="badge tone-ok">
                {Math.round(aiReview.score * 10)}/100 ({aiReview.score}/10)
              </span>
              {aiReview.reviewerIndependent === false && (
                <span className="badge tone-warn">Shared model</span>
              )}
            </div>
          </div>

          {aiReview.reviewerIndependent === false && (
            <p className="caption-text muted" style={{ margin: 0 }}>
              Reviewer used the same model as the author. Configure <code>LLM_REVIEW_URL</code> in{' '}
              <code>.env</code> for an independent reviewer.
            </p>
          )}

          <div className="diag-card-grid">
            <div className="diag-card">
              <strong className="caption-text text-ok">Strengths</strong>
              <ul className="small-text muted" style={{ margin: 0, paddingLeft: 16 }}>
                {aiReview.strengths.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </div>
            <div className="diag-card">
              <strong className="caption-text text-warn">Problems</strong>
              <ul className="small-text muted" style={{ margin: 0, paddingLeft: 16 }}>
                {aiReview.problems.length > 0 ? (
                  aiReview.problems.map((p) => <li key={p}>{p}</li>)
                ) : (
                  <li>None reported</li>
                )}
              </ul>
            </div>
            <div className="diag-card">
              <strong className="caption-text">Suggestions</strong>
              <ul className="small-text muted" style={{ margin: 0, paddingLeft: 16 }}>
                {aiReview.suggestions.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      <div className="stack-sm">
        <strong className="small-text">Human Approval Gate</strong>
        <textarea
          className="studio-textarea"
          rows={3}
          placeholder="Add review notes for your team or release log (optional)..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
        <div className="row-wrap">
          <Button
            loading={submitting}
            leftIcon={<CheckIcon size={14} />}
            onClick={() => setConfirmOpen(true)}
          >
            Approve Version
          </Button>
          <Button
            variant="secondary"
            disabled={submitting}
            onClick={() => {
              void onSubmitReview('changes_requested', notes).then(() => setNotes(''));
            }}
          >
            Request Changes
          </Button>
        </div>
      </div>

      {humanReviews.length > 0 && (
        <div className="stack-xs">
          <strong className="small-text">Review History ({humanReviews.length})</strong>
          {humanReviews.map((r) => (
            <div key={r.id} className="gate-card">
              <div className="row-between">
                <div className="row-wrap">
                  <StatusPill status={r.decision} />
                  <span className="small-text">by <strong>{r.reviewer}</strong></span>
                </div>
                <span className="caption-text subtle">
                  {r.createdAt ? new Date(r.createdAt).toLocaleString() : ''}
                </span>
              </div>
              {r.notes && (
                <p className="muted small-text" style={{ margin: '6px 0 0' }}>
                  {r.notes}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title="Approve this version?"
        description="Approving marks this project as Approved and unlocks multi-platform ZIP exports."
        confirmLabel="Approve Version"
        loading={submitting}
        onConfirm={() => void handleConfirmApprove()}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}

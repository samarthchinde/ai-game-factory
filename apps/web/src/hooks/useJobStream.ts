import { useEffect, useState } from 'react';
import { fetchJob, getApiBaseUrl, type JobItem, type JobStepItem } from '../api.js';

export type SseStatus = 'idle' | 'connected' | 'reconnecting' | 'disconnected';

export function useJobStream(
  activeJobId: string | null,
  initialJob: JobItem | null,
  initialSteps: JobStepItem[],
  onTerminalStatus: (status: 'completed' | 'failed' | 'cancelled') => void,
) {
  const [job, setJob] = useState<JobItem | null>(initialJob);
  const [steps, setSteps] = useState<JobStepItem[]>(initialSteps);
  const [sseStatus, setSseStatus] = useState<SseStatus>('idle');

  useEffect(() => {
    if (initialJob && (!job || job.id !== initialJob.id)) {
      setJob(initialJob);
    }
  }, [initialJob, job]);

  useEffect(() => {
    if (initialSteps.length > 0 && steps.length === 0) {
      setSteps(initialSteps);
    }
  }, [initialSteps, steps.length]);

  useEffect(() => {
    if (!activeJobId) return;
    let closed = false;
    let notifiedTerminal = false;

    const notifyOnce = (status: string) => {
      if (notifiedTerminal) return;
      if (status === 'completed' || status === 'failed' || status === 'cancelled') {
        notifiedTerminal = true;
        onTerminalStatus(status);
      }
    };

    const handlePayload = (payload: {
      type: string;
      job?: JobItem;
      steps?: JobStepItem[];
      step?: JobStepItem;
      status?: string;
      error?: string | null;
    }) => {
      if (payload.type === 'snapshot') {
        if (payload.job) setJob(payload.job);
        if (payload.steps) setSteps(payload.steps);
      } else if (payload.type === 'step' && payload.step) {
        setSteps((prev) => {
          const idx = prev.findIndex((s) => s.name === payload.step!.name);
          if (idx === -1) return [...prev, payload.step!];
          const next = [...prev];
          next[idx] = payload.step!;
          return next;
        });
      } else if (payload.type === 'job') {
        setJob((prev) =>
          prev
            ? { ...prev, status: payload.status ?? prev.status, error: payload.error ?? prev.error }
            : prev,
        );
        if (payload.status) {
          notifyOnce(payload.status);
        }
      }
    };

    let activeEs: EventSource | null = null;
    let reconnectTimer: number | null = null;
    let pollTimer: number | null = null;
    let attempt = 0;

    const connectSse = () => {
      if (closed || typeof globalThis.EventSource === 'undefined') return;
      const es = new EventSource(
        `${getApiBaseUrl()}/api/jobs/${encodeURIComponent(activeJobId)}/events`,
        { withCredentials: true },
      );
      activeEs = es;

      es.onopen = () => {
        attempt = 0;
        if (!closed) setSseStatus('connected');
      };
      es.onmessage = (evt) => {
        if (closed) return;
        attempt = 0;
        setSseStatus('connected');
        try {
          handlePayload(JSON.parse(evt.data));
        } catch {
          // ignore malformed SSE chunk
        }
      };
      es.onerror = () => {
        es.close();
        if (closed) return;
        setSseStatus('reconnecting');
        void fetchJob(activeJobId)
          .then((res) => {
            if (closed) return;
            setJob(res.job);
            setSteps(res.steps);
            if (
              res.job.status === 'completed' ||
              res.job.status === 'failed' ||
              res.job.status === 'cancelled'
            ) {
              setSseStatus('idle');
              notifyOnce(res.job.status);
            } else {
              const delay = Math.min(5000, 1000 * Math.pow(2, attempt));
              attempt += 1;
              reconnectTimer = window.setTimeout(connectSse, delay);
            }
          })
          .catch(() => {
            if (closed) return;
            setSseStatus('disconnected');
            const delay = Math.min(5000, 1000 * Math.pow(2, attempt));
            attempt += 1;
            reconnectTimer = window.setTimeout(connectSse, delay);
          });
      };
    };

    if (typeof globalThis.EventSource !== 'undefined') {
      connectSse();
      pollTimer = window.setInterval(() => {
        if (closed) return;
        void fetchJob(activeJobId)
          .then((res) => {
            if (closed) return;
            setJob(res.job);
            setSteps(res.steps);
            if (
              res.job.status === 'completed' ||
              res.job.status === 'failed' ||
              res.job.status === 'cancelled'
            ) {
              setSseStatus('idle');
              notifyOnce(res.job.status);
            }
          })
          .catch(() => undefined);
      }, 5000);
      return () => {
        closed = true;
        activeEs?.close();
        if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
        if (pollTimer !== null) window.clearInterval(pollTimer);
      };
    }

    void fetchJob(activeJobId).then((res) => {
      if (!closed) {
        setJob(res.job);
        setSteps(res.steps);
      }
    });
    return () => {
      closed = true;
    };
  }, [activeJobId, onTerminalStatus]);

  return { job, setJob, steps, setSteps, sseStatus };
}

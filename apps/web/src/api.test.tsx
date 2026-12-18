// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getApiBaseUrl } from './api.js';
import { CommandPalette } from './components/CommandPalette.js';
import { ModelStatusBar } from './components/ModelStatusBar.js';
import { PipelineMonitor } from './components/PipelineMonitor.js';
import { StatusPill } from './components/ui/StatusPill.js';
import { Tabs } from './components/ui/Tabs.js';
import { ToastProvider, useToast } from './components/ui/Toast.js';
import { CreatePage } from './pages/CreatePage.js';
import { LandingPage } from './pages/LandingPage.js';
import { ProjectDetailPage } from './pages/ProjectDetailPage.js';

describe('apps/web UI', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('returns default API base URL', () => {
    expect(getApiBaseUrl()).toBe('http://localhost:8787');
  });

  it('maps raw backend statuses to human-readable labels in StatusPill', () => {
    render(
      <div>
        <StatusPill status="ready_for_review" />
        <StatusPill status="changes_requested" />
        <StatusPill status="approved" />
      </div>,
    );
    expect(screen.getByText('Ready for review')).toBeInTheDocument();
    expect(screen.getByText('Changes requested')).toBeInTheDocument();
    expect(screen.getByText('Approved')).toBeInTheDocument();
  });

  it('shows and dismisses toasts via ToastProvider', () => {
    function Trigger() {
      const { notify } = useToast();
      return (
        <button
          type="button"
          onClick={() => notify({ title: 'Saved v2', description: 'Build ready', tone: 'ok', durationMs: 0 })}
        >
          Trigger Toast
        </button>
      );
    }

    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Trigger Toast' }));
    expect(screen.getByText('Saved v2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }));
    expect(screen.queryByText('Saved v2')).not.toBeInTheDocument();
  });

  it('supports keyboard navigation across Tabs', () => {
    function Harness() {
      const [active, setActive] = useState<'one' | 'two' | 'three'>('one');
      return (
        <Tabs
          activeKey={active}
          onChange={setActive}
          items={[
            { key: 'one', label: 'One' },
            { key: 'two', label: 'Two' },
            { key: 'three', label: 'Three' },
          ]}
        />
      );
    }

    render(<Harness />);
    const tabOne = screen.getByRole('tab', { name: 'One' });
    tabOne.focus();
    fireEvent.keyDown(tabOne, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Two' })).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Two' }), { key: 'End' });
    expect(screen.getByRole('tab', { name: 'Three' })).toHaveAttribute('aria-selected', 'true');
  });

  it('opens CommandPalette, filters commands, and closes on Escape', () => {
    const onClose = vi.fn();
    render(
      <MemoryRouter>
        <CommandPalette
          open
          onClose={onClose}
          projects={[]}
          templates={[]}
          resolvedTheme="dark"
          onToggleTheme={() => undefined}
          onOpenShortcuts={() => undefined}
        />
      </MemoryRouter>,
    );

    const searchInput = screen.getByLabelText('Search commands');
    fireEvent.change(searchInput, { target: { value: 'Settings' } });
    expect(screen.getByText('Settings & Diagnostics')).toBeInTheDocument();
    fireEvent.keyDown(searchInput, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('navigates from LandingPage CTA to /create', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ templates: [] }), { status: 200 })),
    );

    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/create" element={<div>Create Studio Route</div>} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('link', { name: /Start Creating/i }));
    await waitFor(() => {
      expect(screen.getByText('Create Studio Route')).toBeInTheDocument();
    });
  });

  it('renders CreatePage, loads templates, and submits create project flow', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/api/templates')) {
        return new Response(
          JSON.stringify({
            templates: [
              { id: 'quiz', name: 'Quick Trivia Quiz', description: 'Trivia', mechanic: 'quiz', locales: ['en'] },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.endsWith('/api/projects') && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            project: { id: 'p-1', name: 'Indian Cities Quiz', prompt: 'Indian cities', status: 'generating', createdBy: 'local', createdAt: '', updatedAt: '' },
            jobId: 'j-1',
          }),
          { status: 201 },
        );
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter initialEntries={['/create']}>
        <Routes>
          <Route path="/create" element={<CreatePage />} />
          <Route path="/projects/:id" element={<div>Project Detail Route</div>} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Quick Trivia Quiz')).toBeInTheDocument();
    });

    const textarea = screen.getByLabelText('Game prompt');
    fireEvent.change(textarea, { target: { value: 'Quiz about Indian cities' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create game' }));

    await waitFor(() => {
      expect(screen.getByText('Project Detail Route')).toBeInTheDocument();
    });
  });

  it('validates spec JSON live in ProjectDetailPage Spec tab', async () => {
    const validSpec = {
      gdlVersion: '1.0',
      identity: { id: 'quiz-1', title: { en: 'Quiz' }, description: { en: 'Desc' }, locales: ['en'], ageRating: 'all' },
      mechanic: { type: 'quiz', params: { secondsPerQuestion: 20, shuffle: false } },
      theme: { palette: { primary: '#ea580c', accent: '#0284c7', background: '#0f172a', text: '#f8fafc' }, fontFamily: 'system-ui, -apple-system, sans-serif', emoji: { icon: '🎮' } },
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            project: { id: 'p-1', name: 'Quiz', prompt: 'Quiz', status: 'ready_for_review', createdBy: 'local', createdAt: '', updatedAt: '' },
            versions: [
              { id: 'v-1', projectId: 'p-1', number: 1, specJson: JSON.stringify(validSpec), parentVersionId: null, source: 'agent', listingJson: null, createdAt: '' },
            ],
            latestVersion: { id: 'v-1', projectId: 'p-1', number: 1, specJson: JSON.stringify(validSpec), parentVersionId: null, source: 'agent', listingJson: null, createdAt: '' },
            latestBuild: null,
            latestQa: null,
            reviews: [],
            jobs: [],
            latestJobSteps: [],
            playUrl: 'http://localhost:8788/play/p-1/1/',
          }),
          { status: 200 },
        ),
      ),
    );

    render(
      <MemoryRouter initialEntries={['/projects/p-1']}>
        <Routes>
          <Route path="/projects/:id" element={<ProjectDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'Spec' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('tab', { name: 'Spec' }));
    const editor = screen.getByLabelText(/GDL Spec JSON/i);
    fireEvent.change(editor, { target: { value: '{ invalid json' } });

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save as New Version' })).toBeDisabled();
  });

  it('renders ModelStatusBar compact pill and popover connected/disconnected states', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              provider: 'openai',
              providerLabel: 'Unsloth',
              endpoint: 'localhost:8888/v1',
              mainModel: 'unsloth/Qwen3.5-4B-GGUF',
              reviewModel: 'unsloth/Qwen3.5-4B-GGUF',
              reviewerIndependent: false,
              llmReachable: true,
              availableModels: ['unsloth/Qwen3.5-4B-GGUF'],
              llmError: null,
              checkedAt: '2026-12-15T05:00:00Z',
              playwrightInstalled: false,
              qaBrowser: 'off',
            }),
            { status: 200 },
          ),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              provider: 'openai',
              providerLabel: 'Unsloth',
              endpoint: 'localhost:8888/v1',
              mainModel: 'unsloth/Qwen3.5-4B-GGUF',
              reviewModel: 'unsloth/Qwen3.5-4B-GGUF',
              reviewerIndependent: false,
              llmReachable: false,
              availableModels: [],
              llmError: 'Unable to reach the local LLM endpoint.',
              checkedAt: '2026-12-15T05:01:00Z',
              playwrightInstalled: false,
              qaBrowser: 'off',
            }),
            { status: 200 },
          ),
        ),
    );

    render(
      <MemoryRouter>
        <ModelStatusBar />
      </MemoryRouter>,
    );

    const trigger = screen.getByRole('button', { name: 'Model connectivity status' });
    fireEvent.click(trigger);

    await waitFor(() => {
      expect(screen.getByText('Status: Connected')).toBeInTheDocument();
      expect(screen.getByText('localhost:8888/v1')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => {
      expect(screen.getByText('Status: Disconnected')).toBeInTheDocument();
      expect(screen.getByText(/Unable to reach the local LLM endpoint/)).toBeInTheDocument();
    });
  });

  it('allows manually entering a local API key in ModelStatusBar and connecting immediately', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/api/doctor')) {
        return new Response(
          JSON.stringify({
            provider: 'openai',
            providerLabel: 'Unsloth',
            endpoint: 'localhost:8888/v1',
            mainUrl: 'http://localhost:8888/v1',
            hasMainKey: false,
            mainModel: 'unsloth/Qwen3.5-4B-GGUF',
            reviewModel: 'unsloth/Qwen3.5-4B-GGUF',
            reviewerIndependent: false,
            llmReachable: false,
            availableModels: [],
            llmError: '401 Unauthorized',
            checkedAt: '2026-12-18T05:00:00Z',
            playwrightInstalled: false,
            qaBrowser: 'off',
          }),
          { status: 200 },
        );
      }
      if (url.endsWith('/api/settings/llm') && init?.method === 'PUT') {
        const body = JSON.parse(String(init.body)) as { apiKey?: string; baseUrl?: string };
        expect(body.apiKey).toBe('sk-unsloth-my-local-key');
        expect(body.baseUrl).toBe('http://localhost:8888/v1');
        return new Response(
          JSON.stringify({
            provider: 'openai',
            providerLabel: 'Unsloth',
            endpoint: 'localhost:8888/v1',
            mainUrl: 'http://localhost:8888/v1',
            hasMainKey: true,
            overrideActive: true,
            mainModel: 'unsloth/Qwen3.5-4B-GGUF',
            reviewModel: 'unsloth/Qwen3.5-4B-GGUF',
            reviewerIndependent: false,
            llmReachable: true,
            availableModels: ['unsloth/Qwen3.5-4B-GGUF'],
            llmError: null,
            checkedAt: '2026-12-18T05:01:00Z',
            playwrightInstalled: false,
            qaBrowser: 'off',
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter>
        <ModelStatusBar />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Offline/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Model connectivity status' }));

    const keyInput = await screen.findByLabelText(/Local API Key/i);
    fireEvent.change(keyInput, { target: { value: 'sk-unsloth-my-local-key' } });
    fireEvent.click(screen.getByRole('button', { name: /Save & Connect/i }));

    await waitFor(() => {
      expect(screen.getByText('Status: Connected')).toBeInTheDocument();
    });
  });

  it('renders all 12 stages in PipelineMonitor with failed state', () => {
    render(
      <MemoryRouter>
        <PipelineMonitor
          job={{
            id: 'j-1',
            projectId: 'p-1',
            kind: 'generate',
            status: 'failed',
            error: '[LLM_TIMEOUT @ content] Timed out',
            createdAt: '2026-12-15T05:00:00Z',
            finishedAt: '2026-12-15T05:01:00Z',
          }}
          steps={[
            {
              id: 's1',
              jobId: 'j-1',
              name: 'moderate_prompt',
              status: 'completed',
              attempts: 1,
              startedAt: '2026-12-15T05:00:00Z',
              finishedAt: '2026-12-15T05:00:01Z',
              detailJson: '{"ok":true}',
            },
            {
              id: 's2',
              jobId: 'j-1',
              name: 'director',
              status: 'completed',
              attempts: 1,
              startedAt: '2026-12-15T05:00:01Z',
              finishedAt: '2026-12-15T05:00:03Z',
              detailJson: '{"title":"Space Quiz","mechanic":"quiz"}',
            },
            {
              id: 's3',
              jobId: 'j-1',
              name: 'content',
              status: 'failed',
              attempts: 3,
              startedAt: '2026-12-15T05:00:03Z',
              finishedAt: '2026-12-15T05:01:00Z',
              detailJson: '{"category":"LLM_TIMEOUT","error":"Timed out"}',
            },
          ]}
          sseStatus="idle"
          onRetry={() => undefined}
          onCancel={() => undefined}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('1. Prompt Moderation')).toBeInTheDocument();
    expect(screen.getByText('12. Finalize Game')).toBeInTheDocument();
    expect(screen.getByText('[LLM_TIMEOUT] Timed out')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});

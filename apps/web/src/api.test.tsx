// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getApiBaseUrl } from './api.js';
import { CreatePage } from './pages/CreatePage.js';
import { ProjectDetailPage } from './pages/ProjectDetailPage.js';

describe('apps/web UI', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns default API base URL', () => {
    expect(getApiBaseUrl()).toBe('http://localhost:8787');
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
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<CreatePage />} />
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
          playUrl: 'http://localhost:8788/play/p-1/1/',
        }),
        { status: 200 },
      ),
    ),
  );

  render(
    <MemoryRouter initialEntries={ ['/projects/p-1']} >
  <Routes>
  <Route path="/projects/:id" element = {< ProjectDetailPage />} />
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
});

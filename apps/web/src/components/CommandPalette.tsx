import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { ProjectItem, TemplateSummary } from '../api.js';
import {
  GridIcon,
  HomeIcon,
  KeyboardIcon,
  MoonIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  SparklesIcon,
  SunIcon,
} from './ui/icons.js';
import { Kbd } from './ui/Primitives.js';

interface PaletteAction {
  id: string;
  group: 'Navigation' | 'Projects' | 'Templates' | 'Actions';
  label: string;
  subtitle?: string;
  icon: React.ReactNode;
  onSelect: () => void;
}

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  projects: ProjectItem[];
  templates: TemplateSummary[];
  resolvedTheme: 'dark' | 'light';
  onToggleTheme: () => void;
  onOpenShortcuts: () => void;
}

export function CommandPalette({
  open,
  onClose,
  projects,
  templates,
  resolvedTheme,
  onToggleTheme,
  onOpenShortcuts,
}: CommandPaletteProps) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIdx(0);
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  const actions = useMemo<PaletteAction[]>(() => {
    const list: PaletteAction[] = [
      {
        id: 'nav-home',
        group: 'Navigation',
        label: 'Home / Product Overview',
        subtitle: '/',
        icon: <HomeIcon size={15} />,
        onSelect: () => navigate('/'),
      },
      {
        id: 'nav-create',
        group: 'Navigation',
        label: 'Create New Game',
        subtitle: '/create',
        icon: <PlusIcon size={15} />,
        onSelect: () => navigate('/create'),
      },
      {
        id: 'nav-projects',
        group: 'Navigation',
        label: 'My Projects Library',
        subtitle: '/projects',
        icon: <GridIcon size={15} />,
        onSelect: () => navigate('/projects'),
      },
      {
        id: 'nav-settings',
        group: 'Navigation',
        label: 'Settings & Diagnostics',
        subtitle: '/settings',
        icon: <SettingsIcon size={15} />,
        onSelect: () => navigate('/settings'),
      },
      {
        id: 'act-theme',
        group: 'Actions',
        label: `Switch to ${resolvedTheme === 'dark' ? 'Light' : 'Dark'} Theme`,
        icon: resolvedTheme === 'dark' ? <SunIcon size={15} /> : <MoonIcon size={15} />,
        onSelect: onToggleTheme,
      },
      {
        id: 'act-shortcuts',
        group: 'Actions',
        label: 'View Keyboard Shortcuts',
        subtitle: '?',
        icon: <KeyboardIcon size={15} />,
        onSelect: onOpenShortcuts,
      },
    ];

    for (const p of projects.slice(0, 8)) {
      list.push({
        id: `proj-${p.id}`,
        group: 'Projects',
        label: p.name,
        subtitle: p.status.replace(/_/g, ' '),
        icon: <GridIcon size={15} />,
        onSelect: () => navigate(`/projects/${p.id}`),
      });
    }

    for (const t of templates) {
      list.push({
        id: `tpl-${t.id}`,
        group: 'Templates',
        label: t.name,
        subtitle: t.mechanic,
        icon: <SparklesIcon size={15} />,
        onSelect: () => navigate(`/create#templates`),
      });
    }

    return list;
  }, [navigate, projects, templates, resolvedTheme, onToggleTheme, onOpenShortcuts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        (a.subtitle?.toLowerCase().includes(q) ?? false) ||
        a.group.toLowerCase().includes(q),
    );
  }, [actions, query]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  if (!open) return null;

  const grouped = (['Navigation', 'Projects', 'Templates', 'Actions'] as const)
    .map((group) => ({ group, items: filtered.filter((a) => a.group === group) }))
    .filter((g) => g.items.length > 0);

  let runningIndex = -1;

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="palette-card"
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            setSelectedIdx((i) => (filtered.length > 0 ? (i + 1) % filtered.length : 0));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setSelectedIdx((i) =>
              filtered.length > 0 ? (i - 1 + filtered.length) % filtered.length : 0,
            );
          } else if (e.key === 'Enter' && filtered[selectedIdx]) {
            e.preventDefault();
            filtered[selectedIdx]!.onSelect();
            onClose();
          }
        }}
      >
        <div className="palette-search-row">
          <SearchIcon size={16} />
          <input
            ref={inputRef}
            type="text"
            className="palette-input"
            placeholder="Jump to a page, project, template, or action..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search commands"
          />
          <Kbd>Esc</Kbd>
        </div>

        <div className="palette-list" role="listbox" aria-label="Command results">
          {filtered.length === 0 ? (
            <p className="muted small-text" style={{ padding: '20px 12px', textAlign: 'center', margin: 0 }}>
              No matching commands found.
            </p>
          ) : (
            grouped.map((section) => (
              <div key={section.group}>
                <div className="palette-group-label">{section.group}</div>
                {section.items.map((item) => {
                  runningIndex += 1;
                  const idx = runningIndex;
                  const isSelected = idx === selectedIdx;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      className={`palette-item${isSelected ? ' selected' : ''}`}
                      onMouseEnter={() => setSelectedIdx(idx)}
                      onClick={() => {
                        item.onSelect();
                        onClose();
                      }}
                    >
                      <span className="row-wrap">
                        {item.icon}
                        <span>{item.label}</span>
                      </span>
                      {item.subtitle && <span className="caption-text subtle">{item.subtitle}</span>}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className="palette-footer">
          <span className="row-wrap">
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd>
            <span>Navigate</span>
            <Kbd>↵</Kbd>
            <span>Select</span>
          </span>
          <span>Ctrl / Cmd + K</span>
        </div>
      </div>
    </div>
  );
}

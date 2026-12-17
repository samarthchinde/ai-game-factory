import { useRef, type KeyboardEvent, type ReactNode } from 'react';

export interface TabOption<K extends string> {
  key: K;
  label: string;
  icon?: ReactNode;
  count?: number;
}

export interface TabsProps<K extends string> {
  items: Array<TabOption<K>>;
  activeKey: K;
  onChange: (key: K) => void;
  ariaLabel?: string;
}

export function Tabs<K extends string>({
  items,
  activeKey,
  onChange,
  ariaLabel = 'Workspace sections',
}: TabsProps<K>) {
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);

  function handleKeyDown(e: KeyboardEvent<HTMLButtonElement>, idx: number) {
    let nextIdx = idx;
    if (e.key === 'ArrowRight') {
      nextIdx = (idx + 1) % items.length;
    } else if (e.key === 'ArrowLeft') {
      nextIdx = (idx - 1 + items.length) % items.length;
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = items.length - 1;
    } else {
      return;
    }
    e.preventDefault();
    const target = items[nextIdx];
    if (target) {
      onChange(target.key);
      btnRefs.current[nextIdx]?.focus();
    }
  }

  return (
    <div className="tab-bar" role="tablist" aria-label={ariaLabel}>
      {items.map((item, idx) => {
        const active = item.key === activeKey;
        return (
          <button
            key={item.key}
            ref={(el) => {
              btnRefs.current[idx] = el;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            className={`tab-btn${active ? ' active' : ''}`}
            onClick={() => onChange(item.key)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
          >
            {item.icon}
            <span>{item.label}</span>
            {typeof item.count === 'number' && <span className="tab-count">{item.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

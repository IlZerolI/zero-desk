import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from './ui';

export interface PaletteCommand {
  id: string;
  group: string;
  label: string;
  hint?: string;
  keywords?: string;
  icon?: string;
  danger?: boolean;
  run: () => void;
}

export default function CommandPalette({ commands, onClose }: { commands: PaletteCommand[]; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const list = commands.filter((c) => {
      if (!terms.length) return true;
      const hay = `${c.group} ${c.label} ${c.hint || ''} ${c.keywords || ''}`.toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
    return list.slice(0, 80);
  }, [commands, query]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    setIndex(0);
  }, [query]);

  useEffect(() => {
    const el = listRef.current?.querySelector('.pal-item.active') as HTMLElement | null;
    if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest' });
  }, [index, filtered]);

  const runAt = (i: number) => {
    const c = filtered[i];
    if (!c) return;
    onClose();
    window.setTimeout(() => c.run(), 0);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setIndex((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setIndex((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      runAt(index);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  let lastGroup = '';
  return (
    <div className="modal-backdrop palette-backdrop" onMouseDown={onClose}>
      <div className="palette" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label="Command palette">
        <div className="palette-input-row">
          <Icon name="search" size={15} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Type a command, project, port or action…"
            spellCheck={false}
          />
          <kbd className="kbd">ESC</kbd>
        </div>
        <div className="palette-list" ref={listRef}>
          {filtered.length === 0 && (
            <div className="palette-empty">
              No command matches “{query.trim()}”. Try “git”, “port”, “open”, “theme” or a project name.
            </div>
          )}
          {filtered.map((c, i) => {
            const showGroup = c.group !== lastGroup;
            lastGroup = c.group;
            return (
              <React.Fragment key={c.id}>
                {showGroup && <div className="pal-group">{c.group}</div>}
                <button
                  className={`pal-item ${i === index ? 'active' : ''} ${c.danger ? 'danger' : ''}`}
                  onMouseEnter={() => setIndex(i)}
                  onClick={() => runAt(i)}
                >
                  <span className="pal-icon">
                    <Icon name={c.icon || 'bolt'} size={14} />
                  </span>
                  <span className="pal-label">{c.label}</span>
                  {c.hint && <span className="pal-hint">{c.hint}</span>}
                </button>
              </React.Fragment>
            );
          })}
        </div>
        <div className="palette-foot">
          <span>
            <kbd className="kbd">↑</kbd> <kbd className="kbd">↓</kbd> navigate
          </span>
          <span>
            <kbd className="kbd">ENTER</kbd> run
          </span>
          <span>
            <kbd className="kbd">Ctrl K</kbd> toggle
          </span>
          <span className="palette-count">
            {filtered.length} of {commands.length}
          </span>
        </div>
      </div>
    </div>
  );
}

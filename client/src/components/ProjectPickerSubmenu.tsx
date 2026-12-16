import React, { useMemo, useState } from 'react';
import { ChevronRight, FolderOutput, Search } from 'lucide-react';
import type { ProjectSummary } from '../types';

interface ProjectPickerSubmenuProps {
  label: string;
  projects: ProjectSummary[];
  onSelect: (projectId: string) => void;
  className?: string;
}

/**
 * Shared hover/click submenu for picking a destination project, with quick filtering
 * when there are 5 or more available projects.
 */
export const ProjectPickerSubmenu: React.FC<ProjectPickerSubmenuProps> = ({
  label,
  projects,
  onSelect,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const filteredProjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) => p.name.toLowerCase().includes(q) || p.id.toLowerCase().includes(q),
    );
  }, [projects, query]);

  if (projects.length === 0) return null;

  return (
    <div
      className={`relative ${className}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => {
        setOpen(false);
        setQuery('');
      }}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left transition-colors hover:bg-white/10 text-zinc-200 cursor-pointer"
      >
        <span className="flex items-center gap-2 min-w-0">
          <FolderOutput className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span className="truncate">{label}</span>
        </span>
        <span className="flex items-center gap-1 shrink-0">
          <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[10px] font-medium leading-none">
            {projects.length}
          </span>
          <ChevronRight className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
        </span>
      </button>

      {open && (
        <div className="absolute left-full top-0 ml-1 w-52 bg-[#252525] border border-white/15 rounded-xl shadow-2xl p-1 z-50">
          {projects.length >= 5 && (
            <div className="relative mb-1 px-1 pt-0.5">
              <Search className="w-3 h-3 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onClick={(e) => e.stopPropagation()}
                placeholder="Buscar proyecto..."
                className="w-full pl-6 pr-2 py-1 rounded-lg bg-black/40 border border-white/10 text-[11px] text-white placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400/60"
              />
            </div>
          )}
          <div className="max-h-52 overflow-y-auto">
            {filteredProjects.length === 0 ? (
              <div className="px-2.5 py-2 text-[11px] text-zinc-500 text-center">
                Sin coincidencias
              </div>
            ) : (
              filteredProjects.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    setQuery('');
                    onSelect(p.id);
                  }}
                  className="w-full flex items-center gap-2 text-left px-2.5 py-1.5 rounded-lg hover:bg-emerald-500/20 text-xs text-zinc-200 hover:text-white truncate cursor-pointer transition-colors"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                  <span className="truncate">{p.name}</span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

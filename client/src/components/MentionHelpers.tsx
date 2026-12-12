import React from 'react';

export function useDraftStorage(key: string): [string, (val: string) => void, () => void] {
  const [value, setValue] = React.useState<string>(() => {
    try {
      return localStorage.getItem(key) || '';
    } catch {
      return '';
    }
  });

  React.useEffect(() => {
    try {
      setValue(localStorage.getItem(key) || '');
    } catch {
      setValue('');
    }
  }, [key]);

  const setDraft = React.useCallback(
    (next: string) => {
      setValue(next);
      try {
        if (next) {
          localStorage.setItem(key, next);
        } else {
          localStorage.removeItem(key);
        }
      } catch {
        // ignore storage quota errors
      }
    },
    [key],
  );

  const clearDraft = React.useCallback(() => {
    setValue('');
    try {
      localStorage.removeItem(key);
    } catch {
      // ignore
    }
  }, [key]);

  return [value, setDraft, clearDraft];
}

export function getActiveMentionQuery(text: string): string | null {
  const match = text.match(/(?:^|\s)@([^\s@]*)$/);
  return match ? match[1] : null;
}

export function applyMentionSelection(text: string, authorName: string): string {
  return text.replace(/(^|\s)@([^\s@]*)$/, `$1@${authorName} `);
}

export function renderTextWithMentions(text: string): React.ReactNode {
  const parts = text.split(/(@[A-Za-zÀ-ÿ0-9_.-]+(?:\s[A-Za-zÀ-ÿ0-9_.-]+)?)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('@') && part.length > 1) {
      return (
        <span
          key={idx}
          className="inline-block px-1 py-0.2 rounded bg-blue-500/20 text-blue-300 font-medium"
        >
          {part}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

interface MentionDropdownProps {
  query: string | null;
  suggestions: string[];
  onSelect: (name: string) => void;
}

export const MentionDropdown: React.FC<MentionDropdownProps> = ({
  query,
  suggestions,
  onSelect,
}) => {
  if (query === null) return null;
  const filtered = suggestions.filter((name) =>
    name.toLowerCase().includes(query.toLowerCase()),
  );
  if (filtered.length === 0) return null;

  return (
    <div className="mb-1.5 bg-[#1e1e1e] border border-white/15 rounded-lg shadow-xl p-1 max-h-28 overflow-y-auto">
      <div className="px-2 py-0.5 text-[10px] text-zinc-500 uppercase tracking-wider">
        Mencionar
      </div>
      {filtered.map((name) => (
        <button
          key={name}
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            onSelect(name);
          }}
          className="w-full text-left px-2 py-1 rounded text-xs text-zinc-200 hover:bg-blue-600 hover:text-white cursor-pointer truncate"
        >
          @{name}
        </button>
      ))}
    </div>
  );
};

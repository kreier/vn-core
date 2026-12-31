import { useState } from 'react';
import { VN_CHAR_GROUPS } from '../lib/vietnamese';

interface DiacriticPadProps {
  onInsert: (char: string) => void;
  telexAssist: boolean;
  onToggleTelex: () => void;
  disabled?: boolean;
}

export function DiacriticPad({
  onInsert,
  telexAssist,
  onToggleTelex,
  disabled = false,
}: DiacriticPadProps) {
  const [activeGroup, setActiveGroup] = useState<string | null>(null);
  const selected = VN_CHAR_GROUPS.find((g) => g.label === activeGroup);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted dark:text-zinc-400">
          Diacritics quick bar
        </span>
        <button
          type="button"
          onClick={onToggleTelex}
          className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
            telexAssist
              ? 'bg-lacquer-100 text-lacquer-700 dark:bg-lacquer-700/30 dark:text-lacquer-200'
              : 'bg-zinc-200/70 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'
          }`}
        >
          Telex {telexAssist ? 'ON' : 'OFF'}
        </button>
      </div>

      {/* Expanded tone strip for selected vowel */}
      {selected && selected.chars.length > 1 && (
        <div className="animate-pop-in flex flex-wrap gap-1.5 rounded-xl bg-lacquer-50 p-2 dark:bg-obsidian-elev">
          <button
            type="button"
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onInsert(selected.label);
              setActiveGroup(null);
            }}
            className="flex h-10 min-w-10 items-center justify-center rounded-lg border border-zinc-200 bg-white px-2 text-lg font-semibold text-ink shadow-xs active:scale-95 dark:border-zinc-700 dark:bg-obsidian-card dark:text-zinc-100"
          >
            {selected.label}
          </button>
          {selected.chars.map((ch) => (
            <button
              key={ch}
              type="button"
              disabled={disabled}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onInsert(ch);
                setActiveGroup(null);
              }}
              className="flex h-10 min-w-10 items-center justify-center rounded-lg border border-lacquer-200 bg-white px-2 text-lg font-semibold text-lacquer-700 shadow-xs active:scale-95 dark:border-lacquer-700/50 dark:bg-obsidian-card dark:text-lacquer-200"
            >
              {ch}
            </button>
          ))}
        </div>
      )}

      {/* Compact single-row scrollable base vowel bar */}
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
        {VN_CHAR_GROUPS.map((group) => {
          const isOpen = activeGroup === group.label;
          return (
            <button
              key={group.label}
              type="button"
              disabled={disabled}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                if (group.chars.length === 1) {
                  onInsert(group.chars[0]);
                  setActiveGroup(null);
                } else {
                  setActiveGroup(isOpen ? null : group.label);
                }
              }}
              className={`flex h-10 min-w-10 shrink-0 items-center justify-center rounded-xl border text-base font-semibold transition active:scale-95 ${
                isOpen
                  ? 'border-lacquer-600 bg-lacquer-600 text-white shadow-sm'
                  : 'border-zinc-200/90 bg-white text-ink hover:border-lacquer-200 dark:border-zinc-700 dark:bg-obsidian-elev dark:text-zinc-100'
              }`}
            >
              {group.label}
            </button>
          );
        })}
      </div>

      {telexAssist && (
        <p className="text-[11px] leading-snug text-muted dark:text-zinc-500">
          Telex: <code className="font-semibold">aa</code>→â, <code className="font-semibold">aw</code>→ă,{' '}
          <code className="font-semibold">ee</code>→ê, <code className="font-semibold">oo</code>→ô,{' '}
          <code className="font-semibold">ow</code>→ơ, <code className="font-semibold">uw</code>→ư,{' '}
          <code className="font-semibold">dd</code>→đ · tones:{' '}
          <code className="font-semibold">s</code> sắc, <code className="font-semibold">f</code> huyền,{' '}
          <code className="font-semibold">r</code> hỏi, <code className="font-semibold">x</code> ngã,{' '}
          <code className="font-semibold">j</code> nặng
        </p>
      )}
    </div>
  );
}

import React, { useState } from 'react';
import { AlertTriangle, Keyboard } from 'lucide-react';
import { ShortcutStatusItem } from '../types/dragonland';

interface KeybindRecorderProps {
  label: string;
  description: string;
  value: string;
  status?: ShortcutStatusItem;
  accentColor: string;
  onChange: (nextAccelerator: string) => void;
}

const MODIFIER_KEYS = new Set([
  'Control',
  'Shift',
  'Alt',
  'Meta',
  'OS',
  'AltGraph',
]);

const CODE_TO_KEY: Record<string, string> = {
  Space: 'Space',
  Tab: 'Tab',
  Enter: 'Return',
  Backspace: 'Backspace',
  Delete: 'Delete',
  Insert: 'Insert',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backquote: '`',
};

function eventToElectronAccelerator(e: React.KeyboardEvent): string | null {
  if (MODIFIER_KEYS.has(e.key)) return null;

  const mods: string[] = [];
  if (e.ctrlKey) mods.push('Ctrl');
  if (e.altKey) mods.push('Alt');
  if (e.shiftKey) mods.push('Shift');
  if (e.metaKey) mods.push('Super');

  let mainKey = '';
  if (e.code.startsWith('Key') && e.code.length === 4) {
    mainKey = e.code.slice(3).toUpperCase();
  } else if (e.code.startsWith('Digit') && e.code.length === 6) {
    mainKey = e.code.slice(5);
  } else if (/^F\d{1,2}$/.test(e.code)) {
    mainKey = e.code;
  } else if (CODE_TO_KEY[e.code]) {
    mainKey = CODE_TO_KEY[e.code];
  } else if (e.key.length === 1 && !/\s/.test(e.key)) {
    mainKey = e.key.toUpperCase();
  }

  if (!mainKey) return null;
  const isFunctionKey = /^F\d{1,2}$/.test(mainKey);
  if (mods.length === 0 && !isFunctionKey) return null;

  return [...mods, mainKey].join('+');
}

export const KeybindRecorder: React.FC<KeybindRecorderProps> = ({
  label,
  description,
  value,
  status,
  accentColor,
  onChange,
}) => {
  const [isRecording, setIsRecording] = useState(false);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();

    if (!isRecording) return;

    if (
      e.key === 'Escape' &&
      !e.ctrlKey &&
      !e.altKey &&
      !e.shiftKey &&
      !e.metaKey
    ) {
      setIsRecording(false);
      return;
    }

    const acc = eventToElectronAccelerator(e);
    if (!acc) return;

    setIsRecording(false);
    onChange(acc);
  };

  const hasConflict = Boolean(status && !status.ok);

  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <div className="min-w-0 flex-1">
        <span className="block text-[10.5px] font-medium text-zinc-200 truncate">
          {label}
        </span>
        <span className="block text-[9.5px] text-zinc-500 truncate">
          {hasConflict ? (
            <span className="inline-flex items-center gap-1 text-amber-400">
              <AlertTriangle strokeWidth={2} className="w-2.5 h-2.5 shrink-0" />
              {status?.error || 'Konflik kombinasi tombol'}
            </span>
          ) : (
            description
          )}
        </span>
      </div>

      <button
        type="button"
        onClick={() => setIsRecording(true)}
        onBlur={() => setIsRecording(false)}
        onKeyDown={handleKeyDown}
        className={`min-w-[146px] px-2.5 py-1.5 rounded-lg border text-[10.5px] font-mono flex items-center justify-center gap-1.5 cursor-pointer transition-all shrink-0 outline-none ${
          isRecording
            ? 'text-white bg-white/[0.08]'
            : hasConflict
              ? 'border-amber-500/45 bg-amber-500/10 text-amber-200'
              : 'border-white/10 bg-white/[0.04] hover:bg-white/[0.08] text-zinc-100'
        }`}
        style={
          isRecording
            ? {
                borderColor: accentColor,
                boxShadow: `0 0 0 1px ${accentColor}55`,
              }
            : undefined
        }
      >
        <Keyboard strokeWidth={1.75} className="w-3 h-3 shrink-0 opacity-70" />
        <span className="truncate">
          {isRecording ? 'Tekan tombol...' : value}
        </span>
      </button>
    </div>
  );
};

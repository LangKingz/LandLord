import React, { useEffect, useState } from 'react';
import {
  Check,
  Moon,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { PomodoroMode, TodoItem } from '../types/dragonland';

const TODOS_STORAGE_KEY = 'dragonland_todos_v1';

function loadTodos(): TodoItem[] {
  try {
    const raw = window.localStorage.getItem(TODOS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (t): t is Partial<TodoItem> & { id: string; text: string } =>
          Boolean(t) && typeof t.id === 'string' && typeof t.text === 'string'
      )
      .map((t) => ({
        id: t.id,
        text: t.text,
        done: Boolean(t.done),
      }));
  } catch {
    return [];
  }
}

function formatTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

interface FocusSectionProps {
  accentColor: string;
  isLightSurface: boolean;
  glowMode: boolean;
  pomodoroMode: PomodoroMode;
  customMinutes: number;
  totalSeconds: number;
  secondsLeft: number;
  isRunning: boolean;
  isCompleted: boolean;
  onSelectPreset: (mode: PomodoroMode, minutesOverride?: number) => void;
  onToggleRunning: () => void;
  onResetTimer: () => void;
  onStartAndFocusMode: () => void;
}

export const FocusSection: React.FC<FocusSectionProps> = ({
  accentColor,
  isLightSurface,
  glowMode,
  pomodoroMode,
  customMinutes,
  totalSeconds,
  secondsLeft,
  isRunning,
  isCompleted,
  onSelectPreset,
  onToggleRunning,
  onResetTimer,
  onStartAndFocusMode,
}) => {
  const [todos, setTodos] = useState<TodoItem[]>(loadTodos);
  const [newTask, setNewTask] = useState('');
  const [customDraft, setCustomDraft] = useState(() => String(customMinutes));

  useEffect(() => {
    setCustomDraft(String(customMinutes));
  }, [customMinutes]);

  useEffect(() => {
    try {
      window.localStorage.setItem(TODOS_STORAGE_KEY, JSON.stringify(todos));
      window.dispatchEvent(new Event('dragonland-todos-updated'));
    } catch {
      // Ignore storage errors
    }
  }, [todos]);

  const handleAddTodo = (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const trimmed = newTask.trim();
    if (!trimmed) return;
    setTodos((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        text: trimmed,
        done: false,
      },
    ]);
    setNewTask('');
  };

  const commitCustomMinutes = (raw: string) => {
    const num = Number.parseInt(raw, 10);
    const clamped = Number.isFinite(num)
      ? Math.max(1, Math.min(180, num))
      : customMinutes;
    setCustomDraft(String(clamped));
    onSelectPreset('custom', clamped);
  };

  const handleCustomChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (!/^\d{0,3}$/.test(raw)) return;
    setCustomDraft(raw);
    if (raw === '') return;
    const num = Number.parseInt(raw, 10);
    if (Number.isFinite(num) && num >= 1 && num <= 180) {
      onSelectPreset('custom', num);
    }
  };

  const progressPct =
    totalSeconds > 0
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round(((totalSeconds - secondsLeft) / totalSeconds) * 100)
          )
        )
      : 0;

  const doneCount = todos.filter((t) => t.done).length;
  const textPrimary = isLightSurface ? 'text-slate-900' : 'text-white';
  const textSecondary = isLightSurface ? 'text-slate-600' : 'text-zinc-500';
  const divideBorder = isLightSurface ? 'border-slate-900/10' : 'border-white/10';
  const inputCls = isLightSurface
    ? 'bg-slate-900/5 text-slate-900 placeholder:text-slate-400'
    : 'bg-white/[0.05] text-white placeholder:text-white/30';

  const quickPresets: Array<{ id: PomodoroMode; label: string }> = [
    { id: 'focus-15', label: '15m' },
    { id: 'focus-25', label: '25m' },
    { id: 'focus-45', label: '45m' },
    { id: 'break', label: '5m Break' },
  ];

  return (
    <div
      className="grid grid-cols-[1.06fr_1fr] gap-3 w-full min-w-0 items-stretch"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Left: Pomodoro Timer */}
      <div className="flex flex-col justify-between gap-2 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <span
              className={`block text-[24px] font-semibold tabular-nums tracking-tight leading-none ${textPrimary}`}
            >
              {formatTimer(secondsLeft)}
            </span>
            <span
              className={`block text-[9.5px] mt-1 ${isCompleted ? 'font-medium' : textSecondary}`}
              style={isCompleted ? { color: accentColor } : undefined}
            >
              {isCompleted
                ? 'Selesai!'
                : isRunning
                  ? pomodoroMode === 'break'
                    ? 'Istirahat...'
                    : 'Sedang fokus'
                  : 'Siap mulai'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleRunning();
              }}
              aria-label={isRunning ? 'Pause timer' : 'Start timer'}
              title={isRunning ? 'Pause' : 'Start'}
              className="p-1 rounded-md cursor-pointer transition-transform hover:scale-110"
              style={{
                color: accentColor,
                filter:
                  glowMode && isRunning
                    ? `drop-shadow(0 0 6px ${accentColor})`
                    : undefined,
              }}
            >
              {isRunning ? (
                <Pause strokeWidth={1.75} className="w-4 h-4 fill-current" />
              ) : (
                <Play strokeWidth={1.75} className="w-4 h-4 fill-current" />
              )}
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onResetTimer();
              }}
              aria-label="Reset timer"
              title="Reset"
              className={`p-0.5 cursor-pointer transition-colors ${textSecondary} hover:text-white`}
            >
              <RotateCcw strokeWidth={1.75} className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onStartAndFocusMode();
              }}
              title="Jalankan & masuk Focus Mode"
              aria-label="Run in Focus Mode"
              className={`p-0.5 cursor-pointer transition-colors ${textSecondary} hover:text-white`}
            >
              <Moon strokeWidth={1.75} className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Thin Progress Line */}
        <div
          className={`h-[2.5px] rounded-full overflow-hidden ${
            isLightSurface ? 'bg-slate-900/12' : 'bg-white/10'
          }`}
        >
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${progressPct}%`,
              backgroundColor: accentColor,
              boxShadow: glowMode ? `0 0 6px ${accentColor}` : undefined,
            }}
          />
        </div>

        {/* Quick Presets + Custom Minutes */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-1">
            {quickPresets.map((preset) => {
              const active = pomodoroMode === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectPreset(preset.id)}
                  className={`px-1.5 py-0.5 rounded-md text-[9.5px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-white/10'
                      : `${textSecondary} hover:text-white`
                  }`}
                  style={
                    active
                      ? {
                          color: accentColor,
                          boxShadow: glowMode
                            ? `0 0 8px ${accentColor}33`
                            : undefined,
                        }
                      : undefined
                  }
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => commitCustomMinutes(customDraft)}
              className={`text-[9.5px] font-medium transition-colors cursor-pointer ${
                pomodoroMode === 'custom'
                  ? ''
                  : `${textSecondary} hover:text-white`
              }`}
              style={
                pomodoroMode === 'custom' ? { color: accentColor } : undefined
              }
            >
              Custom
            </button>
            <input
              type="text"
              inputMode="numeric"
              value={customDraft}
              onFocus={() => {
                if (pomodoroMode !== 'custom') {
                  onSelectPreset(
                    'custom',
                    Number.parseInt(customDraft, 10) || customMinutes
                  );
                }
              }}
              onChange={handleCustomChange}
              onBlur={() => commitCustomMinutes(customDraft)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitCustomMinutes(customDraft);
                }
              }}
              aria-label="Custom minutes"
              className={`w-10 text-center text-[10px] tabular-nums py-0.5 rounded-md outline-none ${inputCls}`}
            />
            <span className={`text-[9px] ${textSecondary}`}>mnt</span>
          </div>
        </div>
      </div>

      {/* Right: Quick To-Do List (persisted in localStorage) */}
      <div
        className={`border-l pl-3 flex flex-col justify-between gap-2 min-w-0 ${divideBorder}`}
      >
        <div className="flex items-center justify-between">
          <span className={`text-[10.5px] font-medium ${textPrimary}`}>
            To-Do
          </span>
          <span className={`text-[9.5px] tabular-nums ${textSecondary}`}>
            {doneCount}/{todos.length}
          </span>
        </div>

        <div className="dragonland-scroll h-[72px] overflow-y-auto space-y-1.5 pr-0.5">
          {todos.length === 0 ? (
            <p className={`text-[10px] py-2 ${textSecondary}`}>
              Belum ada tugas
            </p>
          ) : (
            todos.map((todo) => (
              <div key={todo.id} className="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={() =>
                    setTodos((prev) =>
                      prev.map((item) =>
                        item.id === todo.id
                          ? { ...item, done: !item.done }
                          : item
                      )
                    )
                  }
                  aria-label="Toggle task complete"
                  className="w-3.5 h-3.5 rounded-full flex items-center justify-center border shrink-0 cursor-pointer"
                  style={
                    todo.done
                      ? {
                          backgroundColor: accentColor,
                          borderColor: accentColor,
                        }
                      : {
                          borderColor: isLightSurface
                            ? 'rgba(15,23,42,0.25)'
                            : 'rgba(255,255,255,0.22)',
                        }
                  }
                >
                  {todo.done && (
                    <Check strokeWidth={2.2} className="w-2.5 h-2.5 text-white" />
                  )}
                </button>

                <span
                  className={`text-[10.5px] flex-1 min-w-0 truncate ${
                    todo.done ? `line-through ${textSecondary}` : textPrimary
                  }`}
                  title={todo.text}
                >
                  {todo.text}
                </span>

                <button
                  type="button"
                  onClick={() =>
                    setTodos((prev) =>
                      prev.filter((item) => item.id !== todo.id)
                    )
                  }
                  aria-label="Delete task"
                  className={`opacity-45 hover:opacity-100 hover:text-rose-400 cursor-pointer shrink-0 ${textSecondary}`}
                >
                  <Trash2 strokeWidth={1.75} className="w-3 h-3" />
                </button>
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleAddTodo} className="flex items-center gap-1">
          <input
            type="text"
            value={newTask}
            onChange={(e) => setNewTask(e.target.value)}
            placeholder="Tambah..."
            maxLength={55}
            className={`flex-1 min-w-0 text-[10px] px-2 py-1 rounded-lg outline-none ${inputCls}`}
          />
          <button
            type="submit"
            aria-label="Add task"
            className="p-0.5 cursor-pointer transition-transform hover:scale-110 shrink-0"
            style={{ color: accentColor }}
          >
            <Plus strokeWidth={2} className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};

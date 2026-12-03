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
    return parsed.filter(
      (t): t is TodoItem =>
        t && typeof t.id === 'string' && typeof t.text === 'string'
    );
  } catch {
    return [];
  }
}

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

interface FocusSectionProps {
  accentColor: string;
  isLightSurface: boolean;
  pomodoroMode: PomodoroMode;
  customMinutes: number;
  totalSeconds: number;
  secondsLeft: number;
  isRunning: boolean;
  onSelectPreset: (mode: PomodoroMode, minutesOverride?: number) => void;
  onToggleRunning: () => void;
  onResetTimer: () => void;
  onStartAndFocusMode: () => void;
}

export const FocusSection: React.FC<FocusSectionProps> = ({
  accentColor,
  isLightSurface,
  pomodoroMode,
  customMinutes,
  totalSeconds,
  secondsLeft,
  isRunning,
  onSelectPreset,
  onToggleRunning,
  onResetTimer,
  onStartAndFocusMode,
}) => {
  const [todos, setTodos] = useState<TodoItem[]>(loadTodos);
  const [newTask, setNewTask] = useState('');

  useEffect(() => {
    try {
      window.localStorage.setItem(TODOS_STORAGE_KEY, JSON.stringify(todos));
    } catch {
      // Ignore storage errors
    }
  }, [todos]);

  const handleAddTodo = (e: React.FormEvent) => {
    e.preventDefault();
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

  const progressPct =
    totalSeconds > 0
      ? Math.round(((totalSeconds - secondsLeft) / totalSeconds) * 100)
      : 0;

  const textPrimary = isLightSurface ? 'text-slate-900' : 'text-white';
  const textSecondary = isLightSurface ? 'text-slate-600' : 'text-zinc-500';
  const inputCls = isLightSurface
    ? 'bg-slate-900/5 text-slate-900 placeholder:text-slate-400'
    : 'bg-white/[0.04] text-white placeholder:text-white/30';

  return (
    <div
      className="flex flex-col justify-between gap-3 w-full min-w-0"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Top: Clean Pomodoro Countdown + Presets + Minimal Controls */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2.5">
            <span
              className={`text-[24px] font-semibold tabular-nums tracking-tight leading-none ${textPrimary}`}
            >
              {formatTimer(secondsLeft)}
            </span>

            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'focus', label: '25m' },
                  { id: 'break', label: '5m' },
                  { id: 'custom', label: 'Custom' },
                ] as const
              ).map((preset) => {
                const active = pomodoroMode === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onSelectPreset(preset.id)}
                    className={`text-[10px] font-medium transition-colors cursor-pointer ${
                      active ? '' : `${textSecondary} hover:text-white`
                    }`}
                    style={active ? { color: accentColor } : undefined}
                  >
                    {preset.label}
                  </button>
                );
              })}

              {pomodoroMode === 'custom' && (
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={customMinutes}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (Number.isFinite(val) && val >= 1 && val <= 120) {
                      onSelectPreset('custom', val);
                    }
                  }}
                  className={`w-9 text-center text-[9.5px] py-0.5 rounded outline-none ${inputCls}`}
                />
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleRunning}
              aria-label={isRunning ? 'Pause timer' : 'Start timer'}
              className={`cursor-pointer transition-transform hover:scale-110 ${textPrimary}`}
              style={{ color: accentColor }}
            >
              {isRunning ? (
                <Pause strokeWidth={1.75} className="w-4 h-4 fill-current" />
              ) : (
                <Play strokeWidth={1.75} className="w-4 h-4 fill-current" />
              )}
            </button>

            <button
              type="button"
              onClick={onResetTimer}
              aria-label="Reset timer"
              title="Reset timer"
              className={`cursor-pointer transition-colors ${textSecondary} hover:text-white`}
            >
              <RotateCcw strokeWidth={1.75} className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={onStartAndFocusMode}
              title="Jalankan & masuk Focus Mode"
              aria-label="Run in Focus Mode"
              className={`cursor-pointer transition-colors ${textSecondary} hover:text-white`}
            >
              <Moon strokeWidth={1.75} className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Minimal Progress Line */}
        <div
          className={`h-[2.5px] rounded-full overflow-hidden ${
            isLightSurface ? 'bg-slate-900/12' : 'bg-white/10'
          }`}
        >
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{ width: `${progressPct}%`, backgroundColor: accentColor }}
          />
        </div>
      </div>

      {/* Bottom: Airy Quick To-Do List (2-3 items) */}
      <div className="dragonland-scroll max-h-[60px] overflow-y-auto space-y-1.5 pr-0.5">
        {todos.length === 0 ? (
          <p className={`text-[11px] py-1 ${textSecondary}`}>
            Belum ada daftar tugas
          </p>
        ) : (
          todos.map((todo) => (
            <div key={todo.id} className="flex items-center gap-2">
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
                    : { borderColor: 'rgba(255,255,255,0.22)' }
                }
              >
                {todo.done && (
                  <Check strokeWidth={2} className="w-2.5 h-2.5 text-white" />
                )}
              </button>

              <span
                className={`text-[11px] flex-1 truncate ${
                  todo.done ? `line-through ${textSecondary}` : textPrimary
                }`}
                title={todo.text}
              >
                {todo.text}
              </span>

              <button
                type="button"
                onClick={() =>
                  setTodos((prev) => prev.filter((item) => item.id !== todo.id))
                }
                aria-label="Delete task"
                className={`opacity-45 hover:opacity-100 hover:text-rose-400 cursor-pointer ${textSecondary}`}
              >
                <Trash2 strokeWidth={1.75} className="w-3 h-3" />
              </button>
            </div>
          ))
        )}
      </div>

      {/* Minimal Add Task Input */}
      <form onSubmit={handleAddTodo} className="flex items-center gap-1.5">
        <input
          type="text"
          value={newTask}
          onChange={(e) => setNewTask(e.target.value)}
          placeholder="Tambah tugas..."
          maxLength={55}
          className={`flex-1 min-w-0 text-[10.5px] px-2.5 py-1 rounded-lg outline-none ${inputCls}`}
        />
        <button
          type="submit"
          aria-label="Add task"
          className="p-1 cursor-pointer transition-transform hover:scale-110"
          style={{ color: accentColor }}
        >
          <Plus strokeWidth={2} className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};

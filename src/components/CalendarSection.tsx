import React, { useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { formatDateKey } from '../hooks/useAgendaReminders';
import { AgendaItem } from '../types/dragonland';

interface CalendarSectionProps {
  now: Date;
  items: AgendaItem[];
  accentColor: string;
  isLightSurface: boolean;
  onAddAgenda: (dateKey: string, time: string, title: string) => void;
  onToggleAgenda: (id: string) => void;
  onDeleteAgenda: (id: string) => void;
}

export const CalendarSection: React.FC<CalendarSectionProps> = ({
  now,
  items,
  accentColor,
  isLightSurface,
  onAddAgenda,
  onToggleAgenda,
  onDeleteAgenda,
}) => {
  const todayKey = formatDateKey(now);
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);
  const [newTime, setNewTime] = useState('10:00');
  const [newTitle, setNewTitle] = useState('');

  // Clean 7-day horizontal week strip centered around current week + weekOffset
  const weekDays = useMemo(() => {
    const base = new Date(now);
    const dayOfWeek = (base.getDay() + 6) % 7; // Mon = 0 .. Sun = 6
    const monday = new Date(base);
    monday.setDate(base.getDate() - dayOfWeek + weekOffset * 7);

    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      return {
        dateKey: formatDateKey(d),
        dayNum: d.getDate(),
        shortName: d.toLocaleDateString([], { weekday: 'narrow' }),
      };
    });
  }, [now, weekOffset]);

  const datesWithAgenda = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      if (!item.done) set.add(item.dateKey);
    }
    return set;
  }, [items]);

  const selectedDayItems = useMemo(
    () => items.filter((item) => item.dateKey === selectedDateKey),
    [items, selectedDateKey]
  );

  const selectedLabel = useMemo(() => {
    const [y, m, d] = selectedDateKey.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString([], {
      weekday: 'long',
      day: 'numeric',
      month: 'short',
    });
  }, [selectedDateKey]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    onAddAgenda(selectedDateKey, newTime, newTitle);
    setNewTitle('');
  };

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
      {/* Top: Clean Date Title + Minimal Week Arrows */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => {
            setWeekOffset(0);
            setSelectedDateKey(todayKey);
          }}
          className={`text-[12.5px] font-medium tracking-tight cursor-pointer ${textPrimary}`}
          title="Kembali ke hari ini"
        >
          {selectedLabel}
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setWeekOffset((w) => w - 1)}
            aria-label="Previous week"
            className={`p-1 cursor-pointer transition-colors ${textSecondary} hover:text-white`}
          >
            <ChevronLeft strokeWidth={1.75} className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setWeekOffset((w) => w + 1)}
            aria-label="Next week"
            className={`p-1 cursor-pointer transition-colors ${textSecondary} hover:text-white`}
          >
            <ChevronRight strokeWidth={1.75} className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Minimal 7-Day Week Strip (no dense table) */}
      <div className="grid grid-cols-7 gap-1 text-center">
        {weekDays.map((day) => {
          const isSelected = day.dateKey === selectedDateKey;
          const isToday = day.dateKey === todayKey;
          const hasDot = datesWithAgenda.has(day.dateKey);

          return (
            <button
              key={day.dateKey}
              type="button"
              onClick={() => setSelectedDateKey(day.dateKey)}
              className="flex flex-col items-center gap-1 py-0.5 cursor-pointer group"
            >
              <span className={`text-[9px] uppercase ${textSecondary}`}>
                {day.shortName}
              </span>
              <span
                className={`relative w-6 h-6 rounded-full text-[11px] font-medium flex items-center justify-center transition-colors ${
                  isSelected
                    ? 'text-white font-semibold'
                    : isToday
                      ? textPrimary
                      : `${textSecondary} group-hover:text-white`
                }`}
                style={
                  isSelected
                    ? { backgroundColor: accentColor }
                    : isToday
                      ? { boxShadow: `inset 0 0 0 1px ${accentColor}` }
                      : undefined
                }
              >
                {day.dayNum}
                {hasDot && !isSelected && (
                  <span
                    className="absolute -bottom-1 w-1 h-1 rounded-full"
                    style={{ backgroundColor: accentColor }}
                  />
                )}
              </span>
            </button>
          );
        })}
      </div>

      {/* Airy Agenda List (2-3 clean lines) */}
      <div className="dragonland-scroll max-h-[54px] overflow-y-auto space-y-1.5 pr-0.5">
        {selectedDayItems.length === 0 ? (
          <p className={`text-[11px] py-1 ${textSecondary}`}>
            Tidak ada agenda hari ini
          </p>
        ) : (
          selectedDayItems.map((item) => (
            <div key={item.id} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onToggleAgenda(item.id)}
                aria-label="Toggle agenda done"
                className="w-3.5 h-3.5 rounded-full flex items-center justify-center border shrink-0 cursor-pointer"
                style={
                  item.done
                    ? {
                        backgroundColor: accentColor,
                        borderColor: accentColor,
                      }
                    : { borderColor: 'rgba(255,255,255,0.22)' }
                }
              >
                {item.done && (
                  <Check strokeWidth={2} className="w-2.5 h-2.5 text-white" />
                )}
              </button>

              <span
                className="text-[10px] font-mono tabular-nums shrink-0"
                style={{ color: accentColor }}
              >
                {item.time}
              </span>

              <span
                className={`text-[11px] flex-1 truncate ${
                  item.done ? `line-through ${textSecondary}` : textPrimary
                }`}
                title={item.title}
              >
                {item.title}
              </span>

              <button
                type="button"
                onClick={() => onDeleteAgenda(item.id)}
                aria-label="Delete agenda"
                className={`opacity-45 hover:opacity-100 hover:text-rose-400 cursor-pointer ${textSecondary}`}
              >
                <Trash2 strokeWidth={1.75} className="w-3 h-3" />
              </button>
            </div>
          ))
        )}
      </div>

      {/* Clean Borderless Add Row */}
      <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
        <input
          type="time"
          value={newTime}
          onChange={(e) => setNewTime(e.target.value)}
          aria-label="Reminder time"
          className={`w-[64px] text-[10px] px-1.5 py-1 rounded-lg outline-none ${inputCls}`}
        />
        <input
          type="text"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="Tambah agenda..."
          maxLength={45}
          className={`flex-1 min-w-0 text-[10.5px] px-2.5 py-1 rounded-lg outline-none ${inputCls}`}
        />
        <button
          type="submit"
          aria-label="Add agenda"
          className="p-1 cursor-pointer transition-transform hover:scale-110"
          style={{ color: accentColor }}
        >
          <Plus strokeWidth={2} className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};

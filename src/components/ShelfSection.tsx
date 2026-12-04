import React from 'react';
import { File, Folder, FolderOpen, Plus, Trash2, Upload, X } from 'lucide-react';
import { ShelfFileItem } from '../types/dragonland';

interface ShelfSectionProps {
  items: ShelfFileItem[];
  accentColor: string;
  isLightSurface: boolean;
  onAddItems: (picked: ShelfFileItem[]) => void;
  onRemoveItem: (filePath: string) => void;
  onClearAll: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb >= 100 ? 0 : 1)} MB`;
}

export const ShelfSection: React.FC<ShelfSectionProps> = ({
  items,
  accentColor,
  isLightSurface,
  onAddItems,
  onRemoveItem,
  onClearAll,
}) => {
  const textPrimary = isLightSurface ? 'text-slate-900' : 'text-white';
  const textSecondary = isLightSurface ? 'text-slate-600' : 'text-zinc-400';

  const handlePickFiles = async () => {
    const picked = await window.dragonland?.pickShelfFiles();
    if (picked && picked.length > 0) {
      onAddItems(picked);
    }
  };

  return (
    <div
      className="flex flex-col justify-between gap-2.5 w-full min-w-0"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <FolderOpen
            strokeWidth={1.75}
            className="w-3.5 h-3.5 shrink-0"
            style={{ color: accentColor }}
          />
          <span className={`text-[11.5px] font-semibold truncate ${textPrimary}`}>
            Quick File Shelf
          </span>
          {items.length > 0 && (
            <span
              className="px-1.5 py-0.5 rounded-full text-[9.5px] font-medium tabular-nums"
              style={{
                backgroundColor: `${accentColor}22`,
                color: accentColor,
              }}
            >
              {items.length}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void handlePickFiles()}
            className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-medium cursor-pointer transition-colors ${
              isLightSurface
                ? 'border-slate-900/12 bg-slate-900/5 hover:bg-slate-900/10 text-slate-800'
                : 'border-white/10 bg-white/[0.04] hover:bg-white/[0.08] text-zinc-200'
            }`}
          >
            <Plus strokeWidth={2} className="w-3 h-3" />
            Tambah
          </button>
          {items.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              title="Bersihkan Semua"
              aria-label="Bersihkan Semua"
              className={`p-1 rounded-lg border cursor-pointer transition-colors ${
                isLightSurface
                  ? 'border-slate-900/10 text-slate-500 hover:text-rose-600 hover:bg-rose-500/10'
                  : 'border-white/10 text-zinc-400 hover:text-rose-400 hover:bg-rose-500/15'
              }`}
            >
              <Trash2 strokeWidth={1.75} className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Drop Zone / File List */}
      {items.length === 0 ? (
        <button
          type="button"
          onClick={() => void handlePickFiles()}
          className={`h-[126px] rounded-xl border border-dashed flex flex-col items-center justify-center gap-1.5 px-4 text-center transition-colors cursor-pointer ${
            isLightSurface
              ? 'border-slate-900/20 bg-slate-900/[0.025] hover:bg-slate-900/[0.045]'
              : 'border-white/15 bg-white/[0.02] hover:bg-white/[0.045]'
          }`}
        >
          <Upload
            strokeWidth={1.65}
            className="w-5 h-5"
            style={{ color: accentColor }}
          />
          <p className={`text-[11px] font-medium ${textPrimary}`}>
            Seret file atau folder ke notch
          </p>
          <p className={`text-[9.5px] ${textSecondary}`}>
            Simpan sementara lalu tarik keluar ke aplikasi tujuan kapan saja.
          </p>
        </button>
      ) : (
        <div className="space-y-1.5">
          <div className="max-h-[112px] overflow-y-auto dragonland-scroll space-y-1 pr-0.5">
            {items.map((item) => (
              <div
                key={item.path}
                draggable
                onDragStart={(e) => {
                  e.preventDefault();
                  window.dragonland?.startFileDrag(item.path);
                }}
                title={`${item.name} — Seret keluar ke aplikasi lain`}
                className={`group flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border cursor-grab active:cursor-grabbing transition-colors ${
                  isLightSurface
                    ? 'border-slate-900/10 bg-slate-900/[0.03] hover:bg-slate-900/[0.06]'
                    : 'border-white/[0.07] bg-white/[0.03] hover:bg-white/[0.06]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  {item.iconDataUrl ? (
                    <img
                      src={item.iconDataUrl}
                      alt=""
                      draggable={false}
                      className="w-4 h-4 shrink-0 object-contain"
                    />
                  ) : item.isDirectory ? (
                    <Folder
                      strokeWidth={1.75}
                      className="w-4 h-4 shrink-0"
                      style={{ color: accentColor }}
                    />
                  ) : (
                    <File
                      strokeWidth={1.75}
                      className={`w-4 h-4 shrink-0 ${textSecondary}`}
                    />
                  )}
                  <span className={`text-[11px] font-medium truncate ${textPrimary}`}>
                    {item.name}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className={`text-[9.5px] tabular-nums ${textSecondary}`}>
                    {item.isDirectory
                      ? 'Folder'
                      : formatBytes(item.size)}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveItem(item.path);
                    }}
                    aria-label={`Hapus ${item.name}`}
                    className={`p-0.5 rounded opacity-60 hover:opacity-100 cursor-pointer transition-colors ${
                      isLightSurface
                        ? 'text-slate-500 hover:text-rose-600'
                        : 'text-zinc-400 hover:text-rose-400'
                    }`}
                  >
                    <X strokeWidth={2} className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <p className={`text-[9.5px] text-center ${textSecondary}`}>
            Tarik file dari daftar ini keluar ke aplikasi lain, atau jatuhkan file baru di atas.
          </p>
        </div>
      )}
    </div>
  );
};

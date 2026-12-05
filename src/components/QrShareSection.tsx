import React, { useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  ClipboardPaste,
  FileUp,
  Power,
  QrCode,
  Wifi,
  X,
} from 'lucide-react';
import { QrPickedFile, QrShareSessionResult } from '../types/dragonland';

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb >= 100 ? 0 : 1)} MB`;
}

interface QrShareSectionProps {
  accentColor: string;
  isLightSurface: boolean;
}

export const QrShareSection: React.FC<QrShareSectionProps> = ({
  accentColor,
  isLightSurface,
}) => {
  const [textInput, setTextInput] = useState('');
  const [pickedFile, setPickedFile] = useState<QrPickedFile | null>(null);
  const [session, setSession] = useState<QrShareSessionResult | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const mountedRef = useRef(true);

  // Auto-stop local HTTP server immediately when QR tab unmounts or notch collapses
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      void window.dragonland?.stopQrShare();
    };
  }, []);

  const handleStartShare = async (
    override?: { kind: 'text'; text: string } | { kind: 'file'; file: QrPickedFile }
  ) => {
    if (!window.dragonland || isStarting) return;

    const useFile = override?.kind === 'file' ? override.file : override ? null : pickedFile;
    const useText = override?.kind === 'text' ? override.text : textInput;

    if (!useFile && !useText.trim()) {
      setErrorMsg('Isi teks atau pilih file terlebih dahulu');
      return;
    }

    setIsStarting(true);
    setErrorMsg(null);
    try {
      const res = await window.dragonland.startQrShare(
        useFile
          ? { kind: 'file', filePath: useFile.path }
          : { kind: 'text', text: useText }
      );
      if (!mountedRef.current) {
        void window.dragonland.stopQrShare();
        return;
      }
      if (res.ok) {
        setSession(res);
        setErrorMsg(null);
      } else {
        setSession(null);
        setErrorMsg(res.error || 'Gagal membuat QR');
      }
    } catch {
      if (mountedRef.current) {
        setSession(null);
        setErrorMsg('Gagal menyalakan server lokal');
      }
    } finally {
      if (mountedRef.current) {
        setIsStarting(false);
      }
    }
  };

  const handleStopShare = async () => {
    await window.dragonland?.stopQrShare();
    if (mountedRef.current) {
      setSession(null);
      setErrorMsg(null);
    }
  };

  const handlePasteClipboard = async () => {
    let pasted = '';
    try {
      pasted = await navigator.clipboard.readText();
    } catch {
      const history = await window.dragonland?.getClipboardHistory();
      if (history && history.length > 0) {
        pasted = history[0].text;
      }
    }
    if (pasted.trim()) {
      setPickedFile(null);
      setTextInput(pasted);
      setErrorMsg(null);
    }
  };

  const handlePickFile = async () => {
    const file = await window.dragonland?.pickQrShareFile();
    if (!mountedRef.current || !file) return;
    setPickedFile(file);
    setErrorMsg(null);
  };

  const handleDropFile = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);

    const files = Array.from(e.dataTransfer?.files ?? []);
    if (files.length === 0) return;
    const first = files[0];
    const filePath = window.dragonland?.getPathForFile(first) ?? '';
    if (!filePath) return;

    const dropped: QrPickedFile = {
      path: filePath,
      name: first.name,
      size: first.size,
    };
    setPickedFile(dropped);
    setErrorMsg(null);
  };

  const textPrimary = isLightSurface ? 'text-slate-900' : 'text-white';
  const textSecondary = isLightSurface ? 'text-slate-600' : 'text-zinc-400';
  const boxCls = isLightSurface
    ? 'border-slate-900/12 bg-slate-900/[0.03]'
    : 'border-white/[0.08] bg-white/[0.03]';
  const btnCls = isLightSurface
    ? 'border-slate-900/10 bg-slate-900/[0.04] hover:bg-slate-900/[0.09] text-slate-700'
    : 'border-white/10 bg-white/[0.04] hover:bg-white/[0.09] text-zinc-300';

  return (
    <div
      className="grid grid-cols-[120px_1fr] gap-3 w-full min-w-0 items-stretch"
      onClick={(e) => e.stopPropagation()}
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!isDragOver) setIsDragOver(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        setIsDragOver(false);
      }}
      onDrop={handleDropFile}
    >
      {/* Left: Crisp QR Code Box */}
      <div
        className={`rounded-xl border flex flex-col items-center justify-center p-2 transition-colors ${
          session
            ? 'bg-white border-white/20 shadow-md'
            : isDragOver
              ? 'border-dashed'
              : boxCls
        }`}
        style={
          !session && isDragOver ? { borderColor: accentColor } : undefined
        }
      >
        {session ? (
          <QRCodeSVG
            value={session.url}
            size={102}
            bgColor="#FFFFFF"
            fgColor="#09090B"
            level="M"
            includeMargin={false}
          />
        ) : (
          <div className="flex flex-col items-center justify-center gap-1.5 text-center px-1">
            <QrCode
              strokeWidth={1.5}
              className="w-8 h-8 opacity-45"
              style={{ color: accentColor }}
            />
            <span className={`text-[9px] leading-tight ${textSecondary}`}>
              Scan dari HP di Wi-Fi sama
            </span>
          </div>
        )}
      </div>

      {/* Right: Quick Input / File Picker + LAN Status */}
      <div className="flex flex-col justify-between gap-2 min-w-0">
        {/* Header + Quick Actions */}
        <div className="flex items-center justify-between gap-1.5">
          <span className={`text-[11px] font-semibold truncate ${textPrimary}`}>
            Wi-Fi QR Drop
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => void handlePasteClipboard()}
              title="Tempel dari Clipboard"
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[9px] font-medium cursor-pointer transition-colors ${btnCls}`}
            >
              <ClipboardPaste strokeWidth={1.75} className="w-2.5 h-2.5" />
              Paste
            </button>
            <button
              type="button"
              onClick={() => void handlePickFile()}
              title="Pilih File Lokal"
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[9px] font-medium cursor-pointer transition-colors ${btnCls}`}
            >
              <FileUp strokeWidth={1.75} className="w-2.5 h-2.5" />
              File
            </button>
          </div>
        </div>

        {/* Input Text OR Selected File Card */}
        {pickedFile ? (
          <div
            className={`rounded-lg border px-2.5 py-2 flex items-center justify-between gap-2 min-w-0 ${boxCls}`}
          >
            <div className="min-w-0 flex-1">
              <p
                className={`text-[10.5px] font-medium truncate ${textPrimary}`}
                title={pickedFile.name}
              >
                {pickedFile.name}
              </p>
              <p className={`text-[9px] tabular-nums ${textSecondary}`}>
                {formatBytes(pickedFile.size)} · Siap dikirim
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setPickedFile(null);
                if (session?.kind === 'file') {
                  void handleStopShare();
                }
              }}
              aria-label="Hapus file pilihan"
              className={`p-0.5 rounded cursor-pointer ${textSecondary} hover:text-rose-400`}
            >
              <X strokeWidth={2} className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <input
            type="text"
            value={textInput}
            onChange={(e) => {
              setTextInput(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleStartShare();
              }
            }}
            placeholder="Ketik teks/link atau seret file ke sini..."
            aria-label="Teks atau tautan untuk QR Share"
            spellCheck={false}
            className={`w-full rounded-lg border px-2.5 py-1.5 text-[10.5px] outline-none transition-colors ${boxCls} ${textPrimary} ${
              isLightSurface
                ? 'placeholder:text-slate-400 focus:border-slate-900/25'
                : 'placeholder:text-zinc-500 focus:border-white/20'
            }`}
          />
        )}

        {/* Primary Share / Stop Button Row */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={isStarting}
            onClick={() => void handleStartShare()}
            className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[10.5px] font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-50"
            style={{
              backgroundColor: accentColor,
              color: '#09090B',
            }}
          >
            <QrCode strokeWidth={2} className="w-3 h-3" />
            {isStarting
              ? 'Menyiapkan...'
              : session
                ? 'Perbarui QR'
                : 'Buat QR / Share'}
          </button>

          {session && (
            <button
              type="button"
              onClick={() => void handleStopShare()}
              title="Matikan server lokal"
              aria-label="Matikan server lokal"
              className="px-2 py-1.5 rounded-lg border border-rose-500/35 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 cursor-pointer transition-colors"
            >
              <Power strokeWidth={2} className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* LAN IP Status Line */}
        <div className="flex items-center justify-between gap-1.5 text-[9px] min-w-0">
          {errorMsg ? (
            <span className="text-rose-400 truncate">{errorMsg}</span>
          ) : session ? (
            <span
              className="inline-flex items-center gap-1.5 text-emerald-400 font-mono truncate"
              title={session.url}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0 animate-pulse" />
              {session.ip}:{session.port}
            </span>
          ) : (
            <span className={`inline-flex items-center gap-1 truncate ${textSecondary}`}>
              <Wifi strokeWidth={1.75} className="w-2.5 h-2.5 shrink-0" />
              Server mati saat idle
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

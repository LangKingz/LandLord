import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ClipboardPaste,
  Copy,
  Languages,
  Trash2,
} from 'lucide-react';
import {
  InstantTranslateEvent,
  TranslateLanguageCode,
} from '../types/dragonland';

const TARGET_LANGUAGES: Array<{
  code: TranslateLanguageCode;
  short: string;
  label: string;
}> = [
  { code: 'id', short: 'ID', label: 'Indonesia' },
  { code: 'en', short: 'EN', label: 'English' },
  { code: 'ja', short: 'JA', label: 'Japanese' },
  { code: 'ko', short: 'KO', label: 'Korean' },
  { code: 'ar', short: 'AR', label: 'Arabic' },
];

interface TranslateSectionProps {
  targetLang: TranslateLanguageCode;
  instantEvent: InstantTranslateEvent | null;
  accentColor: string;
  isLightSurface: boolean;
  onChangeTargetLang: (lang: TranslateLanguageCode) => void;
}

export const TranslateSection: React.FC<TranslateSectionProps> = ({
  targetLang,
  instantEvent,
  accentColor,
  isLightSurface,
  onChangeTargetLang,
}) => {
  const [sourceText, setSourceText] = useState('');
  const [translatedText, setTranslatedText] = useState('');
  const [detectedLang, setDetectedLang] = useState('auto');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const reqSeqRef = useRef(0);
  const debounceTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const skipNextDebounceRef = useRef(false);

  const runTranslate = useCallback(
    async (textToRun: string, lang: TranslateLanguageCode) => {
      const clean = textToRun.trim();
      const mySeq = ++reqSeqRef.current;

      if (!clean) {
        setTranslatedText('');
        setDetectedLang('auto');
        setErrorMsg(null);
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      setErrorMsg(null);

      try {
        let res = await window.dragonland?.translateText(clean, lang);
        if (!res) {
          const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(
            lang
          )}&dt=t&q=${encodeURIComponent(clean)}`;
          const http = await fetch(url);
          const json = (await http.json()) as unknown[];
          const segs = Array.isArray(json?.[0]) ? (json[0] as unknown[]) : [];
          res = {
            ok: true,
            translatedText: segs
              .map((s) => (Array.isArray(s) && typeof s[0] === 'string' ? s[0] : ''))
              .join(''),
            detectedLang:
              typeof json?.[2] === 'string' && json[2] ? json[2] : 'auto',
            targetLang: lang,
          };
        }

        if (mySeq !== reqSeqRef.current) return;

        if (res.ok) {
          setTranslatedText(res.translatedText);
          setDetectedLang(res.detectedLang || 'auto');
          setErrorMsg(null);
        } else {
          setErrorMsg(res.error || 'Gagal menerjemahkan');
        }
      } catch {
        if (mySeq !== reqSeqRef.current) return;
        setErrorMsg('Koneksi terjemahan gagal');
      } finally {
        if (mySeq === reqSeqRef.current) {
          setIsLoading(false);
        }
      }
    },
    []
  );

  // Instant Translate shortcut payload trigger (bypasses debounce)
  useEffect(() => {
    if (!instantEvent) return;
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (!instantEvent.text.trim()) return;
    skipNextDebounceRef.current = true;
    setSourceText(instantEvent.text);
    void runTranslate(instantEvent.text, targetLang);
  }, [instantEvent, targetLang, runTranslate]);

  // Auto-translate on edit or target language switch
  useEffect(() => {
    if (skipNextDebounceRef.current) {
      skipNextDebounceRef.current = false;
      return;
    }
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = window.setTimeout(() => {
      void runTranslate(sourceText, targetLang);
    }, 360);

    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, [sourceText, targetLang, runTranslate]);

  useEffect(() => {
    return () => {
      reqSeqRef.current++;
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handlePaste = async () => {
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
      setSourceText(pasted);
    }
  };

  const handleCopyResult = async () => {
    if (!translatedText.trim()) return;
    if (window.dragonland) {
      await window.dragonland.copyToClipboard(translatedText);
    } else {
      await navigator.clipboard.writeText(translatedText);
    }
    setCopied(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopied(false);
      copyTimerRef.current = null;
    }, 1300);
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
      className="flex flex-col justify-between gap-2 w-full min-w-0"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Top Language Selector Bar */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Languages
            strokeWidth={1.75}
            className="w-3.5 h-3.5 shrink-0"
            style={{ color: accentColor }}
          />
          <span
            className={`px-1.5 py-0.5 rounded text-[9.5px] font-medium uppercase ${
              isLightSurface
                ? 'bg-slate-900/8 text-slate-700'
                : 'bg-white/[0.07] text-zinc-300'
            }`}
          >
            {detectedLang !== 'auto' ? `Auto (${detectedLang})` : 'Auto'}
          </span>
          <ArrowRight strokeWidth={1.75} className={`w-3 h-3 shrink-0 ${textSecondary}`} />
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {TARGET_LANGUAGES.map((lang) => {
            const active = targetLang === lang.code;
            return (
              <button
                key={lang.code}
                type="button"
                title={lang.label}
                onClick={() => onChangeTargetLang(lang.code)}
                className={`px-2 py-0.5 rounded-md border text-[9.5px] font-semibold cursor-pointer transition-colors ${
                  active
                    ? isLightSurface
                      ? 'text-slate-900'
                      : 'text-white'
                    : isLightSurface
                      ? 'border-slate-900/10 text-slate-500 hover:text-slate-900'
                      : 'border-white/[0.08] text-zinc-400 hover:text-zinc-200'
                }`}
                style={
                  active
                    ? {
                        borderColor: accentColor,
                        backgroundColor: `${accentColor}22`,
                      }
                    : undefined
                }
              >
                {lang.short}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2-Column Compact Translation Workspace */}
      <div className="grid grid-cols-2 gap-2.5">
        {/* Left: Source Input */}
        <div className="flex flex-col gap-1.5 min-w-0">
          <textarea
            value={sourceText}
            onChange={(e) => setSourceText(e.target.value)}
            placeholder="Ketik atau tempel teks..."
            aria-label="Teks Sumber Terjemahan"
            spellCheck={false}
            className={`w-full h-[94px] resize-none rounded-xl border px-2.5 py-2 text-[11px] leading-snug outline-none dragonland-scroll transition-colors ${boxCls} ${textPrimary} ${
              isLightSurface
                ? 'placeholder:text-slate-400 focus:border-slate-900/25'
                : 'placeholder:text-zinc-500 focus:border-white/20'
            }`}
          />
          <div className="flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={() => void handlePaste()}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[9.5px] font-medium cursor-pointer transition-colors ${btnCls}`}
            >
              <ClipboardPaste strokeWidth={1.75} className="w-2.5 h-2.5" />
              Paste
            </button>
            {sourceText && (
              <button
                type="button"
                onClick={() => {
                  setSourceText('');
                  setTranslatedText('');
                  setDetectedLang('auto');
                  setErrorMsg(null);
                }}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[9.5px] font-medium cursor-pointer transition-colors ${btnCls}`}
              >
                <Trash2 strokeWidth={1.75} className="w-2.5 h-2.5" />
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Right: Translated Output */}
        <div className="flex flex-col gap-1.5 min-w-0">
          <div
            className={`w-full h-[94px] rounded-xl border px-2.5 py-2 overflow-y-auto dragonland-scroll text-[11px] leading-snug select-text ${boxCls}`}
            dir={targetLang === 'ar' ? 'rtl' : 'ltr'}
          >
            {isLoading ? (
              <span className={`italic ${textSecondary}`}>Menerjemahkan...</span>
            ) : errorMsg ? (
              <span className="text-rose-400 text-[10.5px]">{errorMsg}</span>
            ) : translatedText ? (
              <p className={`whitespace-pre-wrap break-words ${textPrimary}`}>
                {translatedText}
              </p>
            ) : (
              <span className={textSecondary}>
                Hasil terjemahan akan muncul di sini...
              </span>
            )}
          </div>
          <div className="flex items-center justify-end">
            <button
              type="button"
              disabled={!translatedText.trim()}
              onClick={() => void handleCopyResult()}
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md border text-[9.5px] font-medium cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${btnCls}`}
              style={
                copied
                  ? {
                      borderColor: accentColor,
                      backgroundColor: `${accentColor}22`,
                      color: accentColor,
                    }
                  : undefined
              }
            >
              {copied ? (
                <>
                  <Check strokeWidth={2.2} className="w-2.5 h-2.5" />
                  Copied
                </>
              ) : (
                <>
                  <Copy strokeWidth={1.75} className="w-2.5 h-2.5" />
                  Copy Result
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

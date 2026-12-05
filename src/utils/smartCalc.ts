export interface SmartCalcResult {
  kind: 'math' | 'unit' | 'currency';
  display: string;
  copyValue: string;
  detail: string;
}

export const FALLBACK_USD_RATES: Record<string, number> = {
  USD: 1,
  IDR: 15850,
  EUR: 0.92,
  JPY: 154,
  GBP: 0.79,
  SGD: 1.34,
  MYR: 4.45,
  AUD: 1.54,
  KRW: 1390,
  CNY: 7.24,
  THB: 34.5,
  CAD: 1.4,
  CHF: 0.88,
  HKD: 7.78,
  INR: 84.4,
  PHP: 58.6,
  VND: 25400,
  SAR: 3.75,
  AED: 3.67,
  TWD: 32.5,
};

const ZERO_DECIMAL_CURRENCIES = new Set(['IDR', 'JPY', 'KRW', 'VND']);

const CURRENCY_PREFIX_MAP: Record<string, string> = {
  rp: 'IDR',
  $: 'USD',
  '€': 'EUR',
  '¥': 'JPY',
  '£': 'GBP',
  '₩': 'KRW',
};

function cleanFloat(n: number): number {
  if (!Number.isFinite(n)) return NaN;
  if (Math.abs(n) < 1e-12) return 0;
  return Number(n.toPrecision(12));
}

function formatMathDisplay(value: number): string {
  const cleaned = cleanFloat(value);
  if (!Number.isFinite(cleaned)) return 'Error';
  if (Math.abs(cleaned) >= 1e15 || (Math.abs(cleaned) > 0 && Math.abs(cleaned) < 1e-6)) {
    return cleaned.toExponential(4);
  }
  const hasFrac = !Number.isInteger(cleaned);
  return cleaned.toLocaleString('id-ID', {
    maximumFractionDigits: hasFrac ? 6 : 0,
  });
}

function formatCssNumber(value: number): string {
  const cleaned = cleanFloat(value);
  if (!Number.isFinite(cleaned)) return '0';
  const rounded = Math.round(cleaned * 10000) / 10000;
  return String(rounded);
}

function formatCurrencyDisplay(value: number, code: string): string {
  const cleaned = cleanFloat(value);
  const upper = code.toUpperCase();
  const isZeroDec = ZERO_DECIMAL_CURRENCIES.has(upper) && Math.abs(cleaned) >= 1;
  const formatted = cleaned.toLocaleString('id-ID', {
    minimumFractionDigits: isZeroDec ? 0 : 2,
    maximumFractionDigits: isZeroDec ? 0 : 2,
  });
  if (upper === 'IDR') return `Rp ${formatted}`;
  if (upper === 'USD') return `$${formatted}`;
  if (upper === 'EUR') return `€${formatted}`;
  if (upper === 'JPY') return `¥${formatted}`;
  if (upper === 'GBP') return `£${formatted}`;
  return `${formatted} ${upper}`;
}

type Token =
  | { type: 'num'; value: number }
  | { type: 'op'; value: '+' | '-' | '*' | '/' | '^' | '%' | '(' | ')' };

function tokenizeMath(raw: string): Token[] | null {
  // Normalize math operators & "X% of Y"
  const normalized = raw
    .replace(/(\d+(?:[.,_]\d+)*)\s*%\s+of\s+/gi, '($1 / 100) * ')
    .replace(/[×·]/g, '*')
    .replace(/[÷]/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/(?<=\d)[,_](?=\d{3}(?:\D|$))/g, '')
    .trim();

  if (!normalized) return null;

  const tokens: Token[] = [];
  let i = 0;

  while (i < normalized.length) {
    const ch = normalized[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      let start = i;
      let dots = 0;
      while (i < normalized.length && /[0-9.]/.test(normalized[i])) {
        if (normalized[i] === '.') dots++;
        if (dots > 1) return null;
        i++;
      }
      const numStr = normalized.slice(start, i);
      if (numStr === '.') return null;
      const val = Number(numStr);
      if (!Number.isFinite(val)) return null;
      tokens.push({ type: 'num', value: val });
      continue;
    }

    if (
      ch === '+' ||
      ch === '-' ||
      ch === '*' ||
      ch === '/' ||
      ch === '^' ||
      ch === '%' ||
      ch === '(' ||
      ch === ')'
    ) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }

    // Allow 'x' as multiplication when surrounded by numbers/parens
    if (ch.toLowerCase() === 'x') {
      const prev = tokens[tokens.length - 1];
      if (prev && (prev.type === 'num' || (prev.type === 'op' && prev.value === ')'))) {
        tokens.push({ type: 'op', value: '*' });
        i++;
        continue;
      }
    }

    return null;
  }

  return tokens.length > 0 ? tokens : null;
}

export function evaluateMathExpression(raw: string): number | null {
  const tokens = tokenizeMath(raw);
  if (!tokens) return null;

  let pos = 0;

  const peek = (): Token | undefined => tokens[pos];
  const consume = (): Token => tokens[pos++];

  const isOp = (t: Token | undefined, op: string): boolean =>
    Boolean(t && t.type === 'op' && t.value === op);

  // Additive level handles smart percentages: A - 15% => A - (A * 0.15)
  const parseExpr = (): number | null => {
    let left = parseTerm(false);
    if (left === null) return null;

    while (isOp(peek(), '+') || isOp(peek(), '-')) {
      const op = (consume() as { type: 'op'; value: '+' | '-' }).value;
      const rhs = parseAdditiveOperand();
      if (rhs === null) return null;

      if (rhs.isPercent) {
        left =
          op === '+'
            ? left + left * (rhs.value / 100)
            : left - left * (rhs.value / 100);
      } else {
        left = op === '+' ? left + rhs.value : left - rhs.value;
      }
    }
    return left;
  };

  const parseAdditiveOperand = (): { value: number; isPercent: boolean } | null => {
    const startPos = pos;
    const first = parsePower();
    if (first === null) return null;

    // If immediately followed by '%' and NOT followed by '*', '/', '^', treat as relative percent
    if (
      isOp(peek(), '%') &&
      !isOp(tokens[pos + 1], '*') &&
      !isOp(tokens[pos + 1], '/') &&
      !isOp(tokens[pos + 1], '^')
    ) {
      consume(); // '%'
      return { value: first, isPercent: true };
    }

    // Otherwise rewind and parse full multiplicative term
    pos = startPos;
    const val = parseTerm(true);
    if (val === null) return null;
    return { value: val, isPercent: false };
  };

  const parseTerm = (_allowStandalonePercent: boolean): number | null => {
    let left = parseFactorWithPercent();
    if (left === null) return null;

    while (isOp(peek(), '*') || isOp(peek(), '/')) {
      const op = (consume() as { type: 'op'; value: '*' | '/' }).value;
      const right = parseFactorWithPercent();
      if (right === null) return null;
      if (op === '*') {
        left = left * right;
      } else {
        if (right === 0) return null;
        left = left / right;
      }
    }
    return left;
  };

  const parseFactorWithPercent = (): number | null => {
    let val = parsePower();
    if (val === null) return null;
    while (isOp(peek(), '%')) {
      consume();
      val = val / 100;
    }
    return val;
  };

  const parsePower = (): number | null => {
    let base = parseUnary();
    if (base === null) return null;
    if (isOp(peek(), '^')) {
      consume();
      const exp = parsePower();
      if (exp === null) return null;
      base = Math.pow(base, exp);
    }
    return base;
  };

  const parseUnary = (): number | null => {
    if (isOp(peek(), '+')) {
      consume();
      return parseUnary();
    }
    if (isOp(peek(), '-')) {
      consume();
      const v = parseUnary();
      return v === null ? null : -v;
    }
    return parsePrimary();
  };

  const parsePrimary = (): number | null => {
    const t = peek();
    if (!t) return null;

    if (t.type === 'num') {
      consume();
      return t.value;
    }

    if (isOp(t, '(')) {
      consume();
      const inner = parseExpr();
      if (inner === null || !isOp(peek(), ')')) return null;
      consume();
      return inner;
    }

    return null;
  };

  const result = parseExpr();
  if (result === null || pos !== tokens.length || !Number.isFinite(result)) {
    return null;
  }
  return cleanFloat(result);
}

const LENGTH_TO_M: Record<string, number> = {
  mm: 0.001,
  cm: 0.01,
  m: 1,
  km: 1000,
  in: 0.0254,
  inch: 0.0254,
  ft: 0.3048,
  yd: 0.9144,
  mi: 1609.344,
};

const WEIGHT_TO_G: Record<string, number> = {
  mg: 0.001,
  g: 1,
  kg: 1000,
  oz: 28.349523125,
  lb: 453.59237,
  lbs: 453.59237,
};

const DATA_TO_BYTES: Record<string, number> = {
  b: 1,
  kb: 1024,
  mb: 1024 ** 2,
  gb: 1024 ** 3,
  tb: 1024 ** 4,
};

const CSS_UNITS = new Set(['px', 'rem', 'em', 'pt', 'vw', 'vh']);

function convertCssUnit(
  value: number,
  from: string,
  to: string,
  screenW: number,
  screenH: number
): { result: number; detail: string } | null {
  if (!CSS_UNITS.has(from) || !CSS_UNITS.has(to)) return null;

  const toPx = (v: number, u: string): number => {
    switch (u) {
      case 'px':
        return v;
      case 'rem':
      case 'em':
        return v * 16;
      case 'pt':
        return (v * 96) / 72;
      case 'vw':
        return (v / 100) * screenW;
      case 'vh':
        return (v / 100) * screenH;
      default:
        return v;
    }
  };

  const fromPx = (px: number, u: string): number => {
    switch (u) {
      case 'px':
        return px;
      case 'rem':
      case 'em':
        return px / 16;
      case 'pt':
        return (px * 72) / 96;
      case 'vw':
        return (px / screenW) * 100;
      case 'vh':
        return (px / screenH) * 100;
      default:
        return px;
    }
  };

  const pxVal = toPx(value, from);
  const out = cleanFloat(fromPx(pxVal, to));
  const detail =
    from === 'vw' || to === 'vw'
      ? `Viewport ${screenW}px`
      : from === 'vh' || to === 'vh'
        ? `Viewport ${screenH}px`
        : from === 'rem' || to === 'rem' || from === 'em' || to === 'em'
          ? 'Base 16px'
          : '96 DPI';

  return { result: out, detail };
}

function convertTemperature(value: number, from: string, to: string): number | null {
  const norm = (u: string) => u.replace(/^°/, '');
  const f = norm(from);
  const t = norm(to);
  if (!['c', 'f', 'k'].includes(f) || !['c', 'f', 'k'].includes(t)) return null;

  const celsius =
    f === 'c' ? value : f === 'f' ? ((value - 32) * 5) / 9 : value - 273.15;
  const out =
    t === 'c' ? celsius : t === 'f' ? (celsius * 9) / 5 + 32 : celsius + 273.15;
  return cleanFloat(out);
}

export function evaluateSmartCalc(
  rawInput: string,
  fxRates: Record<string, number>,
  screenDims?: { width: number; height: number }
): SmartCalcResult | null {
  const input = rawInput.trim();
  if (!input) return null;

  const screenW = Math.max(320, screenDims?.width ?? 1920);
  const screenH = Math.max(240, screenDims?.height ?? 1080);

  // 1. Conversion query: "<expr/amount> <from> to|in|-> <to>"
  const convMatch = input.match(/^(.+?)\s+(?:to|in|->|=>)\s+([a-zA-Z°]+)$/i);
  if (convMatch) {
    let lhsRaw = convMatch[1].trim();
    const toRaw = convMatch[2].trim();
    const toLower = toRaw.toLowerCase();
    const toUpper = toRaw.toUpperCase();

    // Check leading currency symbol like "$25" or "Rp 500000"
    let fromUnit = '';
    const leadingSymMatch = lhsRaw.match(/^(rp|[$€¥£₩])\s*(.+)$/i);
    if (leadingSymMatch) {
      fromUnit = CURRENCY_PREFIX_MAP[leadingSymMatch[1].toLowerCase()] ?? '';
      lhsRaw = leadingSymMatch[2].trim();
    } else {
      const trailingUnitMatch = lhsRaw.match(/^(.+?)\s*([a-zA-Z°]+)$/);
      if (trailingUnitMatch) {
        lhsRaw = trailingUnitMatch[1].trim();
        fromUnit = trailingUnitMatch[2].trim();
      }
    }

    if (fromUnit && lhsRaw) {
      const numericVal = evaluateMathExpression(lhsRaw);
      if (numericVal !== null) {
        const fromLower = fromUnit.toLowerCase();
        const fromUpper = fromUnit.toUpperCase();

        // 1a. Currency conversion
        if (
          typeof fxRates[fromUpper] === 'number' &&
          typeof fxRates[toUpper] === 'number' &&
          fxRates[fromUpper] > 0
        ) {
          const converted = cleanFloat(
            (numericVal / fxRates[fromUpper]) * fxRates[toUpper]
          );
          const oneUnit = cleanFloat(fxRates[toUpper] / fxRates[fromUpper]);
          const isZeroDec =
            ZERO_DECIMAL_CURRENCIES.has(toUpper) && Math.abs(converted) >= 1;
          const copyVal = isZeroDec
            ? String(Math.round(converted))
            : String(Math.round(converted * 100) / 100);

          return {
            kind: 'currency',
            display: formatCurrencyDisplay(converted, toUpper),
            copyValue: copyVal,
            detail: `1 ${fromUpper} = ${formatMathDisplay(oneUnit)} ${toUpper}`,
          };
        }

        // 1b. CSS / Screen unit conversion
        const cssConv = convertCssUnit(
          numericVal,
          fromLower,
          toLower,
          screenW,
          screenH
        );
        if (cssConv) {
          const numStr = formatCssNumber(cssConv.result);
          return {
            kind: 'unit',
            display: `${numStr} ${toLower}`,
            copyValue: `${numStr}${toLower}`,
            detail: `${formatCssNumber(numericVal)}${fromLower} · ${cssConv.detail}`,
          };
        }

        // 1c. Physical Length
        if (fromLower in LENGTH_TO_M && toLower in LENGTH_TO_M) {
          const out = cleanFloat(
            (numericVal * LENGTH_TO_M[fromLower]) / LENGTH_TO_M[toLower]
          );
          const numStr = formatCssNumber(out);
          return {
            kind: 'unit',
            display: `${numStr} ${toLower}`,
            copyValue: `${numStr} ${toLower}`,
            detail: `${formatCssNumber(numericVal)} ${fromLower} → ${toLower}`,
          };
        }

        // 1d. Weight
        if (fromLower in WEIGHT_TO_G && toLower in WEIGHT_TO_G) {
          const out = cleanFloat(
            (numericVal * WEIGHT_TO_G[fromLower]) / WEIGHT_TO_G[toLower]
          );
          const numStr = formatCssNumber(out);
          return {
            kind: 'unit',
            display: `${numStr} ${toLower}`,
            copyValue: `${numStr} ${toLower}`,
            detail: `${formatCssNumber(numericVal)} ${fromLower} → ${toLower}`,
          };
        }

        // 1e. Data Storage
        if (fromLower in DATA_TO_BYTES && toLower in DATA_TO_BYTES) {
          const out = cleanFloat(
            (numericVal * DATA_TO_BYTES[fromLower]) / DATA_TO_BYTES[toLower]
          );
          const numStr = formatCssNumber(out);
          return {
            kind: 'unit',
            display: `${numStr} ${toUpper}`,
            copyValue: `${numStr} ${toUpper}`,
            detail: `${formatCssNumber(numericVal)} ${fromUpper} → ${toUpper}`,
          };
        }

        // 1f. Temperature
        const tempOut = convertTemperature(numericVal, fromLower, toLower);
        if (tempOut !== null) {
          const numStr = formatCssNumber(tempOut);
          const degUnit = `°${toUpper.replace(/^°/, '')}`;
          return {
            kind: 'unit',
            display: `${numStr} ${degUnit}`,
            copyValue: `${numStr}${degUnit}`,
            detail: `Konversi suhu`,
          };
        }

        // 1g. Angle (deg <-> rad)
        if (
          (fromLower === 'deg' && toLower === 'rad') ||
          (fromLower === 'rad' && toLower === 'deg')
        ) {
          const out = cleanFloat(
            fromLower === 'deg'
              ? (numericVal * Math.PI) / 180
              : (numericVal * 180) / Math.PI
          );
          const numStr = formatCssNumber(out);
          return {
            kind: 'unit',
            display: `${numStr} ${toLower}`,
            copyValue: `${numStr}${toLower}`,
            detail: `Konversi sudut`,
          };
        }
      }
    }
  }

  // 2. Pure Math & Percentage Expression
  const mathVal = evaluateMathExpression(input);
  if (mathVal !== null) {
    // Avoid echoing a single plain number with no operator as a "result"
    const hasOperator = /[+\-*/×÷^%()]|\bof\b/i.test(input.replace(/^-/, ''));
    if (!hasOperator) return null;

    return {
      kind: 'math',
      display: formatMathDisplay(mathVal),
      copyValue: String(mathVal),
      detail: input.includes('%') ? 'Kalkulator & Persen' : 'Kalkulator Instan',
    };
  }

  return null;
}

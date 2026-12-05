import { AuctionSetInfo, Player } from '@/types/auction';

/**
 * Canonical 39-Set IPL 2027 Auction Sequence (Set 1: BA1 through Set 39: UAL9)
 */
export const SET_SEQUENCE: AuctionSetInfo[] = [
  { setNo: 1, setCode: 'BA1', label: 'Capped Batters 1' },
  { setNo: 2, setCode: 'AL1', label: 'Capped All-Rounders 1' },
  { setNo: 3, setCode: 'WK1', label: 'Capped Wicketkeepers 1' },
  { setNo: 4, setCode: 'FA1', label: 'Capped Fast Bowlers 1' },
  { setNo: 5, setCode: 'SP1', label: 'Capped Spinners 1' },
  { setNo: 6, setCode: 'UBA1', label: 'Uncapped Batters 1' },
  { setNo: 7, setCode: 'UAL1', label: 'Uncapped All-Rounders 1' },
  { setNo: 8, setCode: 'UWK1', label: 'Uncapped Wicketkeepers 1' },
  { setNo: 9, setCode: 'UFA1', label: 'Uncapped Fast Bowlers 1' },
  { setNo: 10, setCode: 'USP1', label: 'Uncapped Spinners 1' },
  { setNo: 11, setCode: 'AL2', label: 'Capped All-Rounders 2' },
  { setNo: 12, setCode: 'FA2', label: 'Capped Fast Bowlers 2' },
  { setNo: 13, setCode: 'UBA2', label: 'Uncapped Batters 2' },
  { setNo: 14, setCode: 'UAL2', label: 'Uncapped All-Rounders 2' },
  { setNo: 15, setCode: 'UWK2', label: 'Uncapped Wicketkeepers 2' },
  { setNo: 16, setCode: 'UFA2', label: 'Uncapped Fast Bowlers 2' },
  { setNo: 17, setCode: 'USP2', label: 'Uncapped Spinners 2' },
  { setNo: 18, setCode: 'AL3', label: 'Capped All-Rounders 3' },
  { setNo: 19, setCode: 'FA3', label: 'Capped Fast Bowlers 3' },
  { setNo: 20, setCode: 'UBA3', label: 'Uncapped Batters 3' },
  { setNo: 21, setCode: 'UAL3', label: 'Uncapped All-Rounders 3' },
  { setNo: 22, setCode: 'UWK3', label: 'Uncapped Wicketkeepers 3' },
  { setNo: 23, setCode: 'UFA3', label: 'Uncapped Fast Bowlers 3' },
  { setNo: 24, setCode: 'USP3', label: 'Uncapped Spinners 3' },
  { setNo: 25, setCode: 'AL4', label: 'Capped All-Rounders 4' },
  { setNo: 26, setCode: 'FA4', label: 'Capped Fast Bowlers 4' },
  { setNo: 27, setCode: 'UBA4', label: 'Uncapped Batters 4' },
  { setNo: 28, setCode: 'UAL4', label: 'Uncapped All-Rounders 4' },
  { setNo: 29, setCode: 'UFA4', label: 'Uncapped Fast Bowlers 4' },
  { setNo: 30, setCode: 'FA5', label: 'Capped Fast Bowlers 5' },
  { setNo: 31, setCode: 'UBA5', label: 'Uncapped Batters 5' },
  { setNo: 32, setCode: 'UAL5', label: 'Uncapped All-Rounders 5' },
  { setNo: 33, setCode: 'UFA5', label: 'Uncapped Fast Bowlers 5' },
  { setNo: 34, setCode: 'UBA6', label: 'Uncapped Batters 6' },
  { setNo: 35, setCode: 'UAL6', label: 'Uncapped All-Rounders 6' },
  { setNo: 36, setCode: 'UFA6', label: 'Uncapped Fast Bowlers 6' },
  { setNo: 37, setCode: 'UAL7', label: 'Uncapped All-Rounders 7' },
  { setNo: 38, setCode: 'UAL8', label: 'Uncapped All-Rounders 8' },
  { setNo: 39, setCode: 'UAL9', label: 'Uncapped All-Rounders 9' },
];

const CANONICAL_SET_MAP = new Map<string, AuctionSetInfo>(
  SET_SEQUENCE.map((s) => [s.setCode, s])
);
const CANONICAL_SET_BY_NO = new Map<number, AuctionSetInfo>(
  SET_SEQUENCE.map((s) => [s.setNo, s])
);

const LEGACY_POOL_ORDER: Record<string, number> = {
  MARQUEE: 1,
  BATTERS: 2,
  ALLROUNDERS: 3,
  WICKETKEEPERS: 4,
  FASTBOWLERS: 5,
  SPINNERS: 6,
  UNCAPPEDBATTERS: 7,
  UNCAPPEDALLROUNDERS: 8,
  UNCAPPEDWICKETKEEPERS: 9,
  UNCAPPEDBOWLERS: 10,
  ACCELERATED: 11,
};

/**
 * Normalizes raw Set Code strings including PDF OCR lookalike fixes:
 * - UBAЗ -> UBA3 (Cyrillic З)
 * - FAS -> FA5
 * - UBAS -> UBA5
 * - UALS -> UAL5
 * - UFAS -> UFA5
 * - Strips prefixes like "Set 1:" / "1 -" / whitespace / hyphens
 */
export function normalizeSetCode(rawSet: unknown): string {
  if (!rawSet) return 'BA1';

  let str = String(rawSet)
    .trim()
    .toUpperCase()
    // Cyrillic lookalikes commonly produced by PDF OCR
    .replace(/\u0417|\u0437/g, '3') // З / з -> 3
    .replace(/\u0410|\u0430/g, 'A') // А -> A
    .replace(/\u0412/g, 'B') // В -> B
    .replace(/\u0415/g, 'E') // Е -> E
    .replace(/\u041A/g, 'K') // К -> K
    .replace(/\u041C/g, 'M') // М -> M
    .replace(/\u041D/g, 'H') // Н -> H
    .replace(/\u041E/g, 'O') // О -> O
    .replace(/\u0420/g, 'P') // Р -> P
    .replace(/\u0421/g, 'C') // С -> C
    .replace(/\u0422/g, 'T'); // Т -> T

  // Handle "SET 12: UAL1" or "12 - UAL1" formats by isolating trailing code token
  const setPrefixMatch = str.match(/^(?:SET\s*)?\d+\s*[:\-–.]\s*([A-Z0-9\s\-]+)$/i);
  if (setPrefixMatch && setPrefixMatch[1]) {
    str = setPrefixMatch[1].trim();
  }

  // Compact whitespace/punctuation for IPL set-code matching (e.g. "U BA 3", "FA-5")
  const compact = str.replace(/[\s_-]+/g, '');

  // Fix OCR trailing digit lookalikes ONLY in the numeric slot after valid IPL prefixes
  const codeMatch = compact.match(/^(U?(?:BA|AL|WK|FA|SP))([0-9SILZOQGB]+)$/);
  if (codeMatch) {
    const prefix = codeMatch[1];
    const fixedDigits = codeMatch[2]
      .replace(/S/g, '5')
      .replace(/[IL]/g, '1')
      .replace(/Z/g, '2')
      .replace(/[OQ]/g, '0')
      .replace(/G/g, '6')
      .replace(/B/g, '8');
    return `${prefix}${fixedDigits}`;
  }

  return str || 'BA1';
}

/**
 * Formats a concise human-readable label for a setCode
 */
export function formatSetLabel(setCode: string): string {
  const canonical = CANONICAL_SET_MAP.get(setCode);
  if (canonical) return canonical.label;

  const m = setCode.match(/^(U?)(BA|AL|WK|FA|SP)(\d+)$/);
  if (m) {
    const uncapped = m[1] === 'U' ? 'Uncapped ' : 'Capped ';
    const catMap: Record<string, string> = {
      BA: 'Batters',
      AL: 'All-Rounders',
      WK: 'Wicketkeepers',
      FA: 'Fast Bowlers',
      SP: 'Spinners',
    };
    return `${uncapped}${catMap[m[2]] || m[2]} ${m[3]}`;
  }

  return setCode;
}

/**
 * Infers deterministic numeric SetNo from a SetCode string.
 */
export function inferSetNoFromCode(rawCode: unknown, fallbackSetNo = 1): number {
  const code = normalizeSetCode(rawCode);
  const canonical = CANONICAL_SET_MAP.get(code);
  if (canonical) return canonical.setNo;

  const numberedMatch = code.match(/^(U?)(BA|AL|WK|FA|SP)(\d+)$/);
  if (numberedMatch) {
    const isUncapped = numberedMatch[1] === 'U';
    const catWeights: Record<string, number> = { BA: 1, AL: 2, WK: 3, FA: 4, SP: 5 };
    const round = parseInt(numberedMatch[3], 10);
    return (round - 1) * 10 + (isUncapped ? 5 : 0) + (catWeights[numberedMatch[2]] || 1);
  }

  const alphaKey = code.replace(/[^A-Z]/g, '');
  if (LEGACY_POOL_ORDER[alphaKey]) {
    return LEGACY_POOL_ORDER[alphaKey];
  }

  return fallbackSetNo > 0 ? fallbackSetNo : 1;
}

/**
 * Computes deterministic setNo and normalized setCode for a pool player.
 */
export function resolveSetMetadata(
  rawSet: unknown,
  rawSetNo?: unknown,
  fallbackSetNo?: number
): { setNo: number; setCode: string; label: string } {
  const trimmedRawSet = rawSet !== undefined && rawSet !== null ? String(rawSet).trim() : '';

  // 1. Explicit SetNo column if valid integer
  if (rawSetNo !== undefined && rawSetNo !== null && String(rawSetNo).trim() !== '') {
    const parsedNo = parseInt(String(rawSetNo).replace(/[^0-9]/g, ''), 10);
    if (!isNaN(parsedNo) && parsedNo > 0) {
      const codeFromNo = CANONICAL_SET_BY_NO.get(parsedNo)?.setCode;
      const setCode = trimmedRawSet
        ? normalizeSetCode(trimmedRawSet)
        : codeFromNo || `SET${parsedNo}`;
      return {
        setNo: parsedNo,
        setCode,
        label: formatSetLabel(setCode),
      };
    }
  }

  const setCode = normalizeSetCode(trimmedRawSet || 'BA1');

  // 2. Embedded "Set 3: ..." number if present in rawSet
  if (trimmedRawSet) {
    const embedded = trimmedRawSet.match(/^(?:SET\s*)?(\d+)\s*[:\-–.]/i);
    if (embedded && embedded[1]) {
      const n = parseInt(embedded[1], 10);
      if (!isNaN(n) && n > 0) {
        return {
          setNo: n,
          setCode,
          label: formatSetLabel(setCode),
        };
      }
    }
  }

  // 3. Canonical 39-set match
  const canonical = CANONICAL_SET_MAP.get(setCode);
  if (canonical) {
    return canonical;
  }

  // 4. Custom UAL/UFA/BA numbered code or legacy named set
  const inferred = inferSetNoFromCode(setCode, fallbackSetNo ?? 1);
  return {
    setNo: inferred,
    setCode,
    label: formatSetLabel(setCode),
  };
}

/**
 * Derives the ordered sequence of active sets for a given player pool,
 * sorted strictly ascending by setNo (preserving upload order on ties).
 */
export function getOrderedSetsForPool(players: Player[]): AuctionSetInfo[] {
  if (!players || players.length === 0) {
    return [SET_SEQUENCE[0]];
  }

  const seen = new Map<string, { info: AuctionSetInfo; firstSeenIdx: number }>();

  players.forEach((p, idx) => {
    const resolved = resolveSetMetadata(p.setCode || p.set, p.setNo, idx + 1);
    if (!seen.has(resolved.setCode)) {
      seen.set(resolved.setCode, {
        info: {
          setNo: p.setNo && p.setNo > 0 ? p.setNo : resolved.setNo,
          setCode: resolved.setCode,
          label: formatSetLabel(resolved.setCode),
        },
        firstSeenIdx: idx,
      });
    }
  });

  return Array.from(seen.values())
    .sort((a, b) => {
      if (a.info.setNo !== b.info.setNo) {
        return a.info.setNo - b.info.setNo;
      }
      return a.firstSeenIdx - b.firstSeenIdx;
    })
    .map((entry) => entry.info);
}

/**
 * Normalizes a player object so setNo and setCode are always populated.
 */
export function ensurePlayerSetMetadata<T extends { set?: string; setNo?: number; setCode?: string }>(
  player: T,
  fallbackSetNo?: number
): T & { setNo: number; setCode: string } {
  const resolved = resolveSetMetadata(player.setCode || player.set, player.setNo, fallbackSetNo);
  return {
    ...player,
    setNo: resolved.setNo,
    setCode: resolved.setCode,
    set: player.set || resolved.setCode,
  };
}

export const SHORTLIST_STORAGE_KEY = 'ipl_shortlisted_player_ids';

export function normalizeShortlistKey(name: string): string {
  return String(name || '').trim().toLowerCase();
}

export function readLocalShortlistKeys(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(SHORTLIST_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.map((v) => normalizeShortlistKey(String(v))).filter(Boolean));
  } catch {
    return new Set();
  }
}

export function writeLocalShortlistKeys(players: Array<{ name: string; isShortlisted?: boolean }>): void {
  if (typeof window === 'undefined') return;
  try {
    const keys = players
      .filter((p) => !!p.isShortlisted)
      .map((p) => normalizeShortlistKey(p.name));
    localStorage.setItem(SHORTLIST_STORAGE_KEY, JSON.stringify(keys));
  } catch {}
}

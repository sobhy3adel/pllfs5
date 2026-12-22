import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Anchor,
  Check,
  Crosshair,
  Flame,
  Move,
  RotateCw,
  Shuffle,
  Trash2,
  Waves,
} from 'lucide-react';
import type {
  BattleshipPublicState,
  BattleshipShip,
  ClientRole,
  RoomPhase,
  TeamId,
} from '../../shared/types.ts';
import type { Lang } from '../../i18n.ts';

interface BattleshipBoardProps {
  lang: Lang;
  state: BattleshipPublicState;
  phase: RoomPhase;
  currentTurn: TeamId;
  role: ClientRole;
  canControl: boolean;
  team1Name: string;
  team2Name: string;
  goalsToWin: number;
  onStrike: (cellIndex: number) => void;
  onPlaceFleet: (ships: Array<{ id: string; cells: number[] }>) => void;
  onTeacherAutoDeploy: () => void;
}

const COL_LABELS = ['A', 'B', 'C', 'D', 'E'];

/** Shared warship hull graphic scaled to fill 100% of its grid cells crisply */
function ShipGraphic({
  length,
  horizontal,
  team,
  sunk,
}: {
  length: number;
  horizontal: boolean;
  team: TeamId;
  sunk: boolean;
}) {
  const hullColor = sunk ? '#3f1e22' : team === 'team1' ? '#2c3d54' : '#4a2b3a';
  const deckColor = sunk ? '#5e2a2c' : team === 'team1' ? '#476182' : '#693c50';
  const trim = sunk ? '#ef4444' : team === 'team1' ? '#38bdf8' : '#fb7185';
  const viewW = length * 100;
  const viewH = 100;

  return (
    <svg
      viewBox={horizontal ? `0 0 ${viewW} ${viewH}` : `0 0 ${viewH} ${viewW}`}
      preserveAspectRatio="none"
      className="h-full w-full drop-shadow-[0_6px_14px_rgba(0,0,0,0.72)]"
    >
      <g transform={horizontal ? undefined : `translate(${viewH}, 0) rotate(90)`}>
        {/* Full-span wake glow */}
        <rect
          x="2"
          y="4"
          width={viewW - 4}
          height="92"
          rx="42"
          fill={sunk ? 'rgba(239,68,68,0.22)' : 'rgba(125,211,252,0.18)'}
        />
        {/* Armored full-cell steel hull */}
        <path
          d={`M 6 50 L 22 9 L ${viewW - 36} 9 Q ${viewW - 4} 20 ${viewW - 4} 50 Q ${viewW - 4} 80 ${viewW - 36} 91 L 22 91 Z`}
          fill={hullColor}
          stroke={trim}
          strokeWidth="5"
          strokeLinejoin="round"
        />
        {/* Inner deck spanning entire hull */}
        <path
          d={`M 20 50 L 32 18 L ${viewW - 38} 18 L ${viewW - 14} 50 L ${viewW - 38} 82 L 32 82 Z`}
          fill={deckColor}
        />
        {/* Deck centerline stripe */}
        <line
          x1="34"
          y1="50"
          x2={viewW - 22}
          y2="50"
          stroke={trim}
          strokeWidth="3"
          strokeDasharray="14 9"
          opacity="0.78"
        />
        {/* Bridge superstructure */}
        <rect
          x={length === 3 ? 104 : 62}
          y="24"
          width={length === 3 ? 82 : 54}
          height="52"
          rx="8"
          fill="#0f172a"
          stroke="#cbd5e1"
          strokeWidth="2.6"
        />
        <circle
          cx={length === 3 ? 145 : 89}
          cy="50"
          r="13"
          fill={sunk ? '#dc2626' : trim}
          opacity="0.9"
        />
        {/* Front gun turret */}
        <g transform={`translate(${viewW - 58}, 50)`}>
          <circle cx="0" cy="0" r="15" fill="#0f172a" stroke="#e2e8f0" strokeWidth="2.5" />
          <line x1="8" y1="-5" x2="34" y2="-5" stroke="#f8fafc" strokeWidth="4.5" strokeLinecap="round" />
          <line x1="8" y1="5" x2="34" y2="5" stroke="#f8fafc" strokeWidth="4.5" strokeLinecap="round" />
        </g>
        {/* Rear turret for length 3 Destroyer */}
        {length === 3 && (
          <g transform="translate(56, 50)">
            <circle cx="0" cy="0" r="15" fill="#0f172a" stroke="#e2e8f0" strokeWidth="2.5" />
            <line x1="-8" y1="0" x2="-32" y2="0" stroke="#f8fafc" strokeWidth="5.5" strokeLinecap="round" />
          </g>
        )}
        {sunk && (
          <>
            <circle cx={viewW * 0.42} cy="48" r="24" fill="rgba(249,115,22,0.58)" />
            <circle cx={viewW * 0.68} cy="52" r="20" fill="rgba(239,68,68,0.62)" />
          </>
        )}
      </g>
    </svg>
  );
}

/** Positioned continuous warship spanning 100% of its occupied cells */
function NavalShipSvg({
  ship,
  team,
  sunk,
  gridSize,
  dimmed = false,
}: {
  ship: BattleshipShip;
  team: TeamId;
  sunk: boolean;
  gridSize: number;
  dimmed?: boolean;
}) {
  const firstCell = Math.min(...ship.cells);
  const row = Math.floor(firstCell / gridSize);
  const col = firstCell % gridSize;
  const pct = 100 / gridSize;

  return (
    <div
      style={{
        top: `${row * pct}%`,
        left: `${col * pct}%`,
        width: `${(ship.horizontal ? ship.length : 1) * pct}%`,
        height: `${(ship.horizontal ? 1 : ship.length) * pct}%`,
      }}
      className={`pointer-events-none absolute z-10 p-[2px] transition-opacity duration-150 ${
        dimmed ? 'opacity-25' : 'opacity-100'
      }`}
    >
      <ShipGraphic length={ship.length} horizontal={ship.horizontal} team={team} sunk={sunk} />
    </div>
  );
}

function buildRandomLocalFleet(
  defs: BattleshipPublicState['shipDefs'],
  size: number
): BattleshipShip[] {
  const occupied = new Set<number>();
  const placedShips: BattleshipShip[] = [];
  for (const def of defs) {
    let placed = false;
    for (let attempt = 0; attempt < 200 && !placed; attempt++) {
      const horizontal = Math.random() < 0.5;
      const r = Math.floor(Math.random() * (horizontal ? size : size - def.length + 1));
      const c = Math.floor(Math.random() * (horizontal ? size - def.length + 1 : size));
      const cells: number[] = [];
      for (let i = 0; i < def.length; i++) {
        cells.push((horizontal ? r : r + i) * size + (horizontal ? c + i : c));
      }
      if (cells.every((idx) => !occupied.has(idx))) {
        cells.forEach((idx) => occupied.add(idx));
        placedShips.push({
          id: def.id,
          length: def.length,
          cells: cells.sort((a, b) => a - b),
          horizontal,
        });
        placed = true;
      }
    }
  }
  return placedShips;
}

interface DragSnapshot {
  shipId: string;
  length: number;
  horizontal: boolean;
  grabOffset: number;
  pointerX: number;
  pointerY: number;
  startX: number;
  startY: number;
  moved: boolean;
  fromPlaced: boolean;
  hoverCell: number | null;
  cellW: number;
  cellH: number;
}

export function BattleshipBoard({
  lang,
  state,
  phase,
  currentTurn,
  role,
  canControl,
  team1Name,
  team2Name,
  goalsToWin,
  onStrike,
  onPlaceFleet,
  onTeacherAutoDeploy,
}: BattleshipBoardProps) {
  const isAr = lang === 'ar';
  const size = state.size;
  const totalCells = size * size;
  const isPlayer1 = role === 'team1';
  const isPlayer2 = role === 'team2';
  const isTeacher = role === 'teacher';
  const myTeam: TeamId | null = isPlayer1 ? 'team1' : isPlayer2 ? 'team2' : null;
  const myReady = isPlayer1 ? state.team1Ready : isPlayer2 ? state.team2Ready : false;

  const gridRef = useRef<HTMLDivElement | null>(null);
  const [placedShips, setPlacedShips] = useState<BattleshipShip[]>([]);
  const [selectedShipId, setSelectedShipId] = useState<string>(state.shipDefs[0]?.id || 'destroyer');
  const [horizontal, setHorizontal] = useState(true);
  const [dragUI, setDragUI] = useState<DragSnapshot | null>(null);

  // Refs prevent listener teardown/churn on every mouse pixel move!
  const dragRef = useRef<DragSnapshot | null>(null);
  const placedRef = useRef<BattleshipShip[]>([]);
  placedRef.current = placedShips;

  const computeCells = (anchorIdx: number, length: number, isHoriz: boolean, grabOffset: number): number[] | null => {
    const ar = Math.floor(anchorIdx / size);
    const ac = anchorIdx % size;
    const startR = isHoriz ? ar : ar - grabOffset;
    const startC = isHoriz ? ac - grabOffset : ac;
    const cells: number[] = [];
    for (let i = 0; i < length; i++) {
      const nr = isHoriz ? startR : startR + i;
      const nc = isHoriz ? startC + i : startC;
      if (nr < 0 || nc < 0 || nr >= size || nc >= size) return null;
      cells.push(nr * size + nc);
    }
    return cells;
  };

  const canFit = (cells: number[] | null, excludeId: string, list: BattleshipShip[]): boolean => {
    if (!cells) return false;
    return cells.every((c) => !list.some((s) => s.id !== excludeId && s.cells.includes(c)));
  };

  const cellAtPoint = (clientX: number, clientY: number): number | null => {
    const el = gridRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) {
      return null;
    }
    const c = Math.min(size - 1, Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * size)));
    const r = Math.min(size - 1, Math.max(0, Math.floor(((clientY - rect.top) / rect.height) * size)));
    return r * size + c;
  };

  const rotateShip = (shipId: string) => {
    const list = placedRef.current;
    const existing = list.find((s) => s.id === shipId);
    if (!existing) {
      setHorizontal((h) => !h);
      return;
    }
    const nextHoriz = !existing.horizontal;
    const first = Math.min(...existing.cells);
    let r = Math.floor(first / size);
    let c = first % size;
    if (nextHoriz && c + existing.length > size) c = size - existing.length;
    if (!nextHoriz && r + existing.length > size) r = size - existing.length;

    const attempts = [
      computeCells(r * size + c, existing.length, nextHoriz, 0),
      computeCells(first, existing.length, nextHoriz, Math.floor(existing.length / 2)),
    ];
    for (const cells of attempts) {
      if (canFit(cells, existing.id, list)) {
        setPlacedShips((prev) =>
          prev.map((s) =>
            s.id === existing.id
              ? { ...s, horizontal: nextHoriz, cells: cells!.sort((a, b) => a - b) }
              : s
          )
        );
        setHorizontal(nextHoriz);
        return;
      }
    }
  };

  // Single persistent window drag session listeners — ZERO lag, ZERO dropped events!
  const beginDrag = (snap: DragSnapshot) => {
    dragRef.current = snap;
    setDragUI(snap);

    const onMove = (e: PointerEvent) => {
      const cur = dragRef.current;
      if (!cur) return;
      const moved = cur.moved || Math.hypot(e.clientX - cur.startX, e.clientY - cur.startY) > 5;
      const hoverCell = cellAtPoint(e.clientX, e.clientY);
      const next: DragSnapshot = {
        ...cur,
        pointerX: e.clientX,
        pointerY: e.clientY,
        moved,
        hoverCell,
      };
      dragRef.current = next;
      setDragUI(next);
    };

    const onUp = (e: PointerEvent) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);

      const cur = dragRef.current;
      dragRef.current = null;
      setDragUI(null);
      if (!cur) return;

      if (!cur.moved) {
        // Short click/tap on a placed ship rotates it in place!
        if (cur.fromPlaced) {
          rotateShip(cur.shipId);
        }
        setSelectedShipId(cur.shipId);
        return;
      }

      const dropCell = cellAtPoint(e.clientX, e.clientY);
      if (dropCell === null) return;
      const candidate = computeCells(dropCell, cur.length, cur.horizontal, cur.grabOffset);
      if (!canFit(candidate, cur.shipId, placedRef.current)) return;

      const updated: BattleshipShip = {
        id: cur.shipId,
        length: cur.length,
        cells: candidate!.sort((a, b) => a - b),
        horizontal: cur.horizontal,
      };
      setPlacedShips((prev) => {
        const next = [...prev.filter((s) => s.id !== cur.shipId), updated];
        const unplaced = state.shipDefs.find((d) => !next.some((s) => s.id === d.id));
        if (unplaced) setSelectedShipId(unplaced.id);
        return next;
      });
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  // R key rotates while idle OR mid-drag!
  useEffect(() => {
    if (phase !== 'SETUP' || isTeacher || role === 'spectator' || myReady) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'r' || e.key === 'R') {
        if (dragRef.current) {
          const next: DragSnapshot = {
            ...dragRef.current,
            horizontal: !dragRef.current.horizontal,
          };
          dragRef.current = next;
          setDragUI(next);
        } else {
          rotateShip(selectedShipId);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, isTeacher, role, myReady, selectedShipId]);

  const measureCellSize = () => {
    const rect = gridRef.current?.getBoundingClientRect();
    if (!rect) return { cellW: 66, cellH: 66 };
    return { cellW: rect.width / size, cellH: rect.height / size };
  };

  const occupiedMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const s of placedShips) {
      for (const c of s.cells) map.set(c, s.id);
    }
    return map;
  }, [placedShips]);

  const preview = useMemo(() => {
    if (dragUI && dragUI.moved && dragUI.hoverCell !== null) {
      const cells = computeCells(dragUI.hoverCell, dragUI.length, dragUI.horizontal, dragUI.grabOffset);
      return { cells: cells || [], valid: canFit(cells, dragUI.shipId, placedShips) };
    }
    return { cells: [] as number[], valid: false };
  }, [dragUI, placedShips, size]);

  const handleEmptyCellClick = (idx: number) => {
    if (dragRef.current || occupiedMap.has(idx)) return;
    const def = state.shipDefs.find((d) => d.id === selectedShipId);
    if (!def) return;
    const cells = computeCells(idx, def.length, horizontal, 0);
    if (!canFit(cells, def.id, placedShips)) return;
    const updated: BattleshipShip = {
      id: def.id,
      length: def.length,
      cells: cells!.sort((a, b) => a - b),
      horizontal,
    };
    const next = [...placedShips.filter((s) => s.id !== def.id), updated];
    setPlacedShips(next);
    const unplaced = state.shipDefs.find((d) => !next.some((s) => s.id === d.id));
    if (unplaced) setSelectedShipId(unplaced.id);
  };

  const allPlaced = placedShips.length === state.shipDefs.length;

  // =========================================================================
  // PRE-MATCH FLEET DEPLOYMENT PHASE (phase === 'SETUP')
  // =========================================================================
  if (phase === 'SETUP') {
    if (isTeacher || role === 'spectator') {
      return (
        <div className="ps-glass flex flex-col items-center justify-center rounded-3xl px-6 py-12 text-center">
          <Anchor className="mb-3 h-10 w-10 text-cyan-300" />
          <h2 className="font-display text-2xl font-bold text-white">
            {isAr ? 'مرحلة توزيع السفن' : 'Fleet Deployment Phase'}
          </h2>
          <p className="mt-1.5 max-w-md text-xs text-slate-300">
            {isAr
              ? 'كل طالب يوزّع سفنه بالسحب والتدوير قبل بدء الأسئلة.'
              : 'Each player is dragging and rotating their warships into position.'}
          </p>

          <div className="mt-6 grid w-full max-w-md grid-cols-2 gap-4">
            <div
              className={`rounded-2xl border p-4 ${
                state.team1Ready ? 'border-emerald-400/50 bg-emerald-500/12' : 'border-white/12 bg-black/25'
              }`}
            >
              <div className="font-display text-sm font-bold text-[#5eb1ff]">{team1Name}</div>
              <div className="mt-1 text-xs font-semibold text-white">
                {state.team1Ready ? (isAr ? '✓ جاهز' : '✓ Ready') : isAr ? 'يوزع السفن...' : 'Placing...'}
              </div>
            </div>
            <div
              className={`rounded-2xl border p-4 ${
                state.team2Ready ? 'border-emerald-400/50 bg-emerald-500/12' : 'border-white/12 bg-black/25'
              }`}
            >
              <div className="font-display text-sm font-bold text-rose-400">{team2Name}</div>
              <div className="mt-1 text-xs font-semibold text-white">
                {state.team2Ready ? (isAr ? '✓ جاهز' : '✓ Ready') : isAr ? 'يوزع السفن...' : 'Placing...'}
              </div>
            </div>
          </div>

          {isTeacher && (
            <button
              type="button"
              onClick={onTeacherAutoDeploy}
              className="mt-7 inline-flex items-center gap-2 rounded-full bg-white px-6 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-slate-200"
            >
              <Shuffle className="h-3.5 w-3.5" />
              {isAr ? 'توزيع تلقائي وبدء المعركة' : 'Auto-Deploy & Start Battle'}
            </button>
          )}
        </div>
      );
    }

    if (myReady) {
      return (
        <div className="ps-glass flex flex-col items-center justify-center rounded-3xl px-6 py-12 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300">
            <Check className="h-6 w-6" />
          </div>
          <h2 className="font-display text-xl font-bold text-white">
            {isAr ? 'تم تأمين أسطولك!' : 'Fleet Locked In!'}
          </h2>
          <p className="mt-1.5 text-xs text-slate-300">
            {isAr ? 'بانتظار المنافس...' : 'Waiting for your opponent...'}
          </p>
        </div>
      );
    }

    return (
      <div className="ps-glass relative flex flex-col items-center rounded-3xl px-4 py-6 sm:px-8 sm:py-8">
        <div className="mb-5 flex w-full max-w-[740px] flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-display text-xl font-bold text-white">
              <Anchor className="h-5 w-5 text-cyan-300" />
              {isAr ? 'اسحب ودوّر سفنك' : 'Drag & Rotate Your Fleet'}
            </h2>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-300">
              <Move className="h-3.5 w-3.5 text-sky-300" />
              {isAr
                ? 'اسحب أي سفينة على الشبكة، واضغط عليها لتدويرها (أو زر R)'
                : 'Drag ships smoothly onto the grid — click a placed ship (or press R) to rotate'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => rotateShip(selectedShipId)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.08] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/[0.18]"
            >
              <RotateCw className="h-3.5 w-3.5" />
              {isAr ? 'تدوير (R)' : 'Rotate (R)'}
            </button>
            <button
              type="button"
              onClick={() => setPlacedShips(buildRandomLocalFleet(state.shipDefs, size))}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/[0.14]"
            >
              <Shuffle className="h-3.5 w-3.5" />
              {isAr ? 'عشوائي' : 'Random'}
            </button>
            <button
              type="button"
              onClick={() => {
                setPlacedShips([]);
                setSelectedShipId(state.shipDefs[0]?.id || 'destroyer');
              }}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/12 bg-white/[0.04] text-slate-300 transition hover:bg-rose-500/20 hover:text-rose-200"
              title={isAr ? 'مسح' : 'Clear'}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="grid w-full max-w-[740px] gap-6 md:grid-cols-[248px_1fr] md:items-center">
          {/* Draggable Real-Ship Dock */}
          <div className="space-y-2.5">
            {state.shipDefs.map((def) => {
              const placed = placedShips.find((s) => s.id === def.id);
              const selected = selectedShipId === def.id;
              return (
                <div
                  key={def.id}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    const { cellW, cellH } = measureCellSize();
                    setSelectedShipId(def.id);
                    beginDrag({
                      shipId: def.id,
                      length: def.length,
                      horizontal: placed ? placed.horizontal : horizontal,
                      grabOffset: Math.floor(def.length / 2),
                      pointerX: e.clientX,
                      pointerY: e.clientY,
                      startX: e.clientX,
                      startY: e.clientY,
                      moved: false,
                      fromPlaced: Boolean(placed),
                      hoverCell: null,
                      cellW,
                      cellH,
                    });
                  }}
                  className={`flex cursor-grab touch-none select-none items-center justify-between gap-2 rounded-2xl border p-3 transition active:cursor-grabbing ${
                    selected
                      ? 'border-white bg-[#0070d1]/28 shadow-[0_0_20px_rgba(0,112,209,0.4)]'
                      : placed
                      ? 'border-emerald-400/40 bg-emerald-500/10'
                      : 'border-white/12 bg-black/30 hover:border-white/40'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-white">
                      <span>{isAr ? def.nameAr : def.nameEn}</span>
                      {placed && <Check className="h-3.5 w-3.5 text-emerald-300" />}
                    </div>
                    <div className="h-7" style={{ width: `${def.length * 44}px`, maxWidth: '100%' }}>
                      <ShipGraphic
                        length={def.length}
                        horizontal
                        team={myTeam || 'team1'}
                        sunk={false}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => {
                      setSelectedShipId(def.id);
                      rotateShip(def.id);
                    }}
                    className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-black/35 text-slate-200 transition hover:bg-white/20 hover:text-white"
                    title={isAr ? 'تدوير' : 'Rotate'}
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}

            <button
              type="button"
              disabled={!allPlaced}
              onClick={() => onPlaceFleet(placedShips.map((s) => ({ id: s.id, cells: s.cells })))}
              className="mt-3 flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-bold text-slate-950 shadow-[0_0_24px_rgba(255,255,255,0.25)] transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Check className="h-4 w-4" />
              {isAr ? 'تأكيد الأسطول' : 'Confirm Fleet'}
            </button>
          </div>

          {/* Interactive Drag & Drop Ocean Grid */}
          <div dir="ltr" className="mx-auto w-full max-w-[370px] select-none">
            <div className="mb-1 grid grid-cols-5 pl-6 text-center font-mono text-[10px] font-bold text-cyan-300/70">
              {COL_LABELS.map((lbl) => (
                <span key={lbl}>{lbl}</span>
              ))}
            </div>
            <div className="flex">
              <div className="flex w-6 flex-col justify-around text-center font-mono text-[10px] font-bold text-cyan-300/70">
                {Array.from({ length: size }).map((_, r) => (
                  <span key={r}>{r + 1}</span>
                ))}
              </div>
              <div
                ref={gridRef}
                className="relative grid aspect-square flex-1 touch-none grid-cols-5 overflow-hidden rounded-2xl border-2 border-cyan-400/40 bg-[radial-gradient(circle_at_30%_30%,#0c3b5e_0%,#061d34_65%,#041222_100%)] shadow-[0_20px_50px_rgba(0,0,0,0.65)]"
              >
                {placedShips.map((ship) => (
                  <NavalShipSvg
                    key={ship.id}
                    ship={ship}
                    team={myTeam || 'team1'}
                    sunk={false}
                    gridSize={size}
                    dimmed={Boolean(dragUI && dragUI.moved && dragUI.shipId === ship.id)}
                  />
                ))}

                {Array.from({ length: totalCells }).map((_, idx) => {
                  const hasShip = occupiedMap.has(idx);
                  const inPreview = preview.cells.includes(idx);
                  return (
                    <button
                      key={idx}
                      type="button"
                      onPointerDown={(e) => {
                        const ownerId = occupiedMap.get(idx);
                        if (!ownerId) return;
                        e.preventDefault();
                        const ship = placedShips.find((s) => s.id === ownerId);
                        if (!ship) return;
                        const { cellW, cellH } = measureCellSize();
                        setSelectedShipId(ship.id);
                        setHorizontal(ship.horizontal);
                        beginDrag({
                          shipId: ship.id,
                          length: ship.length,
                          horizontal: ship.horizontal,
                          grabOffset: Math.max(0, ship.cells.indexOf(idx)),
                          pointerX: e.clientX,
                          pointerY: e.clientY,
                          startX: e.clientX,
                          startY: e.clientY,
                          moved: false,
                          fromPlaced: true,
                          hoverCell: idx,
                          cellW,
                          cellH,
                        });
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        rotateShip(occupiedMap.get(idx) || selectedShipId);
                      }}
                      onClick={() => handleEmptyCellClick(idx)}
                      className={`relative z-20 border border-cyan-300/18 transition-colors ${
                        hasShip
                          ? 'cursor-grab active:cursor-grabbing'
                          : 'cursor-crosshair hover:bg-white/10'
                      } ${
                        inPreview
                          ? preview.valid
                            ? 'bg-emerald-400/40 shadow-[inset_0_0_12px_rgba(16,185,129,0.85)]'
                            : 'bg-rose-500/45 shadow-[inset_0_0_12px_rgba(244,63,94,0.85)]'
                          : ''
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Real Full-Scale Warship Floating Under Mouse / Finger During Drag! */}
        {dragUI && dragUI.moved && (
          <div
            style={{
              left: dragUI.pointerX,
              top: dragUI.pointerY,
              width: dragUI.horizontal ? dragUI.length * dragUI.cellW : dragUI.cellW,
              height: dragUI.horizontal ? dragUI.cellH : dragUI.length * dragUI.cellH,
              transform: 'translate(-50%, -50%) scale(1.04)',
            }}
            className="pointer-events-none fixed z-[95] opacity-92 drop-shadow-[0_18px_28px_rgba(0,0,0,0.8)]"
          >
            <ShipGraphic
              length={dragUI.length}
              horizontal={dragUI.horizontal}
              team={myTeam || 'team1'}
              sunk={false}
            />
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // LIVE NAVAL COMBAT PHASE
  // =========================================================================
  const activeCanStrike = phase === 'AIMING' && canControl;
  const targetTeam: TeamId = currentTurn === 'team1' ? 'team2' : 'team1';
  const activeName = currentTurn === 'team1' ? team1Name : team2Name;

  const renderGrid = (
    ownerTeam: TeamId,
    attacks: Array<'hit' | 'miss' | null>,
    interactive: boolean,
    label: string,
    shipsToDraw: BattleshipShip[],
    sunkIds: Set<string>
  ) => (
    <div className="flex flex-col items-center gap-2.5">
      <div className="flex items-center gap-2 text-xs font-bold">
        <span className={`h-2.5 w-2.5 rounded-full ${ownerTeam === 'team1' ? 'bg-[#3898ff]' : 'bg-rose-500'}`} />
        <span className="text-white">{label}</span>
      </div>

      <div dir="ltr" className="w-full max-w-[330px]">
        <div className="mb-1 grid grid-cols-5 pl-5 text-center font-mono text-[10px] font-bold text-cyan-300/65">
          {COL_LABELS.map((lbl) => (
            <span key={lbl}>{lbl}</span>
          ))}
        </div>
        <div className="flex">
          <div className="flex w-5 flex-col justify-around text-center font-mono text-[10px] font-bold text-cyan-300/65">
            {Array.from({ length: size }).map((_, r) => (
              <span key={r}>{r + 1}</span>
            ))}
          </div>
          <div
            className={`relative grid aspect-square flex-1 grid-cols-5 overflow-hidden rounded-2xl border-2 bg-[radial-gradient(circle_at_30%_25%,#0b3656_0%,#061b30_65%,#04111f_100%)] shadow-[0_20px_50px_rgba(0,0,0,0.65)] ${
              interactive ? 'border-[#00ff85]/70 ring-2 ring-[#00ff85]/25' : 'border-cyan-400/25'
            }`}
          >
            {shipsToDraw.map((ship) => (
              <NavalShipSvg
                key={ship.id}
                ship={ship}
                team={ownerTeam}
                sunk={sunkIds.has(ship.id)}
                gridSize={size}
              />
            ))}

            {attacks.map((cell, idx) => {
              const isLast =
                state.lastStrike?.cellIndex === idx &&
                ((state.lastStrike.attacker === 'team1' && ownerTeam === 'team2') ||
                  (state.lastStrike.attacker === 'team2' && ownerTeam === 'team1'));
              const disabled = !interactive || cell !== null;

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={disabled}
                  onClick={() => !disabled && onStrike(idx)}
                  className={`relative z-20 flex aspect-square items-center justify-center border border-cyan-300/15 transition-all duration-150 ${
                    cell === 'hit'
                      ? 'bg-orange-500/35'
                      : cell === 'miss'
                      ? 'bg-sky-900/30'
                      : interactive
                      ? 'cursor-pointer hover:bg-[#00ff85]/25'
                      : ''
                  } ${isLast ? 'ring-2 ring-inset ring-white' : ''}`}
                >
                  {cell === 'hit' && (
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 via-orange-500 to-rose-600 shadow-[0_0_16px_rgba(249,115,22,0.95)]">
                      <Flame className="h-4 w-4 text-white" />
                    </span>
                  )}
                  {cell === 'miss' && <Waves className="h-4 w-4 text-sky-300/80" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );

  const t1ShipsToDraw = isPlayer1 ? state.myShipObjects || [] : state.sunkTeam1Ships || [];
  const t2ShipsToDraw = isPlayer2 ? state.myShipObjects || [] : state.sunkTeam2Ships || [];
  const sunkT1Ids = new Set((state.sunkTeam1Ships || []).map((s) => s.id));
  const sunkT2Ids = new Set((state.sunkTeam2Ships || []).map((s) => s.id));

  return (
    <div className="ps-glass relative flex flex-col items-center justify-center overflow-hidden rounded-3xl px-4 py-6 sm:px-8 sm:py-8">
      <div className="mb-5 flex w-full max-w-[720px] flex-wrap items-center justify-between gap-2 text-xs font-semibold">
        <div className="flex items-center gap-2 text-white">
          <Crosshair className="h-4 w-4 text-cyan-300" />
          <span>
            {phase === 'GOAL' && state.lastStrike
              ? state.lastStrike.sunkShipId
                ? isAr
                  ? 'ضربة قاضية! أغرقت سفينة كاملة — واصل القصف!'
                  : 'SHIP SUNK! Fire again without a question!'
                : state.lastStrike.result === 'hit'
                ? isAr
                  ? 'إصابة مباشرة! كمّل قصفك بدون سؤال!'
                  : 'DIRECT HIT! Bonus strike — keep firing!'
                : isAr
                ? 'في الماء! الدور انتقل للمنافس للإجابة'
                : 'SPLASH! Turn switches to opponent.'
              : activeCanStrike
              ? isAr
                ? `دورك — اقصف رادار ${targetTeam === 'team1' ? team1Name : team2Name}`
                : `Your turn — strike ${targetTeam === 'team1' ? team1Name : team2Name}'s grid!`
              : isAr
              ? `${activeName} يحدد إحداثيات الضربة...`
              : `${activeName} locking target coordinates...`}
          </span>
        </div>
        <div className="font-mono text-[11px] text-slate-400">
          {isAr ? `الهدف: ${goalsToWin} إصابات` : `Target: ${goalsToWin} hits`}
        </div>
      </div>

      <div className="grid w-full max-w-[720px] grid-cols-1 gap-6 sm:grid-cols-2">
        {renderGrid(
          'team1',
          state.attacksByTeam2,
          activeCanStrike && targetTeam === 'team1',
          isAr ? `أسطول ${team1Name}` : `${team1Name}'s Fleet`,
          t1ShipsToDraw,
          sunkT1Ids
        )}
        {renderGrid(
          'team2',
          state.attacksByTeam1,
          activeCanStrike && targetTeam === 'team2',
          isAr ? `أسطول ${team2Name}` : `${team2Name}'s Fleet`,
          t2ShipsToDraw,
          sunkT2Ids
        )}
      </div>

      <div className="mt-5 text-[11px] text-slate-400">
        {isAr
          ? '3 سفن حربية (مدمرة 3 · طراد 2 · زورق 2) — تنكشف السفينة بالكامل عند إغراقها'
          : '3 warships (Destroyer 3 · Cruiser 2 · Patrol 2) — enemy hull revealed when sunk'}
      </div>
    </div>
  );
}

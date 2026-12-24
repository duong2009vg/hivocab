// src/components/wordcraft/TabletopBoard.jsx
// Full-screen free-drag 2D jigsaw tabletop:
// - Root/Main pieces sit CLOSE TOGETHER in a tight, scannable center cluster (no wide spreading!)
// - Affix/Modifier/Chunk pieces scatter organically in a compact reachable cluster right below
// - Chainable merges (yellow 3D blocks, e.g. creative / unhappy / predictable) pop RIGHT BESIDE the root cluster & remain draggable
// - Finalized non-chainable merges (e.g. creation / happiness / carefully) fly straight into the right-side CompletedTray!
// - Invalid / trap pairs shake, bounce back cleanly, and NEVER fuse or display fake words
import React, { useState, useEffect, useRef, useCallback } from 'react';
import TilePiece from './TilePiece.jsx';
import { canRolesCombine } from '../../services/wordCraftEngine.js';
import { playTileSfx } from '../../services/wordCraftStorage.js';

function seededRand(seed) {
  let x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function isPrimaryRole(role) {
  return (
    role === 'root' ||
    role === 'bound_root' ||
    role === 'col_left' ||
    role === 'idiom_left' ||
    role === 'pv_verb' ||
    role === 'comp_left'
  );
}

function getPlayBounds(width, height, hasBigClue = false, clueBottomY = 0) {
  const isDesktopWithTray = width >= 768;
  const isMobile = width < 640;
  const rightSafe = isDesktopWithTray ? 276 : 16;
  const leftSafe = isMobile ? 16 : 24;
  const playWidth = Math.max(280, width - leftSafe - rightSafe);
  const centerX = leftSafe + playWidth / 2;

  const fallbackTopSafe = isMobile
    ? hasBigClue
      ? 236
      : 168
    : hasBigClue
      ? 176
      : 132;

  const topSafe =
    clueBottomY > 0
      ? Math.max(isMobile ? 128 : 108, Math.ceil(clueBottomY) + (isMobile ? 16 : 14))
      : fallbackTopSafe;

  return {
    isDesktopWithTray,
    isMobile,
    leftSafe,
    rightSafe,
    playWidth,
    centerX,
    topSafe,
    maxX: width - rightSafe - (isMobile ? 48 : 76),
    minX: leftSafe + (isMobile ? 48 : 76),
  };
}

/**
 * Computes tight, scannable center root layout + compact organic scattered lower modifiers.
 */
function computeScatteredPieces(
  rootTiles,
  modifierTiles,
  width,
  height,
  seedOffset = 0,
  hasBigClue = false,
  clueBottomY = 0
) {
  const bounds = getPlayBounds(width, height, hasBigClue, clueBottomY);
  const { isMobile, centerX, playWidth, topSafe, minX, maxX } = bounds;

  // 1. Compute root grid metrics FIRST so top row NEVER slips under the floating Clue Card
  const rootCount = rootTiles.length;
  const rootCols = isMobile ? Math.min(rootCount, 2) : Math.min(rootCount, 4);
  const rootRows = Math.max(1, Math.ceil(rootCount / Math.max(1, rootCols)));
  const rootStepX = isMobile ? Math.min(148, (playWidth - 40) / Math.max(1, rootCols)) : 168;
  const rootStepY = isMobile ? 64 : 72;

  const halfRootSpanY = ((rootRows - 1) / 2) * rootStepY;
  const minRootBandY = topSafe + (isMobile ? 42 : 46) + halfRootSpanY;
  const rootBandY = clamp(
    minRootBandY + (isMobile ? 6 : 16),
    minRootBandY,
    Math.max(minRootBandY, height * 0.56)
  );

  const lowestRootY = rootBandY + halfRootSpanY;
  const highestRootY = rootBandY - halfRootSpanY;

  // Divider label sits cleanly below the lowest root tile; modifier band starts well below the divider label
  const botLabelY = lowestRootY + (isMobile ? 48 : 54);
  const botBandTop = botLabelY + (isMobile ? 42 : 44);
  const botBandBottom = Math.max(botBandTop + 68, height - (isMobile ? 116 : 120));
  const botBandHeight = Math.max(68, botBandBottom - botBandTop);

  const pieces = [];
  let seq = 1;

  // 1. Root / Primary tiles — clustered TIGHTLY together near centerX
  rootTiles.forEach((tile, i) => {
    const row = Math.floor(i / rootCols);
    const col = i % rootCols;
    const itemsInRow = row === rootRows - 1 ? rootCount - row * rootCols : rootCols;
    const rowWidth = (itemsInRow - 1) * rootStepX;

    const baseX = centerX - rowWidth / 2 + col * rootStepX;
    const baseY = rootBandY + (row - (rootRows - 1) / 2) * rootStepY;

    const r1 = seededRand(i * 17 + 3 + seedOffset) - 0.5;
    const r2 = seededRand(i * 31 + 7 + seedOffset) - 0.5;
    const r3 = seededRand(i * 43 + 11 + seedOffset) - 0.5;

    const x = clamp(baseX + r1 * 8, minX, maxX);
    const y = clamp(baseY + r2 * 6, topSafe + 38, Math.max(topSafe + 38, botLabelY - 36));
    const rotation = Number((r3 * 3.5).toFixed(1)); // crisp slight desk tilt -1.7° .. +1.7°

    pieces.push({
      uid: `p_${seq++}_${tile.id}`,
      tile,
      x,
      y,
      homeX: x,
      homeY: y,
      rotation,
      zIndex: 10 + i,
      isMerged: false,
      isChainable: false,
      mergedFrom: null,
      rule: null,
      justFused: false,
      shaking: false,
    });
  });

  // 2. Modifier / Affix / Chunk tiles — scattered organically in a compact reachable cluster below roots
  const modCount = modifierTiles.length;
  const modCols = isMobile
    ? modCount <= 4
      ? 2
      : 3
    : modCount <= 3
      ? modCount
      : modCount <= 6
        ? 3
        : 4;
  const modRows = Math.max(1, Math.ceil(modCount / Math.max(1, modCols)));

  const maxClusterW = isMobile ? playWidth - 20 : Math.min(playWidth - 40, modCols * 158);
  const slotW = maxClusterW / Math.max(1, modCols);
  const rowStepY = modRows === 1 ? 0 : clamp(botBandHeight / modRows, 58, 84);

  modifierTiles.forEach((tile, i) => {
    const row = Math.floor(i / modCols);
    const col = i % modCols;
    const itemsInRow = row === modRows - 1 ? modCount - row * modCols : modCols;
    const rowW = (itemsInRow - 1) * slotW;

    const baseX = centerX - rowW / 2 + col * slotW;
    const baseY =
      modRows === 1
        ? botBandTop + Math.min(54, botBandHeight * 0.42)
        : botBandTop + 26 + row * rowStepY;

    const r1 = seededRand(i * 23 + 101 + seedOffset) - 0.5;
    const r2 = seededRand(i * 37 + 211 + seedOffset) - 0.5;
    const r3 = seededRand(i * 53 + 307 + seedOffset) - 0.5;

    const jitterX = r1 * Math.min(28, slotW * 0.22);
    const jitterY = r2 * (isMobile ? 14 : 20);
    const rotation = Number((r3 * 10.5).toFixed(1)); // natural jigsaw scatter -5.2° .. +5.2°

    const x = clamp(baseX + jitterX, minX, maxX);
    const y = clamp(baseY + jitterY, botBandTop + 12, botBandBottom);

    pieces.push({
      uid: `p_${seq++}_${tile.id}`,
      tile,
      x,
      y,
      homeX: x,
      homeY: y,
      rotation,
      zIndex: 20 + i,
      isMerged: false,
      isChainable: false,
      mergedFrom: null,
      rule: null,
      justFused: false,
      shaking: false,
    });
  });

  return {
    pieces,
    centerX,
    rootBandY,
    midLabelY: highestRootY - (isMobile ? 42 : 48),
    botLabelY,
  };
}

export function TabletopBoard({
  boardKey,
  rootTiles = [],
  modifierTiles = [],
  scatterSeed = 0,
  hasBigClue = false,
  clueBottomY = 0,
  onEvaluatePair,
  onWordCompleted,
  shouldRespawnTile,
  shouldKeepChainedResult,
  hintIds = [],
  onInspectRule,
  onActiveTileIdsChange,
}) {
  const boardRef = useRef(null);
  const zCounterRef = useRef(50);
  const uidCounterRef = useRef(500);
  const piecesRef = useRef([]);

  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));

  const [pieces, setPieces] = useState([]);
  const [zoneMetrics, setZoneMetrics] = useState({
    centerX: 520,
    rootBandY: 260,
    midLabelY: 200,
    botLabelY: 390,
  });
  const [selectedUid, setSelectedUid] = useState(null);
  const [draggingUid, setDraggingUid] = useState(null);
  const [magnetTargetUid, setMagnetTargetUid] = useState(null);

  const dragMetaRef = useRef(null);
  const suppressClickRef = useRef(false);

  useEffect(() => {
    piecesRef.current = pieces;
    if (onActiveTileIdsChange) {
      onActiveTileIdsChange(pieces.map((p) => p.tile.id));
    }
  }, [pieces, onActiveTileIdsChange]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleResize = () => {
      const nextW = window.innerWidth;
      const nextH = window.innerHeight;
      setViewport({ width: nextW, height: nextH });
      const b = getPlayBounds(nextW, nextH, hasBigClue, clueBottomY);
      setPieces((prev) =>
        prev.map((p) => ({
          ...p,
          x: clamp(p.x, b.minX, b.maxX),
          y: clamp(p.y, b.topSafe + 36, nextH - 42),
          homeX: clamp(p.homeX, b.minX, b.maxX),
          homeY: clamp(p.homeY, b.topSafe + 36, nextH - 42),
        }))
      );
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [hasBigClue, clueBottomY]);

  // Re-initialize scattered pieces whenever level/pack, scatterSeed, or measured clue card height changes
  useEffect(() => {
    const w = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const h = typeof window !== 'undefined' ? window.innerHeight : 720;
    const layout = computeScatteredPieces(
      rootTiles,
      modifierTiles,
      w,
      h,
      scatterSeed,
      hasBigClue,
      clueBottomY
    );
    // If pieces already exist with active chain merges on the same board, preserve merged state and only shift safely below clueBottomY
    setPieces((prev) => {
      const hasActiveMerges = prev.some((p) => p.isMerged);
      if (hasActiveMerges && prev.length > 0 && prev[0]._boardKey === boardKey && prev[0]._seed === scatterSeed) {
        const b = getPlayBounds(w, h, hasBigClue, clueBottomY);
        const minY = b.topSafe + 38;
        return prev.map((p) => ({
          ...p,
          y: Math.max(p.y, minY),
          homeY: Math.max(p.homeY, minY),
        }));
      }
      return layout.pieces.map((p) => ({ ...p, _boardKey: boardKey, _seed: scatterSeed }));
    });
    setZoneMetrics({
      centerX: layout.centerX,
      rootBandY: layout.rootBandY,
      midLabelY: layout.midLabelY,
      botLabelY: layout.botLabelY,
    });
    setSelectedUid(null);
    setDraggingUid(null);
    setMagnetTargetUid(null);
  }, [boardKey, scatterSeed, hasBigClue, clueBottomY]); // eslint-disable-line react-hooks/exhaustive-deps

  const findNearestTarget = useCallback(
    (draggedPiece, curX, curY) => {
      const isMobile = viewport.width < 640;
      const radiusX = isMobile ? 96 : 118;
      const radiusY = isMobile ? 58 : 68;

      let best = null;
      let bestDist = Infinity;

      for (const candidate of piecesRef.current) {
        if (candidate.uid === draggedPiece.uid) continue;
        // Let players freely drag & arrange root/chainable blocks beside each other without spurious mismatch bounce
        if (isPrimaryRole(draggedPiece.tile.role) && isPrimaryRole(candidate.tile.role)) continue;
        const dx = Math.abs(curX - candidate.x);
        const dy = Math.abs(curY - candidate.y);
        if (dx <= radiusX && dy <= radiusY) {
          const d = Math.hypot(dx, dy);
          const compatible = canRolesCombine(draggedPiece.tile.role, candidate.tile.role);
          const weighted = compatible ? d : d + 48;
          if (weighted < bestDist) {
            bestDist = weighted;
            best = candidate;
          }
        }
      }
      return best;
    },
    [viewport.width]
  );

  // Core combine logic:
  // - Chainable result -> yellow 3D block pops RIGHT BESIDE the root cluster (freely draggable, ready for next affix!)
  // - Finalized non-chainable result -> moves directly into the right-side CompletedTray!
  const executeCombine = useCallback(
    (sourcePiece, targetPiece, originPos = null) => {
      if (!sourcePiece || !targetPiece || sourcePiece.uid === targetPiece.uid) return;

      const outcome = onEvaluatePair?.(sourcePiece.tile, targetPiece.tile);
      if (!outcome) return;

      if (outcome.accepted && outcome.rule) {
        const rule = outcome.rule;
        const isChainable = Boolean(rule.chainable);
        const fusedWord = rule.result.word;
        const mergedLabels = [sourcePiece.tile.label, targetPiece.tile.label];
        const bounds = getPlayBounds(viewport.width, viewport.height, hasBigClue, clueBottomY);

        // Any solved level target (target_hit) ALWAYS drops straight into CompletedTray
        // regardless of whether the word can theoretically chain further.
        // In Sandbox ("Săn Gia Đình Từ"), every discovered word also registers in CompletedTray!
        if (outcome.status === 'sandbox_discovery') {
          onWordCompleted?.(rule, mergedLabels);
        }

        const finalizeIntoTray = outcome.status === 'target_hit' || !isChainable;
        const keepChainedGolden = Boolean(shouldKeepChainedResult?.(rule));

        if (finalizeIntoTray) {
          onWordCompleted?.(rule, mergedLabels);
        }

        if (finalizeIntoTray && !keepChainedGolden) {
          // FINALIZED / SOLVED TARGET WORD (no later step needs it) -> clear consumed pieces!
          setPieces((prev) => {
            // Remove consumed pieces; respawn any original root/modifier still needed for remaining targets/sandbox
            const remaining = prev.filter(
              (p) => p.uid !== sourcePiece.uid && p.uid !== targetPiece.uid
            );
            const nextList = [...remaining];

            const consumedOriginals = [sourcePiece, targetPiece].filter((p) => !p.isMerged);
            for (const orig of consumedOriginals) {
              const alreadyOnBoard = nextList.some(
                (p) => !p.isMerged && p.tile.id === orig.tile.id
              );
              if (!alreadyOnBoard && shouldRespawnTile?.(orig.tile.id, rule.id)) {
                nextList.push({
                  ...orig,
                  uid: `respawn_${++uidCounterRef.current}_${orig.tile.id}`,
                  x: orig.homeX,
                  y: orig.homeY,
                  zIndex: ++zCounterRef.current,
                  justFused: false,
                  shaking: false,
                });
              }
            }
            return nextList;
          });

          setSelectedUid(null);
          return;
        }

        // CHAINABLE INTERMEDIATE WORD (yellow 3D block — still combinable, e.g. creative / unhappy / predictable):
        // Pop right beside the root piece so player sees it immediately and can attach the next affix!
        const nextZ = ++zCounterRef.current;
        const fusedTileId = `root:${fusedWord.toLowerCase()}`;

        // If this exact chainable yellow block is already sitting on the tabletop, just pulse it (no duplicates!)
        const existingChainPiece = piecesRef.current.find(
          (p) => p.isMerged && p.isChainable && p.tile.id === fusedTileId
        );
        if (existingChainPiece) {
          setPieces((prev) =>
            prev.map((p) => {
              if (p.uid === existingChainPiece.uid) {
                return { ...p, zIndex: nextZ, justFused: true };
              }
              if (p.uid === sourcePiece.uid && originPos) {
                return { ...p, x: originPos.x, y: originPos.y };
              }
              return p;
            })
          );
          setSelectedUid(null);
          setTimeout(() => {
            setPieces((prev) =>
              prev.map((p) => (p.uid === existingChainPiece.uid ? { ...p, justFused: false } : p))
            );
          }, 320);
          return;
        }

        const fusedUid = `fused_${++uidCounterRef.current}_${rule.id}`;
        const fusedTile = {
          id: fusedTileId,
          label: fusedWord,
          role: 'root',
          sublabel: rule.result.pos,
          isChained: true,
        };

        // Find a crisp open spot RIGHT BESIDE the root cluster (to the right or left of roots, never covering roots or bottom tray!)
        const anchorRoot = isPrimaryRole(sourcePiece.tile.role) ? sourcePiece : targetPiece;
        const activeRoots = piecesRef.current.filter(
          (p) => !p.isMerged && isPrimaryRole(p.tile.role)
        );
        const existingChainables = piecesRef.current.filter(
          (p) => p.isMerged && p.isChainable && p.uid !== sourcePiece.uid && p.uid !== targetPiece.uid
        );

        const rightmostRootX = activeRoots.reduce((mx, r) => Math.max(mx, r.homeX), anchorRoot.homeX);
        const leftmostRootX = activeRoots.reduce((mn, r) => Math.min(mn, r.homeX), anchorRoot.homeX);

        let fuseX;
        let fuseY = anchorRoot.homeY;

        if (bounds.isMobile) {
          // On narrow mobile screens, place yellow chainable piece cleanly right beside/just below or above the root
          const slotIdx = existingChainables.length;
          const trySpots = [
            { x: clamp(anchorRoot.homeX + 128, bounds.minX + 18, bounds.maxX - 18), y: anchorRoot.homeY },
            { x: clamp(anchorRoot.homeX - 128, bounds.minX + 18, bounds.maxX - 18), y: anchorRoot.homeY },
            { x: clamp(bounds.centerX + (slotIdx % 2 === 0 ? -74 : 74), bounds.minX + 18, bounds.maxX - 18), y: clamp(zoneMetrics.rootBandY - 58, bounds.topSafe + 28, zoneMetrics.botLabelY - 40) },
            { x: clamp(bounds.centerX, bounds.minX + 18, bounds.maxX - 18), y: clamp(zoneMetrics.rootBandY + 58, bounds.topSafe + 28, zoneMetrics.botLabelY - 30) },
          ];
          const picked =
            trySpots.find(
              (spot) =>
                !activeRoots.some((r) => Math.abs(r.homeX - spot.x) < 105 && Math.abs(r.homeY - spot.y) < 46) &&
                !existingChainables.some((c) => Math.abs(c.x - spot.x) < 105 && Math.abs(c.y - spot.y) < 46)
            ) || trySpots[2];
          fuseX = picked.x;
          fuseY = picked.y;
        } else {
          // On tablet/PC, place immediately beside the right edge of the root cluster, then left edge, then upper row!
          const candidateSpots = [
            { x: clamp(rightmostRootX + 178, bounds.minX + 20, bounds.maxX - 20), y: zoneMetrics.rootBandY },
            { x: clamp(leftmostRootX - 178, bounds.minX + 20, bounds.maxX - 20), y: zoneMetrics.rootBandY },
            { x: clamp(rightmostRootX + 178, bounds.minX + 20, bounds.maxX - 20), y: clamp(zoneMetrics.rootBandY - 68, bounds.topSafe + 34, zoneMetrics.botLabelY - 36) },
            { x: clamp(leftmostRootX - 178, bounds.minX + 20, bounds.maxX - 20), y: clamp(zoneMetrics.rootBandY - 68, bounds.topSafe + 34, zoneMetrics.botLabelY - 36) },
          ];
          const picked =
            candidateSpots.find(
              (spot) =>
                !activeRoots.some((r) => Math.abs(r.homeX - spot.x) < 135 && Math.abs(r.homeY - spot.y) < 52) &&
                !existingChainables.some((c) => Math.abs(c.x - spot.x) < 135 && Math.abs(c.y - spot.y) < 52)
            ) || candidateSpots[existingChainables.length % candidateSpots.length];
          fuseX = picked.x;
          fuseY = picked.y;
        }

        const fusedPiece = {
          uid: fusedUid,
          tile: fusedTile,
          x: fuseX,
          y: fuseY,
          homeX: fuseX,
          homeY: fuseY,
          rotation: 0,
          zIndex: nextZ,
          isMerged: true,
          isChainable: true,
          mergedFrom: mergedLabels,
          rule,
          justFused: true,
          shaking: false,
        };

        setPieces((prev) => {
          const remaining = prev.filter(
            (p) => p.uid !== sourcePiece.uid && p.uid !== targetPiece.uid
          );
          const nextList = [...remaining, fusedPiece];

          // Respawn original root/modifier cleanly at its exact home spot if still needed
          const consumedOriginals = [sourcePiece, targetPiece].filter((p) => !p.isMerged);
          for (const orig of consumedOriginals) {
            const alreadyOnBoard = nextList.some((p) => !p.isMerged && p.tile.id === orig.tile.id);
            if (!alreadyOnBoard && shouldRespawnTile?.(orig.tile.id, rule.id)) {
              nextList.push({
                ...orig,
                uid: `respawn_${++uidCounterRef.current}_${orig.tile.id}`,
                x: orig.homeX,
                y: orig.homeY,
                zIndex: ++zCounterRef.current,
                justFused: false,
                shaking: false,
              });
            }
          }

          return nextList;
        });

        setSelectedUid(null);

        setTimeout(() => {
          setPieces((prev) =>
            prev.map((p) => (p.uid === fusedUid ? { ...p, justFused: false } : p))
          );
        }, 320);
        return;
      }

      // REJECTED (invalid_word, trap, or socket_mismatch) -> shake & bounce back, zero fake words!
      setPieces((prev) =>
        prev.map((p) => {
          if (p.uid !== sourcePiece.uid) return p;
          const returnX = originPos ? originPos.x : p.homeX;
          const returnY = originPos ? originPos.y : p.homeY;
          return {
            ...p,
            x: returnX,
            y: returnY,
            shaking: true,
          };
        })
      );

      setSelectedUid(null);

      setTimeout(() => {
        setPieces((prev) =>
          prev.map((p) => (p.uid === sourcePiece.uid ? { ...p, shaking: false } : p))
        );
      }, 280);
    },
    [
      onEvaluatePair,
      onWordCompleted,
      shouldRespawnTile,
      shouldKeepChainedResult,
      viewport.width,
      viewport.height,
      hasBigClue,
      clueBottomY,
      zoneMetrics.rootBandY,
      zoneMetrics.botLabelY,
    ]
  );

  const handlePiecePointerDown = useCallback((piece, e) => {
    if (e.button !== undefined && e.button !== 0) return;
    e.stopPropagation();

    const nextZ = ++zCounterRef.current;
    setPieces((prev) =>
      prev.map((p) => (p.uid === piece.uid ? { ...p, zIndex: nextZ, shaking: false } : p))
    );

    dragMetaRef.current = {
      uid: piece.uid,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: piece.x,
      originY: piece.y,
      moved: false,
    };
  }, []);

  useEffect(() => {
    const onPointerMove = (e) => {
      const meta = dragMetaRef.current;
      if (!meta) return;

      const dx = e.clientX - meta.startClientX;
      const dy = e.clientY - meta.startClientY;

      if (!meta.moved && Math.hypot(dx, dy) > 7) {
        meta.moved = true;
        suppressClickRef.current = true;
        setDraggingUid(meta.uid);
        setSelectedUid(null);
      }

      if (meta.moved) {
        const b = getPlayBounds(viewport.width, viewport.height, hasBigClue);
        const nextX = clamp(meta.originX + dx, b.leftSafe + 42, b.maxX + 26);
        const nextY = clamp(meta.originY + dy, 90, viewport.height - 34);

        setPieces((prev) =>
          prev.map((p) => (p.uid === meta.uid ? { ...p, x: nextX, y: nextY } : p))
        );

        const activePiece = piecesRef.current.find((p) => p.uid === meta.uid);
        if (activePiece) {
          const nearest = findNearestTarget(activePiece, nextX, nextY);
          setMagnetTargetUid(nearest ? nearest.uid : null);
        }
      }
    };

    const onPointerUp = (e) => {
      const meta = dragMetaRef.current;
      if (!meta) return;
      dragMetaRef.current = null;

      if (meta.moved) {
        const dx = e.clientX - meta.startClientX;
        const dy = e.clientY - meta.startClientY;
        const b = getPlayBounds(viewport.width, viewport.height, hasBigClue);
        const dropX = clamp(meta.originX + dx, b.leftSafe + 42, b.maxX + 26);
        const dropY = clamp(meta.originY + dy, 90, viewport.height - 34);

        const draggedPiece = piecesRef.current.find((p) => p.uid === meta.uid);
        const targetPiece = draggedPiece ? findNearestTarget(draggedPiece, dropX, dropY) : null;

        setDraggingUid(null);
        setMagnetTargetUid(null);

        if (draggedPiece && targetPiece) {
          executeCombine(draggedPiece, targetPiece, { x: meta.originX, y: meta.originY });
        }

        setTimeout(() => {
          suppressClickRef.current = false;
        }, 45);
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [viewport.width, viewport.height, hasBigClue, findNearestTarget, executeCombine]);

  const handlePieceClick = useCallback(
    (piece, e) => {
      e.stopPropagation();
      if (suppressClickRef.current) {
        suppressClickRef.current = false;
        return;
      }

      if (!selectedUid) {
        playTileSfx('tap');
        setSelectedUid(piece.uid);
        return;
      }

      if (selectedUid === piece.uid) {
        setSelectedUid(null);
        return;
      }

      const firstPiece = piecesRef.current.find((p) => p.uid === selectedUid);
      if (!firstPiece) {
        setSelectedUid(piece.uid);
        return;
      }

      if (
        !firstPiece.isMerged &&
        !piece.isMerged &&
        isPrimaryRole(firstPiece.tile.role) &&
        isPrimaryRole(piece.tile.role)
      ) {
        playTileSfx('tap');
        setSelectedUid(piece.uid);
        return;
      }

      executeCombine(firstPiece, piece, { x: firstPiece.x, y: firstPiece.y });
    },
    [selectedUid, executeCombine]
  );

  const hintSet = new Set(hintIds || []);
  const isPhraseBoard =
    rootTiles[0]?.role === 'col_left' || rootTiles[0]?.role === 'idiom_left';

  return (
    <div
      ref={boardRef}
      data-testid="wc-tabletop"
      onClick={() => setSelectedUid(null)}
      className="wc-tabletop-canvas fixed inset-0 w-screen h-[100dvh] overflow-hidden select-none"
    >
      {/* Subtle Etched Desk Labels Centered Over the Open Play Area */}
      <div
        aria-hidden="true"
        style={{
          top: `${Math.max(122, zoneMetrics.midLabelY)}px`,
          left: `${zoneMetrics.centerX}px`,
        }}
        className="pointer-events-none absolute -translate-x-1/2 flex items-center gap-2 opacity-65"
      >
        <span className="h-[1px] w-5 sm:w-10 bg-[#BFAF96]" />
        <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#7D6E5D] whitespace-nowrap">
          {isPhraseBoard ? 'Cụm chính — kéo thả tự do' : 'Từ gốc — kéo thả tự do để ghép'}
        </span>
        <span className="h-[1px] w-5 sm:w-10 bg-[#BFAF96]" />
      </div>

      <div
        aria-hidden="true"
        style={{
          top: `${Math.max(255, zoneMetrics.botLabelY)}px`,
          left: `${zoneMetrics.centerX}px`,
          width: `${Math.min(540, viewport.width >= 768 ? viewport.width - 310 : viewport.width - 32)}px`,
        }}
        className="pointer-events-none absolute -translate-x-1/2 border-t border-dashed border-[#CBBBA2]/80 pt-1.5 flex justify-center"
      >
        <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[0.13em] text-[#8B7B67] bg-[#FAF5EB]/85 px-2.5 rounded-full whitespace-nowrap">
          {isPhraseBoard
            ? 'Mảnh cụm ghép nối (rải tự do)'
            : 'Mảnh ghép thêm: Tiền tố · Hậu tố · Biến đổi'}
        </span>
      </div>

      {/* Live Draggable 3D Jigsaw Pieces (Roots, Modifiers & Yellow Chainable Merged Blocks!) */}
      {pieces.map((piece) => {
        const isDragging = draggingUid === piece.uid;
        const isSelected = selectedUid === piece.uid;
        const isMagnet = magnetTargetUid === piece.uid;
        const isHinted = !piece.isMerged && hintSet.has(piece.tile.id);

        const activeRotation = isDragging || isSelected || isMagnet ? 0 : piece.rotation;
        const activeScale = isDragging ? 1.08 : isMagnet ? 1.05 : isSelected ? 1.04 : 1;

        return (
          <div
            key={piece.uid}
            data-piece-uid={piece.uid}
            style={{
              position: 'absolute',
              left: `${piece.x}px`,
              top: `${piece.y}px`,
              zIndex: isDragging ? 90 : piece.zIndex,
              transform: `translate(-50%, -50%) rotate(${activeRotation}deg) scale(${activeScale})`,
              transition: isDragging
                ? 'none'
                : 'left 210ms cubic-bezier(0.22, 1, 0.36, 1), top 210ms cubic-bezier(0.22, 1, 0.36, 1), transform 170ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
            className={piece.shaking ? 'wc-shake-piece' : ''}
          >
            <TilePiece
              tile={piece.tile}
              selected={isSelected}
              highlighted={isHinted}
              lifted={isDragging}
              magnetTarget={isMagnet}
              justFused={piece.justFused}
              isMerged={piece.isMerged}
              isChainable={piece.isChainable}
              mergedFrom={piece.mergedFrom}
              onClick={(e) => handlePieceClick(piece, e)}
              onPointerDown={(e) => handlePiecePointerDown(piece, e)}
              onInspect={piece.rule ? () => onInspectRule?.(piece.rule) : undefined}
            />
          </div>
        );
      })}
    </div>
  );
}

export default TabletopBoard;

// src/components/arena3d/ArenaStageCanvas.jsx
// Smart graphics host: lazy-loads either the Three.js 3D Cel-Shaded Engine or the 2D BvnBattleCanvas
// so 2D users never download Three.js and 3D users never download the 2D canvas engine.
import React, { Suspense, lazy, memo, useCallback, useMemo, useState } from 'react';
import { isWebGLAvailable } from './toonMaterials.js';

const BvnBattleCanvas = lazy(() => import('../arena/BvnBattleCanvas.jsx'));
const BattleArena3DCanvas = lazy(() => import('./BattleArena3DCanvas.jsx'));

const STAGE_FALLBACK = (
  <div
    className="w-full h-full"
    style={{
      background: 'linear-gradient(180deg, #86dfd1 0%, #52b5b2 44%, #448f5c 45%, #377a4d 100%)',
    }}
  />
);

const ArenaStageCanvas = memo(function ArenaStageCanvas({ graphicsMode = '3d', graphicsQuality = 'auto', ...props }) {
  const [webglError, setWebglError] = useState(false);
  const canUseWebGL = useMemo(() => isWebGLAvailable(), []);
  const handleWebGLFailed = useCallback(() => setWebglError(true), []);

  const use2D = graphicsMode === '2d' || graphicsQuality === '2d' || !canUseWebGL || webglError;

  return (
    <Suspense fallback={STAGE_FALLBACK}>
      {use2D ? (
        <BvnBattleCanvas {...props} />
      ) : (
        <BattleArena3DCanvas
          {...props}
          graphicsQuality={graphicsQuality}
          onWebGLFailed={handleWebGLFailed}
        />
      )}
    </Suspense>
  );
});

export default ArenaStageCanvas;

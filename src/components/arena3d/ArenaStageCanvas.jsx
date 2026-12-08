// src/components/arena3d/ArenaStageCanvas.jsx
// Smart graphics host: mounts the Three.js 3D Cel-Shaded Engine by default,
// and gracefully switches to the classic 2D BvnBattleCanvas when user picks 2D or WebGL is unavailable.
import React, { useMemo, useState } from 'react';
import BvnBattleCanvas from '../arena/BvnBattleCanvas.jsx';
import BattleArena3DCanvas from './BattleArena3DCanvas.jsx';
import { isWebGLAvailable } from './toonMaterials.js';

export default function ArenaStageCanvas({ graphicsMode = '3d', ...props }) {
  const [webglError, setWebglError] = useState(false);
  const canUseWebGL = useMemo(() => isWebGLAvailable(), []);

  if (graphicsMode === '2d' || !canUseWebGL || webglError) {
    return <BvnBattleCanvas {...props} />;
  }

  return (
    <BattleArena3DCanvas
      {...props}
      onWebGLFailed={() => setWebglError(true)}
    />
  );
}

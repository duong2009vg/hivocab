// src/components/arena3d/BattleArena3DCanvas.jsx
// Full 60fps Three.js r187 Cel-Shaded 3D Battle Engine:
// - Drop-in compatible with BvnBattleCanvas props + 360-degree preview turntable + full-bleed Lobby 3D mode
// - Procedural 3D diorama stages, 16 rigged chibi fighters, 3D combat choreography, camera rig, and R2 portrait Ulti Cut-In!
import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { getCharacterById, getStageById } from '../arena/CharacterRoster.js';
import { loadStage3D } from './Stage3DBuilder.js';
import { createFighter3DController } from './Fighter3DBuilder.js';
import { createCombatVFX3D } from './CombatVFX3D.js';
import {
  getTierRenderBudget,
  resolveGraphicsTier,
  setActiveGraphicsTier,
} from './art/deviceProfile.js';

const P1_REST_X = -2.35;
const P2_REST_X = 2.35;
const CLIP_DURATIONS = {
  idle: 1.0,
  walk: 0.45,
  dash: 0.3,
  attack: 0.32,
  attack1: 0.3,
  attack2: 0.32,
  attack3: 0.42,
  skill: 0.48,
  super: 0.72,
  hurt: 0.35,
  win: 1.0,
  ko: 0.8,
};

function makeActorState(id, restX, facing) {
  return {
    id,
    rig: null,
    x: restX,
    restX,
    facing,
    clip: 'idle',
    clipElapsed: 0,
    clipDuration: 1.0,
    knockX: 0,
    flashTimer: 0,
    auraTimer: 0,
    hurtTimer: 0,
    koMode: null, // null | 'win' | 'lose'
    queue: [],
    currentStep: null,
    ghostTimer: 0,
  };
}

export default function BattleArena3DCanvas({
  p1Id = 'ichigo',
  p2Id = 'naruto',
  stageId = 'jingyantin',
  combatEvent = null,
  previewTrigger = null,
  comboCount = 0,
  p1Mana = 0,
  p2Mana = 0,
  doubleStrikeActive = false,
  reduceShake = false,
  reduceFlash = false,
  graphicsQuality = 'auto',
  paused = false,
  targetFps = 60,
  previewMode = false,
  lobbyMode = false,
  transparentBg = false,
  previewLabel = '',
  onHeroClick = null,
  onStageReady = null,
  className = '',
  onWebGLFailed = null,
}) {
  const graphicsTier = resolveGraphicsTier(graphicsQuality);
  setActiveGraphicsTier(graphicsTier);
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const labelAnchorRef = useRef(null);
  const flashOverlayRef = useRef(null);
  const lastLabelPosRef = useRef({ left: -1, top: -1 });
  const stageLoadSeqRef = useRef(0);
  const footProjVecRef = useRef(new THREE.Vector3());
  const [skyGradient, setSkyGradient] = useState(
    'linear-gradient(180deg, #86dfd1 0%, #52b5b2 44%, #448f5c 45%, #377a4d 100%)'
  );
  const [cutInState, setCutInState] = useState(null);
  const [dramaticState, setDramaticState] = useState(null);

  const stateRef = useRef({
    scene: null,
    camera: null,
    renderer: null,
    keyLight: null,
    hemiLight: null,
    stage: null,
    vfx: null,
    p1: makeActorState(p1Id, previewMode ? 0 : lobbyMode ? -2.3 : P1_REST_X, 1),
    p2: makeActorState(p2Id, P2_REST_X, -1),
    camPosTarget: new THREE.Vector3(0, 2.65, 10.8),
    camLookTarget: new THREE.Vector3(0, 0.15, 0),
    camPosCurrent: new THREE.Vector3(0, 2.65, 10.8),
    camLookCurrent: new THREE.Vector3(0, 0.15, 0),
    camRoll: 0,
    camRollTarget: 0,
    trauma: 0,
    hitStop: 0,
    flashAlpha: 0,
    previewYaw: 0.24,
    moveCycle: 0,
    previewMode,
    lobbyMode,
    transparentBg,
    reduceShake,
    reduceFlash,
    p1Meta: getCharacterById(p1Id),
    p2Meta: getCharacterById(p2Id),
    stageMeta: getStageById(stageId),
    lastEventId: null,
    lastPreviewId: null,
    cutInTimer: null,
    dramaticTimer: null,
    p1Mana: 0,
    p2Mana: 0,
    paused: Boolean(paused),
    targetFps: Number(targetFps) || 60,
    viewportW: 1280,
    viewportH: 720,
    onStageReady,
    startLoopFn: null,
    stopLoopFn: null,
  });

  stateRef.current.previewMode = previewMode;
  stateRef.current.lobbyMode = lobbyMode;
  stateRef.current.transparentBg = transparentBg;
  stateRef.current.reduceShake = reduceShake;
  stateRef.current.reduceFlash = reduceFlash;
  stateRef.current.paused = Boolean(paused);
  stateRef.current.targetFps = Number(targetFps) || 60;
  stateRef.current.onStageReady = onStageReady;
  stateRef.current.p1Mana = Number(p1Mana) || 0;
  stateRef.current.p2Mana = Number(p2Mana) || 0;
  stateRef.current.p1Meta = getCharacterById(p1Id);
  stateRef.current.p2Meta = getCharacterById(p2Id);
  stateRef.current.stageMeta = getStageById(stageId);

  const triggerDramaticSpeedlines = (accent = '#ECA43B', durationMs = 620, { isUlti = false } = {}) => {
    const s = stateRef.current;
    if (s.reduceFlash) return;
    if (s.dramaticTimer) clearTimeout(s.dramaticTimer);
    setDramaticState({ id: Date.now(), accent, isUlti });
    s.dramaticTimer = setTimeout(() => {
      setDramaticState(null);
      s.dramaticTimer = null;
    }, durationMs);
  };

  const showCutInBanner = (charMeta, durationMs = 760) => {
    const s = stateRef.current;
    if (s.reduceFlash) return;
    if (s.cutInTimer) clearTimeout(s.cutInTimer);
    setCutInState({
      id: Date.now(),
      faceUrl: charMeta?.faces?.big || '',
      accent: charMeta?.accent || '#F4D06F',
      shortName: charMeta?.shortName || 'ULTI',
      ultiName: charMeta?.ultiName || 'TUYỆT CHIÊU TỐI THƯỢNG',
    });
    s.cutInTimer = setTimeout(() => {
      setCutInState(null);
      s.cutInTimer = null;
    }, durationMs);
  };

  const triggerFlash = (strength) => {
    const s = stateRef.current;
    if (s.reduceFlash) return;
    s.flashAlpha = Math.max(s.flashAlpha, strength);
    if (flashOverlayRef.current) {
      flashOverlayRef.current.style.opacity = (s.flashAlpha * 0.45).toFixed(3);
    }
  };

  // Mount & swap Fighter 3D meshes whenever p1Id / p2Id changes
  const mountFighter = (slotKey, fighterId) => {
    const s = stateRef.current;
    if (!s.scene) return;
    const actor = s[slotKey];
    if (actor.rig) {
      s.scene.remove(actor.rig.root);
      actor.rig.dispose();
      actor.rig = null;
    }
    const rig = createFighter3DController(fighterId);
    actor.id = fighterId;
    actor.rig = rig;
    rig.root.position.set(actor.x, 0, 0);
    s.scene.add(rig.root);
  };

  // Mount & swap 3D Procedural Stage asynchronously whenever stageId changes (uses LRU cache + compileAsync)
  const mountStage = (nextStageId) => {
    const s = stateRef.current;
    if (!s.scene || s.transparentBg) return;
    if (s.stage?.id === nextStageId) {
      s.onStageReady?.(nextStageId);
      return;
    }
    const seq = ++stageLoadSeqRef.current;
    loadStage3D(nextStageId)
      .then(async (stage) => {
        if (seq !== stageLoadSeqRef.current || !s.scene) {
          stage.release?.();
          return;
        }
        if (s.stage) {
          s.scene.remove(s.stage.group);
          s.stage.release ? s.stage.release() : s.stage.dispose();
          s.stage = null;
        }
        s.stage = stage;
        s.scene.add(stage.group);
        setSkyGradient(stage.skyGradientCss);

        s.scene.fog = new THREE.Fog(stage.fogColor, stage.fogNear, stage.fogFar);
        if (s.keyLight) {
          s.keyLight.color.setHex(stage.keyLightColor);
          s.keyLight.intensity = stage.keyLightIntensity;
          s.keyLight.position.set(stage.keyLightPos[0], stage.keyLightPos[1], stage.keyLightPos[2]);
        }
        if (s.hemiLight) {
          s.hemiLight.color.setHex(stage.hemiSky);
          s.hemiLight.groundColor.setHex(stage.hemiGround);
          s.hemiLight.intensity = stage.hemiIntensity;
        }
        // Pre-compile GLSL shaders off-frame when supported so first battle frame has zero jank
        if (s.renderer?.compileAsync && s.camera) {
          try {
            await s.renderer.compileAsync(s.scene, s.camera);
          } catch (_) {}
        }
        if (seq === stageLoadSeqRef.current) {
          s.onStageReady?.(nextStageId);
        }
      })
      .catch((err) => {
        console.warn('[BattleArena3DCanvas] Stage load failed:', err?.message || err);
      });
  };

  // Combat impact helper
  const applyDefenderImpact = (
    defender,
    attackerFacing,
    accent,
    { isSuper = false, knock = 0.65, withSmoke = false, elementKind = 'crescent_slash', fromX = null } = {}
  ) => {
    const s = stateRef.current;
    s.hitStop = isSuper ? 0.085 : 0.042;
    s.trauma = Math.min(1, s.trauma + (isSuper ? 0.68 : 0.34));
    triggerFlash(isSuper ? 0.38 : 0.14);

    // Dynamic clash dolly-in + subtle anime Dutch tilt
    s.camPosTarget.set(defender.x * 0.32, isSuper ? 2.45 : 2.65, isSuper ? 8.8 : 9.9);
    s.camLookTarget.set(defender.x * 0.35, 1.0, 0);
    s.camRollTarget = attackerFacing * (isSuper ? 0.05 : 0.022);

    defender.hurtTimer = isSuper ? 0.56 : 0.34;
    defender.clip = 'hurt';
    defender.clipElapsed = 0;
    defender.clipDuration = CLIP_DURATIONS.hurt;
    defender.knockX = attackerFacing * knock;
    defender.flashTimer = s.reduceFlash ? 0 : 0.18;

    s.vfx?.spawnImpactBurst(defender.x, 1.12, 0.15, accent, { isSuper, withSmoke });
    s.vfx?.spawnElementalHit(defender.x, 1.08, 0.15, accent, elementKind, { isSuper, fromX });
    if (knock >= 0.5 || isSuper) {
      s.vfx?.spawnGroundDust(defender.x, 0, -attackerFacing, isSuper ? 6 : 4);
    }
    if (isSuper || knock >= 0.85) {
      s.vfx?.spawnGroundCrack(defender.x, 0, accent, isSuper);
    }
  };

  const getLobbyRestX = (cam) => {
    if (!cam) return -2.55;
    const aspect = cam.aspect || 16 / 9;
    if (aspect < 1.05) return 0; // Narrow mobile: center horizontally
    const camZ = 9.8;
    const halfH = Math.tan(THREE.MathUtils.degToRad((cam.fov || 44) / 2)) * camZ;
    const halfW = halfH * aspect;
    // Place hero cleanly at the exact center of the left half (approx 29% from left edge, leaving right side for compact menu)
    return -Math.min(3.4, halfW * 0.42);
  };

  const getBattleRestX = (cam) => {
    const aspect = cam?.aspect || 16 / 9;
    if (aspect >= 1.0) return P2_REST_X;
    const camZ = 12.2;
    const halfH = Math.tan(THREE.MathUtils.degToRad((cam?.fov || 52) / 2)) * camZ;
    const halfW = halfH * aspect;
    // Keep both fighters well inside narrow mobile portrait edges with generous left/right margin
    return Math.min(P2_REST_X, Math.max(1.1, halfW * 0.52));
  };

  const resetCameraToRest = () => {
    const s = stateRef.current;
    const aspect = s.camera?.aspect || 16 / 9;
    const isMobilePortrait = aspect < 0.92;
    const isMobileLandscape = s.viewportH > 0 && s.viewportH < 500 && aspect >= 1.35;
    if (s.previewMode) {
      s.camPosTarget.set(0, 1.32, 4.4);
      s.camLookTarget.set(0, 1.0, 0);
    } else if (s.lobbyMode) {
      s.camPosTarget.set(0, isMobileLandscape ? 2.1 : 2.35, isMobilePortrait ? 10.6 : isMobileLandscape ? 10.2 : 9.8);
      s.camLookTarget.set(0, isMobilePortrait ? 0.25 : isMobileLandscape ? 0.65 : 0.9, 0);
    } else {
      // Lower lookAt Y shifts both fighters higher into the upper half — clear of the bottom quiz pop-up across portrait, landscape & desktop
      s.camPosTarget.set(0, isMobileLandscape ? 2.45 : 2.65, isMobilePortrait ? 12.2 : isMobileLandscape ? 11.4 : 10.8);
      s.camLookTarget.set(0, isMobilePortrait ? -0.18 : isMobileLandscape ? -0.25 : 0.15, 0);
    }
    s.camRollTarget = 0;
  };

  const queueMoveSequence = (attacker, defender, attackerMeta, mode) => {
    const s = stateRef.current;
    const accent = attackerMeta?.accent || '#F59E0B';
    const meleeX = defender.restX - attacker.facing * 1.05;
    const midX = attacker.restX + attacker.facing * 1.15;
    const projKind = attacker.rig?.spec?.projectile || 'crescent_slash';

    attacker.queue = [];
    attacker.currentStep = null;

    if (mode === 'ultimate') {
      const fighterId = attackerMeta?.id || attacker.id || 'ichigo';
      attacker.auraTimer = 1.75;
      showCutInBanner(attackerMeta, 680);
      triggerDramaticSpeedlines(accent, 1180, { isUlti: true });
      s.vfx?.spawnGroundDust(attacker.x, 0, attacker.facing, 6);
      // Opening Cut-In dolly-in + subtle Dutch angle on caster
      s.camPosTarget.set(attacker.x * 0.35, 2.1, 7.8);
      s.camLookTarget.set(attacker.x * 0.25, 1.2, 0);
      s.camRollTarget = attacker.facing * 0.055;

      const isMeleeUlti =
        fighterId === 'ichigo_bankai' ||
        fighterId === 'kenpachi' ||
        fighterId === 'naruto' ||
        fighterId === 'kakashi';
      const launchX = isMeleeUlti ? meleeX : midX;

      attacker.queue.push(
        // 0.36s Dramatic Cut-In windup charge before unleashing the signature 3D Ulti
        {
          type: 'anim',
          clip: 'skill',
          duration: 0.36,
          impacts: [
            {
              at: 0.85,
              fn: () => {
                // Widen frame to showcase full half-screen signature 3D Ulti
                s.camPosTarget.set(defender.restX * 0.16, 2.3, 8.5);
                s.camLookTarget.set(defender.restX * 0.28, 1.2, 0);
                s.camRollTarget = attacker.facing * 0.035;
              },
            },
          ],
        },
        { type: 'move', clip: 'dash', targetX: launchX, speed: 16.0, ghosts: true },
        {
          type: 'anim',
          clip: 'super',
          duration: 0.86,
          impacts: [
            {
              at: 0.2,
              fn: () => {
                // Unleash character-specific signature 3D Ulti!
                s.vfx?.spawnMegaUlti({
                  fighterId,
                  attackerX: attacker.x,
                  defenderX: defender.x,
                  facing: attacker.facing,
                  color: accent,
                  kind: projKind,
                });
                applyDefenderImpact(defender, attacker.facing, accent, {
                  isSuper: true,
                  knock: 0.72,
                  withSmoke: true,
                  elementKind: projKind,
                  fromX: attacker.x,
                });
              },
            },
            {
              at: 0.56,
              fn: () => {
                s.vfx?.spawnXSlash(defender.x - attacker.facing * 0.4, 1.25, 0.1, attacker.facing, accent, '#FDE047');
                applyDefenderImpact(defender, attacker.facing, '#F97316', {
                  isSuper: true,
                  knock: 1.05,
                  withSmoke: true,
                  elementKind: projKind,
                  fromX: attacker.x,
                });
              },
            },
            {
              at: 0.82,
              fn: () => {
                applyDefenderImpact(defender, attacker.facing, '#FDE047', {
                  isSuper: true,
                  knock: 1.35,
                  withSmoke: true,
                  elementKind: projKind,
                  fromX: attacker.x,
                });
              },
            },
          ],
        },
        { type: 'move', clip: 'dash', targetX: attacker.restX, speed: 12.5, ghosts: true, resetCam: true }
      );
      return;
    }

    if (mode === 'skill_ranged') {
      attacker.auraTimer = 0.65;
      attacker.queue.push(
        { type: 'move', clip: 'walk', targetX: midX, speed: 7.2, ghosts: false },
        {
          type: 'anim',
          clip: 'skill',
          duration: 0.46,
          impacts: [
            {
              at: 0.42,
              fn: () => {
                s.vfx?.spawnGroundDust(attacker.x, 0, attacker.facing, 3);
                s.vfx?.spawnProjectile({
                  x: attacker.x + attacker.facing * 0.65,
                  y: 1.15,
                  z: 0,
                  targetX: defender.x,
                  facing: attacker.facing,
                  color: accent,
                  kind: projKind,
                  speed: 14.5,
                  onHit: () =>
                    applyDefenderImpact(defender, attacker.facing, accent, {
                      isSuper: false,
                      knock: 0.85,
                      withSmoke: true,
                      elementKind: projKind,
                      fromX: attacker.x,
                    }),
                });
              },
            },
          ],
        },
        { type: 'move', clip: 'dash', targetX: attacker.restX, speed: 10.5, ghosts: true, resetCam: true }
      );
      return;
    }

    if (mode === 'combo_3hit') {
      s.vfx?.spawnGroundDust(attacker.x, 0, attacker.facing, 4);
      attacker.queue.push(
        { type: 'move', clip: 'dash', targetX: meleeX, speed: 13.5, ghosts: true },
        {
          type: 'anim',
          clip: 'attack1',
          duration: 0.26,
          impacts: [
            {
              at: 0.45,
              fn: () => {
                s.vfx?.spawnSlashArc(attacker.x, 1.12, 0, attacker.facing, accent, false);
                applyDefenderImpact(defender, attacker.facing, accent, {
                  knock: 0.35,
                  elementKind: projKind,
                  fromX: attacker.x,
                });
              },
            },
          ],
        },
        {
          type: 'anim',
          clip: 'attack2',
          duration: 0.28,
          impacts: [
            {
              at: 0.45,
              fn: () => {
                s.vfx?.spawnSlashArc(attacker.x, 1.05, 0, attacker.facing, '#F59E0B', false);
                applyDefenderImpact(defender, attacker.facing, accent, {
                  knock: 0.5,
                  elementKind: projKind,
                  fromX: attacker.x,
                });
              },
            },
          ],
        },
        {
          type: 'anim',
          clip: 'attack3',
          duration: 0.38,
          impacts: [
            {
              at: 0.5,
              fn: () => {
                s.vfx?.spawnXSlash(attacker.x, 1.2, 0, attacker.facing, accent, '#FDE047');
                applyDefenderImpact(defender, attacker.facing, accent, {
                  isSuper: true,
                  knock: 1.05,
                  withSmoke: true,
                  elementKind: projKind,
                  fromX: attacker.x,
                });
              },
            },
          ],
        },
        { type: 'move', clip: 'dash', targetX: attacker.restX, speed: 11.5, ghosts: true, resetCam: true }
      );
      return;
    }

    // Default Shunpo 2-Hit Blitz
    s.vfx?.spawnGroundDust(attacker.x, 0, attacker.facing, 4);
    attacker.queue.push(
      { type: 'move', clip: 'dash', targetX: meleeX, speed: 15.0, ghosts: true },
      {
        type: 'anim',
        clip: 'attack1',
        duration: 0.26,
        impacts: [
          {
            at: 0.42,
            fn: () => {
              s.vfx?.spawnSlashArc(attacker.x, 1.1, 0, attacker.facing, accent, false);
              applyDefenderImpact(defender, attacker.facing, accent, {
                knock: 0.4,
                elementKind: projKind,
                fromX: attacker.x,
              });
            },
          },
        ],
      },
      {
        type: 'anim',
        clip: 'attack2',
        duration: 0.28,
        impacts: [
          {
            at: 0.48,
            fn: () => {
              s.vfx?.spawnSlashArc(attacker.x, 1.15, 0, attacker.facing, accent, false);
              applyDefenderImpact(defender, attacker.facing, accent, { knock: 0.72, withSmoke: true });
            },
          },
        ],
      },
      { type: 'move', clip: 'dash', targetX: attacker.restX, speed: 12.0, ghosts: true, resetCam: true }
    );
  };

  // Main Three.js Scene & Render Loop (persists across lobby <-> battle so WebGL context is never destroyed!)
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return undefined;

    setActiveGraphicsTier(graphicsTier);
    const budget = getTierRenderBudget(graphicsTier);

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: budget.antialias,
        alpha: true,
        powerPreference: graphicsTier === 'low' ? 'default' : 'high-performance',
      });
    } catch (err) {
      onWebGLFailed?.(err);
      return undefined;
    }

    const s = stateRef.current;
    let activeDpr = Math.min(window.devicePixelRatio || 1, budget.maxDpr);
    renderer.setPixelRatio(activeDpr);
    renderer.shadowMap.enabled = budget.shadows;
    renderer.shadowMap.type = budget.pcfShadows ? THREE.PCFShadowMap : THREE.BasicShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 90);

    // Crisp anime directional key light + hemisphere sky/ground fill
    const hemiLight = new THREE.HemisphereLight(0xbef5ea, 0x3a6b48, 1.15);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff8e6, 2.35);
    keyLight.position.set(7, 13, 8);
    keyLight.castShadow = budget.shadows;
    keyLight.shadow.mapSize.set(budget.shadowMapSize, budget.shadowMapSize);
    keyLight.shadow.bias = -0.0008;
    keyLight.shadow.normalBias = 0.03;
    const sc = keyLight.shadow.camera;
    sc.near = 1;
    sc.far = 48;
    sc.left = -16;
    sc.right = 16;
    sc.top = 14;
    sc.bottom = -14;
    scene.add(keyLight);

    // Subtle rim light from behind to pop chibi silhouettes
    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.75);
    rimLight.position.set(-4, 6, -8);
    scene.add(rimLight);

    s.scene = scene;
    s.camera = camera;
    s.renderer = renderer;
    s.keyLight = keyLight;
    s.hemiLight = hemiLight;
    s.vfx = createCombatVFX3D(scene);

    // Sync initial stage & fighters
    mountStage(stageId);
    s.p1.restX = previewMode ? 0 : lobbyMode ? -2.3 : P1_REST_X;
    s.p1.x = s.p1.restX;
    mountFighter('p1', p1Id);
    if (!previewMode && !lobbyMode) {
      s.p2.restX = P2_REST_X;
      s.p2.x = P2_REST_X;
      mountFighter('p2', p2Id);
    }

    resetCameraToRest();
    s.camPosCurrent.copy(s.camPosTarget);
    s.camLookCurrent.copy(s.camLookTarget);
    camera.position.copy(s.camPosCurrent);
    camera.lookAt(s.camLookCurrent);

    // Expose inspection hook for automated WebGL verification & debugging
    if (typeof window !== 'undefined') {
      window.__hivocab3d = {
        renderer,
        scene,
        camera,
        getStats: () => ({
          drawCalls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles,
          geometries: renderer.info.memory.geometries,
          textures: renderer.info.memory.textures,
          canvas: [canvas.width, canvas.height],
        }),
      };
    }

    let lastW = 0;
    let lastH = 0;
    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      if (w === lastW && h === lastH) return;
      lastW = w;
      lastH = h;
      s.viewportW = w;
      s.viewportH = h;
      camera.aspect = w / h;
      // Adaptive FOV across mobile portrait, mobile landscape, tablet, and desktop/ultrawide
      const isShortLandscape = h < 500 && w / h >= 1.35;
      camera.fov = w < 640 ? 52 : isShortLandscape ? 48 : w > 1600 ? 41 : 44;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      if (s.lobbyMode) {
        const nextRestX = getLobbyRestX(camera);
        s.p1.restX = nextRestX;
        if (!s.p1.currentStep && !s.p1.queue.length) s.p1.x = nextRestX;
      } else if (!s.previewMode) {
        const bx = getBattleRestX(camera);
        s.p1.restX = -bx;
        s.p2.restX = bx;
        if (!s.p1.currentStep && !s.p1.queue.length) s.p1.x = -bx;
        if (!s.p2.currentStep && !s.p2.queue.length) s.p2.x = bx;
      }
      resetCameraToRest();
    };

    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncSize) : null;
    if (observer) observer.observe(container);
    window.addEventListener('resize', syncSize);
    syncSize();

    let contextLostTimer = null;
    let isContextLost = false;

    const timer = new THREE.Timer();
    timer.connect(document);

    const stepActor = (actor, dt, t) => {
      if (!actor.rig) return;
      if (actor.flashTimer > 0) {
        actor.flashTimer = Math.max(0, actor.flashTimer - dt);
        actor.rig.setHitFlash(actor.flashTimer > 0);
      }
      if (actor.auraTimer > 0) {
        actor.auraTimer = Math.max(0, actor.auraTimer - dt);
        const ratio = Math.min(1, actor.auraTimer / 0.8);
        actor.rig.auraRing.material.opacity = 0.72 * ratio;
        actor.rig.auraRing.scale.setScalar(1 + Math.sin(t * 14) * 0.12);
        actor.rig.auraRing.rotation.z += dt * 4.5;
      } else {
        actor.rig.auraRing.material.opacity = 0;
      }

      // 100% Mana Charged Aura pulsing beneath fighter feet during battle
      const isBattle = !s.previewMode && !s.lobbyMode;
      const actorMana = actor === s.p1 ? s.p1Mana : s.p2Mana;
      actor.rig.setChargedAura?.(isBattle && actorMana >= 100 && !actor.koMode, t);

      actor.knockX += (0 - actor.knockX) * Math.min(1, dt * 8.5);

      const viewMode = s.previewMode ? 'preview' : s.lobbyMode ? 'lobby' : 'battle';

      if (actor.koMode) {
        actor.clip = actor.koMode === 'win' ? 'win' : 'ko';
        actor.rig.updatePose(actor.clip, 1, t, dt, actor.facing, viewMode);
        actor.rig.root.position.x = actor.x + actor.knockX;
        return;
      }

      if (!actor.currentStep && actor.queue.length > 0) {
        actor.currentStep = actor.queue.shift();
        actor.clip = actor.currentStep.clip || 'idle';
        actor.clipElapsed = 0;
        actor.clipDuration = actor.currentStep.duration || CLIP_DURATIONS[actor.clip] || 0.35;
        actor.currentStep.fired = new Set();
      }

      const step = actor.currentStep;
      if (step) {
        actor.clipElapsed += dt;
        if (step.type === 'move') {
          if (step.ghosts) {
            actor.ghostTimer += dt;
            if (actor.ghostTimer >= 0.042) {
              actor.ghostTimer = 0;
              s.vfx?.spawnDashGhost(
                actor.x,
                0,
                0,
                actor.rig.spec.accent,
                actor.rig.getGhostSnapshot?.()
              );
            }
          }
          const dx = step.targetX - actor.x;
          const dist = (step.speed || 10) * dt;
          if (Math.abs(dx) <= dist) {
            actor.x = step.targetX;
            if (step.resetCam) resetCameraToRest();
            actor.currentStep = null;
          } else {
            actor.x += Math.sign(dx) * dist;
          }
          actor.rig.updatePose(step.clip, (actor.clipElapsed % 0.4) / 0.4, t, dt, actor.facing, viewMode);
        } else if (step.type === 'anim') {
          const progress = Math.min(1, actor.clipElapsed / Math.max(0.08, actor.clipDuration));
          for (let i = 0; i < (step.impacts || []).length; i += 1) {
            const imp = step.impacts[i];
            if (!step.fired.has(i) && progress >= imp.at) {
              step.fired.add(i);
              imp.fn?.();
            }
          }
          actor.rig.updatePose(step.clip, progress, t, dt, actor.facing, viewMode);
          if (progress >= 1) {
            actor.currentStep = null;
          }
        }
      } else if (actor.hurtTimer > 0) {
        actor.hurtTimer = Math.max(0, actor.hurtTimer - dt);
        actor.rig.updatePose('hurt', 0.5, t, dt, actor.facing, viewMode);
        if (actor.hurtTimer <= 0) {
          actor.clip = 'idle';
        }
      } else {
        actor.clip = 'idle';
        actor.rig.updatePose('idle', 0, t, dt, actor.facing, viewMode);
      }

      actor.rig.root.position.x = actor.x + actor.knockX;
      if (s.previewMode) {
        actor.rig.root.rotation.y = actor.rig.kind === 'glb' ? s.previewYaw : Math.sin(s.previewYaw) * 0.25;
      } else if (s.lobbyMode && actor.rig.kind === 'glb') {
        actor.rig.root.rotation.y = 0.42 + Math.sin(t * 0.7) * 0.08;
      }
    };

    let lastFrameWallMs = 0;
    let fpsAccumMs = 0;
    let fpsFrames = 0;
    let lowFpsStreak = 0;
    let governorSteppedDown = false;

    const renderFrame = (wallNow) => {
      if (s.paused) return;

      // Smart FPS cap for static lobby / battery saving (full 60fps in active battle)
      const capFps = s.lobbyMode ? Math.min(s.targetFps || 60, budget.lobbyFpsCap || 30) : s.targetFps || 60;
      if (capFps < 55 && lastFrameWallMs > 0) {
        const minInterval = 1000 / capFps;
        if (wallNow - lastFrameWallMs < minInterval - 1.5) return;
      }
      const frameElapsedWall = lastFrameWallMs > 0 ? wallNow - lastFrameWallMs : 16.6;
      lastFrameWallMs = wallNow;

      // Auto-FPS Governor during active battle: smoothly lowers DPR & disables shadows if FPS < 42 for ~2.5s
      if (!s.lobbyMode && !s.previewMode && !governorSteppedDown && frameElapsedWall < 250) {
        fpsAccumMs += frameElapsedWall;
        fpsFrames += 1;
        if (fpsFrames >= 45) {
          const avgFps = (fpsFrames * 1000) / Math.max(1, fpsAccumMs);
          if (avgFps < 42) {
            lowFpsStreak += 1;
            if (lowFpsStreak >= 2) {
              governorSteppedDown = true;
              const nextDpr = Math.max(1.0, Number((activeDpr * 0.78).toFixed(2)));
              if (nextDpr < activeDpr) {
                activeDpr = nextDpr;
                renderer.setPixelRatio(activeDpr);
                renderer.setSize(lastW || 1, lastH || 1, false);
              }
              if (renderer.shadowMap.enabled) {
                renderer.shadowMap.enabled = false;
                keyLight.castShadow = false;
              }
            }
          } else {
            lowFpsStreak = 0;
          }
          fpsAccumMs = 0;
          fpsFrames = 0;
        }
      }

      timer.update();
      const rawDt = Math.min(0.05, Math.max(0.001, timer.getDelta()));
      const t = timer.getElapsed();

      if (s.hitStop > 0) {
        s.hitStop = Math.max(0, s.hitStop - rawDt);
      } else {
        stepActor(s.p1, rawDt, t);
        if (!s.previewMode && !s.lobbyMode) {
          stepActor(s.p2, rawDt, t);
        }
        s.stage?.update?.(rawDt, t);
        s.vfx?.update?.(rawDt);
      }

      if (s.flashAlpha > 0) {
        s.flashAlpha = Math.max(0, s.flashAlpha - rawDt * 2.6);
        if (flashOverlayRef.current) {
          flashOverlayRef.current.style.opacity = s.flashAlpha > 0.01 ? (s.flashAlpha * 0.45).toFixed(3) : '0';
        }
      }

      // Smooth camera rig + idle parallax sway + quadratic trauma shake
      s.trauma = Math.max(0, s.trauma - rawDt * 2.4);
      const camLerp = Math.min(1, rawDt * 5.5);
      s.camPosCurrent.lerp(s.camPosTarget, camLerp);
      s.camLookCurrent.lerp(s.camLookTarget, camLerp);
      s.camRoll += (s.camRollTarget - s.camRoll) * camLerp;

      const swayX = s.previewMode ? 0 : Math.sin(t * 0.65) * 0.16;
      const swayY = s.previewMode ? 0 : Math.sin(t * 0.95) * 0.05;
      const shakePower = s.reduceShake ? 0.05 : 0.24;
      const shakeMag = s.trauma * s.trauma * shakePower;
      const shakeX = shakeMag * (Math.sin(t * 31) * 0.7 + Math.sin(t * 53) * 0.3);
      const shakeY = shakeMag * (Math.sin(t * 37) * 0.7 + Math.sin(t * 23) * 0.3);

      camera.position.set(
        s.camPosCurrent.x + swayX + shakeX,
        s.camPosCurrent.y + swayY + shakeY,
        s.camPosCurrent.z
      );
      camera.lookAt(s.camLookCurrent);
      camera.rotation.z += s.camRoll;

      renderer.render(scene, camera);

      // Pin Lobby / Preview nameplate directly beneath the 3D fighter's exact projected foot position!
      if (labelAnchorRef.current && s.p1.rig) {
        const proj = footProjVecRef.current;
        proj.set(s.p1.x + s.p1.knockX, 0, 0);
        proj.project(camera);
        const leftPct = Math.max(8, Math.min(92, (proj.x * 0.5 + 0.5) * 100));
        const topPct = Math.max(15, Math.min(88, (-proj.y * 0.5 + 0.5) * 100));
        const lastPos = lastLabelPosRef.current;
        if (Math.abs(leftPct - lastPos.left) > 0.15 || Math.abs(topPct - lastPos.top) > 0.15) {
          lastPos.left = leftPct;
          lastPos.top = topPct;
          labelAnchorRef.current.style.left = `${leftPct.toFixed(2)}%`;
          labelAnchorRef.current.style.top = `${topPct.toFixed(2)}%`;
        }
      }
    };

    const startLoop = () => {
      if (!document.hidden && !isContextLost && !s.paused) {
        lastFrameWallMs = 0;
        renderer.setAnimationLoop(renderFrame);
      }
    };

    const stopLoop = () => {
      renderer.setAnimationLoop(null);
    };

    s.startLoopFn = startLoop;
    s.stopLoopFn = stopLoop;

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        timer.update();
        startLoop();
      }
    };

    const onContextLost = (ev) => {
      ev.preventDefault();
      isContextLost = true;
      renderer.setAnimationLoop(null);
      if (contextLostTimer) clearTimeout(contextLostTimer);
      contextLostTimer = setTimeout(() => {
        if (isContextLost) onWebGLFailed?.(new Error('WebGL context lost'));
      }, 2000);
    };

    const onContextRestored = () => {
      isContextLost = false;
      if (contextLostTimer) {
        clearTimeout(contextLostTimer);
        contextLostTimer = null;
      }
      lastW = 0;
      lastH = 0;
      syncSize();
      startLoop();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);
    startLoop();

    return () => {
      stageLoadSeqRef.current += 1;
      renderer.setAnimationLoop(null);
      timer.dispose();
      if (contextLostTimer) clearTimeout(contextLostTimer);
      if (observer) observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('resize', syncSize);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      if (s.cutInTimer) clearTimeout(s.cutInTimer);
      if (s.dramaticTimer) clearTimeout(s.dramaticTimer);
      s.vfx?.dispose();
      s.stage?.release ? s.stage.release() : s.stage?.dispose();
      s.p1.rig?.dispose();
      s.p2.rig?.dispose();
      renderer.dispose();
      s.scene = null;
      s.renderer = null;
      s.stage = null;
      s.vfx = null;
      s.p1.rig = null;
      s.p2.rig = null;
      s.startLoopFn = null;
      s.stopLoopFn = null;
      if (typeof window !== 'undefined' && window.__hivocab3d?.renderer === renderer) {
        delete window.__hivocab3d;
      }
    };
  }, [previewMode, transparentBg, graphicsTier]); // Persistent WebGL context across lobby <-> battle!

  // Pause/resume GPU loop cleanly when covered by waiting screen
  useEffect(() => {
    const s = stateRef.current;
    if (paused) {
      s.stopLoopFn?.();
    } else {
      s.startLoopFn?.();
    }
  }, [paused]);

  // Seamless in-place lobby <-> battle transition WITHOUT recreating WebGL context!
  useEffect(() => {
    const s = stateRef.current;
    if (!s.scene || previewMode) return;
    s.p1.queue = [];
    s.p1.currentStep = null;
    s.p1.koMode = null;
    s.p1.knockX = 0;
    s.p1.hurtTimer = 0;
    s.p2.queue = [];
    s.p2.currentStep = null;
    s.p2.koMode = null;
    s.p2.knockX = 0;
    s.p2.hurtTimer = 0;

    if (lobbyMode) {
      // Remove p2 when returning to lobby and recenter p1 to lobby hero spot
      if (s.p2.rig) {
        s.scene.remove(s.p2.rig.root);
        s.p2.rig.dispose();
        s.p2.rig = null;
      }
      const nextRestX = getLobbyRestX(s.camera);
      s.p1.restX = nextRestX;
      s.p1.x = nextRestX;
      if (s.p1.rig) s.p1.rig.root.position.set(nextRestX, 0, 0);
    } else {
      const bx = getBattleRestX(s.camera);
      s.p1.restX = -bx;
      s.p1.x = -bx;
      if (s.p1.rig) {
        s.p1.rig.root.position.set(-bx, 0, 0);
        s.p1.rig.root.rotation.y = 0;
      }
      s.p2.restX = bx;
      s.p2.x = bx;
      if (p2Id) {
        if (!s.p2.rig || s.p2.id !== p2Id) {
          mountFighter('p2', p2Id);
        } else {
          s.p2.rig.root.position.set(bx, 0, 0);
        }
      }
    }
    resetCameraToRest();
    s.camPosCurrent.copy(s.camPosTarget);
    s.camLookCurrent.copy(s.camLookTarget);
  }, [lobbyMode, previewMode, p2Id]);

  // Hot-swap fighters without recreating WebGL context
  useEffect(() => {
    const s = stateRef.current;
    if (!s.scene) return;
    s.p1.restX = previewMode ? 0 : lobbyMode ? getLobbyRestX(s.camera) : P1_REST_X;
    if (!s.p1.currentStep && !s.p1.queue.length) s.p1.x = s.p1.restX;
    mountFighter('p1', p1Id);
  }, [p1Id, previewMode, lobbyMode]);

  useEffect(() => {
    const s = stateRef.current;
    if (!s.scene || previewMode || lobbyMode || !p2Id) return;
    const bx = getBattleRestX(s.camera);
    s.p2.restX = bx;
    if (!s.p2.currentStep && !s.p2.queue.length) s.p2.x = bx;
    mountFighter('p2', p2Id);
  }, [p2Id, previewMode, lobbyMode]);

  // Hot-swap 3D stage diorama without recreating WebGL context
  useEffect(() => {
    const s = stateRef.current;
    if (!s.scene || transparentBg) return;
    mountStage(stageId);
  }, [stageId, transparentBg]);

  // Drive combat choreography from game engine events (identical protocol to BvnBattleCanvas)
  useEffect(() => {
    const s = stateRef.current;
    if (!combatEvent || !combatEvent.id || combatEvent.id === s.lastEventId) return;
    s.lastEventId = combatEvent.id;
    const type = combatEvent.type;

    if (type === 'fight_start') {
      s.p1.queue = [];
      s.p1.currentStep = null;
      s.p1.koMode = null;
      s.p1.x = s.p1.restX;
      s.p2.queue = [];
      s.p2.currentStep = null;
      s.p2.koMode = null;
      s.p2.x = s.p2.restX;
      s.vfx?.clear();
      resetCameraToRest();
      return;
    }

    if (type === 'p1_ulti') {
      queueMoveSequence(s.p1, s.p2, s.p1Meta, 'ultimate');
      return;
    }
    if (type === 'p2_ulti') {
      queueMoveSequence(s.p2, s.p1, s.p2Meta, 'ultimate');
      return;
    }
    if (type === 'p1_crit' || type === 'p1_combo') {
      const pattern = s.moveCycle % 2 === 0 ? 'combo_3hit' : 'skill_ranged';
      s.moveCycle += 1;
      if ((combatEvent.combo || comboCount) >= 4) {
        triggerDramaticSpeedlines(s.p1Meta?.accent || '#ECA43B', 540);
      }
      queueMoveSequence(s.p1, s.p2, s.p1Meta, pattern);
      return;
    }
    if (type === 'p1_hit') {
      const patterns = ['shunpo_2hit', 'skill_ranged', 'combo_3hit'];
      const chosen = doubleStrikeActive ? 'combo_3hit' : patterns[s.moveCycle % patterns.length];
      s.moveCycle += 1;
      queueMoveSequence(s.p1, s.p2, s.p1Meta, chosen);
      return;
    }
    if (type === 'p2_crit') {
      const pattern = s.moveCycle % 3 === 0 ? 'skill_ranged' : 'combo_3hit';
      s.moveCycle += 1;
      triggerDramaticSpeedlines(s.p2Meta?.accent || '#EF4444', 520);
      queueMoveSequence(s.p2, s.p1, s.p2Meta, pattern);
      return;
    }
    if (type === 'p2_hit' || type === 'self_damage') {
      if (type === 'self_damage') {
        s.vfx?.spawnGuardBreak(s.p1.x, 1.12, 0.1, 1);
      }
      const chosen =
        combatEvent.doubleStrike || (combatEvent.combo || 0) >= 2
          ? 'combo_3hit'
          : s.moveCycle % 2 === 0
            ? 'shunpo_2hit'
            : 'skill_ranged';
      s.moveCycle += 1;
      queueMoveSequence(s.p2, s.p1, s.p2Meta, chosen);
      return;
    }
    if (type === 'p2_powerup') {
      s.p2.auraTimer = 1.25;
      s.trauma = Math.min(1, s.trauma + 0.16);
      s.vfx?.spawnImpactBurst(s.p2.x, 1.0, 0, s.p2Meta?.accent || '#F59E0B', { withSmoke: true });
      return;
    }
    if (type === 'powerup') {
      s.p1.auraTimer = 1.0;
      s.trauma = Math.min(1, s.trauma + 0.18);
      s.vfx?.spawnImpactBurst(s.p1.x, 1.0, 0, '#38BDF8', { withSmoke: true });
      return;
    }
    if (type === 'ko_win') {
      s.p1.queue = [];
      s.p1.currentStep = null;
      s.p1.koMode = 'win';
      s.p2.queue = [];
      s.p2.currentStep = null;
      s.p2.koMode = 'lose';
      s.p2.knockX = 0.9;
      s.trauma = 0.85;
      s.hitStop = 0.095;
      s.camPosTarget.set(0.5, 2.0, 6.9);
      s.camLookTarget.set(0.3, 0.9, 0);
      s.vfx?.spawnImpactBurst(s.p2.x, 1.0, 0, s.p1Meta?.accent || '#F4D06F', { isSuper: true, withSmoke: true });
      s.vfx?.spawnGroundCrack(s.p2.x, 0, s.p1Meta?.accent || '#F4D06F', true);
      triggerDramaticSpeedlines(s.p1Meta?.accent || '#F4D06F', 760);
      return;
    }
    if (type === 'ko_lose') {
      s.p1.queue = [];
      s.p1.currentStep = null;
      s.p1.koMode = 'lose';
      s.p1.knockX = -0.9;
      s.p2.queue = [];
      s.p2.currentStep = null;
      s.p2.koMode = 'win';
      s.trauma = 0.8;
      s.hitStop = 0.09;
      s.camPosTarget.set(-0.5, 2.0, 6.9);
      s.camLookTarget.set(-0.3, 0.9, 0);
      s.vfx?.spawnImpactBurst(s.p1.x, 1.0, 0, s.p2Meta?.accent || '#E66946', { isSuper: true, withSmoke: true });
      s.vfx?.spawnGroundCrack(s.p1.x, 0, s.p2Meta?.accent || '#E66946', true);
      triggerDramaticSpeedlines(s.p2Meta?.accent || '#E66946', 760);
    }
  }, [combatEvent, comboCount, doubleStrikeActive]);

  // Trigger preview moves inside Character Select / Lobby
  useEffect(() => {
    const s = stateRef.current;
    if (!previewTrigger || !previewTrigger.id || previewTrigger.id === s.lastPreviewId) return;
    s.lastPreviewId = previewTrigger.id;
    const clipName = previewTrigger.clip || 'attack1';
    const accent = s.p1Meta?.accent || '#F59E0B';

    s.p1.queue = [];
    s.p1.currentStep = null;
    if (clipName === 'super') {
      s.p1.auraTimer = 1.1;
      showCutInBanner(s.p1Meta, 680);
      s.p1.queue.push({
        type: 'anim',
        clip: 'super',
        duration: 0.72,
        impacts: [
          {
            at: 0.45,
            fn: () => {
              s.trauma = Math.min(1, s.trauma + 0.45);
              s.vfx?.spawnSlashArc(s.p1.x, 1.1, 0.3, 1, accent, true);
              s.vfx?.spawnImpactBurst(s.p1.x + 0.35, 1.1, 0.45, accent, { isSuper: true, withSmoke: true });
            },
          },
        ],
      });
    } else if (clipName === 'attack' || clipName === 'attack1') {
      s.p1.queue.push(
        {
          type: 'anim',
          clip: 'attack1',
          duration: 0.28,
          impacts: [{ at: 0.45, fn: () => s.vfx?.spawnSlashArc(s.p1.x, 1.1, 0.3, 1, accent, false) }],
        },
        {
          type: 'anim',
          clip: 'attack2',
          duration: 0.3,
          impacts: [{ at: 0.45, fn: () => s.vfx?.spawnImpactBurst(s.p1.x + 0.25, 1.1, 0.45, '#F59E0B', { withSmoke: true }) }],
        }
      );
    } else {
      s.p1.queue.push({ type: 'anim', clip: clipName, duration: 0.55, impacts: [] });
    }
  }, [previewTrigger]);

  return (
    <div
      ref={containerRef}
      style={transparentBg ? undefined : { background: skyGradient }}
      className={`relative w-full h-full overflow-hidden select-none ${className}`}
    >
      <canvas
        ref={canvasRef}
        aria-label="Sàn đấu 3D HiVocab Arena"
        className="block w-full h-full select-none"
      />

      {/* Dramatic Arena Dim Vignette + Horizontal Anime Speedlines (Ulti / Combo 4x+ / KO — pure visual, zero text) */}
      {dramaticState && !reduceFlash && (
        <div
          key={dramaticState.id}
          className="absolute inset-0 pointer-events-none z-15 overflow-hidden"
          style={{
            background: dramaticState.isUlti
              ? 'radial-gradient(ellipse at center, rgba(6,8,14,0.28) 22%, rgba(6,8,14,0.74) 100%)'
              : 'radial-gradient(ellipse at center, rgba(11,14,20,0.08) 32%, rgba(11,14,20,0.48) 100%)',
          }}
        >
          <svg
            viewBox="0 0 1000 600"
            preserveAspectRatio="none"
            className="w-full h-full opacity-75"
            aria-hidden="true"
          >
            {[38, 74, 118, 165, 214, 386, 434, 482, 526, 562].map((y, idx) => (
              <g key={y}>
                <polygon
                  points={`0,${y - 4} ${140 + (idx % 3) * 75},${y} 0,${y + 4}`}
                  fill={idx % 2 === 0 ? dramaticState.accent : '#FFFDF7'}
                  opacity={idx % 2 === 0 ? 0.72 : 0.85}
                />
                <polygon
                  points={`1000,${y - 4} ${860 - (idx % 3) * 75},${y} 1000,${y + 4}`}
                  fill={idx % 2 === 0 ? dramaticState.accent : '#FFFDF7'}
                  opacity={idx % 2 === 0 ? 0.72 : 0.85}
                />
              </g>
            ))}
          </svg>
        </div>
      )}

      {/* Screen Impact Flash — mutated directly via ref inside rAF (zero 60fps React renders) */}
      {!reduceFlash && (
        <div
          ref={flashOverlayRef}
          className="absolute inset-0 pointer-events-none z-20"
          style={{ backgroundColor: '#FFFDF7', opacity: 0 }}
        />
      )}

      {/* Dramatic Anime Ultimate Portrait Cut-In Strip (upper stage only — clear of bottom quiz dock!) */}
      {cutInState && !reduceFlash && (
        <div
          key={cutInState.id}
          className="absolute inset-x-0 top-[15%] sm:top-[17%] z-30 pointer-events-none overflow-hidden"
        >
          <div
            className="bvn-cutin-slide relative flex items-center justify-center gap-3 sm:gap-5 px-5 sm:px-9 py-2.5 sm:py-3.5 bg-[#080B12]/92 border-y-[3px] shadow-[0_0_32px_rgba(0,0,0,0.92)]"
            style={{
              borderColor: cutInState.accent,
              clipPath: 'polygon(0 12%, 100% 0, 100% 88%, 0 100%)',
              backgroundImage: `linear-gradient(105deg, rgba(8,11,18,0.95) 0%, ${cutInState.accent}30 48%, rgba(8,11,18,0.95) 100%)`,
            }}
          >
            {cutInState.faceUrl && (
              <img
                src={cutInState.faceUrl}
                alt=""
                aria-hidden="true"
                crossOrigin="anonymous"
                className="h-14 sm:h-20 w-auto object-contain drop-shadow-[0_4px_12px_rgba(0,0,0,0.9)] shrink-0"
              />
            )}
            <div className="min-w-0 text-left">
              <div
                className="font-bvn italic font-extrabold text-[10px] sm:text-xs tracking-[0.16em] uppercase"
                style={{ color: cutInState.accent }}
              >
                {cutInState.shortName} · ULTIMATE
              </div>
              <div
                className="font-bvn italic font-black text-base sm:text-2xl text-white uppercase tracking-wide leading-tight truncate max-w-[64vw]"
                style={{ textShadow: `0 2px 0 #05070B, 0 0 14px ${cutInState.accent}` }}
              >
                {cutInState.ultiName}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Character Nameplate & Clickable Hero Zone locked to exact 3D foot projection */}
      {previewLabel && (
        <div
          ref={labelAnchorRef}
          style={{ left: '30%', top: '68%' }}
          className="absolute z-20 -translate-x-1/2 pointer-events-none select-none flex flex-col items-center"
        >
          {onHeroClick && (
            <button
              type="button"
              onClick={onHeroClick}
              title="Nhấn vào nhân vật để thử chiêu!"
              aria-label={`Thử chiêu ${previewLabel}`}
              className="pointer-events-auto absolute -top-44 w-36 h-44 bg-transparent cursor-pointer focus:outline-none"
            />
          )}
          <div
            className="mt-2 whitespace-nowrap font-bvn text-sm sm:text-lg lg:text-xl font-extrabold text-[#3D352E] tracking-tight leading-tight px-4 py-1 rounded-full border-[1.5px] border-white/80"
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.28)',
              backdropFilter: 'blur(12px) saturate(1.25)',
              WebkitBackdropFilter: 'blur(12px) saturate(1.25)',
              boxShadow: '0 4px 14px rgba(61, 53, 46, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.78)',
              textShadow: '0 1px 2px rgba(255, 255, 255, 0.85)',
            }}
          >
            {previewLabel}
          </div>
        </div>
      )}
    </div>
  );
}

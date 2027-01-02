import { RoundedBox } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ACESFilmicToneMapping, MathUtils, NoToneMapping, PerspectiveCamera } from "three";
import type { Group } from "three";

import type { DeckThemeId } from "../deck-theme";
import { CoverScene } from "./CoverScene";
import { HERO } from "./hero-geometry";
import { disableScenes, type SceneClaim, type SceneKind } from "./scene-store";

/*
 * The deck's one WebGL canvas. SharedSceneHost moves it into the slide that asks for it, and this
 * file draws that slide's scene. Geometry and materials belong to the scene's components, so
 * React Three Fiber frees them when another scene takes over. No textures, models or fonts are
 * loaded, so the scenes work offline.
 *
 * While `running` is true the canvas draws every frame. Otherwise it draws once and stays still.
 *
 * The deck is scaled with a CSS transform. The canvas therefore measures its layout size
 * (offsetSize); measuring the on-screen box would make it too large and shift the scene.
 */

const CAMERA: Record<SceneKind, { z: number; fov: number }> = {
  // Same eye distance as the CSS perspective of the HTML screen, so the two line up.
  cover: { z: HERO.eye, fov: MathUtils.radToDeg(2 * Math.atan(HERO.boxH / 2 / HERO.eye)) },
  core: { z: 10, fov: 30 },
  stack: { z: 7, fov: 30 },
  closing: { z: 8, fov: 30 },
};

export default function Scene3DCanvas({
  claim,
  themeId,
  pixelRatio,
  running,
}: {
  claim: SceneClaim | null;
  themeId: DeckThemeId;
  pixelRatio: number;
  running: boolean;
}) {
  const [slow, setSlow] = useState(false);
  const kind = claim?.kind;

  return (
    <Canvas
      dpr={slow ? Math.min(1, pixelRatio) : pixelRatio}
      frameloop={running ? "always" : "demand"}
      gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
      style={{ pointerEvents: "none" }}
      resize={{ offsetSize: true }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener("webglcontextlost", (event) => {
          event.preventDefault();
          disableScenes();
        });
      }}
    >
      {kind && <SceneView key={kind} kind={kind} />}
      {kind === "cover" && <CoverScene themeId={themeId} running={running} />}
      {kind && kind !== "cover" && (
        <>
          <ambientLight intensity={0.78} />
          <directionalLight position={[3, 4, 5]} intensity={1.1} />
          <pointLight position={[-3, -2, 4]} intensity={0.75} color="#DBA01E" />
        </>
      )}
      {kind === "core" && <CoreOrbit animate={running} />}
      {kind === "stack" && <LayerStack animate={running} themeId={themeId} />}
      {kind === "closing" && <ClosingRing animate={running} />}
      {claim && <SceneRenderer key={claim.id} onFirstFrame={claim.onFirstFrame} />}
      {running && (
        <FrameGuard
          key={String(slow)}
          onSlow={() => {
            if (slow) disableScenes();
            else setSlow(true);
          }}
        />
      )}
    </Canvas>
  );
}

/** Camera and colour handling for one scene. The cover keeps its theme colours unchanged. */
function SceneView({ kind }: { kind: SceneKind }) {
  const camera = useThree((state) => state.camera);
  const gl = useThree((state) => state.gl);
  const invalidate = useThree((state) => state.invalidate);

  useLayoutEffect(() => {
    if (camera instanceof PerspectiveCamera) {
      camera.position.set(0, 0, CAMERA[kind].z);
      camera.rotation.set(0, 0, 0);
      camera.fov = CAMERA[kind].fov;
      camera.updateProjectionMatrix();
    }
    gl.toneMapping = kind === "cover" ? NoToneMapping : ACESFilmicToneMapping;
    invalidate();
  }, [camera, gl, invalidate, kind]);

  return null;
}

/**
 * Draws the scene. Its shaders compile in the background first, while the slide shows its still
 * picture, so they never hold up a slide change. After a few frames the picture can fade out.
 */
function SceneRenderer({ onFirstFrame }: { onFirstFrame: () => void }) {
  const { gl, scene, camera, invalidate } = useThree();
  const ready = useRef(false);
  const frames = useRef(0);

  useEffect(() => {
    let current = true;
    void gl.compileAsync(scene, camera).then(() => {
      if (!current) return;
      ready.current = true;
      invalidate(4);
    });
    return () => {
      current = false;
    };
  }, [camera, gl, invalidate, scene]);

  // With a priority above 0, React Three Fiber leaves the drawing to this callback.
  useFrame(() => {
    if (!ready.current) return;
    gl.render(scene, camera);
    frames.current += 1;
    if (frames.current === 3) onFirstFrame();
  }, 1);

  return null;
}

const GUARD_FRAMES = 60;
const GUARD_MIN_FPS = 24;
const GUARD_WARM_UP = 30;
const GUARD_MAX_STALLS = 6;

/** Watches the real frame rate. A device that cannot keep up gets fewer pixels, then the picture. */
function FrameGuard({ onSlow }: { onSlow: () => void }) {
  const watch = useRef({ warmUp: GUARD_WARM_UP, seconds: 0, frames: 0, stalls: 0 });
  useFrame((_, delta) => {
    const w = watch.current;
    // One very long frame is a tab coming back. Several in a row are a device that is too slow.
    if (delta > 0.25) {
      w.stalls += 1;
      if (w.stalls === GUARD_MAX_STALLS) onSlow();
      return;
    }
    if (w.warmUp > 0) {
      w.warmUp -= 1;
      return;
    }
    w.seconds += delta;
    w.frames += 1;
    if (w.frames < GUARD_FRAMES) return;
    const tooSlow = w.frames / w.seconds < GUARD_MIN_FPS;
    w.seconds = 0;
    w.frames = 0;
    w.stalls = 0;
    if (tooSlow) onSlow();
  });
  return null;
}

/* Slide 13: seven module orbs around the core engine, matching "Seven Integrated Modules". */
const ORB_COUNT = 7;
const ORB_RADIUS = 2.05;

function CoreOrbit({ animate }: { animate: boolean }) {
  const spin = useRef<Group>(null);
  useFrame((_, delta) => {
    if (animate && spin.current) spin.current.rotation.y += delta * 0.3;
  });
  return (
    <group rotation={[1.05, 0, 0]}>
      <group ref={spin}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[ORB_RADIUS, 0.012, 10, 160]} />
          <meshStandardMaterial
            color="#93C3CA"
            emissive="#0F6973"
            emissiveIntensity={0.5}
            transparent
            opacity={0.6}
          />
        </mesh>
        {Array.from({ length: ORB_COUNT }, (_, i) => {
          const angle = (i / ORB_COUNT) * Math.PI * 2;
          const coral = i % 2 === 0;
          return (
            <mesh
              key={i}
              position={[Math.cos(angle) * ORB_RADIUS, 0, Math.sin(angle) * ORB_RADIUS]}
            >
              <sphereGeometry args={[0.13, 20, 14]} />
              <meshStandardMaterial
                color={coral ? "#DE7A6A" : "#93C3CA"}
                emissive={coral ? "#9E3B2E" : "#0F6973"}
                emissiveIntensity={0.35}
                roughness={0.3}
              />
            </mesh>
          );
        })}
      </group>
    </group>
  );
}

/* Slide 23: four slabs, top to bottom in the same order and colours as the four layers. */
const CLIENT_LAYER: Record<DeckThemeId, string> = {
  signature: "#9E3B2E",
  dark: "#9E3B2E",
  white: "#1E293B",
  classic: "#7A2021",
  royal: "#1D4ED8",
};
const LOWER_LAYERS = ["#0F6973", "#D4961A", "#8A7A76"];
const LAYER_GAP = 0.62;

function LayerStack({ animate, themeId }: { animate: boolean; themeId: DeckThemeId }) {
  const spin = useRef<Group>(null);
  const layers = [CLIENT_LAYER[themeId], ...LOWER_LAYERS];
  useFrame((_, delta) => {
    if (animate && spin.current) spin.current.rotation.y += delta * 0.35;
  });
  return (
    <group ref={spin} rotation={[0.55, 0.7, 0]}>
      {layers.map((color, i) => (
        <RoundedBox
          key={i}
          args={[2.1, 0.26, 2.1]}
          radius={0.06}
          smoothness={3}
          position={[0, ((layers.length - 1) / 2 - i) * LAYER_GAP, 0]}
        >
          <meshStandardMaterial color={color} roughness={0.4} metalness={0.05} />
        </RoundedBox>
      ))}
    </group>
  );
}

/* Slide 30: a ring with three orbs around the logo. */
const RING_RADIUS = 1.15;

function ClosingRing({ animate }: { animate: boolean }) {
  const spin = useRef<Group>(null);
  useFrame((_, delta) => {
    if (animate && spin.current) spin.current.rotation.y += delta * 0.5;
  });
  return (
    <group rotation={[1.1, 0, 0.35]}>
      <group ref={spin}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[RING_RADIUS, 0.016, 10, 140]} />
          <meshStandardMaterial
            color="#DBA01E"
            emissive="#9E3B2E"
            emissiveIntensity={0.55}
            transparent
            opacity={0.6}
          />
        </mesh>
        {[0, 1, 2].map((i) => {
          const angle = (i / 3) * Math.PI * 2;
          return (
            <mesh
              key={i}
              position={[Math.cos(angle) * RING_RADIUS, 0, Math.sin(angle) * RING_RADIUS]}
            >
              <sphereGeometry args={[0.09, 20, 14]} />
              <meshStandardMaterial
                color={i === 1 ? "#DBA01E" : i === 2 ? "#93C3CA" : "#DE7A6A"}
                emissive={i === 1 ? "#D4961A" : i === 2 ? "#0F6973" : "#9E3B2E"}
                emissiveIntensity={0.4}
                roughness={0.3}
              />
            </mesh>
          );
        })}
      </group>
    </group>
  );
}

// Point d'entrée du fond animé (compilé à part dans public/background.js, voir api.ts).
//
// Chef d'orchestre seulement : il branche la scène (scene.ts), le mouvement (falling.ts) et les budgets
// (performance.ts) dans une boucle requestAnimationFrame.

import type { BackgroundMode, StartBackground } from "./api.js";
import { createObjects, spawnObject, updateObjects } from "./falling.js";
import { BUDGETS, FrameLimiter, MAX_OBJECTS, watchVisibility } from "./performance.js";
import { createScene } from "./scene.js";
import { SHAPES } from "./shapes/index.js";

export const startBackground: StartBackground = ({ canvas, mode: initialMode }) => {
  let mode: BackgroundMode = initialMode;
  let budget = BUDGETS[mode];

  // Chaque forme peut, au pire, représenter tous les objets : réserve de MAX_OBJECTS par forme
  const scene = createScene(canvas, SHAPES, MAX_OBJECTS);
  // PIÈGE : régler la taille AVANT de placer les objets. Sinon la caméra croit l'écran carré, et les
  // premiers objets sont tous placés dans un carré au centre (au lieu de toute la largeur).
  scene.resize(budget.pixelRatio());
  const objects = createObjects(MAX_OBJECTS, scene.weights, scene.viewAt, Math.random);
  const limiter = new FrameLimiter(budget.maxFps);

  /** Nombre d'objets animés et dessinés (les autres attendent, immobiles, dans la réserve). */
  const activeCount = () => Math.min(budget.objects, objects.length);

  let frameId = 0; // 0 = boucle arrêtée
  let stopped = false;
  const tick = (now: number) => {
    frameId = requestAnimationFrame(tick);
    const dt = limiter.next(now);
    if (dt === null) return; // trop tôt : on garde le rythme du mode
    updateObjects(objects, activeCount(), dt, budget.fallSpeed, scene.weights, scene.viewAt, Math.random);
    scene.draw(objects, activeCount());
  };
  const play = () => {
    if (frameId !== 0) return;
    limiter.reset(); // reprise sans « saut » : la première image avance de 0 s
    frameId = requestAnimationFrame(tick);
  };
  const pause = () => {
    cancelAnimationFrame(frameId);
    frameId = 0;
  };

  const onResize = () => scene.resize(budget.pixelRatio());
  window.addEventListener("resize", onResize);
  const stopWatching = watchVisibility((hidden) => (hidden ? pause() : play()));

  onResize();
  if (!document.hidden) play();

  return {
    setMode(newMode) {
      if (newMode === mode) return;
      const before = activeCount();
      mode = newMode;
      budget = BUDGETS[mode];
      // Les objets qui se réveillent repartent du haut, un par un, au lieu d'apparaître en plein écran
      for (let i = before; i < activeCount(); i++) {
        objects[i] = spawnObject(scene.weights, scene.viewAt, Math.random, "above");
      }
      limiter.setMaxFps(budget.maxFps);
      onResize(); // nouvelle densité de pixels
    },
    stop() {
      if (stopped) return; // déjà arrêté : rien à libérer deux fois
      stopped = true;
      pause();
      window.removeEventListener("resize", onResize);
      stopWatching();
      scene.dispose();
    },
  };
};

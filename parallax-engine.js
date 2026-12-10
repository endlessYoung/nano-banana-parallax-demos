/**
 * Shared 2.5D multi-plane parallax stage engine implementing nano-banana-parallax SKILL.md:
 * - Fixed full-viewport stage + shared 16:9 overscan container
 * - Pure reversible function of scroll progress p in [0, 1]
 * - Zero pre-activation padding on transitions, strict <= 6 active 4K texture culling
 * - Deterministic QA hooks: ?p=, ?screenshot=1, ?reducedMotion=1, #screenshot-ready
 */
window.initParallaxStage = function initParallaxStage(config) {
  const params = new URLSearchParams(window.location.search);
  const screenshotMode = params.get('screenshot') === '1';
  const paramP = params.has('p') ? Math.max(0, Math.min(1, parseFloat(params.get('p')) || 0)) : null;
  const reducedMotion =
    params.get('reducedMotion') === '1' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarsePointer = window.matchMedia('(pointer: coarse)').matches;

  const loader = document.getElementById('stage-loader');
  const header = document.getElementById('corner-header');
  const track = document.getElementById('scroll-track');

  if (screenshotMode && loader) {
    loader.style.display = 'none';
  }

  const scenes = config.scenes.map((s) => ({
    ...s,
    el: document.getElementById(s.id),
    sceneImg: document.querySelector(`#${s.id} .layer-scene`),
    midImg: document.querySelector(`#${s.id} .layer-mid`),
    nearImg: document.querySelector(`#${s.id} .layer-near`),
    coverTitle: document.querySelector(`#${s.id} .layer-cover-title`),
    beatEl: s.beatId ? document.getElementById(s.beatId) : null,
  }));

  const wipes = (config.transitions || []).map((t) => ({
    ...t,
    leftEl: t.leftId ? document.getElementById(t.leftId) : null,
    rightEl: t.rightId ? document.getElementById(t.rightId) : null,
    wipeEl: t.wipeId ? document.getElementById(t.wipeId) : null,
  }));

  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const smoothstep = (x) => {
    const t = clamp01(x);
    return t * t * (3 - 2 * t);
  };
  const lerp = (a, b, t) => a + (b - a) * t;

  let currentP = paramP ?? 0;
  let targetP = currentP;
  let pointerX = 0;
  let pointerY = 0;
  let smoothPtrX = 0;
  let smoothPtrY = 0;
  let overridePtr = null;

  if (!coarsePointer && !reducedMotion && !screenshotMode) {
    window.addEventListener('pointermove', (e) => {
      pointerX = (e.clientX / window.innerWidth - 0.5) * 2;
      pointerY = (e.clientY / window.innerHeight - 0.5) * 2;
    }, { passive: true });
  }

  function setSceneVisibility(sc, visible) {
    if (!sc.el) return;
    if (visible) {
      sc.el.classList.add('active');
      sc.el.style.visibility = 'visible';
    } else {
      sc.el.classList.remove('active');
      sc.el.style.visibility = 'hidden';
      sc.el.style.clipPath = 'none';
      if (sc.sceneImg) sc.sceneImg.style.filter = 'none';
      if (sc.midImg) sc.midImg.style.filter = 'none';
      if (sc.nearImg) sc.nearImg.style.filter = 'none';
    }
  }

  function render(p) {
    const px = overridePtr ? overridePtr.x : (reducedMotion || screenshotMode ? 0 : smoothPtrX);
    const py = overridePtr ? overridePtr.y : (reducedMotion || screenshotMode ? 0 : smoothPtrY);

    // Top corner header hidden at p = 0, revealed once scrolling starts
    const showHeader = p > 0.045;
    if (header) {
      header.classList.toggle('visible', showHeader);
      header.inert = !showHeader;
    }

    // Reset all scenes & wipes before pure-function evaluation
    for (const sc of scenes) {
      setSceneVisibility(sc, false);
      sc.el.style.zIndex = '10';
      sc.el.style.clipPath = 'none';
      if (sc.beatEl) {
        sc.beatEl.classList.remove('visible');
        sc.beatEl.style.opacity = '0';
      }
    }
    for (const w of wipes) {
      if (w.leftEl) w.leftEl.style.visibility = 'hidden';
      if (w.rightEl) w.rightEl.style.visibility = 'hidden';
      if (w.wipeEl) w.wipeEl.style.visibility = 'hidden';
    }

    // Determine active scene(s) and transition state
    let activeIdx = scenes.length - 1;
    let activeTrans = null;
    for (let i = 0; i < wipes.length; i++) {
      const tr = wipes[i];
      if (p < tr.start) {
        activeIdx = i;
        break;
      }
      if (p >= tr.start && p <= tr.end) {
        activeIdx = i;
        activeTrans = { tr, idx: i, t: clamp01((p - tr.start) / (tr.end - tr.start)) };
        break;
      }
    }
    if (header) header.dataset.scene = scenes[activeIdx].id;

    const renderSceneMotion = (idx, localP, extraNearZoom = 0) => {
      const sc = scenes[idx];
      setSceneVisibility(sc, true);
      const m = reducedMotion ? 0 : localP;
      const panX = lerp(sc.panStartX ?? -1.5, sc.panEndX ?? 1.5, m);
      const panY = lerp(sc.panStartY ?? 0, sc.panEndY ?? -1.2, m);
      const baseScale = lerp(sc.scaleStart ?? 1.06, sc.scaleEnd ?? 1.13, m);

      if (sc.sceneImg) {
        sc.sceneImg.style.transform =
          `translate3d(${(panX - px * 1.45).toFixed(2)}%, ${(panY - py * 0.95).toFixed(2)}%, 0) scale(${baseScale.toFixed(4)})`;
      }
      if (sc.coverTitle) {
        const titleFade = p < 0.02 ? 1 : clamp01(1 - (p - 0.02) / 0.13);
        const titleY = reducedMotion ? 0 : lerp(0, -14, clamp01(p / 0.16));
        sc.coverTitle.style.opacity = String(titleFade.toFixed(3));
        sc.coverTitle.style.visibility = titleFade > 0.01 ? 'visible' : 'hidden';
        sc.coverTitle.style.transform = `translate3d(${(-px * 0.45).toFixed(2)}%, ${(titleY - py * 0.35).toFixed(2)}%, 0)`;
      }
      if (sc.midImg) {
        // Asymmetric edge-clamp: mid anchored bottom, drifts faster than scene with opposing pointer shift
        const midX = lerp(sc.midStartX ?? 1.2, sc.midEndX ?? -1.8, m);
        const midY = lerp(sc.midStartY ?? 0, sc.midEndY ?? 5.5, m);
        const midS = lerp(1.04, 1.11, m);
        sc.midImg.style.transform =
          `translate3d(${(midX + px * 1.85).toFixed(2)}%, ${(midY + py * 1.15).toFixed(2)}%, 0) scale(${midS.toFixed(4)})`;
      }
      if (sc.nearImg) {
        const nearX = lerp(sc.nearStartX ?? 0, sc.nearEndX ?? 0, m);
        const nearY = lerp(sc.nearStartY ?? 0, sc.nearEndY ?? 0, m);
        const nearS = lerp(1.05, 1.16, m) + extraNearZoom;
        sc.nearImg.style.transform =
          `translate3d(${(nearX + px * 3.1).toFixed(2)}%, ${(nearY + py * 1.9).toFixed(2)}%, 0) scale(${nearS.toFixed(4)})`;
        if (extraNearZoom > 0.4 && !reducedMotion) {
          const blurPx = Math.min(8, (extraNearZoom - 0.4) * 5);
          sc.nearImg.style.filter = blurPx > 0.2 ? `blur(${blurPx.toFixed(1)}px)` : 'none';
        } else {
          sc.nearImg.style.filter = 'none';
        }
      }
    };

    if (!activeTrans) {
      const sc = scenes[activeIdx];
      const segStart = activeIdx === 0 ? 0 : wipes[activeIdx - 1].end;
      const segEnd = activeIdx < wipes.length ? wipes[activeIdx].start : 1;
      const localP = clamp01((p - segStart) / Math.max(0.001, segEnd - segStart));
      renderSceneMotion(activeIdx, localP);

      if (sc.beatEl) {
        // Full readability across chapter rest window
        const fadeIn = activeIdx === 0 ? 0 : smoothstep((localP - 0.04) / 0.14);
        const fadeOut = activeIdx === scenes.length - 1 ? 1 : smoothstep((0.96 - localP) / 0.14);
        const op = activeIdx === 0 ? 0 : Math.min(fadeIn, fadeOut);
        if (op > 0.02) {
          sc.beatEl.classList.add('visible');
          sc.beatEl.style.opacity = op.toFixed(3);
        }
      }
    } else {
      const { tr, idx, t } = activeTrans;
      const outIdx = idx;
      const inIdx = idx + 1;

      if (tr.type === 'doors') {
        // Close completely at t=0.5, swap strictly behind closed doors, then open offscreen
        if (t < 0.5) {
          renderSceneMotion(outIdx, 1);
        } else {
          renderSceneMotion(inIdx, 0);
        }
        const closeT = t < 0.5 ? smoothstep(t / 0.5) : smoothstep((1 - t) / 0.5);
        const offset = lerp(52, 0, closeT);
        if (tr.leftEl) {
          tr.leftEl.style.visibility = 'visible';
          tr.leftEl.style.transform = `translate3d(${(-offset).toFixed(2)}%, 0, 0)`;
        }
        if (tr.rightEl) {
          tr.rightEl.style.visibility = 'visible';
          tr.rightEl.style.transform = `translate3d(${offset.toFixed(2)}%, 0, 0)`;
        }
      } else if (tr.type === 'column-wipe') {
        // Both 4K plates stay opacity: 1; incoming clip-path locked inside solid spine
        renderSceneMotion(outIdx, 1);
        renderSceneMotion(inIdx, 0);
        scenes[outIdx].el.style.zIndex = '10';
        scenes[inIdx].el.style.zIndex = '20';
        const wipePos = lerp(115, -15, t);
        const clipLeft = Math.max(0, Math.min(100, wipePos));
        scenes[inIdx].el.style.clipPath = `inset(0 0 0 ${clipLeft.toFixed(2)}%)`;
        if (tr.wipeEl) {
          tr.wipeEl.style.visibility = 'visible';
          tr.wipeEl.style.transform = `translate3d(${(wipePos - 50).toFixed(2)}%, 0, 0)`;
        }
      } else if (tr.type === 'horizontal-dive') {
        // Bottom-to-top vertical wipe behind pillar-free horizontal shelf
        renderSceneMotion(outIdx, 1);
        renderSceneMotion(inIdx, 0);
        scenes[outIdx].el.style.zIndex = '10';
        scenes[inIdx].el.style.zIndex = '20';
        const wipeY = lerp(115, -15, t);
        const clipTop = Math.max(0, Math.min(100, wipeY));
        scenes[inIdx].el.style.clipPath = `inset(${clipTop.toFixed(2)}% 0 0 0)`;
        if (tr.wipeEl) {
          tr.wipeEl.style.visibility = 'visible';
          tr.wipeEl.style.transform = `translate3d(0, ${(wipeY - 50).toFixed(2)}%, 0)`;
        }
      } else if (tr.type === 'curtain-lift') {
        // Overhead curtain resting at top lifts smoothly offscreen
        renderSceneMotion(inIdx, 0);
        renderSceneMotion(outIdx, 1);
        scenes[inIdx].el.style.zIndex = '10';
        scenes[outIdx].el.style.zIndex = '20';
        const liftPct = lerp(0, 100, smoothstep(t));
        scenes[outIdx].el.style.clipPath = `inset(0 0 ${liftPct.toFixed(2)}% 0)`;
        if (tr.wipeEl) {
          tr.wipeEl.style.visibility = 'visible';
          tr.wipeEl.style.transform = `translate3d(0, ${(-liftPct).toFixed(2)}%, 0)`;
        }
      } else if (tr.type === 'aperture-zoom') {
        // Unhurried cinematic zoom-through: starts gentle, accelerates smoothly past the lens
        const zt = smoothstep(t);
        const zoomCurve = zt * zt * 2.05;
        renderSceneMotion(inIdx, zt * 0.12);
        scenes[inIdx].el.style.zIndex = '10';
        if (t < 0.97) {
          renderSceneMotion(outIdx, 1, zoomCurve);
          scenes[outIdx].el.style.zIndex = '20';
          // Hold outgoing aperture steady for the first 55%, then feather out smoothly
          const outOp = t > 0.58 ? clamp01((0.97 - t) / 0.39) : 1;
          scenes[outIdx].el.style.opacity = outOp.toFixed(3);
          // Cross-reveal incoming world smoothly through the transparent opening as we approach
          if (scenes[outIdx].sceneImg) {
            const bgOp = t < 0.32 ? 1 : clamp01(1 - (t - 0.32) / 0.44);
            scenes[outIdx].sceneImg.style.opacity = bgOp.toFixed(3);
          }
        }
      }
    }

    // Restore scene opacity for non-aperture scenes
    for (let i = 0; i < scenes.length; i++) {
      if (!activeTrans || activeTrans.tr.type !== 'aperture-zoom' || i !== activeTrans.idx) {
        scenes[i].el.style.opacity = '1';
        if (scenes[i].sceneImg) scenes[i].sceneImg.style.opacity = '1';
      }
    }
  }

  // Wire brand mark back-to-top & dialog buttons
  document.querySelectorAll('[data-scroll-top]').forEach((btn) => {
    btn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' }));
  });
  document.querySelectorAll('[data-open-dialog]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dlg = document.getElementById(btn.getAttribute('data-open-dialog'));
      if (dlg && typeof dlg.showModal === 'function') dlg.showModal();
    });
  });
  document.querySelectorAll('dialog.info-modal [data-close-dialog]').forEach((btn) => {
    btn.addEventListener('click', () => btn.closest('dialog')?.close());
  });

  // Boot loader strictly gated on Beat-0 imgs (complete && naturalWidth > 0)
  const beat0Imgs = Array.from(document.querySelectorAll(`#${config.scenes[0].id} img`));
  const waitBeat0 = Promise.all(
    beat0Imgs.map(
      (img) =>
        new Promise((resolve) => {
          if (img.complete && img.naturalWidth > 0) return resolve();
          const done = () => resolve();
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
          setTimeout(done, 4000);
        })
    )
  );

  waitBeat0.then(async () => {
    if (loader && !screenshotMode) loader.classList.add('done');

    if (paramP !== null) {
      const maxScroll = Math.max(1, track.offsetHeight - window.innerHeight);
      window.scrollTo(0, Math.round(paramP * maxScroll));
      currentP = paramP;
      targetP = paramP;
    }

    render(currentP);

    // Expose deterministic frame driver for choreographed demo recording (scroll + pointer parallax)
    window.__setDemoState = (pVal, ptrX = 0, ptrY = 0) => {
      overridePtr = { x: ptrX, y: ptrY };
      currentP = clamp01(pVal);
      targetP = currentP;
      render(currentP);
    };

    if (screenshotMode) {
      await document.fonts.ready;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      document.body.id = 'screenshot-ready';
    } else {
      // Asynchronously warm-decode offscreen 4K layers after Beat 0 boots
      document.querySelectorAll('.scene:not(:first-child) img, .wipe-layer').forEach((img) => {
        if (typeof img.decode === 'function') img.decode().catch(() => {});
      });
    }
  });

  if (!screenshotMode) {
    const onScroll = () => {
      const maxScroll = Math.max(1, track.offsetHeight - window.innerHeight);
      targetP = clamp01(window.scrollY / maxScroll);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', () => render(currentP), { passive: true });

    const tick = () => {
      const ease = reducedMotion ? 1 : 0.085;
      currentP += (targetP - currentP) * ease;
      if (Math.abs(targetP - currentP) < 0.0001) currentP = targetP;
      smoothPtrX += (pointerX - smoothPtrX) * 0.08;
      smoothPtrY += (pointerY - smoothPtrY) * 0.08;
      render(currentP);

    // Expose deterministic frame driver for choreographed demo recording (scroll + pointer parallax)
    window.__setDemoState = (pVal, ptrX = 0, ptrY = 0) => {
      overridePtr = { x: ptrX, y: ptrY };
      currentP = clamp01(pVal);
      targetP = currentP;
      render(currentP);
    };
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}


/* =====================================================
   Mindspace Fusion Visual V7
   星際積木生命融合動畫

   獨立視覺模組
   不呼叫 OpenAI
   不修改 Firebase
   不修改原始作品
   保留既有融合音效
===================================================== */

(() => {
  "use strict";

  if (window.MindspaceFusionVisual) return;

  const fusion = window.MindspaceFusion;

  if (!fusion) {
    console.warn("[Fusion Visual V7] 找不到融合系統");
    return;
  }

  /* ==========================================
     01｜動畫設定
  ========================================== */

  const CONFIG = {
    particleCount: 144,
    starCount: 48,

    approachDuration: 1500,
    dissolveDuration: 2400,
    collapseDuration: 1100,
    birthDuration: 1800,

    radius: 145,
    glowIntensity: 0.85,
    trailLength: 24,

    backgroundDim: 0.16
  };

  const TAU = Math.PI * 2;

  const FALLBACK_COLORS = [
    "#FFD36E",
    "#FF927D",
    "#83CFFF",
    "#B5A2FF",
    "#8DE0BE",
    "#FFF0B0"
  ];

  let active = null;
  let birth = null;

  const previousDrawPreview =
    fusion.drawPreview;

  const previousVisualState =
    fusion.getVisualState;

  function clamp(v, min = 0, max = 1) {
    return Math.max(min, Math.min(max, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function random(min, max) {
    return min + Math.random() * (max - min);
  }

  function ease(t) {
    t = clamp(t);
    return t * t * (3 - 2 * t);
  }

  function getContext() {
    return window.drawingContext ||
      document.querySelector("#scene canvas")
        ?.getContext("2d");
  }

  function getItems() {
    return window.mindspaceCreations || [];
  }

  function findItem(id) {
    return getItems().find(item => item.id === id);
  }

  /* ==========================================
     02｜原始作品圖片取色
  ========================================== */

  function extractSamples(item) {

    const samples = [];

    try {

      const img = item.img;

      if (!img) return samples;

      const canvas =
        document.createElement("canvas");

      const ratio =
        Math.min(1, 96 / Math.max(
          img.width,
          img.height
        ));

      canvas.width = Math.max(
        1,
        Math.round(img.width * ratio)
      );

      canvas.height = Math.max(
        1,
        Math.round(img.height * ratio)
      );

      const ctx = canvas.getContext(
        "2d",
        { willReadFrequently: true }
      );

      ctx.drawImage(
        img.canvas || img.elt,
        0,
        0,
        canvas.width,
        canvas.height
      );

      const w = canvas.width;
      const h = canvas.height;

      const data =
        ctx.getImageData(0, 0, w, h).data;

      for (let y = 0; y < h; y += 2) {

        for (let x = 0; x < w; x += 2) {

          const i = (y * w + x) * 4;

          if (data[i + 3] < 210) continue;

          samples.push({
            r: data[i],
            g: data[i + 1],
            b: data[i + 2],

            nx: x / w - 0.5,
            ny: y / h - 0.5
          });

        }
      }

    } catch (error) {

      console.warn(
        "[Fusion Visual V7] 圖片取色失敗",
        error
      );

    }

    return samples;
  }

  function colorString(sample) {

    return `rgb(${sample.r},${sample.g},${sample.b})`;

  }

  function averageColor(samples, fallback) {

    if (!samples.length) return fallback;

    let r = 0;
    let g = 0;
    let b = 0;

    for (const p of samples) {

      r += p.r;
      g += p.g;
      b += p.b;

    }

    const n = samples.length;

    return `rgb(${Math.round(r / n)},${Math.round(g / n)},${Math.round(b / n)})`;
  }

  /* ==========================================
     03｜建立積木粒子
  ========================================== */

  function createParticles(source, target) {

    const parents = [source, target];

    const samples = [
      extractSamples(source),
      extractSamples(target)
    ];

    const particles = [];

    for (let i = 0; i < CONFIG.particleCount; i++) {

      const side = i % 2;

      const parent = parents[side];
      const palette = samples[side];

      const sample = palette.length
        ? palette[Math.floor(
            Math.random() * palette.length
          )]
        : null;

      const nx = sample
        ? sample.nx
        : random(-0.5, 0.5);

      const ny = sample
        ? sample.ny
        : random(-0.5, 0.5);

      particles.push({

        side,

        color: sample
          ? colorString(sample)
          : FALLBACK_COLORS[
              i % FALLBACK_COLORS.length
            ],

        offsetX: nx * parent.w,
        offsetY: ny * parent.h,

        angle: i * 2.399963,

        radius: random(38, CONFIG.radius),

        size: random(6, 16),

        speed: random(0.45, 1.3),

        spin: random(-1.8, 1.8),

        phase: random(0, TAU),

        tilt: random(-0.6, 0.6),

        delay: random(0, 0.7)

      });
    }

    return {

      particles,

      colors: [
        averageColor(samples[0], "#FFD36E"),
        averageColor(samples[1], "#83CFFF")
      ]

    };
  }

  function createStars() {

    return Array.from(
      { length: CONFIG.starCount },
      () => ({

        angle: random(0, TAU),
        radius: random(35, 190),
        size: random(1, 3.2),
        phase: random(0, TAU),
        speed: random(0.15, 0.6)

      })
    );
  }

  /* ==========================================
     04｜立體 Plus-Plus 積木輪廓
  ========================================== */

  function brickPath(ctx) {

    ctx.beginPath();

    ctx.moveTo(-0.8, -0.23);

    ctx.lineTo(-0.58, -0.23);
    ctx.lineTo(-0.58, -0.5);
    ctx.lineTo(-0.15, -0.5);
    ctx.lineTo(-0.15, -0.23);

    ctx.lineTo(0.15, -0.23);
    ctx.lineTo(0.15, -0.5);
    ctx.lineTo(0.58, -0.5);
    ctx.lineTo(0.58, -0.23);

    ctx.lineTo(0.8, -0.23);
    ctx.lineTo(0.8, 0.23);

    ctx.lineTo(0.58, 0.23);
    ctx.lineTo(0.58, 0.5);
    ctx.lineTo(0.15, 0.5);
    ctx.lineTo(0.15, 0.23);

    ctx.lineTo(-0.15, 0.23);
    ctx.lineTo(-0.15, 0.5);
    ctx.lineTo(-0.58, 0.5);
    ctx.lineTo(-0.58, 0.23);

    ctx.lineTo(-0.8, 0.23);

    ctx.closePath();
  }

  function drawBrick(
    ctx,
    x,
    y,
    size,
    angle,
    color,
    opacity,
    depth
  ) {

    ctx.save();

    try {

      ctx.translate(x, y);
      ctx.rotate(angle);

      ctx.scale(size, size);

      ctx.globalAlpha *= clamp(opacity);

      // 積木厚度

      ctx.save();

      ctx.translate(0.08, 0.13);

      brickPath(ctx);

      ctx.fillStyle = color;
      ctx.fill();

      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.fill();

      ctx.restore();

      // 正面顏色

      brickPath(ctx);

      ctx.fillStyle = color;
      ctx.fill();

      // 立體漸層光影

      const gradient =
        ctx.createLinearGradient(
          -0.5, -0.5,
          0.5, 0.5
        );

      gradient.addColorStop(
        0,
        "rgba(255,255,255,0.42)"
      );

      gradient.addColorStop(
        0.4,
        "rgba(255,255,255,0.04)"
      );

      gradient.addColorStop(
        1,
        "rgba(0,0,0,0.18)"
      );

      ctx.fillStyle = gradient;
      ctx.fill();

      ctx.lineWidth = 0.045;

      ctx.strokeStyle =
        "rgba(0,0,0,0.18)";

      ctx.stroke();

      // 表面高光

      ctx.save();

      brickPath(ctx);
      ctx.clip();

      ctx.fillStyle =
        `rgba(255,255,255,${0.12 + depth * 0.18})`;

      ctx.fillRect(
        -0.53,
        -0.43,
        0.12,
        0.63
      );

      ctx.restore();

    } finally {

      ctx.restore();

    }
  }

  /* ==========================================
     05｜柔光與星芒
  ========================================== */

  function drawGlow(
    ctx, x, y, radius, color, opacity
  ) {

    if (radius <= 0 || opacity <= 0) return;

    ctx.save();

    ctx.globalAlpha *= clamp(opacity);

    const gradient =
      ctx.createRadialGradient(
        x, y, 0,
        x, y, radius
      );

    gradient.addColorStop(0, color);

    gradient.addColorStop(
      1,
      "rgba(255,255,255,0)"
    );

    ctx.fillStyle = gradient;

    ctx.fillRect(
      x - radius,
      y - radius,
      radius * 2,
      radius * 2
    );

    ctx.restore();
  }

  function drawSpark(
    ctx, x, y, size, alpha
  ) {

    ctx.save();

    ctx.translate(x, y);

    ctx.globalAlpha *= clamp(alpha);

    ctx.fillStyle = "#FFFFFF";

    ctx.beginPath();

    ctx.moveTo(0, -size * 2.2);
    ctx.lineTo(size * 0.35, -size * 0.35);

    ctx.lineTo(size * 1.4, 0);
    ctx.lineTo(size * 0.35, size * 0.35);

    ctx.lineTo(0, size * 2.2);
    ctx.lineTo(-size * 0.35, size * 0.35);

    ctx.lineTo(-size * 1.4, 0);
    ctx.lineTo(-size * 0.35, -size * 0.35);

    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  /* ==========================================
     06｜能量軌道
  ========================================== */

  function drawOrbit(
    ctx, x, y, radius, time, index, alpha
  ) {

    ctx.save();

    ctx.translate(x, y);

    ctx.rotate(
      time * (index % 2 ? -0.22 : 0.25)
      + index * Math.PI / 4
    );

    ctx.globalAlpha *= clamp(alpha);

    const gradient =
      ctx.createLinearGradient(
        -radius, 0,
        radius, 0
      );

    gradient.addColorStop(
      0,
      "rgba(150,200,255,0)"
    );

    gradient.addColorStop(
      0.35,
      "rgba(170,220,255,0.8)"
    );

    gradient.addColorStop(
      0.65,
      "rgba(255,224,160,0.9)"
    );

    gradient.addColorStop(
      1,
      "rgba(255,224,160,0)"
    );

    ctx.strokeStyle = gradient;

    ctx.lineWidth = 1.6;

    ctx.beginPath();

    ctx.ellipse(
      0,
      0,
      Math.max(1, radius),
      Math.max(1, radius * 0.34),
      0,
      0,
      TAU
    );

    ctx.stroke();

    ctx.restore();
  }

  /* ==========================================
     07｜雙螺旋立體粒子位置
  ========================================== */

  function particlePosition(
    p, state, time, elapsed, collapse
  ) {

    const parent =
      p.side === 0
        ? state.source
        : state.target;

    const direction =
      p.side === 0 ? 1 : -1;

    const angle =
      p.angle +
      time * p.speed * direction;

    const depth =
      0.5 + Math.sin(
        angle + p.phase
      ) * 0.5;

    const breathe =
      1 + Math.sin(
        time * 1.8 + p.phase
      ) * 0.12;

    const radius =
      p.radius * breathe * collapse;

    const spiralX =
      Math.cos(angle) * radius;

    const spiralY =
      Math.sin(angle) * radius * 0.65
      + Math.sin(
          time * 1.6 + p.phase
        ) * 12 * collapse;

    const rotation =
      time * 0.18 +
      direction * 0.45;

    const orbitX =
      state.x +
      spiralX * Math.cos(rotation) -
      spiralY * Math.sin(rotation);

    const orbitY =
      state.y +
      spiralX * Math.sin(rotation) +
      spiralY * Math.cos(rotation);

    const dissolve = ease(
      (elapsed - 350 - p.delay * 500)
      / 1700
    );

    const originX =
      parent.x + p.offsetX;

    const originY =
      parent.y + p.offsetY;

    return {

      x: lerp(originX, orbitX, dissolve),

      y: lerp(originY, orbitY, dissolve),

      depth,

      angle: angle + time * p.spin,

      size:
        p.size *
        (0.55 + depth * 0.65) *
        (0.6 + collapse * 0.4),

      opacity:
        dissolve *
        (0.35 + depth * 0.65),

      particle: p

    };
  }

  /* ==========================================
     08｜主要融合動畫
  ========================================== */

  function renderFusion(ctx, state) {

    const now = performance.now();

    const elapsed =
      now - state.startedAt;

    const time = elapsed / 1000;

    const progress = ease(
      elapsed / CONFIG.dissolveDuration
    );

    const collapseProgress =
      state.collapseStartedAt
        ? ease(
            (now - state.collapseStartedAt)
            / CONFIG.collapseDuration
          )
        : 0;

    const collapse =
      lerp(1, 0.045, collapseProgress);

    const x = state.x;
    const y = state.y;

    ctx.save();

    try {

      // 局部背景氛圍

      drawGlow(
        ctx, x, y,
        230,
        "#172D59",
        CONFIG.backgroundDim * progress
      );

      // 原始角色各自的色彩光暈

      if (elapsed < 1800) {

        const opacity =
          Math.sin(
            Math.PI *
            clamp(elapsed / 1800)
          ) * 0.55;

        drawGlow(
          ctx,
          state.source.x,
          state.source.y,
          90,
          state.colors[0],
          opacity
        );

        drawGlow(
          ctx,
          state.target.x,
          state.target.y,
          90,
          state.colors[1],
          opacity
        );

        // 連接兩個角色的能量絲線

        ctx.beginPath();

        ctx.moveTo(
          state.source.x,
          state.source.y
        );

        ctx.quadraticCurveTo(
          x,
          y - 25 * Math.sin(time * 4),
          state.target.x,
          state.target.y
        );

        ctx.lineWidth = 2.5;

        ctx.strokeStyle =
          `rgba(255,239,185,${opacity})`;

        ctx.stroke();
      }

      // 中央雙色光暈

      drawGlow(
        ctx, x, y,
        175 * collapse + 25,
        "#9AC8FF",
        progress * 0.24
      );

      drawGlow(
        ctx, x, y,
        110 * collapse + 20,
        "#FFE0A0",
        progress * 0.45
      );

      // 四層立體能量軌道

      for (let i = 0; i < 4; i++) {

        drawOrbit(
          ctx,
          x,
          y,
          (75 + i * 22) * collapse,
          time,
          i,
          progress * 0.8
        );

      }

      // 星塵

      for (const star of state.stars) {

        const angle =
          star.angle + time * star.speed;

        const radius =
          star.radius * collapse;

        const sx =
          x + Math.cos(angle) * radius;

        const sy =
          y + Math.sin(angle) * radius * 0.8;

        const alpha =
          (0.5 + Math.sin(
            time * 3 + star.phase
          ) * 0.5) * progress;

        drawSpark(
          ctx,
          sx,
          sy,
          star.size,
          alpha * 0.7
        );

      }

      // 依照遠近排序
      // 後方積木先畫，前方積木後畫

      const positions =
        state.particles.map(p =>
          particlePosition(
            p,
            state,
            time,
            elapsed,
            collapse
          )
        );

      positions.sort(
        (a, b) => a.depth - b.depth
      );

      // 後半部粒子

      for (const p of positions) {

        if (p.depth >= 0.5) continue;

        renderParticle(ctx, p);

      }

      // 中央呼吸能量球

      const coreRadius =
        24 +
        Math.sin(time * 3) * 4 +
        collapseProgress * 20;

      drawGlow(
        ctx,
        x,
        y,
        coreRadius * 2.4,
        "#FFF1C9",
        progress * CONFIG.glowIntensity
      );

      drawGlow(
        ctx,
        x,
        y,
        coreRadius,
        "#FFFFFF",
        progress * 0.95
      );

      // 前半部粒子

      for (const p of positions) {

        if (p.depth < 0.5) continue;

        renderParticle(ctx, p);

      }

      // 文字提示

      if (elapsed > 1800) {

        const message =
          state.collapseStartedAt
            ? "新生命即將誕生"
            : "想像正在交織" +
              ".".repeat(
                Math.floor(time * 2) % 4
              );

        ctx.font = "500 14px sans-serif";

        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        ctx.lineWidth = 3;

        ctx.strokeStyle =
          "rgba(35,50,75,0.65)";

        ctx.strokeText(
          message,
          x,
          y + 175
        );

        ctx.fillStyle = "#FFFFFF";

        ctx.fillText(
          message,
          x,
          y + 175
        );
      }

    } finally {

      ctx.restore();

    }
  }

  /* ==========================================
     09｜粒子移動光跡
  ========================================== */

  function renderParticle(ctx, p) {

    ctx.save();

    const length =
      CONFIG.trailLength *
      p.depth;

    const tx =
      p.x -
      Math.cos(p.angle) * length;

    const ty =
      p.y -
      Math.sin(p.angle) * length;

    const trail =
      ctx.createLinearGradient(
        p.x, p.y,
        tx, ty
      );

    trail.addColorStop(
      0,
      `rgba(255,235,180,${p.opacity * 0.5})`
    );

    trail.addColorStop(
      1,
      "rgba(255,235,180,0)"
    );

    ctx.strokeStyle = trail;

    ctx.lineWidth =
      1 + p.depth * 1.5;

    ctx.beginPath();

    ctx.moveTo(p.x, p.y);
    ctx.lineTo(tx, ty);

    ctx.stroke();

    drawBrick(
      ctx,
      p.x,
      p.y,
      p.size,
      p.angle,
      p.particle.color,
      p.opacity,
      p.depth
    );

    ctx.restore();
  }

  /* ==========================================
     10｜新生命誕生特效
  ========================================== */

  function renderBirth(ctx) {

    if (!birth) return;

    const elapsed =
      performance.now() - birth.startedAt;

    const t = clamp(
      elapsed / CONFIG.birthDuration
    );

    if (t >= 1) {

      birth = null;
      return;

    }

    const q = 1 - Math.pow(1 - t, 3);

    const item = findItem(birth.itemId);

    if (!item) {

      birth = null;
      return;

    }

    const x = item.x;
    const y = item.y;

    ctx.save();

    try {

      drawGlow(
        ctx,
        x,
        y,
        45 + q * 150,
        "#FFF1C0",
        (1 - t) * 0.6
      );

      // 向外擴散的光環

      for (let i = 0; i < 3; i++) {

        const progress = clamp(
          t * 1.5 - i * 0.16
        );

        if (progress <= 0) continue;

        ctx.beginPath();

        ctx.arc(
          x,
          y,
          25 + progress * 180,
          0,
          TAU
        );

        ctx.strokeStyle =
          `rgba(255,230,165,${(1 - progress) * 0.65})`;

        ctx.lineWidth =
          1 + (1 - progress) * 2;

        ctx.stroke();
      }

      // 散落的彩色積木

      for (const p of birth.particles) {

        const radius =
          12 + q * p.radius * 1.3;

        const angle =
          p.angle + t * p.spin;

        const px =
          x + Math.cos(angle) * radius;

        const py =
          y + Math.sin(angle) * radius;

        drawBrick(
          ctx,
          px,
          py,
          p.size * (1 - t * 0.5),
          angle + t * 3,
          p.color,
          1 - t,
          0.8
        );

      }

    } finally {

      ctx.restore();

    }
  }

  /* ==========================================
     11｜開始融合視覺
  ========================================== */

  window.addEventListener(
    "mindspace:fusion-requested",
    event => {

      const detail = event.detail;

      const fusionState =
        fusion.getFusionState?.();

      if (
        !fusionState ||
        fusionState.id !== detail?.id
      ) {
        return;
      }

      const source =
        findItem(detail.source.id);

      const target =
        findItem(detail.target.id);

      if (!source || !target) return;

      const result =
        createParticles(source, target);

      birth = null;

      active = {

        id: detail.id,

        source,
        target,

        x: detail.position.x,
        y: detail.position.y,

        startedAt: performance.now(),

        collapseStartedAt: null,

        particles: result.particles,

        colors: result.colors,

        stars: createStars()

      };

      console.info(
        "[Fusion Visual V7] 星際融合開始",
        active.id
      );

    }
  );

  /* ==========================================
     12｜覆寫原始視覺狀態

     保留角色鎖定及原本位置更新
     只調整顯示透明度與縮放
  ========================================== */

  fusion.getVisualState = function(item) {

    const original =
      previousVisualState?.call(
        fusion,
        item
      );

    if (!active || !original) {

      return original;

    }

    const elapsed =
      performance.now() -
      active.startedAt;

    const progress = ease(
      (elapsed - 300) / 1900
    );

    return {

      scale: lerp(1, 0.72, progress),

      alpha: 1 - progress,

      hidden: progress >= 1

    };
  };

  /* ==========================================
     13｜繪製進階融合動畫
  ========================================== */

  fusion.drawPreview = function() {

    const state =
      fusion.getFusionState?.();

    if (
      active &&
      (!state || state.id !== active.id)
    ) {

      active = null;

    }

    const ctx = getContext();

    if (active && ctx) {

      // V7 取代原本的能量球動畫

      renderFusion(ctx, active);

    } else {

      // 保留原本的碰撞提示光圈

      previousDrawPreview?.apply(
        this,
        arguments
      );

    }

    if (birth && ctx) {

      renderBirth(ctx);

    }
  };

  /* ==========================================
     14｜AI 生成完成後聚合

     必須由真實 AI 成功回應觸發
  ========================================== */

  async function collapseBeforeBirth(id) {

    if (!active || active.id !== id) {

      return;

    }

    const state = active;

    // 至少完成基本分解動畫

    const elapsed =
      performance.now() - state.startedAt;

    const remaining = Math.max(
      0,
      CONFIG.dissolveDuration - elapsed
    );

    if (remaining > 0) {

      await new Promise(resolve =>
        setTimeout(resolve, remaining)
      );

    }

    if (
      active !== state ||
      fusion.getFusionState?.()?.id !== id
    ) {

      throw new Error("融合已取消");

    }

    state.collapseStartedAt =
      performance.now();

    await new Promise(resolve =>
      setTimeout(
        resolve,
        CONFIG.collapseDuration
      )
    );

    if (
      active !== state ||
      fusion.getFusionState?.()?.id !== id
    ) {

      throw new Error("融合已取消");

    }
  }

  /* ==========================================
     15｜融合成功後的誕生特效
  ========================================== */

  window.addEventListener(
    "mindspace:fusion-completed",
    event => {

      if (!active) return;

      const item =
        findItem(event.detail?.id);

      if (!item) {

        active = null;
        return;

      }

      birth = {

        itemId: item.id,

        startedAt: performance.now(),

        particles:
          active.particles
            .filter((_, i) => i % 3 === 0)
            .map(p => ({ ...p }))

      };

      active = null;

      console.info(
        "[Fusion Visual V7] 新生命誕生"
      );

    }
  );

  /* ==========================================
     16｜離開世界時清除動畫
  ========================================== */

  function clear() {

    active = null;
    birth = null;

  }

  window.addEventListener(
    "mindspace:mode-change",
    clear
  );

  window.addEventListener(
    "pagehide",
    clear
  );

  /* ==========================================
     17｜公開控制介面
  ========================================== */

  window.MindspaceFusionVisual = {

    version: "7.0.0",

    collapseBeforeBirth,

    clear,

    getConfig() {

      return { ...CONFIG };

    },

    setParticleCount(value) {

      const n = Number(value);

      if (Number.isFinite(n)) {

        CONFIG.particleCount =
          Math.round(
            clamp(n, 40, 200)
          );

      }
    },

    setGlowIntensity(value) {

      const n = Number(value);

      if (Number.isFinite(n)) {

        CONFIG.glowIntensity =
          clamp(n, 0, 1);

      }
    }

  };

  console.info(
    "[Fusion Visual V7] 星際積木融合動畫已載入"
  );

})();

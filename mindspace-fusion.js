
/*
 * Mindspace Plus-Plus
 * mindspace-fusion.js
 * V1｜主動碰撞融合偵測
 *
 * 第一階段：
 * 1. 只接受玩家主動拖曳
 * 2. 偵測兩個角色的重疊
 * 3. 顯示融合提示光圈
 * 4. 放開時發送融合事件
 *
 * 尚未呼叫 OpenAI
 * 不生成假角色
 * 不移除原始角色
 * 不修改 Firebase
 */

(() => {
  "use strict";

  if (window.MindspaceFusion) return;

  const CONFIG = {
    minimumDragDistance: 15,
    minimumOverlap: 0.30,
    cooldown: 1200
  };

  let activeTarget = null;
  let activeSource = null;
  let lastCollision = null;
  let lastCollisionTime = 0;

  function getCreations() {
    return Array.isArray(
      window.mindspaceCreations
    )
      ? window.mindspaceCreations
      : [];
  }

  function isEligible(item) {
    return Boolean(
      item &&
      item.id &&
      item.kind === "character" &&
      item.img &&
      !item.mindspaceFusionLocked &&
      (
        item.mindspaceCurrentPNG ||
        item.originalPNG
      )
    );
  }

  function getCurrentImage(item) {
    return (
      item.mindspaceCurrentPNG ||
      item.originalPNG ||
      ""
    );
  }

  function getOverlap(a, b) {
    if (!a || !b) return 0;

    const left = Math.max(
      a.x - a.w / 2,
      b.x - b.w / 2
    );

    const right = Math.min(
      a.x + a.w / 2,
      b.x + b.w / 2
    );

    const top = Math.max(
      a.y - a.h / 2,
      b.y - b.h / 2
    );

    const bottom = Math.min(
      a.y + a.h / 2,
      b.y + b.h / 2
    );

    const overlapWidth = Math.max(
      0,
      right - left
    );

    const overlapHeight = Math.max(
      0,
      bottom - top
    );

    const overlapArea =
      overlapWidth * overlapHeight;

    const smallerArea = Math.min(
      a.w * a.h,
      b.w * b.h
    );

    if (smallerArea <= 0) return 0;

    return overlapArea / smallerArea;
  }

  function findTarget(source) {
    if (!isEligible(source)) {
      return null;
    }

    let bestTarget = null;
    let bestOverlap = CONFIG.minimumOverlap;

    for (const item of getCreations()) {
      if (item.id === source.id) continue;
      if (!isEligible(item)) continue;

      const overlap = getOverlap(
        source,
        item
      );

      if (overlap >= bestOverlap) {
        bestTarget = item;
        bestOverlap = overlap;
      }
    }

    return bestTarget;
  }

  function clearPreview() {
    activeSource = null;
    activeTarget = null;
  }

  function preview(source, movedDistance) {
    clearPreview();

    if (
      movedDistance <
      CONFIG.minimumDragDistance
    ) {
      return null;
    }

    const target = findTarget(source);

    if (!target) return null;

    activeSource = source;
    activeTarget = target;

    return target;
  }

  function drawHalo(item, phase) {
    if (!item) return;

    const pulse =
      1 + Math.sin(phase) * 0.07;

    window.push();

    window.noFill();

    window.stroke(
      255, 221, 112, 100
    );

    window.strokeWeight(10);

    window.ellipse(
      item.x,
      item.y,
      (item.w + 24) * pulse,
      (item.h + 24) * pulse
    );

    window.stroke(
      255, 247, 192, 240
    );

    window.strokeWeight(3);

    window.ellipse(
      item.x,
      item.y,
      (item.w + 24) * pulse,
      (item.h + 24) * pulse
    );

    window.pop();
  }

  function drawPreview() {
    if (!activeSource || !activeTarget) {
      return;
    }

    const items = getCreations();

    if (
      !items.includes(activeSource) ||
      !items.includes(activeTarget)
    ) {
      clearPreview();
      return;
    }

    if (
      getOverlap(
        activeSource,
        activeTarget
      ) < CONFIG.minimumOverlap
    ) {
      clearPreview();
      return;
    }

    const phase =
      performance.now() * 0.006;

    drawHalo(activeSource, phase);
    drawHalo(activeTarget, phase);

    const centerX =
      (activeSource.x + activeTarget.x) / 2;

    const centerY =
      (activeSource.y + activeTarget.y) / 2;

    window.push();

    window.noStroke();

    for (let i = 0; i < 12; i++) {
      const angle =
        phase + i * Math.PI * 2 / 12;

      const radius =
        35 + Math.sin(phase + i) * 8;

      window.fill(
        255,
        226,
        130,
        210
      );

      window.circle(
        centerX + Math.cos(angle) * radius,
        centerY + Math.sin(angle) * radius,
        5 + Math.sin(phase + i) * 2
      );
    }

    window.pop();
  }

  function summarize(item) {
    return {
      id: item.id,
      name:
        item.name ||
        item.identity ||
        "積木角色",

      identity: item.identity || "",
      description: item.description || "",
      movement: item.movement || "",

      abilities: Array.isArray(
        item.abilities
      )
        ? item.abilities.slice()
        : [],

      image: getCurrentImage(item),

      generation:
        Number(item.fusionGeneration) || 0,

      x: item.x,
      y: item.y,
      w: item.w,
      h: item.h
    };
  }

  function release(source, movedDistance) {
    clearPreview();

    if (
      movedDistance <
      CONFIG.minimumDragDistance
    ) {
      return false;
    }

    const target = findTarget(source);

    if (!target) return false;

    const now = performance.now();

    if (
      now - lastCollisionTime <
      CONFIG.cooldown &&
      lastCollision
    ) {
      return false;
    }

    const detail = {
      id: crypto.randomUUID(),

      source: summarize(source),
      target: summarize(target),

      position: {
        x: (source.x + target.x) / 2,
        y: (source.y + target.y) / 2
      },

      overlap: getOverlap(
        source,
        target
      ),

      triggeredBy: "player-drag",

      createdAt: Date.now()
    };

    lastCollision = detail;
    lastCollisionTime = now;

    console.info(
      "[Mindspace Fusion V1] 主動碰撞偵測成功",
      {
        fusionId: detail.id,
        source: detail.source.name,
        target: detail.target.name,
        overlap: detail.overlap,
        sourceImageLength:
          detail.source.image.length,
        targetImageLength:
          detail.target.image.length
      }
    );

    const bubble =
      document.getElementById(
        "speechBubble"
      );

    if (bubble) {
      bubble.textContent =
        "✨ 兩個想像相遇了！";
    }

    window.dispatchEvent(
      new CustomEvent(
        "mindspace:fusion-requested",
        {
          detail
        }
      )
    );

    // 第一階段只偵測，不移除作品。
    return true;
  }

  window.MindspaceFusion = {
    version: "1.0.0",

    preview,
    drawPreview,
    release,
    clearPreview,
    findTarget,
    getOverlap,

    getLastCollision() {
      return lastCollision;
    },

    getActiveTarget() {
      return activeTarget;
    }
  };

  window.addEventListener(
    "blur",
    clearPreview
  );

  window.addEventListener(
    "pointercancel",
    clearPreview
  );

  window.addEventListener(
    "mindspace:mode-change",
    clearPreview
  );

  console.info(
    "[Mindspace Fusion V1] 主動碰撞系統已載入"
  );
})();


/* ==========================================
   Mindspace Fusion V2
   融合動畫與角色鎖定
========================================== */

(() => {
  "use strict";

  const fusion = window.MindspaceFusion;

  if (!fusion || fusion.animationV2) return;

  const CONFIG = {
    approachDuration: 1500,
    minimumDuration: 3500,

    // 第二階段動畫測試時間
    // 第三階段將改由真實 AI 回應控制
    testDuration: 8000,

    particleCount: 64
  };

  const COLORS = [
    "#FFE082",
    "#FFF4C2",
    "#FF9EB5",
    "#A6DFFF",
    "#C6B4FF",
    "#A8E6CF"
  ];

  let activeFusion = null;

  const originalDrawPreview =
    fusion.drawPreview;

  const originalRelease =
    fusion.release;

  function getItems() {
    return window.mindspaceCreations || [];
  }

  function findItem(id) {
    return getItems().find(
      item => item.id === id
    );
  }

  function setMessage(message) {
    const bubble =
      document.getElementById("speechBubble");

    if (bubble) {
      bubble.textContent = message;
    }
  }

  function snapshot(item) {
    return {
      x: item.x,
      y: item.y,
      baseY: item.baseY,
      rotation: item.rotation
    };
  }

  function restoreItem(item, state) {
    if (!item || !state) return;

    item.x = state.x;
    item.y = state.y;
    item.baseY = state.baseY;
    item.rotation = state.rotation;

    item.mindspaceFusionLocked = false;
  }

  function createParticles() {
    return Array.from(
      { length: CONFIG.particleCount },
      (_, i) => ({
        angle: Math.random() * Math.PI * 2,
        radius: 30 + Math.random() * 100,
        speed: .6 + Math.random() * 1.8,
        size: 3 + Math.random() * 7,
        phase: Math.random() * Math.PI * 2,
        color: COLORS[i % COLORS.length]
      })
    );
  }

  function startFusion(detail) {
    if (activeFusion) return false;

    const source = findItem(detail.source.id);
    const target = findItem(detail.target.id);

    if (
      !source ||
      !target ||
      source === target ||
      source.mindspaceFusionLocked ||
      target.mindspaceFusionLocked
    ) {
      return false;
    }

    const sourceState = snapshot(source);
    const targetState = snapshot(target);

    source.mindspaceFusionLocked = true;
    target.mindspaceFusionLocked = true;

    activeFusion = {
      id: detail.id,

      source,
      target,

      sourceState,
      targetState,

      centerX:
        (source.x + target.x) / 2,

      centerY:
        (source.y + target.y) / 2,

      startedAt: performance.now(),

      particles: createParticles(),

      phase: "approach",

      testMode: false
    };

    fusion.clearPreview();

    setMessage(
      "✨ 兩個想像正在融合！"
    );

    console.info(
      "[Mindspace Fusion V2] 開始融合動畫測試",
      detail.id
    );

    return true;
  }

  function easeInOut(t) {
    return t < .5
      ? 2 * t * t
      : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }

  function clamp(value, min, max) {
    return Math.max(
      min,
      Math.min(max, value)
    );
  }

  function updateFusion() {
    if (!activeFusion) return;

    const state = activeFusion;

    if (
      !getItems().includes(state.source) ||
      !getItems().includes(state.target)
    ) {
      cancelFusion(
        "融合角色已離開世界"
      );

      return;
    }

    const elapsed =
      performance.now() - state.startedAt;

    const progress = clamp(
      elapsed / CONFIG.approachDuration,
      0,
      1
    );

    const eased = easeInOut(progress);

    state.source.x =
      state.sourceState.x +
      (state.centerX - state.sourceState.x)
      * eased;

    state.source.y =
      state.sourceState.y +
      (state.centerY - state.sourceState.y)
      * eased;

    state.target.x =
      state.targetState.x +
      (state.centerX - state.targetState.x)
      * eased;

    state.target.y =
      state.targetState.y +
      (state.centerY - state.targetState.y)
      * eased;

    state.source.baseY = state.source.y;
    state.target.baseY = state.target.y;

    state.phase =
      progress < 1
        ? "approach"
        : "waiting";

    if (
      state.testMode &&
      elapsed >= CONFIG.testDuration
    ) {
      finishAnimationTest();
    }
  }

  function getVisualState(item) {
    if (!activeFusion) return null;

    if (
      item !== activeFusion.source &&
      item !== activeFusion.target
    ) {
      return null;
    }

    const elapsed =
      performance.now() -
      activeFusion.startedAt;

    const progress = clamp(
      elapsed / CONFIG.approachDuration,
      0,
      1
    );

    return {
      scale: 1 - progress * .55,
      alpha: 1 - progress,
      hidden: progress >= 1
    };
  }


  function drawEnergy() {

    if (!activeFusion) return;

    const state = activeFusion;

    const elapsed =
      performance.now() - state.startedAt;

    const time = elapsed / 1000;

    const x = state.centerX;
    const y = state.centerY;

    const progress = clamp(
      elapsed / CONFIG.approachDuration,
      0,
      1
    );

    const eased =
      progress * progress * (3 - 2 * progress);

    // 柔和呼吸效果

    const pulse =
      1 + Math.sin(time * 2) * 0.045;

    const radius =
      (20 + eased * 32) * pulse;

    const ctx = window.drawingContext;

    if (!ctx) return;

    // 漸層柔光工具

    function glow(gx, gy, r, stops) {

      const gradient =
        ctx.createRadialGradient(
          gx, gy, 0,
          gx, gy, r
        );

      for (const stop of stops) {

        gradient.addColorStop(
          stop[0],
          stop[1]
        );

      }

      ctx.fillStyle = gradient;

      ctx.fillRect(
        gx - r,
        gy - r,
        r * 2,
        r * 2
      );

    }

    ctx.save();

    try {

      /* ==================================
         01｜外層金色柔光
      ================================== */

      ctx.globalAlpha =
        0.35 + eased * 0.65;

      glow(x, y, radius * 3.1, [

        [0, "rgba(255,225,155,0.42)"],

        [0.25, "rgba(255,215,130,0.25)"],

        [0.55, "rgba(255,205,110,0.10)"],

        [1, "rgba(255,205,110,0)"]

      ]);

      /* ==================================
         02｜第二層細緻光暈
      ================================== */

      glow(x, y, radius * 1.9, [

        [0, "rgba(255,245,205,0.55)"],

        [0.4, "rgba(255,230,165,0.32)"],

        [0.75, "rgba(255,220,145,0.09)"],

        [1, "rgba(255,220,145,0)"]

      ]);

      /* ==================================
         03｜三層精緻旋轉能量環
      ================================== */

      for (let i = 0; i < 3; i++) {

        ctx.save();

        ctx.translate(x, y);

        ctx.rotate(
          time * (0.18 + i * 0.09) +
          i * Math.PI / 3
        );

        const ringWidth =
          radius * 1.5;

        const ringHeight =
          radius * (0.55 + i * 0.1);

        const ringGradient =
          ctx.createLinearGradient(
            -ringWidth, 0,
            ringWidth, 0
          );

        ringGradient.addColorStop(
          0,
          "rgba(255,220,150,0.08)"
        );

        ringGradient.addColorStop(
          0.35,
          "rgba(255,242,195,0.75)"
        );

        ringGradient.addColorStop(
          0.65,
          "rgba(255,255,245,0.95)"
        );

        ringGradient.addColorStop(
          1,
          "rgba(255,220,150,0.08)"
        );

        ctx.beginPath();

        ctx.ellipse(
          0,
          0,
          ringWidth,
          ringHeight,
          0,
          0,
          Math.PI * 2
        );

        // 光環外層柔光

        ctx.strokeStyle =
          "rgba(255,225,155,0.15)";

        ctx.lineWidth = 5;

        ctx.stroke();

        // 光環內層細線

        ctx.strokeStyle =
          ringGradient;

        ctx.lineWidth = 1.1;

        ctx.stroke();

        ctx.restore();

      }

      /* ==================================
         04｜中央金色能量球
      ================================== */

      ctx.globalAlpha = eased;

      glow(x, y, radius * 1.15, [

        [0, "rgba(255,255,255,1)"],

        [0.28, "rgba(255,255,245,1)"],

        [0.48, "rgba(255,248,215,0.98)"],

        [0.65, "rgba(255,232,170,0.85)"],

        [0.85, "rgba(255,210,125,0.30)"],

        [1, "rgba(255,210,125,0)"]

      ]);

      // 能量球核心高光

      glow(
        x - radius * 0.08,
        y - radius * 0.12,
        radius * 0.48,
        [

          [0, "rgba(255,255,255,0.95)"],

          [0.45, "rgba(255,255,255,0.55)"],

          [1, "rgba(255,255,255,0)"]

        ]
      );

      /* ==================================
         05｜原始彩色融合粒子
      ================================== */

      for (
        let i = 0;
        i < state.particles.length;
        i++
      ) {

        const particle =
          state.particles[i];

        // 降低旋轉速度

        const angle =
          particle.angle +
          time * particle.speed * 0.55;

        const distance =
          particle.radius *
          (1 - eased * 0.12) +

          Math.sin(
            time * 1.3 +
            particle.phase
          ) * 7;

        const px =
          x + Math.cos(angle) * distance;

        const py =
          y + Math.sin(angle) * distance;

        // 自然閃爍效果

        const twinkle =
          0.5 + Math.sin(
            time * 2 +
            particle.phase
          ) * 0.5;

        const size =
          particle.size *
          (0.45 + twinkle * 0.25);

        const opacity =
          (0.45 + twinkle * 0.5) *
          (0.35 + eased * 0.65);

        ctx.globalAlpha = opacity;

        // 彩色粒子柔光

        glow(
          px,
          py,
          size * 2.5,
          [

            [0, particle.color],

            [0.3, particle.color],

            [1, "rgba(255,255,255,0)"]

          ]
        );

        // 彩色粒子核心

        ctx.beginPath();

        ctx.arc(
          px,
          py,
          size * 0.45,
          0,
          Math.PI * 2
        );

        ctx.fillStyle =
          particle.color;

        ctx.fill();

        // 粒子表面白色高光

        ctx.globalAlpha =
          opacity * 0.75;

        ctx.beginPath();

        ctx.arc(
          px - size * 0.12,
          py - size * 0.12,
          size * 0.16,
          0,
          Math.PI * 2
        );

        ctx.fillStyle =
          "#FFFFFF";

        ctx.fill();

        /* ==================================
           06｜少量精緻四角星芒
        ================================== */

        if (i % 9 === 0) {

          const starSize =
            size * (1.2 + twinkle);

          ctx.save();

          ctx.translate(px, py);

          ctx.globalAlpha =
            twinkle * eased * 0.8;

          ctx.fillStyle =
            "#FFF9E8";

          ctx.beginPath();

          ctx.moveTo(
            0,
            -starSize * 1.8
          );

          ctx.lineTo(
            starSize * 0.22,
            -starSize * 0.22
          );

          ctx.lineTo(
            starSize,
            0
          );

          ctx.lineTo(
            starSize * 0.22,
            starSize * 0.22
          );

          ctx.lineTo(
            0,
            starSize * 1.8
          );

          ctx.lineTo(
            -starSize * 0.22,
            starSize * 0.22
          );

          ctx.lineTo(
            -starSize,
            0
          );

          ctx.lineTo(
            -starSize * 0.22,
            -starSize * 0.22
          );

          ctx.closePath();

          ctx.fill();

          ctx.restore();

        }

      }

      /* ==================================
         07｜外圍細小星光
      ================================== */

      for (let i = 0; i < 16; i++) {

        const angle =
          i * 2.399963 +
          time * 0.08;

        const distance =
          radius * 2.1 +
          (i % 5) * 8;

        const sx =
          x + Math.cos(angle) * distance;

        const sy =
          y + Math.sin(angle) * distance;

        const alpha =
          Math.pow(
            Math.max(
              0,
              Math.sin(time * 1.5 + i)
            ),
            2
          );

        ctx.globalAlpha =
          alpha * eased * 0.65;

        ctx.beginPath();

        ctx.arc(
          sx,
          sy,
          0.7 + (i % 3) * 0.4,
          0,
          Math.PI * 2
        );

        ctx.fillStyle =
          "#FFF5D5";

        ctx.fill();

      }

      /* ==================================
         08｜保留原始 AI 等待提示
      ================================== */

      if (state.phase === "waiting") {

        ctx.globalAlpha = 1;

        const message =
          "想像正在融合" +

          ".".repeat(
            Math.floor(time * 2) % 4
          );

        ctx.font =
          "500 14px sans-serif";

        ctx.textAlign =
          "center";

        ctx.textBaseline =
          "middle";

        const textY =
          y + radius + 65;

        ctx.strokeStyle =
          "rgba(35,45,65,0.45)";

        ctx.lineWidth = 3;

        ctx.strokeText(
          message,
          x,
          textY
        );

        ctx.fillStyle =
          "#FFF8E8";

        ctx.fillText(
          message,
          x,
          textY
        );

      }

    } finally {

      ctx.restore();

    }

  }


  function cancelFusion(reason) {
    if (!activeFusion) return;

    const state = activeFusion;

    restoreItem(
      state.source,
      state.sourceState
    );

    restoreItem(
      state.target,
      state.targetState
    );

    activeFusion = null;

    fusion.clearPreview();

    setMessage(
      reason || "融合已取消"
    );

    console.info(
      "[Mindspace Fusion V2] 原始角色已恢復"
    );
  }
  function completeFusion(fusionId) {
  if (
    !activeFusion ||
    activeFusion.id !== fusionId
  ) {
    return false;
  }

  const state = activeFusion;

  state.source.mindspaceFusionLocked = false;
  state.target.mindspaceFusionLocked = false;

  activeFusion = null;

  fusion.clearPreview();

  console.info(
    "[Mindspace Fusion V5] 融合動畫成功結束",
    fusionId
  );

  return true;
}
  function finishAnimationTest() {
    cancelFusion(
      "✨ 融合動畫測試完成！"
    );

    console.info(
      "[Mindspace Fusion V2] 動畫測試完成，尚未呼叫 AI"
    );
  }

  // 融合期間不接受新的融合事件
  fusion.release = function(
    source,
    movedDistance
  ) {
    if (activeFusion) return false;

    return originalRelease(
      source,
      movedDistance
    );
  };

  // 保留第一階段碰撞提示
  fusion.drawPreview = function() {
    if (!activeFusion) {
      originalDrawPreview();
    }

    drawEnergy();
  };

  window.addEventListener(
    "mindspace:fusion-requested",
    event => {
      startFusion(event.detail);
    }
  );

  window.addEventListener(
    "mindspace:mode-change",
    () => {
      if (activeFusion) {
        cancelFusion("已離開融合世界");
      }
    }
  );

  fusion.animationV2 = true;
  fusion.version = "2.0.0";

  fusion.updateFusion = updateFusion;
  fusion.getVisualState = getVisualState;
  fusion.cancelFusion = cancelFusion;
  fusion.completeFusion = completeFusion;
  fusion.isFusing = function() {
    return Boolean(activeFusion);
  };

  fusion.getFusionState = function() {
    if (!activeFusion) return null;

    return {
      id: activeFusion.id,
      sourceId: activeFusion.source.id,
      targetId: activeFusion.target.id,
      phase: activeFusion.phase,
      testMode: activeFusion.testMode
    };
  };

  console.info(
    "[Mindspace Fusion V2] 融合動畫系統已載入"
  );
})();


/* ==========================================
   Mindspace Fusion V3
   真實 OpenAI 雙角色分析
========================================== */

(() => {
  "use strict";

  const fusion = window.MindspaceFusion;

  if (
    !fusion ||
    !fusion.animationV2 ||
    fusion.analysisV3
  ) {
    return;
  }

  let activeRequest = null;
  let lastAnalysis = null;

  function setMessage(message) {
    const bubble =
      document.getElementById(
        "speechBubble"
      );

    if (bubble) {
      bubble.textContent = message;
    }
  }

  function isCurrentRequest(id) {
    const state =
      fusion.getFusionState();

    return Boolean(
      activeRequest === id &&
      state &&
      state.id === id
    );
  }

  function findItem(id) {
    return (
      window.mindspaceCreations || []
    ).find(item => item.id === id);
  }

  function sourceImagesUnchanged(detail) {
    const source =
      findItem(detail.source.id);

    const target =
      findItem(detail.target.id);

    if (!source || !target) {
      return false;
    }

    const sourceImage =
      source.mindspaceCurrentPNG ||
      source.originalPNG;

    const targetImage =
      target.mindspaceCurrentPNG ||
      target.originalPNG;

    return (
      sourceImage === detail.source.image &&
      targetImage === detail.target.image
    );
  }

  function validateResult(result, detail) {
    if (
      !result ||
      result.success !== true ||
      result.provider !== "OpenAI" ||
      !result.responseId
    ) {
      throw new Error(
        "未取得有效的 OpenAI 分析結果"
      );
    }

    if (
      result.fusionId !== detail.id ||
      result.sourceId !== detail.source.id ||
      result.targetId !== detail.target.id
    ) {
      throw new Error(
        "AI 回應與本次融合不符"
      );
    }

    if (
      !result.sourceAnalysis ||
      !result.targetAnalysis ||
      !result.fusion ||
      !result.fusion.character ||
      !result.imagePrompt
    ) {
      throw new Error(
        "AI 融合分析資料不完整"
      );
    }
  }

  async function analyzeFusion(detail) {
    if (!detail || !detail.id) {
      return;
    }

    if (activeRequest) {
      return;
    }

    const state =
      fusion.getFusionState();

    if (
      !state ||
      state.id !== detail.id
    ) {
      return;
    }

    activeRequest = detail.id;
    lastAnalysis = null;

    const startedAt =
      performance.now();

    try {
      if (
        typeof requestAI !== "function"
      ) {
        throw new Error(
          "找不到 Mindspace AI Bridge"
        );
      }

      setMessage(
        "✨ AI 正在探索兩個積木生命！"
      );

      console.info(
        "[Mindspace Fusion V3] 開始真實 AI 分析",
        {
          fusionId: detail.id,

          sourceId:
            detail.source.id,

          targetId:
            detail.target.id,

          sourceImageLength:
            detail.source.image.length,

          targetImageLength:
            detail.target.image.length
        }
      );

      const result = await requestAI(
        "analyzeCharacterFusionAI",

        {
          fusionId: detail.id,

          source: detail.source,

          target: detail.target
        },

        120000
      );

      // 若已離開世界，不套用舊回應
      if (
        !isCurrentRequest(detail.id)
      ) {
        return;
      }

      validateResult(result, detail);

      if (
        !sourceImagesUnchanged(detail)
      ) {
        throw new Error(
          "融合期間來源角色圖片已改變，請重新融合"
        );
      }

      lastAnalysis = result;

      console.group(
        "[Mindspace Fusion V3] OpenAI 分析成功"
      );

      console.log(
        "OpenAI Response ID：",
        result.responseId
      );

      console.log(
        "使用模型：",
        result.model
      );

      console.log(
        "角色 A 外觀：",
        result.sourceAnalysis
      );

      console.log(
        "角色 B 外觀：",
        result.targetAnalysis
      );

      console.log(
        "新生命設計：",
        result.fusion
      );

      console.log(
        "圖片生成提示詞：",
        result.imagePrompt
      );

      console.log(
        "融合世代：",
        result.generation
      );

      console.log(
        "總等待時間：",
        Math.round(
          performance.now() - startedAt
        ) + "ms"
      );

      console.groupEnd();

// ==========================================
// Mindspace Fusion V4 + V5
// 真實圖片生成與新生命誕生
// ==========================================

if (
  typeof window.checkMindspaceFusionSources
    !== "function" ||

  typeof window.createMindspaceFusionCharacter
    !== "function"
) {
  throw new Error(
    "找不到融合角色建立系統"
  );
}

// 確認來源角色仍然存在，
// 並確認原始作品已經完成雲端儲存。

window.checkMindspaceFusionSources(detail);

setMessage(
  "✨ AI 正在創造新的積木生命！"
);

console.info(
  "[Mindspace Fusion V4] 開始真實雙圖片生成",
  {
    fusionId: detail.id,

    sourceId: detail.source.id,

    targetId: detail.target.id,

    analysisResponseId:
      result.responseId,

    generation:
      result.generation
  }
);

const imageStartedAt =
  performance.now();

const imageResult = await requestAI(
  "generateCharacterFusionAI",

  {
    fusionId: detail.id,

    source: detail.source,

    target: detail.target,

    analysis: result
  },

  300000
);

// 若等待期間離開世界，
// 不套用已過期的 AI 回應。

if (
  !isCurrentRequest(detail.id)
) {
  return;
}

if (
  !imageResult ||
  imageResult.success !== true ||
  imageResult.provider !== "OpenAI" ||
  imageResult.fusionId !== detail.id ||
  imageResult.sourceId !== detail.source.id ||
  imageResult.targetId !== detail.target.id ||
  imageResult.analysisResponseId !==
    result.responseId ||
  typeof imageResult.image !== "string" ||
  !imageResult.image.startsWith(
    "data:image/png;base64,"
  )
) {
  throw new Error(
    "未取得有效的 OpenAI 融合圖片"
  );
}

if (
  !sourceImagesUnchanged(detail)
) {
  throw new Error(
    "融合期間來源角色圖片已改變"
  );
}

console.group(
  "[Mindspace Fusion V4] 真實圖片生成成功"
);

console.log(
  "OpenAI 圖片模型：",
  imageResult.model
);

console.log(
  "OpenAI Request ID：",
  imageResult.requestId
);

console.log(
  "圖片生成時間：",
  Math.round(
    performance.now() - imageStartedAt
  ) + "ms"
);

console.log(
  "融合角色名稱：",
  imageResult.fusion.name
);

console.log(
  "融合世代：",
  imageResult.generation
);

console.groupEnd();

setMessage(
  "✨ 新生命即將誕生！"
);

// 圖片解碼及透明背景驗證。
// 成功後才會移除原始角色。


// ==========================================
// V7｜AI 生成成功後的能量聚合動畫
// ==========================================


// 確認等待期間沒有離開世界

if (!isCurrentRequest(detail.id)) {

  return;

}

// 再次確認原始角色狀態

window.checkMindspaceFusionSources(detail);

// 建立真正由 OpenAI 生成的新角色

const newCharacter =
  await window.createMindspaceFusionCharacter(
    detail,
    imageResult
  );


// 成功結束融合動畫。
// 不再呼叫 cancelFusion 恢復原始角色。

fusion.completeFusion(detail.id);

setMessage(
  "✨ " +
  newCharacter.name +
  " 誕生了！"
);

fusion.lastGeneratedResult = {
  id: newCharacter.id,

  name: newCharacter.name,

  generation:
    newCharacter.fusionGeneration,

  provider:
    imageResult.provider,

  model:
    imageResult.model,

  requestId:
    imageResult.requestId,

  analysisResponseId:
    imageResult.analysisResponseId,

  image:
    newCharacter.originalPNG,

  abilities:
    newCharacter.abilities,

  movement:
    newCharacter.movement,

  parentIds:
    newCharacter.fusionParentIds
};

console.info(
  "[Mindspace Fusion V5] 完整融合成功",
  {
    id: newCharacter.id,

    name: newCharacter.name,

    generation:
      newCharacter.fusionGeneration,

    totalTimeMs:
      Math.round(
        performance.now() - startedAt
      )
  }
);

window.dispatchEvent(
  new CustomEvent(
    "mindspace:fusion-completed",
    {
      detail: {
        id: newCharacter.id,

        name: newCharacter.name,

        generation:
          newCharacter.fusionGeneration,

        parentIds:
          newCharacter.fusionParentIds
      }
    }
  )
);


    } catch (error) {
      if (
        isCurrentRequest(detail.id)
      ) {
        fusion.cancelFusion(
          "這次融合沒有成功，請再試一次！"
        );
      }

      console.error(
  "[Mindspace Fusion V5] 融合失敗",
  error
);

    } finally {
      if (
        activeRequest === detail.id
      ) {
        activeRequest = null;
      }
    }
  }

  window.addEventListener(
    "mindspace:fusion-requested",
    event => {
      analyzeFusion(event.detail);
    }
  );

  fusion.analysisV3 = true;
fusion.version = "5.1.0";

fusion.getLastGeneratedResult = function() {
  return fusion.lastGeneratedResult || null;
};

  fusion.getLastAnalysis = function() {
    return lastAnalysis;
  };

  fusion.isAnalyzing = function() {
    return Boolean(activeRequest);
  };

  console.info(
    "[Mindspace Fusion V3] 真實 AI 分析模組已載入"
  );
})();


/* ==========================================
   Mindspace Fusion Sound V1
   融合等待音效循環播放
========================================== */

(() => {
  "use strict";

  if (window.MindspaceFusionSound) return;

  const fusion = window.MindspaceFusion;

  if (!fusion) return;

  // 音效檔案路徑
const audio = new Audio(
  "./assets/animal/sounds/fusion-loop.mp3"
);

  // 循環播放
  audio.loop = true;

  // 預先載入
  audio.preload = "auto";

  // 音量 35%
  audio.volume = 0.35;

  let activeFusionId = null;
  let monitorTimer = null;

  // 停止音效
  function stopSound() {

    audio.pause();

    try {
      audio.currentTime = 0;
    } catch (error) {}

    activeFusionId = null;

    if (monitorTimer !== null) {
      clearInterval(monitorTimer);
      monitorTimer = null;
    }
  }

  // 開始播放音效
  function startSound(fusionId) {

    stopSound();

    activeFusionId = fusionId;

    audio.play().catch(error => {
      console.warn(
        "[Fusion Sound] 播放失敗",
        error
      );
    });

    // 確認融合是否仍在進行
    monitorTimer = setInterval(() => {

      const state =
        fusion.getFusionState?.();

      if (
        !fusion.isFusing?.() ||
        !state ||
        state.id !== activeFusionId
      ) {
        stopSound();
      }

    }, 100);

    console.info(
      "[Fusion Sound] 開始循環播放"
    );
  }

  // 角色碰撞時開始播放
  window.addEventListener(
    "mindspace:fusion-requested",
    event => {

      const state =
        fusion.getFusionState?.();

      if (
        !state ||
        state.id !== event.detail?.id
      ) {
        return;
      }

      startSound(state.id);

    }
  );

  // 融合成功時停止播放
  window.addEventListener(
    "mindspace:fusion-completed",
    stopSound
  );

  // 切換世界時停止播放
  window.addEventListener(
    "mindspace:mode-change",
    stopSound
  );

  // 離開網頁時停止播放
  window.addEventListener(
    "pagehide",
    stopSound
  );

  // 音效載入錯誤
  audio.addEventListener("error", () => {
    console.warn(
      "[Fusion Sound] 音效載入失敗",
      audio.src
    );
  });

  // 音效測試功能
  window.MindspaceFusionSound = {

    test() {
      stopSound();
      audio.play().catch(console.warn);
    },

    stop: stopSound,

    setVolume(value) {

      const volume = Number(value);

      if (Number.isFinite(volume)) {
        audio.volume = Math.max(
          0,
          Math.min(1, volume)
        );
      }
    }

  };

  console.info(
    "[Fusion Sound] 循環音效系統已載入"
  );

})();

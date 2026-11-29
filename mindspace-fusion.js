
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


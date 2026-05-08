const TARGET_W = 4576;
const TARGET_H = 1456;
const CAPTURE_TOTAL = 6;
const CAPTURE_PROXIMITY = 0.085;
const ROUND_DURATION = 15;
const FINISH_CENTER_X = 0.09;
const SUBJECT_MIN_SCORE = 58;

const colorPoses = [
  '/assets/彩色从左到右/cristiano_01_silhouette.png',
  '/assets/彩色从左到右/cristiano_02_shouting_stance.png',
  '/assets/彩色从左到右/cristiano_03_clapping_front.png',
  '/assets/彩色从左到右/cristiano_04_clapping_side_jump.png',
  '/assets/彩色从左到右/cristiano_05_arms_spread_mid.png',
  '/assets/彩色从左到右/cristiano_06_arms_spread_right.png',
];

const linePoses = [
  '/assets/黑白从左到右/white_outline_01_silhouette.png',
  '/assets/黑白从左到右/white_outline_02_shouting_stance.png',
  '/assets/黑白从左到右/white_outline_03_clapping_front.png',
  '/assets/黑白从左到右/white_outline_04_clapping_side_jump.png',
  '/assets/黑白从左到右/white_outline_05_arms_spread_mid.png',
  '/assets/黑白从左到右/white_outline_06_arms_spread_right.png',
];

const slotLayout = [
  { x: 6.8, h: 82, w: 12.8 },
  { x: 24.5, h: 62, w: 12.8 },
  { x: 42.2, h: 76, w: 10.8 },
  { x: 56.8, h: 82, w: 11.8 },
  { x: 75.5, h: 74, w: 17.6 },
  { x: 92.0, h: 72, w: 16.4 },
];

const videoElement = document.getElementById('input-video');
const liveCanvas = document.getElementById('live-canvas');
const liveCtx = liveCanvas.getContext('2d', { willReadFrequently: true });
const motionPanel = document.getElementById('motion-panel');
const guideLayer = document.getElementById('guide-layer');
const finishZone = document.getElementById('finish-zone');
const snapshotLayer = document.getElementById('snapshot-layer');
const startOverlay = document.getElementById('start-overlay');
const startButton = document.getElementById('start-button');
const sourceButtons = Array.from(document.querySelectorAll('.source-switch'));
const subjectDebugToggle = document.getElementById('subject-debug-toggle');
const subjectDebugPanel = document.getElementById('subject-debug-panel');
const finishColorFrame = document.getElementById('finish-color-frame');
const overlayDescription = document.getElementById('overlay-description');
const modelStatus = document.getElementById('model-status');
const timeStatus = document.getElementById('time-status');
const captureCount = document.getElementById('capture-count');
const ratingLabel = document.getElementById('rating-label');
const scoreValue = document.getElementById('score-value');
const radarElement = document.getElementById('radar-chart');
const videoFileInput = document.getElementById('video-file-input');

const captureOrder = [5, 4, 3, 2, 1, 0];
const poseImages = colorPoses.map((src) => makeImage(src));
const captured = Array(CAPTURE_TOTAL).fill(false);
const capturedPoseMetrics = Array(CAPTURE_TOTAL).fill(null);
const captureTimes = Array(CAPTURE_TOTAL).fill(0);
const DEMO_VIDEO_SRC = '/assets/测试片段A-1.mp4';
const HIKROBOT_BASE = '/hikrobot';
const HIKROBOT_FRAME_MS = 30;
let latestResults = null;
let lastCenterX = null;
let nextCaptureStep = 0;
let isRunning = false;
let isFinished = false;
let radarChart = null;
let currentSource = 'demo';
let sessionStartAt = 0;
let cameraFrameCanvas = null;
let cameraFrameCtx = null;
let lastHikrobotFrameAt = 0;
let finishTimerId = 0;
let subjectDebugEnabled = false;
let finishColorFrameUrl = '';
let selectedVideoFile = null;
let selectedVideoUrl = null;

function makeImage(src) {
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.src = src;
  return image;
}

function buildGuideLayer() {
  guideLayer.innerHTML = '';
  slotLayout.forEach((slot, index) => {
    const el = document.createElement('div');
    el.className = 'pose-slot';
    el.dataset.index = String(index);
    el.style.left = `${slot.x}%`;
    el.style.setProperty('--slot-height', `${slot.h}%`);
    el.style.setProperty('--slot-width', `${slot.w}%`);
    el.innerHTML = `
      <img class="cr7-color" src="${colorPoses[index]}" alt="" />
      <img class="cr7-line" src="${linePoses[index]}" alt="" />
      <span class="slot-marker"></span>
    `;
    guideLayer.appendChild(el);
  });
}

function initRadar() {
  radarChart = echarts.init(radarElement);
  radarChart.setOption({
    animationDuration: 900,
    radar: {
      radius: '62%',
      center: ['50%', '51%'],
      splitNumber: 5,
      indicator: [
        { name: '完成度', max: 100 },
        { name: '匹配度', max: 100 },
        { name: '流畅度', max: 100 },
        { name: '节奏感', max: 100 },
        { name: '活力感', max: 100 },
      ],
      axisName: {
        color: '#ffffff',
        fontSize: 18,
        fontWeight: 900,
      },
      splitArea: {
        areaStyle: {
          color: [
            'rgba(10,240,255,0.04)',
            'rgba(10,240,255,0.07)',
            'rgba(150,38,220,0.10)',
            'rgba(150,38,220,0.13)',
            'rgba(255,54,99,0.12)',
          ],
        },
      },
      axisLine: { lineStyle: { color: 'rgba(255,255,255,0.52)', type: 'dashed' } },
      splitLine: { lineStyle: { color: 'rgba(255,255,255,0.14)' } },
    },
    series: [{
      type: 'radar',
      symbolSize: 9,
      data: [{
        value: [0, 0, 0, 0, 0],
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 1, 1, [
            { offset: 0, color: 'rgba(240, 42, 160, 0.78)' },
            { offset: 0.55, color: 'rgba(0, 225, 255, 0.62)' },
            { offset: 1, color: 'rgba(65, 255, 188, 0.46)' },
          ]),
        },
        lineStyle: { color: 'rgba(255,255,255,0.78)', width: 2 },
        itemStyle: { color: '#ff3f78', borderColor: '#ffffff', borderWidth: 2 },
      }],
    }],
  });
}

const pose = new Pose({
  locateFile: (file) => `/node_modules/@mediapipe/pose/${file}`,
});

pose.setOptions({
  modelComplexity: 1,
  smoothLandmarks: true,
  enableSegmentation: true,
  smoothSegmentation: true,
  minDetectionConfidence: 0.45,
  minTrackingConfidence: 0.45,
});

pose.onResults((results) => {
  latestResults = results;

  if (!isRunning || isFinished || !results.poseLandmarks) return;

  const centerX = getBodyCenterX(results.poseLandmarks);
  const subject = evaluateSubject(results.poseLandmarks, centerX);
  updateSubjectDebug(subject);
  if (subject.score < SUBJECT_MIN_SCORE) {
    liveCtx.clearRect(0, 0, motionPanel.clientWidth, motionPanel.clientHeight);
    modelStatus.textContent = `等待交互主体 ${subject.score}/100`;
    lastCenterX = null;
    return;
  }

  drawLiveMatte(results);
  captureByCrossing(centerX, results);
  if (hasReachedFinish(centerX)) {
    finishInteraction('finish');
    return;
  }
  lastCenterX = centerX;
});

function resizeCanvas() {
  const rect = motionPanel.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  liveCanvas.width = Math.round(rect.width * dpr);
  liveCanvas.height = Math.round(rect.height * dpr);
  liveCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function drawLiveMatte(results) {
  const w = motionPanel.clientWidth;
  const h = motionPanel.clientHeight;
  liveCtx.clearRect(0, 0, w, h);
  if (!results.segmentationMask || !results.poseLandmarks) return;

  const cutout = buildPersonCutout(results.image, results.segmentationMask, results.poseLandmarks, {
    threshold: 108,
    alphaScale: 2.8,
    padX: 0.045,
    padY: 0.065,
    addBodyOutline: true,  // 启用身体部位轮廓
  });
  if (!cutout) return;

  const placement = getPanelPlacement(cutout.sourceBox, results.image);
  liveCtx.save();
  liveCtx.globalCompositeOperation = 'source-over';
  liveCtx.globalAlpha = 0.42;
  liveCtx.filter = 'blur(8px) saturate(1.6)';
  liveCtx.drawImage(cutout.canvas, placement.x, placement.y, placement.w, placement.h);
  liveCtx.filter = 'none';
  liveCtx.globalAlpha = 0.72;
  liveCtx.globalCompositeOperation = 'screen';
  const tinted = tintCutout(cutout.canvas);
  liveCtx.drawImage(tinted, placement.x, placement.y, placement.w, placement.h);
  liveCtx.restore();
}

function buildPersonCutout(sourceImage, maskImage, landmarks, options = {}) {
  const { width: srcW, height: srcH } = getImageSize(sourceImage);
  if (!srcW || !srcH || !maskImage || !landmarks) return null;
  const box = getLandmarkBox(
    landmarks,
    srcW,
    srcH,
    options.padX ?? 0.035,
    options.padY ?? 0.055
  );
  if (box.w < 8 || box.h < 8) return null;

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(16, Math.round(box.w));
  canvas.height = Math.max(16, Math.round(box.h));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(sourceImage, box.x, box.y, box.w, box.h, 0, 0, canvas.width, canvas.height);

  // 优化 mask 处理：使用更小的模糊半径，提升边缘清晰度
  const mask = document.createElement('canvas');
  mask.width = canvas.width;
  mask.height = canvas.height;
  const maskCtx = mask.getContext('2d', { willReadFrequently: true });
  maskCtx.filter = 'blur(0.8px)';  // 从 1.8px 降低到 0.8px，提升清晰度
  maskCtx.drawImage(maskImage, box.x, box.y, box.w, box.h, 0, 0, mask.width, mask.height);
  maskCtx.filter = 'none';

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const maskData = maskCtx.getImageData(0, 0, mask.width, mask.height).data;
  const threshold = options.threshold ?? 100;
  const alphaScale = options.alphaScale ?? 2.4;

  // 优化 alpha 处理：使用更精细的阈值和缩放
  for (let i = 0; i < imageData.data.length; i += 4) {
    const m = maskData[i];
    const alpha = clamp((m - threshold) * alphaScale, 0, 255);
    // 降低最小 alpha 阈值，保留更多边缘细节
    imageData.data[i + 3] = alpha < 15 ? 0 : alpha;
  }
  ctx.putImageData(imageData, 0, 0);

  // 添加身体部位边缘轮廓
  if (options.addBodyOutline) {
    addBodyPartOutlines(ctx, landmarks, box, canvas.width, canvas.height, srcW, srcH);
  }

  return { canvas, sourceBox: box };
}

// 添加身体部位轮廓（四肢和身体的深蓝色羽化边缘）
function addBodyPartOutlines(ctx, landmarks, box, canvasW, canvasH, srcW, srcH) {
  // 创建一个临时 canvas 用于绘制轮廓
  const outlineCanvas = document.createElement('canvas');
  outlineCanvas.width = canvasW;
  outlineCanvas.height = canvasH;
  const outlineCtx = outlineCanvas.getContext('2d');

  // 将关键点坐标转换为 canvas 坐标
  const toCanvasCoords = (landmark) => ({
    x: (landmark.x * srcW - box.x) / box.w * canvasW,
    y: (landmark.y * srcH - box.y) / box.h * canvasH,
    visibility: landmark.visibility
  });

  const points = landmarks.map(toCanvasCoords);

  // MediaPipe Pose 关键点索引
  // 0: nose, 11-12: shoulders, 13-14: elbows, 15-16: wrists
  // 23-24: hips, 25-26: knees, 27-28: ankles

  // 定义身体部位连接（用于绘制轮廓）
  const bodyParts = [
    // 躯干
    { points: [11, 12, 24, 23], color: 'rgba(0, 100, 200, 0.6)', width: 8 },
    // 左臂
    { points: [11, 13, 15], color: 'rgba(0, 120, 220, 0.7)', width: 6 },
    // 右臂
    { points: [12, 14, 16], color: 'rgba(0, 120, 220, 0.7)', width: 6 },
    // 左腿
    { points: [23, 25, 27], color: 'rgba(0, 110, 210, 0.7)', width: 6 },
    // 右腿
    { points: [24, 26, 28], color: 'rgba(0, 110, 210, 0.7)', width: 6 }
  ];

  // 绘制每个身体部位的轮廓
  bodyParts.forEach(part => {
    const validPoints = part.points
      .map(idx => points[idx])
      .filter(p => p && p.visibility > 0.5);

    if (validPoints.length < 2) return;

    // 绘制羽化的轮廓线
    outlineCtx.strokeStyle = part.color;
    outlineCtx.lineWidth = part.width;
    outlineCtx.lineCap = 'round';
    outlineCtx.lineJoin = 'round';

    // 应用高斯模糊实现羽化效果
    outlineCtx.filter = 'blur(3px)';

    outlineCtx.beginPath();
    outlineCtx.moveTo(validPoints[0].x, validPoints[0].y);
    for (let i = 1; i < validPoints.length; i++) {
      outlineCtx.lineTo(validPoints[i].x, validPoints[i].y);
    }
    outlineCtx.stroke();

    // 再绘制一层更细的内层轮廓，增强效果
    outlineCtx.filter = 'blur(1px)';
    outlineCtx.lineWidth = part.width * 0.5;
    outlineCtx.strokeStyle = part.color.replace(/0\.\d+\)/, '0.8)');
    outlineCtx.beginPath();
    outlineCtx.moveTo(validPoints[0].x, validPoints[0].y);
    for (let i = 1; i < validPoints.length; i++) {
      outlineCtx.lineTo(validPoints[i].x, validPoints[i].y);
    }
    outlineCtx.stroke();

    outlineCtx.filter = 'none';
  });

  // 将轮廓叠加到原始 canvas 上
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 0.85;
  ctx.drawImage(outlineCanvas, 0, 0);
  ctx.globalAlpha = 1.0;
  ctx.globalCompositeOperation = 'source-over';
}

function tintCutout(cutout) {
  const canvas = document.createElement('canvas');
  canvas.width = cutout.width;
  canvas.height = cutout.height;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  gradient.addColorStop(0, 'rgba(0, 235, 255, 0.78)');
  gradient.addColorStop(0.55, 'rgba(25, 112, 255, 0.58)');
  gradient.addColorStop(1, 'rgba(132, 232, 255, 0.42)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(cutout, 0, 0);
  return canvas;
}

function getPanelPlacement(sourceBox, image) {
  const { width: srcW, height: srcH } = getImageSize(image);
  const panelW = motionPanel.clientWidth;
  const panelH = motionPanel.clientHeight;
  const scale = Math.max(panelW / srcW, panelH / srcH);
  const offsetX = (panelW - srcW * scale) / 2;
  const offsetY = (panelH - srcH * scale) / 2;
  return {
    x: offsetX + sourceBox.x * scale,
    y: offsetY + sourceBox.y * scale,
    w: sourceBox.w * scale,
    h: sourceBox.h * scale,
  };
}

function drawImageCover(ctx, img, x, y, w, h) {
  const iw = img.videoWidth || img.naturalWidth || img.width;
  const ih = img.videoHeight || img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const scale = Math.max(w / iw, h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

function getBodyCenterX(landmarks) {
  const shoulders = [landmarks[11], landmarks[12]].filter(Boolean);
  const hips = [landmarks[23], landmarks[24]].filter(Boolean);
  const points = hips.length ? hips : shoulders;
  return points.reduce((sum, point) => sum + point.x, 0) / Math.max(points.length, 1);
}

function evaluateSubject(landmarks, centerX) {
  const important = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
  const visibleImportant = important.filter((index) => (landmarks[index]?.visibility ?? 0) > 0.45).length;
  const completeness = visibleImportant / important.length;
  const visibility = average(important.map((index) => landmarks[index]?.visibility ?? 0));
  const box = getNormalizedLandmarkBox(landmarks);
  const area = box.w * box.h;
  const areaScore = clamp((area - 0.035) / 0.18, 0, 1);
  const laneScore = centerX > 0.03 && centerX < 0.98 ? 1 : 0.35;
  const movingLeft = lastCenterX === null ? 0.7 : clamp((lastCenterX - centerX + 0.01) / 0.04, 0, 1);
  const score = Math.round(
    visibility * 34 +
    completeness * 28 +
    areaScore * 20 +
    laneScore * 8 +
    movingLeft * 10
  );
  const reasons = [];
  if (visibility < 0.5) reasons.push('骨骼可见度低');
  if (completeness < 0.58) reasons.push('关键点不完整');
  if (areaScore < 0.35) reasons.push('主体面积偏小');
  if (movingLeft < 0.3) reasons.push('未明显向左移动');
  if (!reasons.length) reasons.push('主体可信');
  return {
    score,
    visibility: Math.round(visibility * 100),
    completeness: Math.round(completeness * 100),
    area: Math.round(area * 1000) / 10,
    movingLeft: Math.round(movingLeft * 100),
    centerX: Math.round(centerX * 100),
    reasons,
  };
}

function getNormalizedLandmarkBox(landmarks) {
  const visible = landmarks.filter((point) => point && (point.visibility ?? 1) > 0.2);
  if (!visible.length) return { x: 0, y: 0, w: 0, h: 0 };
  let minX = 1;
  let minY = 1;
  let maxX = 0;
  let maxY = 0;
  visible.forEach((point) => {
    minX = Math.min(minX, point.x);
    minY = Math.min(minY, point.y);
    maxX = Math.max(maxX, point.x);
    maxY = Math.max(maxY, point.y);
  });
  return { x: minX, y: minY, w: Math.max(0, maxX - minX), h: Math.max(0, maxY - minY) };
}

function updateSubjectDebug(subject) {
  if (!subjectDebugEnabled || !subjectDebugPanel) return;
  subjectDebugPanel.innerHTML = `
    <strong>主体评分 ${subject.score}/100</strong>
    <span>可见度 ${subject.visibility}%</span>
    <span>完整度 ${subject.completeness}%</span>
    <span>面积 ${subject.area}%</span>
    <span>向左 ${subject.movingLeft}% / X ${subject.centerX}%</span>
    <em>${subject.reasons.join('、')}</em>
  `;
}

function captureByCrossing(centerX, results) {
  if (lastCenterX === null) return;
  const targetIndex = captureOrder[nextCaptureStep];
  if (targetIndex === undefined || captured[targetIndex]) return;

  const target = slotLayout[targetIndex].x / 100;
  const crossed = (lastCenterX >= target && centerX <= target) || (lastCenterX <= target && centerX >= target);
  const close = Math.abs(centerX - target) < CAPTURE_PROXIMITY;
  if (crossed || close) capturePose(targetIndex, results);
}

function hasReachedFinish(centerX) {
  return centerX <= FINISH_CENTER_X;
}

function capturePose(index, results) {
  if (captured[index] || !results.poseLandmarks || !results.segmentationMask) return;
  captured[index] = true;
  nextCaptureStep += 1;
  captureTimes[index] = getSessionTime();
  capturedPoseMetrics[index] = readPoseMetrics(results.poseLandmarks);

  const guide = guideLayer.querySelector(`[data-index="${index}"]`);
  guide?.classList.add('passed');

  const snapshot = document.createElement('img');
  snapshot.className = 'snapshot double-exposure';
  snapshot.src = makeDoubleExposure(index, results);
  snapshot.style.left = `${slotLayout[index].x}%`;
  snapshot.style.bottom = '2.8%';
  snapshot.style.setProperty('--slot-height', `${slotLayout[index].h}%`);
  snapshot.style.setProperty('--slot-width', `${slotLayout[index].w}%`);
  snapshotLayer.appendChild(snapshot);

  const capturedCount = captured.filter(Boolean).length;
  captureCount.textContent = `${capturedCount}/6`;
  modelStatus.textContent = `已留下影子 ${capturedCount}/6`;

  if (captured.every(Boolean)) {
    setTimeout(finishInteraction, 650);
  }
}

function makeDoubleExposure(index, results) {
  const slot = slotLayout[index];
  const panelW = motionPanel.clientWidth;
  const panelH = motionPanel.clientHeight;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(180, Math.round(panelW * slot.w / 100 * 2));
  canvas.height = Math.max(300, Math.round(panelH * slot.h / 100 * 2));
  const ctx = canvas.getContext('2d');
  const cr7 = poseImages[index];

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const userCrop = buildUserCrop(results);
  const cyanUser = makeEnergySilhouette(userCrop);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.34;
  ctx.filter = 'blur(18px) saturate(2.1)';
  drawAlphaContainBottom(ctx, cyanUser, canvas.width * 0.07, 0, canvas.width * 1.04, canvas.height);
  ctx.restore();

  if (cr7.complete) {
    ctx.save();
    ctx.globalAlpha = 0.92;
    ctx.filter = 'saturate(1.2) contrast(1.12) brightness(1.03)';
    drawAlphaContainBottom(ctx, cr7, 0, 0, canvas.width, canvas.height);
    ctx.restore();
  }

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = 0.34;
  ctx.filter = 'contrast(1.16) brightness(1.04) saturate(1.28)';
  drawAlphaContainBottom(ctx, cyanUser, canvas.width * 0.04, 0, canvas.width * 0.94, canvas.height);
  ctx.restore();

  if (cr7.complete) {
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 0.48;
    ctx.filter = 'saturate(1.18) contrast(1.18)';
    drawAlphaContainBottom(ctx, cr7, 0, 0, canvas.width, canvas.height);
    ctx.restore();
  }

  addCinematicRim(ctx, canvas.width, canvas.height);

  return canvas.toDataURL('image/png');
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function makeEnergySilhouette(userCrop) {
  const tinted = document.createElement('canvas');
  tinted.width = userCrop.width;
  tinted.height = userCrop.height;
  const ctx = tinted.getContext('2d');

  const alpha = document.createElement('canvas');
  alpha.width = userCrop.width;
  alpha.height = userCrop.height;
  const alphaCtx = alpha.getContext('2d', { willReadFrequently: true });
  alphaCtx.filter = 'blur(2.2px)';
  alphaCtx.drawImage(userCrop, 0, 0);
  ctx.filter = 'none';

  const alphaImage = alphaCtx.getImageData(0, 0, alpha.width, alpha.height);
  for (let i = 0; i < alphaImage.data.length; i += 4) {
    const a = alphaImage.data[i + 3];
    const lifted = a < 16 ? 0 : Math.min(210, Math.pow(a / 255, 0.72) * 185);
    alphaImage.data[i] = 255;
    alphaImage.data[i + 1] = 255;
    alphaImage.data[i + 2] = 255;
    alphaImage.data[i + 3] = lifted;
  }
  alphaCtx.putImageData(alphaImage, 0, 0);

  const blue = ctx.createLinearGradient(0, 0, tinted.width, tinted.height);
  blue.addColorStop(0, 'rgba(0, 242, 255, 0.76)');
  blue.addColorStop(0.48, 'rgba(18, 116, 255, 0.68)');
  blue.addColorStop(1, 'rgba(154, 244, 255, 0.5)');
  ctx.fillStyle = blue;
  ctx.fillRect(0, 0, tinted.width, tinted.height);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(alpha, 0, 0);

  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = 0.16;
  ctx.filter = 'grayscale(1) contrast(1.8) brightness(1.2)';
  ctx.drawImage(userCrop, 0, 0);
  ctx.filter = 'none';

  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.42;
  ctx.filter = 'blur(5px)';
  ctx.drawImage(tinted, 0, 0);
  ctx.filter = 'none';

  return tinted;
}

function buildUserCrop(results) {
  const { width: srcW, height: srcH } = getImageSize(results.image);
  if (!srcW || !srcH) {
    const empty = document.createElement('canvas');
    empty.width = 80;
    empty.height = 160;
    return empty;
  }
  const matte = document.createElement('canvas');
  matte.width = srcW;
  matte.height = srcH;
  const ctx = matte.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(results.image, 0, 0, srcW, srcH);

  const mask = document.createElement('canvas');
  mask.width = srcW;
  mask.height = srcH;
  const maskCtx = mask.getContext('2d', { willReadFrequently: true });
  maskCtx.drawImage(results.segmentationMask, 0, 0, srcW, srcH);

  const frameData = ctx.getImageData(0, 0, srcW, srcH);
  const maskData = maskCtx.getImageData(0, 0, srcW, srcH).data;
  for (let i = 0; i < frameData.data.length; i += 4) {
    const m = maskData[i];
    const alpha = clamp((m - 82) * 2.15, 0, 255);
    frameData.data[i + 3] = alpha < 24 ? 0 : alpha;
  }
  ctx.putImageData(frameData, 0, 0);

  const box = getLandmarkBox(results.poseLandmarks, srcW, srcH);
  const crop = document.createElement('canvas');
  crop.width = Math.max(80, Math.round(box.w));
  crop.height = Math.max(160, Math.round(box.h));
  const cropCtx = crop.getContext('2d');
  cropCtx.drawImage(matte, box.x, box.y, box.w, box.h, 0, 0, crop.width, crop.height);
  return crop;
}

function getImageSize(image) {
  return {
    width: image?.videoWidth || image?.naturalWidth || image?.width || 0,
    height: image?.videoHeight || image?.naturalHeight || image?.height || 0,
  };
}

function getLandmarkBox(landmarks, srcW, srcH, padX = 0.025, padY = 0.04) {
  const visible = landmarks.filter((point) => point && (point.visibility ?? 1) > 0.2);
  let minX = 1;
  let minY = 1;
  let maxX = 0;
  let maxY = 0;
  visible.forEach((point) => {
    minX = Math.min(minX, point.x);
    minY = Math.min(minY, point.y);
    maxX = Math.max(maxX, point.x);
    maxY = Math.max(maxY, point.y);
  });
  const x = Math.max(0, (minX - padX) * srcW);
  const y = Math.max(0, (minY - padY) * srcH);
  const w = Math.min(srcW - x, (maxX - minX + padX * 2) * srcW);
  const h = Math.min(srcH - y, (maxY - minY + padY * 2) * srcH);
  return { x, y, w, h };
}

function drawContainBottom(ctx, img, x, y, w, h) {
  const iw = img.videoWidth || img.naturalWidth || img.width;
  const ih = img.videoHeight || img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const scale = Math.min(w / iw, h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  ctx.drawImage(img, x + (w - dw) / 2, y + h - dh, dw, dh);
}

function drawAlphaContainBottom(ctx, img, x, y, w, h) {
  const box = getAlphaBox(img);
  if (!box) return drawContainBottom(ctx, img, x, y, w, h);
  const scale = Math.min(w / box.w, h / box.h);
  const dw = box.w * scale;
  const dh = box.h * scale;
  ctx.drawImage(img, box.x, box.y, box.w, box.h, x + (w - dw) / 2, y + h - dh, dw, dh);
}

function getAlphaBox(img) {
  const w = img.videoWidth || img.naturalWidth || img.width;
  const h = img.videoHeight || img.naturalHeight || img.height;
  if (!w || !h) return null;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (data[(y * w + x) * 4 + 3] > 18) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
  }
  if (maxX < minX || maxY < minY) return null;
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

function addCinematicRim(ctx, w, h) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.18;
  const gradient = ctx.createRadialGradient(w * 0.55, h * 0.48, 0, w * 0.55, h * 0.5, Math.max(w, h) * 0.55);
  gradient.addColorStop(0, 'rgba(255,255,255,0.06)');
  gradient.addColorStop(0.58, 'rgba(0,220,255,0.1)');
  gradient.addColorStop(1, 'rgba(232,62,53,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function readPoseMetrics(landmarks) {
  const lShoulder = landmarks[11];
  const rShoulder = landmarks[12];
  const lWrist = landmarks[15];
  const rWrist = landmarks[16];
  const lHip = landmarks[23];
  const rHip = landmarks[24];
  const lKnee = landmarks[25];
  const rKnee = landmarks[26];
  const lAnkle = landmarks[27];
  const rAnkle = landmarks[28];
  const shoulderWidth = distance(lShoulder, rShoulder);
  const hipWidth = distance(lHip, rHip);
  const armSpan = distance(lWrist, rWrist) / Math.max(shoulderWidth, 0.01);
  const legSpread = distance(lAnkle, rAnkle) / Math.max(hipWidth, 0.01);
  const hipY = average([lHip?.y, rHip?.y]);
  const ankleY = average([lAnkle?.y, rAnkle?.y]);
  const kneeY = average([lKnee?.y, rKnee?.y]);
  const jump = Math.max(0, ankleY - hipY);
  const kneeLift = Math.max(0, kneeY - hipY);
  const coreTilt = Math.abs(((lShoulder?.y ?? 0) - (rShoulder?.y ?? 0)) - ((lHip?.y ?? 0) - (rHip?.y ?? 0)));
  const visibility = landmarks.reduce((sum, point) => sum + (point.visibility ?? 1), 0) / landmarks.length;
  return { armSpan, legSpread, jump, kneeLift, coreTilt, visibility };
}

function distance(a, b) {
  if (!a || !b) return 0;
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function average(values) {
  const good = values.filter((value) => Number.isFinite(value));
  return good.reduce((sum, value) => sum + value, 0) / Math.max(good.length, 1);
}

function finishInteraction(reason = 'complete') {
  if (isFinished) return;
  isRunning = false;
  isFinished = true;
  clearTimeout(finishTimerId);
  videoElement.pause();
  liveCtx.clearRect(0, 0, motionPanel.clientWidth, motionPanel.clientHeight);
  motionPanel.classList.add('finished');
  finishZone?.classList.remove('active');
  const statusText = {
    timeout: '15秒倒计时结束',
    finish: '到达终点，评估完成',
    complete: '动作评估完成',
  }[reason] || '动作评估完成';
  modelStatus.textContent = statusText;
  startOverlay.classList.remove('hidden');
  startOverlay.classList.add('result-overlay');
  captureFinishColorFrame();
  updateScore();
}

async function captureFinishColorFrame() {
  if (!finishColorFrame || !latestResults?.poseLandmarks || !latestResults?.segmentationMask) return;
  try {
    const colorSource = await getFinishColorSource();
    const cutout = buildPersonCutout(colorSource, latestResults.segmentationMask, latestResults.poseLandmarks, {
      threshold: 112,
      alphaScale: 3.05,
      padX: 0.045,
      padY: 0.065,
    });
    if (!cutout) throw new Error('No finish subject cutout');
    const placement = getPanelPlacement(cutout.sourceBox, latestResults.image);
    if (finishColorFrameUrl) URL.revokeObjectURL(finishColorFrameUrl);
    finishColorFrameUrl = cutout.canvas.toDataURL('image/png');
    finishColorFrame.src = finishColorFrameUrl;
    finishColorFrame.style.left = `${placement.x}px`;
    finishColorFrame.style.top = `${placement.y}px`;
    finishColorFrame.style.width = `${placement.w}px`;
    finishColorFrame.style.height = `${placement.h}px`;
    finishColorFrame.classList.add('visible');
    modelStatus.textContent = `${modelStatus.textContent}，已输出彩色人物`;
  } catch (error) {
    console.warn(error);
    modelStatus.textContent = `${modelStatus.textContent}，彩色人物输出失败`;
  }
}

async function getFinishColorSource() {
  if (currentSource !== 'hikrobot') return latestResults.image;
  const response = await fetch(`${HIKROBOT_BASE}/frame-color.bmp?t=${Date.now()}`, {
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(`Color frame unavailable: ${response.status}`);
  const blob = await response.blob();
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext('2d').drawImage(bitmap, 0, 0);
  bitmap.close?.();
  return canvas;
}

function updateScore() {
  const metrics = capturedPoseMetrics.filter(Boolean);
  const count = metrics.length;
  const avgArm = average(metrics.map((item) => item.armSpan));
  const avgLeg = average(metrics.map((item) => item.legSpread));
  const maxJump = Math.max(...metrics.map((item) => item.jump), 0);
  const avgKnee = average(metrics.map((item) => item.kneeLift));
  const core = average(metrics.map((item) => item.coreTilt));
  const visibility = average(metrics.map((item) => item.visibility));
  const timingVariance = getTimingVariance(captureTimes.filter(Boolean));

  const scores = [
    clampScore(40 + count * 9 + visibility * 18),
    clampScore(48 + avgLeg * 15 + avgArm * 5),
    clampScore(94 - timingVariance * 38),
    clampScore(42 + avgArm * 22),
    clampScore(46 + maxJump * 130 + avgKnee * 60),
  ];
  const total = Math.round(average(scores));
  const label = total >= 88 ? '优秀' : total >= 76 ? '良好' : total >= 62 ? '接近' : '再挑战';

  radarChart.setOption({
    series: [{ data: [{ value: scores }] }],
  });
  scoreValue.textContent = String(total);
  ratingLabel.textContent = label;
}

function clampScore(value) {
  return Math.round(Math.max(35, Math.min(99, value)));
}

function getTimingVariance(times) {
  if (times.length < 2) return 1;
  const intervals = times.slice(1).map((time, index) => time - times[index]);
  const mean = average(intervals);
  return average(intervals.map((value) => Math.abs(value - mean)));
}

async function processLoop() {
  if (!isRunning) return;

  if (currentSource === 'demo' && (videoElement.paused || videoElement.ended)) {
    if (videoElement.ended && !isFinished) finishInteraction();
    return;
  }

  const frame = await getCurrentFrame();
  if (!frame) {
    requestAnimationFrame(processLoop);
    return;
  }

  const remaining = getRemainingTime();
  timeStatus.textContent = formatTime(remaining);
  if (remaining <= 0) {
    finishInteraction('timeout');
    return;
  }
  await pose.send({ image: frame });
  requestAnimationFrame(processLoop);
}

async function getCurrentFrame() {
  if (currentSource === 'hikrobot') {
    try {
      await updateHikrobotFrame();
      return cameraFrameCanvas;
    } catch (error) {
      modelStatus.textContent = '海康预览断开，等待帧服务';
      console.warn(error);
      return null;
    }
  }
  return videoElement;
}

function getSessionTime() {
  if (currentSource === 'hikrobot') {
    return Math.max(0, (performance.now() - sessionStartAt) / 1000);
  }
  return videoElement.currentTime || 0;
}

function getRemainingTime() {
  return Math.max(0, ROUND_DURATION - getSessionTime());
}

function formatTime(time) {
  const minutes = Math.floor(time / 60).toString().padStart(2, '0');
  const seconds = Math.floor(time % 60).toString().padStart(2, '0');
  return `${minutes}:${seconds}`;
}

async function start() {
  if (isRunning) return;
  if (isFinished) reset();
  try {
    await prepareSource(currentSource);
  } catch (error) {
    console.error(error);
    if (currentSource === 'hikrobot') {
      startOverlay.classList.remove('hidden');
      updateSourceUI();
      modelStatus.textContent = '海康预览未连接，请先启动 127.0.0.1:8765';
      return;
    } else {
      modelStatus.textContent = '测试视频加载失败';
      return;
    }
  }
  startOverlay.classList.add('hidden');
  startOverlay.classList.remove('result-overlay');
  modelStatus.textContent = currentSource === 'hikrobot' ? '海康实时识别中' : '测试视频识别中';
  timeStatus.textContent = formatTime(ROUND_DURATION);
  sessionStartAt = performance.now();
  if (currentSource === 'demo') {
    await videoElement.play();
  }
  isRunning = true;
  finishZone?.classList.toggle('active', currentSource === 'hikrobot');
  clearTimeout(finishTimerId);
  finishTimerId = window.setTimeout(() => finishInteraction('timeout'), ROUND_DURATION * 1000);
  requestAnimationFrame(processLoop);
}

function reset() {
  stopSessionPlayback();
  clearTimeout(finishTimerId);
  captured.fill(false);
  capturedPoseMetrics.fill(null);
  captureTimes.fill(0);
  lastCenterX = null;
  nextCaptureStep = 0;
  isFinished = false;
  motionPanel.classList.remove('finished');
  finishZone?.classList.remove('active');
  startOverlay.classList.remove('result-overlay');
  finishColorFrame?.classList.remove('visible');
  if (finishColorFrameUrl) {
    URL.revokeObjectURL(finishColorFrameUrl);
    finishColorFrameUrl = '';
  }
  snapshotLayer.innerHTML = '';
  captureCount.textContent = '0/6';
  scoreValue.textContent = '--';
  ratingLabel.textContent = '进行中';
  timeStatus.textContent = '00:00';
  guideLayer.querySelectorAll('.pose-slot').forEach((slot) => slot.classList.remove('passed'));
  radarChart.setOption({ series: [{ data: [{ value: [0, 0, 0, 0, 0] }] }] });
}

function stopSessionPlayback() {
  isRunning = false;
  videoElement.pause();
  if (currentSource === 'demo') {
    videoElement.currentTime = 0;
  }
  liveCtx.clearRect(0, 0, motionPanel.clientWidth, motionPanel.clientHeight);
}

async function prepareSource(source) {
  if (source === 'hikrobot') {
    await attachHikrobotPreview();
    return;
  }
  releaseHikrobotPreview();

  // 如果用户选择了视频文件，使用用户选择的文件
  if (selectedVideoUrl) {
    if (videoElement.src !== selectedVideoUrl) {
      videoElement.srcObject = null;
      videoElement.src = selectedVideoUrl;
    }
  } else {
    // 否则使用默认视频
    if (videoElement.src !== new URL(DEMO_VIDEO_SRC, window.location.href).href) {
      videoElement.srcObject = null;
      videoElement.src = DEMO_VIDEO_SRC;
    }
  }

  videoElement.currentTime = 0;
  await waitForVideoReady();
}

async function attachHikrobotPreview() {
  videoElement.pause();
  videoElement.removeAttribute('src');
  videoElement.srcObject = null;
  await hikrobotControl('start');
  await updateHikrobotFrame(true);
}

function releaseHikrobotPreview() {
  lastHikrobotFrameAt = 0;
}

async function updateHikrobotFrame(force = false) {
  const now = performance.now();
  if (!force && cameraFrameCanvas && now - lastHikrobotFrameAt < HIKROBOT_FRAME_MS) return;

  const response = await fetch(`${HIKROBOT_BASE}/frame.bmp?t=${Date.now()}`, {
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error(`Hikrobot frame unavailable: ${response.status}`);
  }

  const blob = await response.blob();
  const bitmap = await createImageBitmap(blob);
  if (!cameraFrameCanvas) {
    cameraFrameCanvas = document.createElement('canvas');
    cameraFrameCtx = cameraFrameCanvas.getContext('2d', { willReadFrequently: true });
  }
  if (cameraFrameCanvas.width !== bitmap.width || cameraFrameCanvas.height !== bitmap.height) {
    cameraFrameCanvas.width = bitmap.width;
    cameraFrameCanvas.height = bitmap.height;
  }
  cameraFrameCtx.drawImage(bitmap, 0, 0);
  bitmap.close?.();
  lastHikrobotFrameAt = performance.now();
}

async function hikrobotControl(action) {
  const response = await fetch(`${HIKROBOT_BASE}/control?action=${encodeURIComponent(action)}`, {
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error(`Hikrobot control failed: ${response.status}`);
  }
  return response.json();
}

function waitForVideoReady() {
  if (videoElement.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const onLoaded = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error('Video source failed to load'));
    };
    const cleanup = () => {
      videoElement.removeEventListener('loadeddata', onLoaded);
      videoElement.removeEventListener('error', onError);
    };
    videoElement.addEventListener('loadeddata', onLoaded, { once: true });
    videoElement.addEventListener('error', onError, { once: true });
    videoElement.load?.();
  });
}

function updateSourceUI() {
  const isHikrobot = currentSource === 'hikrobot';
  sourceButtons.forEach((button) => {
    const active = button.dataset.source === currentSource;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  startButton.textContent = isHikrobot ? '启动海康预览' : '开始体验';
  overlayDescription.textContent = isHikrobot
    ? '系统会接入海康本地预览服务，在 6 个 C 罗定格位置抓取你的姿态并生成双重曝光画面。'
    : '系统会播放测试片段，在 6 个 C 罗定格位置捕捉姿态并生成双重曝光对比画面。';

  // 如果是测试视频模式且用户选择了文件，显示文件名
  if (!isHikrobot && selectedVideoFile) {
    const fileName = selectedVideoFile.name.length > 30
      ? selectedVideoFile.name.substring(0, 27) + '...'
      : selectedVideoFile.name;
    modelStatus.textContent = `当前输入：${fileName}`;
  } else {
    modelStatus.textContent = isHikrobot ? '当前输入：海康实时预览' : `当前输入：测试视频 ${TARGET_W}x${TARGET_H}`;
  }
}

function switchSource(nextSource) {
  if (!nextSource) return;

  // 如果点击的是测试视频按钮
  if (nextSource === 'demo') {
    // 如果当前已经是 demo 模式，弹出文件选择对话框让用户选择新视频
    if (currentSource === 'demo') {
      videoFileInput.click();
      return;
    }
    // 如果当前不是 demo 模式，切换到 demo 模式并弹出文件选择对话框
    videoFileInput.click();
    return;
  }

  if (nextSource === currentSource) return;
  reset();
  releaseHikrobotPreview();
  currentSource = nextSource;
  updateSourceUI();
  startOverlay.classList.remove('hidden');
}

async function preload() {
  resizeCanvas();
  buildGuideLayer();
  initRadar();
  window.addEventListener('resize', () => {
    resizeCanvas();
    radarChart.resize();
  });

  startButton.addEventListener('click', (event) => {
    event.stopPropagation();
    start();
  });
  sourceButtons.forEach((button) => {
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      switchSource(button.dataset.source);
    });
  });
  videoFileInput?.addEventListener('change', (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // 释放之前的 URL
    if (selectedVideoUrl) {
      URL.revokeObjectURL(selectedVideoUrl);
    }

    // 创建新的 URL
    selectedVideoFile = file;
    selectedVideoUrl = URL.createObjectURL(file);

    // 切换到 demo 模式
    if (currentSource !== 'demo') {
      reset();
      releaseHikrobotPreview();
      currentSource = 'demo';
    }

    // 更新 UI
    updateSourceUI();
    startOverlay.classList.remove('hidden');

    // 更新状态显示，显示选择的文件名
    const fileName = file.name.length > 30 ? file.name.substring(0, 27) + '...' : file.name;
    modelStatus.textContent = `当前输入：${fileName}`;
  });
  subjectDebugToggle?.addEventListener('click', (event) => {
    event.stopPropagation();
    subjectDebugEnabled = !subjectDebugEnabled;
    subjectDebugToggle.classList.toggle('active', subjectDebugEnabled);
    subjectDebugToggle.setAttribute('aria-pressed', String(subjectDebugEnabled));
    subjectDebugPanel?.classList.toggle('visible', subjectDebugEnabled);
    if (!subjectDebugEnabled && subjectDebugPanel) subjectDebugPanel.innerHTML = '';
  });
  motionPanel.addEventListener('click', (event) => {
    if (!isRunning && !isFinished) {
      start();
      return;
    }
    if (isFinished) {
      reset();
      startOverlay.classList.remove('hidden');
      updateSourceUI();
    }
  });

  try {
    const warmup = document.createElement('canvas');
    warmup.width = 640;
    warmup.height = 360;
    await pose.send({ image: warmup });
    ratingLabel.textContent = '待开始';
    updateSourceUI();
  } catch (error) {
    modelStatus.textContent = '模型加载失败，请检查网络';
    console.error(error);
  }
}

preload();

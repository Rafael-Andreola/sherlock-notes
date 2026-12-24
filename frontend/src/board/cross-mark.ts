import Konva from "konva";

const COLOR = "#e0100c";
/** The mark is drawn in a square of this size and scaled to the photo. */
const SIZE = 100;
const CENTER = SIZE / 2;

/** Fixed seed: every mark has the same brush strokes, also after a redraw. */
function createRandom(seed: number): (min: number, max: number) => number {
  let state = seed;
  return (min, max) => {
    state = (state * 16807) % 2147483647;
    return min + (state / 2147483647) * (max - min);
  };
}

/** A straight brush stroke through the center, with ragged ends. */
function addStroke(path: Path2D, angle: number, random: (min: number, max: number) => number): void {
  const bristles = 11;
  const halfWidth = 7.5;
  const halfLength = 50;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const points: [number, number][] = [];

  [1, -1].forEach((end) => {
    for (let index = 0; index <= bristles; index += 1) {
      const across = end * (-halfWidth + (2 * halfWidth * index) / bristles);
      const tip = halfLength + random(-3, 4);
      points.push([end * (tip - random(6, 13)), across - end * 0.4]);
      points.push([end * tip, across]);
    }
  });

  points.forEach(([along, across], index) => {
    const x = CENTER + along * cos - across * sin;
    const y = CENTER + along * sin + across * cos;
    if (index === 0) path.moveTo(x, y);
    else path.lineTo(x, y);
  });
  path.closePath();
}

/** One bristle of the ring: a thin crescent that tapers at both ends. */
function addArc(path: Path2D, radius: number, start: number, length: number, thickness: number): void {
  const steps = 48;
  const edge = (step: number, side: number): [number, number] => {
    const progress = step / steps;
    const angle = start + length * progress;
    const distance = radius + side * (thickness / 2) * Math.sqrt(Math.sin(Math.PI * progress));
    return [CENTER + distance * Math.cos(angle), CENTER + distance * Math.sin(angle)];
  };
  path.moveTo(...edge(0, 1));
  for (let step = 1; step <= steps; step += 1) path.lineTo(...edge(step, 1));
  for (let step = steps; step >= 0; step -= 1) path.lineTo(...edge(step, -1));
  path.closePath();
}

function createMarkPath(): Path2D {
  const random = createRandom(1887);
  const path = new Path2D();

  addStroke(path, Math.PI / 4, random);
  addStroke(path, -Math.PI / 4, random);

  // The ring is heavier on the left, where the brush starts.
  for (let bristle = 0; bristle < 7; bristle += 1) {
    addArc(path, 34 + bristle * 1.1, Math.PI * random(0.55, 0.75), Math.PI * random(0.6, 0.95), random(1.2, 2.4));
  }
  for (let bristle = 0; bristle < 4; bristle += 1) {
    addArc(path, 37.5 + bristle * 1.1, Math.PI * random(1.2, 1.4), Math.PI * random(1.2, 1.5), random(0.8, 1.7));
  }

  for (let drop = 0; drop < 16; drop += 1) {
    const angle = random(-0.5, 2.2);
    const distance = random(43, 48);
    const radius = random(0.25, 1);
    const x = CENTER + distance * Math.cos(angle);
    const y = CENTER + distance * Math.sin(angle);
    path.moveTo(x + radius, y);
    path.arc(x, y, radius, 0, Math.PI * 2);
  }
  return path;
}

let markPath: Path2D | null = null;

/** Red brushed X inside a ring, centered on a photo of the given size. */
export function createCrossMark(width: number, height: number): Konva.Shape {
  const scale = (Math.min(width, height) * 0.92) / SIZE;
  return new Konva.Shape({
    name: "cross-mark",
    x: (width - SIZE * scale) / 2,
    y: (height - SIZE * scale) / 2,
    width: SIZE,
    height: SIZE,
    scaleX: scale,
    scaleY: scale,
    listening: false,
    sceneFunc: (context) => {
      markPath ??= createMarkPath();
      // Konva's context wrapper does not accept a Path2D.
      const canvas = context._context;
      canvas.fillStyle = COLOR;
      canvas.fill(markPath);
    },
  });
}

import { describe, expect, test } from "vitest";
import {
  ROPE_GRAVITY,
  ROPE_MAX_ACCELERATION,
  createRope,
  ropeAcceleration,
  ropePath,
  stepRope,
  type RopeSensor,
  type RopeState,
} from "../chainRope";

function simulate(rope: RopeState, accel: { x: number; y: number }, frames: number, dt = 1 / 60) {
  for (let frame = 0; frame < frames; frame += 1) stepRope(rope, dt, accel);
}

function mid(rope: RopeState) {
  return rope.points[Math.floor(rope.points.length / 2)];
}

describe("chainRope", () => {
  test("das Seil ist laenger als der direkte Weg und haengt durch", () => {
    const rope = createRope(0, 100, 200, 100, { initialSag: 0 });
    const direkteStrecke = 200;
    expect(rope.totalLength).toBeGreaterThan(direkteStrecke * 1.15);
    expect(rope.points).toHaveLength(17);

    simulate(rope, { x: 0, y: ROPE_GRAVITY }, 90);
    const mitte = mid(rope);
    expect(mitte.y).toBeGreaterThan(120);
    // Die Enden bleiben exakt an den Kugelmitten.
    expect(rope.points[0]).toEqual({ x: 0, y: 100 });
    expect(rope.points[rope.points.length - 1]).toEqual({ x: 200, y: 100 });
    // Der Faden bleibt in sich zusammenhaengend (keine gerissenen Segmente).
    for (let index = 0; index < rope.points.length - 1; index += 1) {
      const a = rope.points[index];
      const b = rope.points[index + 1];
      expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeCloseTo(rope.segmentLength, 0);
    }
  });

  test("der Bewegungssensor reagiert auf Motion und begrenzt Ausreisser", () => {
    const ruhe = ropeAcceleration(null);
    expect(ruhe.x).toBe(0);
    expect(ruhe.y).toBe(ROPE_GRAVITY);

    // Drehung (rotationRate) und lineare Beschleunigung erzeugen Kraefte.
    const rechts = ropeAcceleration({ rotationGamma: 80 });
    expect(Math.abs(rechts.x)).toBeGreaterThan(500);
    const links = ropeAcceleration({ rotationGamma: -80 });
    expect(Math.sign(links.x)).toBe(-Math.sign(rechts.x));

    const schuetteln = ropeAcceleration({
      rotationBeta: 45,
      accelX: 4,
      accelY: -3,
    });
    expect(Math.abs(schuetteln.x)).toBeGreaterThan(Math.abs(ruhe.x));
    expect(schuetteln.y).toBeGreaterThan(ROPE_GRAVITY);

    // Eine Schraeglage (DeviceOrientation) allein erzeugt keine Kraft.
    const geneigt = { gamma: 35, beta: 120 } as unknown as RopeSensor;
    expect(ropeAcceleration(geneigt)).toEqual(ruhe);

    const extrem = ropeAcceleration({
      rotationGamma: 900,
      rotationBeta: -900,
      accelX: 50,
      accelY: -50,
    });
    expect(Math.hypot(extrem.x, extrem.y)).toBeLessThanOrEqual(ROPE_MAX_ACCELERATION + 1e-6);
  });

  test("Motion laesst den Faden seitlich ausschwingen", () => {
    const ruhig = createRope(0, 100, 200, 100);
    const bewegt = createRope(0, 100, 200, 100);
    simulate(ruhig, ropeAcceleration(null), 45);
    simulate(bewegt, ropeAcceleration({ rotationGamma: 90 }), 45);

    const ruhigeMitte = mid(ruhig);
    const bewegteMitte = mid(bewegt);
    expect(Math.abs(bewegteMitte.x - ruhigeMitte.x)).toBeGreaterThan(4);
    expect(Number.isFinite(bewegteMitte.y)).toBe(true);
  });

  test("der Faden schwingt aus und klingt ab", () => {
    const rope = createRope(0, 100, 200, 100);
    // Nach einigen Sekunden ist die Schwingung durch die Daempfung fast weg.
    simulate(rope, ropeAcceleration(null), 360);
    const vorher = { ...mid(rope) };
    simulate(rope, ropeAcceleration(null), 30);
    const nachher = mid(rope);
    expect(Math.hypot(nachher.x - vorher.x, nachher.y - vorher.y)).toBeLessThan(1);
  });

  test("der Pfad ist ein weicher Bogen in Prozent mit exakten Endpunkten", () => {
    const rope = createRope(0, 100, 200, 100);
    simulate(rope, ropeAcceleration(null), 45);
    const pfad = ropePath(rope, 200, 200);
    expect(pfad.startsWith("M 0 50 Q ")).toBe(true);
    expect((pfad.match(/ Q /g) ?? []).length).toBeGreaterThanOrEqual(15);
    expect(pfad.endsWith(" L 100 50")).toBe(true);
    // Der Kontrollpunkt in der Mitte liegt unter der Verbindungslinie.
    const zahlen = [...pfad.matchAll(/Q ([\d.-]+) ([\d.-]+)/g)].map((treffer) => ({
      x: Number(treffer[1]),
      y: Number(treffer[2]),
    }));
    expect(Math.max(...zahlen.map((punkt) => punkt.y))).toBeGreaterThan(50);
  });
});

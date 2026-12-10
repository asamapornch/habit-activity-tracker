import type { Express } from "express";
import { readFileSync } from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import bcrypt from "bcrypt";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";
import { errorHandler } from "../src/middleware/errorHandler.js";

// F-10 NFR-07, contract v1.2 §5 (TEST-10.1 to TEST-10.4).
// One goal with 366 daily entries (the whole leap year 2024, SRS NFR-07); each read endpoint must
// answer within 500 ms on the local stack. Time is measured around the Supertest request, so it
// includes middleware, the database round trips and JSON serialization (§2.2 item 3).

const BUDGET_MS = 500;
const P1_PASSWORD = "participant-one-pass-123";

// 12:00 on Friday 10 January 2025 in Bangkok: the 2024 goal has ended, so all 366 days count.
const NOW = "2025-01-10T05:00:00Z";
const DAY_MS = 24 * 60 * 60 * 1000;
const FIRST_DAY = Date.UTC(2024, 0, 1);

let app: Express;
let p1Cookie: string;
let goalId: number;

async function timedGet(url: string) {
  const start = performance.now();
  const res = await request(app).get(url).set("Cookie", p1Cookie);
  const ms = performance.now() - start;
  console.info(`NFR-07 ${url}: ${ms.toFixed(1)} ms (budget ${BUDGET_MS} ms)`);
  return { res, ms };
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(NOW));
  app = createApp();
  app.use(errorHandler);

  const manager = await prisma.user.create({
    data: { email: "test-manager@example.com", passwordHash: await bcrypt.hash("manager-pass-123", 10), role: "MANAGER" },
  });
  const p1 = await prisma.user.create({
    data: { email: "test-p1@example.com", passwordHash: await bcrypt.hash(P1_PASSWORD, 10), role: "PARTICIPANT" },
  });
  const template = await prisma.template.create({
    data: { name: "Running", unit: "km", minValue: 0, maxValue: 50, createdById: manager.id },
  });
  const goal = await prisma.goal.create({
    data: {
      userId: p1.id,
      templateId: template.id,
      dailyTarget: 5,
      startDate: new Date("2024-01-01"),
      endDate: new Date("2024-12-31"),
    },
  });
  goalId = goal.id;
  await prisma.entry.createMany({
    data: Array.from({ length: 366 }, (_, i) => ({ goalId, date: new Date(FIRST_DAY + i * DAY_MS), value: 6 })),
  });

  const login = await request(app).post("/auth/login").send({ email: p1.email, password: P1_PASSWORD });
  p1Cookie = login.headers["set-cookie"][0];
});

afterEach(() => {
  vi.useRealTimers();
});

describe("NFR-07 response time with 366 entries (F-10 AC-10.5 to AC-10.8)", () => {
  it("TEST-10.1 GET /goals/:id/progress answers within 500 ms", async () => {
    await expect(prisma.entry.count({ where: { goalId } })).resolves.toBe(366);
    const { res, ms } = await timedGet(`/goals/${goalId}/progress`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ goalId, daysElapsed: 366, daysMet: 366, progress: 100 });
    expect(ms, `progress took ${ms.toFixed(1)} ms`).toBeLessThan(BUDGET_MS);
  });

  it("TEST-10.2 GET /goals/:id/streaks answers within 500 ms", async () => {
    const { res, ms } = await timedGet(`/goals/${goalId}/streaks`);

    expect(res.status).toBe(200);
    expect(res.body).toStrictEqual({ goalId, currentStreak: 366, longestStreak: 366 });
    expect(ms, `streaks took ${ms.toFixed(1)} ms`).toBeLessThan(BUDGET_MS);
  });

  it("TEST-10.3 GET /goals/:id/summary answers within 500 ms", async () => {
    const { res, ms } = await timedGet(`/goals/${goalId}/summary`);

    expect(res.status).toBe(200);
    expect(res.body.month).toMatchObject({ start: "2024-12-01", end: "2024-12-31", daysRecorded: 31, daysMet: 31 });
    expect(ms, `summary took ${ms.toFixed(1)} ms`).toBeLessThan(BUDGET_MS);
  });

  it("TEST-10.4 the timing tests run inside the normal npm test (no separate command, D-23)", () => {
    const pkg = JSON.parse(readFileSync(path.resolve(import.meta.dirname, "../package.json"), "utf8"));
    const vitestConfig = readFileSync(path.resolve(import.meta.dirname, "../vitest.config.ts"), "utf8");

    expect(pkg.scripts.test).toBe("vitest run");
    expect(vitestConfig).not.toMatch(/performance/);
  });
});

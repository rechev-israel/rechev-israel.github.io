import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { redact, secret } from "@/server/secrets/store";
import { replicateModelFor, replicatePoll } from "@/server/creative/providers";
import { MIRROR_STYLES, mirrorPrompt, type MirrorStyle } from "@/domain/site-content";
import { getSiteContent, israelToday } from "./site";

/**
 * il.cutzz AI Mirror: a real image edit through the owner's provider account. Nothing is simulated: without a key the
 * feature is reported as unavailable. The visitor's photo is held in memory only for the request; it is never written to
 * the database or the logs. The result is private to the visitor's random key and is deleted automatically.
 */
export class MirrorError extends Error {}
const hash = (k: string) => createHash("sha256").update(k).digest("hex");
const MAX_IN = 3_000_000, MAX_OUT = 4_000_000, STUCK_MS = 75_000;
export const DEFAULT_IMAGE_MODEL = "gpt-image-2.6-sunburst";

export function mirrorProvider(): "openai" | "replicate" | null {
  if (secret("OPENAI_API_KEY")) return "openai";
  if (secret("REPLICATE_API_TOKEN") && replicateModelFor("image_edit")) return "replicate";
  return null;
}
export const mirrorReady = () => mirrorProvider() !== null;

function owner(key: unknown) {
  if (typeof key !== "string" || !/^[A-Za-z0-9_-]{32,64}$/.test(key)) throw new MirrorError("unauthorized");
  return hash(key);
}
export function parseSelfie(dataUrl: unknown) {
  const m = typeof dataUrl === "string" ? /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl) : null;
  if (!m) throw new MirrorError("bad_image");
  const b = Buffer.from(m[1], "base64");
  if (b.length > MAX_IN) throw new MirrorError("too_large");
  const mime = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? "image/jpeg" : b[0] === 0x89 && b[1] === 0x50 ? "image/png" : b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP" ? "image/webp" : "";
  if (!mime || b.length < 100) throw new MirrorError("bad_image");
  return { mime, buf: b };
}

export async function mirrorUsage(businessId: string, now = new Date()) {
  const day = israelToday(now), month = day.slice(0, 7);
  const billable = { businessId, status: { not: "failed" } };
  const [today, monthCount, cost, failed] = await Promise.all([
    db.mirrorJob.count({ where: { ...billable, day } }),
    db.mirrorJob.count({ where: { ...billable, day: { startsWith: month } } }),
    db.mirrorJob.aggregate({ where: { ...billable, day: { startsWith: month } }, _sum: { costAgorot: true } }),
    db.mirrorJob.count({ where: { businessId, status: "failed", day: { startsWith: month } } }),
  ]);
  return { today, month: monthCount, costIls: (cost._sum.costAgorot ?? 0) / 100, failed };
}

/** Reserve a run inside the owner's limits (serialised, so parallel taps can't exceed them). */
export async function startMirror(businessId: string, input: { key?: unknown; style?: unknown; image?: unknown; consent?: unknown; adult?: unknown }, now = new Date()) {
  const cfg = (await getSiteContent(businessId)).mirror;
  const provider = mirrorProvider();
  if (!cfg.enabled || !provider) throw new MirrorError("unavailable");
  const ownerHash = owner(input.key);
  if (input.consent !== true || input.adult !== true) throw new MirrorError("consent");
  if (typeof input.style !== "string" || !Object.hasOwn(MIRROR_STYLES, input.style)) throw new MirrorError("style");
  const style = input.style as MirrorStyle, photo = parseSelfie(input.image), day = israelToday(now);
  await purgeMirror(now);
  const job = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"mirror:" + businessId}))`;
    const base = { businessId, status: { not: "failed" } };
    if ((await tx.mirrorJob.count({ where: { ...base, ownerHash, day } })) >= cfg.perVisitor) throw new MirrorError("visitor_limit");
    if ((await tx.mirrorJob.count({ where: { ...base, day } })) >= cfg.daily || (await tx.mirrorJob.count({ where: { ...base, day: { startsWith: day.slice(0, 7) } } })) >= cfg.monthly) throw new MirrorError("shop_limit");
    return tx.mirrorJob.create({ data: { businessId, ownerHash, style, provider, day, costAgorot: cfg.costAgorot, consentAt: now, expiresAt: new Date(now.getTime() + cfg.keepHours * 3600_000) }, select: { id: true } });
  });
  return { id: job.id, run: () => runMirror(job.id, provider, style, photo) };
}

async function runMirror(id: string, provider: "openai" | "replicate", style: MirrorStyle, photo: { mime: string; buf: Buffer }) {
  try {
    const r = provider === "openai" ? await openaiEdit(style, photo) : await replicateEdit(style, photo);
    if (r.data.length > MAX_OUT) throw new Error("result too large");
    // Deleted while running → stay deleted
    await db.mirrorJob.updateMany({ where: { id, status: "processing" }, data: { status: "succeeded", mime: r.mime, data: new Uint8Array(r.data), model: r.model } });
  } catch (e) {
    const msg = redact(String(e instanceof Error ? e.message : e)).slice(0, 300);
    logger.warn("mirror.failed", { id, provider, err: msg });
    await db.mirrorJob.updateMany({ where: { id, status: "processing" }, data: { status: "failed", error: msg } });
  }
}

async function openaiEdit(style: MirrorStyle, photo: { mime: string; buf: Buffer }) {
  const model = secret("OPENAI_IMAGE_MODEL") || DEFAULT_IMAGE_MODEL;
  const f = new FormData();
  f.set("model", model); f.set("prompt", mirrorPrompt(style)); f.set("size", "1024x1536"); f.set("quality", "medium"); f.set("output_format", "jpeg"); f.set("output_compression", "88");
  f.append("image[]", new Blob([new Uint8Array(photo.buf)], { type: photo.mime }), `photo.${photo.mime.split("/")[1]}`);
  const res = await fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers: { Authorization: `Bearer ${secret("OPENAI_API_KEY")}` }, body: f, signal: AbortSignal.timeout(55_000) });
  const d = (await res.json().catch(() => ({}))) as { data?: { b64_json?: string }[]; error?: { message?: string } };
  const b64 = d.data?.[0]?.b64_json;
  if (!res.ok || !b64) throw new Error(d.error?.message ?? `HTTP ${res.status}`);
  return { data: Buffer.from(b64, "base64"), mime: "image/jpeg", model };
}

async function replicateEdit(style: MirrorStyle, photo: { mime: string; buf: Buffer }) {
  const slug = replicateModelFor("image_edit"), [ref, version] = slug.split(":"), uri = `data:${photo.mime};base64,${photo.buf.toString("base64")}`;
  const image = /kontext/i.test(slug) ? { input_image: uri } : /nano-banana|seedream/i.test(slug) ? { image_input: [uri] } : { image: uri };
  const input = { prompt: mirrorPrompt(style), output_format: "jpg", ...image };
  const res = await fetch(version ? "https://api.replicate.com/v1/predictions" : `https://api.replicate.com/v1/models/${ref}/predictions`, {
    method: "POST", headers: { Authorization: `Bearer ${secret("REPLICATE_API_TOKEN")}`, "Content-Type": "application/json" }, body: JSON.stringify(version ? { version, input } : { input }), signal: AbortSignal.timeout(30_000),
  });
  const d = (await res.json().catch(() => ({}))) as { id?: string; detail?: string; error?: string };
  if (!res.ok || !d.id) throw new Error(d.detail ?? d.error ?? `HTTP ${res.status}`);
  for (const until = Date.now() + 45_000; Date.now() < until; ) {
    const p = await replicatePoll(d.id);
    if (p.state === "failed") throw new Error(p.error);
    if (p.state === "done") {
      const u = new URL(p.outputUrl);
      if (u.protocol !== "https:" || !/(^|\.)replicate\.(delivery|com)$/.test(u.hostname)) throw new Error("unexpected output host");
      const img = await fetch(u, { signal: AbortSignal.timeout(10_000) });
      const out = Buffer.from(await img.arrayBuffer());
      return { ...parseOutput(out), model: slug };
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error("timeout");
}
function parseOutput(b: Buffer) { return { data: b, mime: parseSelfie(`data:image/jpeg;base64,${b.toString("base64")}`).mime }; }

export async function mirrorStatus(businessId: string, input: { key?: unknown; id?: unknown }, now = new Date()) {
  const ownerHash = owner(input.key);
  const j = typeof input.id === "string" ? await db.mirrorJob.findFirst({ where: { id: input.id, businessId, ownerHash, status: { not: "deleted" }, expiresAt: { gt: now } } }) : null;
  if (!j) throw new MirrorError("not_found");
  if (j.status === "processing" && now.getTime() - j.createdAt.getTime() > STUCK_MS) {
    await db.mirrorJob.updateMany({ where: { id: j.id, status: "processing" }, data: { status: "failed", error: "timeout" } });
    return { status: "failed" as const };
  }
  return { status: j.status, style: j.style, expiresAt: j.expiresAt.toISOString(), ...(j.status === "succeeded" && j.data ? { image: `data:${j.mime};base64,${Buffer.from(j.data).toString("base64")}` } : {}) };
}
/** The image is erased at once; an empty row stays so the daily limit and the cost report remain right. */
export async function deleteMirror(businessId: string, input: { key?: unknown; id?: unknown }) {
  const r = await db.mirrorJob.updateMany({ where: { businessId, ownerHash: owner(input.key), ...(typeof input.id === "string" ? { id: input.id } : {}), status: { not: "failed" } }, data: { status: "deleted", data: null, mime: null } });
  return r.count;
}
export async function purgeMirror(now = new Date()) {
  return (await db.mirrorJob.updateMany({ where: { expiresAt: { lt: now }, data: { not: null } }, data: { data: null, mime: null, status: "deleted" } })).count;
}

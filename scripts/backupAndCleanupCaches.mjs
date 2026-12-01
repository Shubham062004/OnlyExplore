#!/usr/bin/env node
/**
 * OnlyExplore Database Backup & Poisoned Cache Cleanup Script
 *
 * SAFETY BY DEFAULT:
 *   node scripts/backupAndCleanupCaches.mjs                -> Backup & Dry-Run Audit ONLY (no deletions)
 *   node scripts/backupAndCleanupCaches.mjs --execute      -> Exports JSON backup FIRST, then removes poisoned v1 cache docs ONLY
 *
 * Strictly preserves: users, chats, messages, trips, destinations, favorites,
 * and ALL unrelated collections in Atlas database.
 */

import fs from "node:fs";
import path from "node:path";
import mongoose from "mongoose";

const POISONED_PATTERNS = [
  "photo-1469854523086",
  "photo-1501504905252",
  "photo-1499856871958",
  "source.unsplash.com",
  "featured/800x600",
];

function loadMongoUri() {
  if (process.env.MONGODB_URI) return process.env.MONGODB_URI;
  const envPath = path.resolve(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) {
    throw new Error("MONGODB_URI not found in environment or .env");
  }
  const match = fs.readFileSync(envPath, "utf8").match(/^MONGODB_URI=(.+)$/m);
  if (!match) throw new Error("MONGODB_URI missing in .env");
  return match[1].trim().replace(/^["']|["']$/g, "");
}

function docHasPoisonedUrl(doc) {
  const raw = JSON.stringify(doc || {}).toLowerCase();
  return POISONED_PATTERNS.some((p) => raw.includes(p.toLowerCase()));
}

function isPoisonedDestinationCache(doc) {
  if (!doc) return false;
  const dest = String(doc.destination || "").trim();
  if (dest.startsWith("-") || dest.includes("plan ") || dest.includes("trip")) return true;
  if (doc.guideVersion !== 2) {
    if (docHasPoisonedUrl(doc)) return true;
    const g = doc.guideData || {};
    if (
      (!Array.isArray(g.popularPlaces) || g.popularPlaces.length === 0) &&
      (!Array.isArray(g.activities) || g.activities.length === 0)
    ) {
      return true;
    }
    if (["kedarnath", "goa", "manali", "- kedarnath"].includes(dest.toLowerCase())) {
      return true;
    }
  }
  return false;
}

function isPoisonedDestinationImages(doc) {
  if (!doc) return false;
  if (doc.cacheVersion === 2 && !docHasPoisonedUrl(doc)) return false;
  const dest = String(doc.destination || "").toLowerCase().trim();
  if (
    dest.includes("plan ") ||
    dest.includes(" trip") ||
    dest.includes("velley") ||
    dest.startsWith("-")
  ) {
    return true;
  }
  return docHasPoisonedUrl(doc);
}

function isPoisonedPlaceImages(doc) {
  if (!doc) return false;
  if (doc.cacheVersion === 2 && !docHasPoisonedUrl(doc)) return false;
  if (docHasPoisonedUrl(doc)) return true;
  if (String(doc.cityName || "").toLowerCase() === "landscape") return true;
  return false;
}

async function main() {
  const executeFlag = process.argv.includes("--execute");
  const uri = loadMongoUri();

  try {
    await mongoose.connect(uri);
    const db = mongoose.connection.db;

    const collections = ["destinationcaches", "destinationimages", "placeimages", "destinationguides"];
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const backupDir = path.resolve(process.cwd(), "backups", `cache-backup-${stamp}`);
    fs.mkdirSync(backupDir, { recursive: true });

    const summary = {};

    for (const colName of collections) {
      const exists = await db.listCollections({ name: colName }).hasNext();
      if (!exists) {
        summary[colName] = { total: 0, flagged: 0, deleted: 0 };
        continue;
      }

      const col = db.collection(colName);
      const docs = await col.find({}).toArray();

      // Always write backup before reporting or executing anything
      fs.writeFileSync(
        path.join(backupDir, `${colName}.json`),
        JSON.stringify(docs, null, 2),
        "utf8"
      );

      let flaggedIds = [];
      let flaggedLabels = [];

      for (const d of docs) {
        let poisoned = false;
        if (colName === "destinationcaches") poisoned = isPoisonedDestinationCache(d);
        else if (colName === "destinationimages") poisoned = isPoisonedDestinationImages(d);
        else if (colName === "placeimages") poisoned = isPoisonedPlaceImages(d);
        else if (colName === "destinationguides") poisoned = docHasPoisonedUrl(d);

        if (poisoned) {
          flaggedIds.push(d._id);
          flaggedLabels.push(d.destination || d.placeKey || String(d._id));
        }
      }

      let deletedCount = 0;
      if (executeFlag && flaggedIds.length > 0) {
        const res = await col.deleteMany({ _id: { $in: flaggedIds } });
        deletedCount = res.deletedCount || 0;
      }

      summary[colName] = {
        total: docs.length,
        flagged: flaggedIds.length,
        deleted: deletedCount,
        sampleKeys: flaggedLabels.slice(0, 15),
      };
    }

    console.log(`Mode: ${executeFlag ? "EXECUTE CLEANUP" : "DRY-RUN + BACKUP ONLY"}`);
    console.log(`Backup written to: ${backupDir}`);
    console.log(JSON.stringify(summary, null, 2));

    if (!executeFlag) {
      console.log("\nNo database records were deleted. Pass --execute only after explicit approval.");
    }
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error("Backup/Cleanup script failed:", err);
  process.exit(1);
});

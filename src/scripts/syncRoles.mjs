import fs from "fs";
import path from "path";
import mongoose from "mongoose";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i === -1) continue;
    const k = t.slice(0, i).trim();
    let v = t.slice(i + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    if (!process.env[k]) process.env[k] = v;
  }
}

loadEnvLocal();

const uri = process.env.MONGODB_URI;
if (!uri) throw new Error("Missing MONGODB_URI");

await mongoose.connect(uri, { bufferCommands: false });
const roles = mongoose.connection.db.collection("roles");

await roles.updateOne(
  { key: "admin" },
  {
    $addToSet: {
      permissions: {
        $each: [
          "overview:view",
          "article_categories:manage",
          "forms:view",
          "newsletters:view",
          "interactions:view",
        ],
      },
    },
  }
);

await roles.updateOne(
  { key: "hr" },
  {
    $addToSet: {
      permissions: { $each: ["forms:view"] },
    },
  }
);

console.log("Synced tgnDashboard role permissions successfully");
await mongoose.disconnect();

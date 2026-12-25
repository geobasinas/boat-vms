import { join } from "node:path";
import { loadConfig } from "./config";
import { createApiHandler } from "./routes/api";
import { BoatService } from "./services/boat";
import { Provisioner } from "./services/provisioner";
import { TailscaleService } from "./services/tailscale";
import { StateStore } from "./store/state";

const config = loadConfig();
const store = new StateStore(config.dataDir, config.stateFile);
const boat = new BoatService(config);
const tailscale = new TailscaleService(config);
const provisioner = new Provisioner(config, boat, store);
const handleApi = createApiHandler({ config, boat, tailscale, store, provisioner });

const PUBLIC_DIR = join(process.cwd(), "public");

const STATIC_FILES: Record<string, { file: string; contentType: string }> = {
  "/": { file: "index.html", contentType: "text/html; charset=utf-8" },
  "/index.html": { file: "index.html", contentType: "text/html; charset=utf-8" },
  "/icons.js": { file: "icons.js", contentType: "application/javascript; charset=utf-8" },
  "/bg.js": { file: "bg.js", contentType: "application/javascript; charset=utf-8" },
  "/api.js": { file: "api.js", contentType: "application/javascript; charset=utf-8" },
  "/theme.js": { file: "theme.js", contentType: "application/javascript; charset=utf-8" },
  "/usage.js": { file: "usage.js", contentType: "application/javascript; charset=utf-8" },
  "/newVmModal.js": { file: "newVmModal.js", contentType: "application/javascript; charset=utf-8" },
  "/envDropdown.js": { file: "envDropdown.js", contentType: "application/javascript; charset=utf-8" },
  "/vmCard.js": { file: "vmCard.js", contentType: "application/javascript; charset=utf-8" },
  "/vmActionSheet.js": { file: "vmActionSheet.js", contentType: "application/javascript; charset=utf-8" },
  "/vmList.js": { file: "vmList.js", contentType: "application/javascript; charset=utf-8" },
  "/app.js": { file: "app.js", contentType: "application/javascript; charset=utf-8" },
};

const server = Bun.serve({
  port: config.port,
  async fetch(req) {
    const url = new URL(req.url);

    const apiResponse = await handleApi(req, url);
    if (apiResponse) return apiResponse;

    const staticEntry = STATIC_FILES[url.pathname];
    if (staticEntry) {
      const file = Bun.file(join(PUBLIC_DIR, staticEntry.file));
      if (await file.exists()) {
        return new Response(file, {
          headers: { "Content-Type": staticEntry.contentType },
        });
      }
    }

    return new Response("Not found", { status: 404 });
  },
});

console.log(`VM Dashboard running at http://localhost:${server.port}`);
if (!config.boatApiKey) {
  console.log("Note: BOAT_API_KEY is not set in .env yet.");
}
if (!config.tsAuthKey) {
  console.log("Note: TS_AUTHKEY is not set in .env yet.");
}

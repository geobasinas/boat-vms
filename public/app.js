import { createNewVmModal } from "./newVmModal.js";
import { initTheme } from "./theme.js";
import { loadUsage } from "./usage.js";
import { createVmList } from "./vmList.js";

const POLL_MS = 4000;
const USAGE_POLL_MS = 30000;

const noticeBanner = document.getElementById("notice-banner");
const usageSummary = document.getElementById("usage-summary");

function showNotice(message) {
  if (!message) {
    noticeBanner.classList.add("hidden");
    noticeBanner.textContent = "";
    return;
  }
  noticeBanner.textContent = message;
  noticeBanner.classList.remove("hidden");
}

initTheme(document.getElementById("theme-toggle-btn"));

const vmList = createVmList({
  container: document.getElementById("vm-list"),
  showNotice,
});

const newVmModal = createNewVmModal({
  onCreated: (sandbox) => vmList.prepend(sandbox),
});

void vmList.load();
void loadUsage(usageSummary);
void newVmModal.loadMeta();

setInterval(() => {
  if (!document.hidden) void vmList.load();
}, POLL_MS);

setInterval(() => {
  if (!document.hidden) void loadUsage(usageSummary);
}, USAGE_POLL_MS);

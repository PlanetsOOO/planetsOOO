/** Install id for optional account linking (storage only — no Chrome identity). */

async function getPremiumInstallId() {
  const stored = await chrome.storage.local.get({ premiumInstallId: "" });
  if (stored.premiumInstallId) return stored.premiumInstallId;
  const installId = crypto.randomUUID();
  await chrome.storage.local.set({ premiumInstallId: installId });
  return installId;
}

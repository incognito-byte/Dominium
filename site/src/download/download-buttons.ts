import { detectPlatform } from "./platform";
import { chooseOffer, fetchReleases, type Offer } from "./release";

export function applyOffer(root: HTMLElement, offer: Offer): void {
  const link = root.querySelector<HTMLAnchorElement>("[data-download-link]");
  const note = root.querySelector<HTMLElement>("[data-download-note]");
  if (!link) return;
  root.dataset.state = offer.kind;
  link.href = offer.url;
  if (offer.kind === "unsupported" && offer.reason === "mobile") {
    root.hidden = true;
    return;
  }
  if (offer.kind === "unsupported") {
    link.textContent = "See all downloads";
    if (note) note.textContent = offer.message;
    return;
  }
  link.textContent = offer.label;
  if (note) note.textContent = "";
}

export async function setUpDownloadButtons(): Promise<void> {
  const roots = [...document.querySelectorAll<HTMLElement>("[data-download-cta]")];
  if (roots.length === 0) return;
  const platform = await detectPlatform();
  const placeholder = chooseOffer([], platform);
  if (placeholder.kind === "unsupported" && placeholder.reason === "mobile") document.documentElement.dataset.device = "phone";
  roots.forEach((root) => applyOffer(root, placeholder));
  if (placeholder.kind === "unsupported") return;
  const offer = chooseOffer(await fetchReleases(), platform);
  roots.forEach((root) => applyOffer(root, offer));
}

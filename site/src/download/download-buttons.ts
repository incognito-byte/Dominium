import { detectPlatform } from "./platform";
import { chooseOffer, fetchReleases, type Offer } from "./release";

export interface ShareTarget {
  url: string;
  share?: (data: ShareData) => Promise<void>;
  copy?: (text: string) => Promise<void>;
}

const SHARE_LABEL = "Send the link to my computer";

function browserShareTarget(): ShareTarget {
  return {
    url: location.href.split("#")[0],
    share: navigator.share ? (data) => navigator.share(data) : undefined,
    copy: navigator.clipboard ? (text) => navigator.clipboard.writeText(text) : undefined,
  };
}

async function sendLink(link: HTMLAnchorElement, target: ShareTarget): Promise<void> {
  if (target.share) {
    await target.share({ title: "Dominium", text: "Dominium, a desktop AI app for Mac and Windows", url: target.url }).catch(() => undefined);
    return;
  }
  if (!target.copy) return;
  await target.copy(target.url);
  link.textContent = "Link copied";
  setTimeout(() => (link.textContent = SHARE_LABEL), 2400);
}

function offerShare(root: HTMLElement, link: HTMLAnchorElement, target: ShareTarget): void {
  root.dataset.state = "share";
  link.href = target.url;
  link.textContent = SHARE_LABEL;
  if (link.dataset.shareReady) return;
  link.dataset.shareReady = "true";
  link.addEventListener("click", (event) => {
    event.preventDefault();
    void sendLink(link, target);
  });
}

export function applyOffer(root: HTMLElement, offer: Offer, shareTarget: ShareTarget = browserShareTarget()): void {
  const link = root.querySelector<HTMLAnchorElement>("[data-download-link]");
  const note = root.querySelector<HTMLElement>("[data-download-note]");
  if (!link) return;
  root.dataset.state = offer.kind;
  link.href = offer.url;
  if (offer.kind === "unsupported" && offer.reason === "mobile") {
    offerShare(root, link, shareTarget);
    if (note) note.textContent = offer.message;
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

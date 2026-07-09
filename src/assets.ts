const assetCache = new Map<string, HTMLImageElement>();

const allImages = import.meta.glob("../assets/**/*.png", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

// Map from short path to full URL
const imageMap = new Map<string, string>();
for (const [key, url] of Object.entries(allImages)) {
  // key is like "../assets/glimmerfin/0.png"
  const short = key.replace("../assets/", "");
  imageMap.set(short, url);
}

function loadImage(shortPath: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const cached = assetCache.get(shortPath);
    if (cached) { resolve(cached); return; }
    const url = imageMap.get(shortPath);
    if (!url) { reject(new Error(`Asset not found: ${shortPath}`)); return; }
    const img = new Image();
    img.onload = () => { assetCache.set(shortPath, img); resolve(img); };
    img.onerror = () => reject(new Error(`Failed to load ${shortPath}`));
    img.src = url;
  });
}

export interface Assets {
  glimmerfin: HTMLImageElement[];
  lanternjaw: HTMLImageElement[];
  gloamfin: HTMLImageElement[];
  flarefish: HTMLImageElement[];
  sonarPulse: HTMLImageElement[];
  flareBloom: HTMLImageElement[];
  trenchWalls: HTMLImageElement[];
}

export async function loadAssets(): Promise<Assets> {
  const glimmerfin = await Promise.all(
    Array.from({ length: 8 }, (_, i) => loadImage(`glimmerfin/${i}.png`))
  );
  const lanternjaw = await Promise.all(
    Array.from({ length: 16 }, (_, i) => loadImage(`lanternjaw/${i}.png`))
  );
  const gloamfin = await Promise.all(
    Array.from({ length: 8 }, (_, i) => loadImage(`gloamfin/${i}.png`))
  );
  const flarefish = await Promise.all(
    Array.from({ length: 8 }, (_, i) => loadImage(`flarefish/${i}.png`))
  );
  const sonarPulse = await Promise.all(
    Array.from({ length: 8 }, (_, i) => loadImage(`sonar-pulse/${i}.png`))
  );
  const flareBloom = await Promise.all(
    Array.from({ length: 8 }, (_, i) => loadImage(`flare-bloom/${i}.png`))
  );
  const trenchWalls = await Promise.all(
    Array.from({ length: 19 }, (_, i) => loadImage(`trench-walls/${i}.png`))
  );

  return { glimmerfin, lanternjaw, gloamfin, flarefish, sonarPulse, flareBloom, trenchWalls };
}
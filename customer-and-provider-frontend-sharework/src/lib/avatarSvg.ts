/**
 * Deterministic, unique illustrated avatar for a seed (e.g. a user id).
 * Every provider is assigned a different seed automatically, so no two look alike.
 * Pure string output (SVG), no external assets.
 */
function rng(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T,>(r: () => number, list: readonly T[]): T => list[Math.floor(r() * list.length)];

/** Lighten (+) or darken (-) a #rrggbb colour by amt in [-1, 1]. */
function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) =>
    Math.round(amt >= 0 ? c + (255 - c) * amt : c * (1 + amt)),
  );
  return `#${ch.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

const SKIN = ["#FBDCC4", "#F3C7A5", "#E4AA80", "#C98B5E", "#A56A42", "#7C4A2D", "#5B3722"] as const;
const HAIR = ["#16110E", "#2B1D14", "#4A2E1B", "#6B4426", "#9A6B34", "#C79A55", "#8C8C92", "#D9D9DD", "#2A3550", "#7B2E2A"] as const;
const EYES = ["#3B2A1E", "#5B3A22", "#2F4F6F", "#3E6B4B", "#5D5D63"] as const;
const BG = [
  ["#E0ECFF", "#BCD3FA"], ["#DDF7E7", "#B5EBCB"], ["#FFF1CC", "#FBDC8E"], ["#FFE0EE", "#F7BCD7"],
  ["#EAE3FF", "#CFC2F7"], ["#FFE6D1", "#F9C9A4"], ["#D7F5FA", "#A9E4EE"], ["#EEF1F6", "#D3DAE6"],
] as const;
const CLOTH = ["#1F2937", "#2F5BEA", "#169B62", "#7A4FD6", "#D1457E", "#E26A2C", "#0E7C7B", "#475569", "#B4232C", "#111827"] as const;

export function avatarSvg(seed: string): string {
  const r = rng(seed || "sharework");
  const skin = pick(r, SKIN);
  const skinDark = shade(skin, -0.16);
  const skinLight = shade(skin, 0.12);
  const hair = pick(r, HAIR);
  const hairDark = shade(hair, -0.3);
  const hairLight = shade(hair, 0.22);
  const eye = pick(r, EYES);
  const [bg1, bg2] = pick(r, BG);
  const cloth = pick(r, CLOTH);
  const clothDark = shade(cloth, -0.25);
  const style = Math.floor(r() * 9);
  const outfit = Math.floor(r() * 4);
  const jaw = r(); // 0 narrow .. 1 wide
  const glasses = r() < 0.32 ? (r() < 0.5 ? "round" : "rect") : "";
  const beardRoll = r();
  const beard = style === 5 || style === 6 ? "" : beardRoll < 0.18 ? "full" : beardRoll < 0.34 ? "stubble" : beardRoll < 0.44 ? "mustache" : "";
  const smile = Math.floor(r() * 3);
  const brow = Math.floor(r() * 3);
  const eyeGap = 19 + Math.floor(r() * 4);
  const lipColor = shade(skin, -0.32 + (skin === SKIN[0] || skin === SKIN[1] ? 0.0 : 0.1));

  const jx = 6 + jaw * 6; // jaw half-width inset
  const face = `M100 50 C134 50 150 76 148 106 C146 134 ${126 - jx * 0.2} 154 100 154 C${74 + jx * 0.2} 154 54 134 52 106 C50 76 66 50 100 50 Z`;

  // ---------- hair ----------
  const back: string[] = [];
  const front: string[] = [];
  const hg = `fill="${hair}"`;
  switch (style) {
    case 0: // short crop
      front.push(`<path d="M52 98 C44 52 84 36 108 40 C140 44 156 66 148 98 C142 76 124 66 100 68 C80 68 60 76 52 98 Z" ${hg}/>`);
      break;
    case 1: // side part
      front.push(`<path d="M50 100 C42 50 90 32 120 42 C148 52 156 76 150 100 C146 80 130 66 112 64 C92 62 70 66 62 92 C58 98 54 102 50 100 Z" ${hg}/>`);
      front.push(`<path d="M72 58 C92 48 118 48 136 62" stroke="${hairLight}" stroke-width="3" fill="none" stroke-linecap="round" opacity=".55"/>`);
      break;
    case 2: // quiff
      front.push(`<path d="M50 100 C38 58 60 28 100 28 C138 28 162 56 150 100 C146 82 134 70 118 66 C98 60 66 66 50 100 Z" ${hg}/>`);
      front.push(`<path d="M66 50 C84 36 112 34 134 46" stroke="${hairLight}" stroke-width="3.5" fill="none" stroke-linecap="round" opacity=".5"/>`);
      break;
    case 3: // curly
      for (const [x, y, rad] of [[56, 74, 16], [74, 52, 18], [100, 44, 19], [126, 52, 18], [144, 74, 16], [66, 96, 10], [134, 96, 10], [88, 60, 15], [114, 60, 15]] as const) {
        front.push(`<circle cx="${x}" cy="${y}" r="${rad}" ${hg}/>`);
      }
      front.push(`<path d="M62 90 C70 66 130 66 138 90 C130 78 70 78 62 90 Z" fill="${skin}"/>`);
      break;
    case 4: // afro
      back.push(`<ellipse cx="100" cy="78" rx="62" ry="56" ${hg}/>`);
      front.push(`<path d="M56 92 C60 62 140 62 144 92 C132 80 68 80 56 92 Z" ${hg}/>`);
      break;
    case 5: // long straight
      back.push(`<path d="M44 90 C36 150 46 182 62 190 L138 190 C154 182 164 150 156 90 C150 40 50 40 44 90 Z" ${hg}/>`);
      front.push(`<path d="M52 104 C46 56 84 38 106 44 C132 50 154 70 148 104 C140 80 122 70 104 72 C84 70 62 80 52 104 Z" ${hg}/>`);
      front.push(`<path d="M60 70 C76 52 118 48 140 66" stroke="${hairLight}" stroke-width="3" fill="none" stroke-linecap="round" opacity=".45"/>`);
      break;
    case 6: // wavy bob
      back.push(`<path d="M42 96 C36 140 44 156 60 158 C70 150 66 120 70 98 L130 98 C134 120 130 150 140 158 C156 156 164 140 158 96 C152 44 48 44 42 96 Z" ${hg}/>`);
      front.push(`<path d="M54 102 C48 56 84 40 108 46 C134 52 150 72 146 102 C132 78 112 70 96 72 C80 74 64 84 54 102 Z" ${hg}/>`);
      break;
    case 7: // top bun
      back.push(`<circle cx="100" cy="30" r="17" ${hg}/><circle cx="100" cy="30" r="17" fill="none" stroke="${hairDark}" stroke-width="2" opacity=".5"/>`);
      front.push(`<path d="M52 100 C46 56 82 40 104 42 C132 44 154 62 148 100 C140 76 122 66 100 66 C78 66 60 76 52 100 Z" ${hg}/>`);
      break;
    case 8: // close-cropped
      front.push(`<path d="M50 100 C44 54 74 42 100 42 C128 42 156 54 150 100 C146 78 130 68 100 68 C70 68 54 78 50 100 Z" fill="${hair}" opacity=".78"/>`);
      break;
  }

  // ---------- outfit ----------
  let outfitSvg = "";
  const shoulders = `M22 210 C22 172 58 158 100 158 C142 158 178 172 178 210 Z`;
  if (outfit === 0) {
    // crew tee
    outfitSvg = `<path d="${shoulders}" fill="${cloth}"/><path d="M82 158 C88 172 112 172 118 158 C112 164 88 164 82 158 Z" fill="${clothDark}"/>`;
  } else if (outfit === 1) {
    // collared shirt
    outfitSvg = `<path d="${shoulders}" fill="${cloth}"/><path d="M80 157 L100 186 L120 157 L112 154 L100 170 L88 154 Z" fill="#F8FAFC"/><path d="M100 170 L100 210" stroke="${clothDark}" stroke-width="2" opacity=".5"/>`;
  } else if (outfit === 2) {
    // blazer over shirt
    outfitSvg = `<path d="${shoulders}" fill="${clothDark}"/><path d="M84 157 L100 200 L116 157 Z" fill="#F8FAFC"/><path d="M84 157 L68 210 L100 210 L100 196 Z M116 157 L132 210 L100 210 L100 196 Z" fill="${cloth}"/><path d="M84 157 L96 190 L88 158 Z" fill="${shade(cloth, -0.4)}" opacity=".5"/>`;
  } else {
    // hoodie
    outfitSvg = `<path d="${shoulders}" fill="${cloth}"/><path d="M64 160 C70 188 130 188 136 160 C128 150 72 150 64 160 Z" fill="${clothDark}"/><path d="M92 176 L92 198 M108 176 L108 198" stroke="#F8FAFC" stroke-width="2.4" stroke-linecap="round"/>`;
  }

  // ---------- face details ----------
  const ex = eyeGap;
  const browY = 90 - (brow === 1 ? 1 : 0);
  const browTilt = brow === 2 ? -3 : brow === 1 ? 2 : 0;
  const eyes = [-1, 1]
    .map((s) => {
      const cx = 100 + s * ex;
      return `<ellipse cx="${cx}" cy="105" rx="6.4" ry="${5 + (brow === 2 ? 0.6 : 0)}" fill="#fff"/><circle cx="${cx}" cy="105.4" r="3.6" fill="${eye}"/><circle cx="${cx}" cy="105.4" r="1.8" fill="#14110F"/><circle cx="${cx + 1.3}" cy="104" r="1.1" fill="#fff"/><path d="M${cx - 6.6} 104 C${cx - 3} 99 ${cx + 3} 99 ${cx + 6.6} 104" stroke="${shade(skin, -0.5)}" stroke-width="1.6" fill="none" stroke-linecap="round"/>`;
    })
    .join("");
  const brows = [-1, 1]
    .map((s) => {
      const cx = 100 + s * ex;
      return `<path d="M${cx - 8} ${browY + 2 - s * -browTilt * 0.5} Q${cx} ${browY - 3 + browTilt * s * -0.3} ${cx + 8} ${browY + 1 + s * browTilt * 0.4}" stroke="${hairDark}" stroke-width="3.2" fill="none" stroke-linecap="round"/>`;
    })
    .join("");
  const nose = `<path d="M100 108 C98 118 95 121 94 123 C97 126 103 126 106 123 C105 121 102 118 100 108" fill="${skinDark}" opacity=".45"/><path d="M95 124 Q100 127 105 124" stroke="${shade(skin, -0.45)}" stroke-width="1.6" fill="none" stroke-linecap="round" opacity=".7"/>`;
  const mouths = [
    `<path d="M88 134 Q100 146 112 134 Q100 139 88 134 Z" fill="${lipColor}"/><path d="M90 135 Q100 143 110 135 Q100 140 90 135 Z" fill="#fff" opacity=".9"/>`,
    `<path d="M89 135 Q100 143 111 135" stroke="${lipColor}" stroke-width="3.2" fill="none" stroke-linecap="round"/>`,
    `<path d="M90 135 Q100 140 110 135 Q100 133 90 135 Z" fill="${lipColor}"/>`,
  ];
  const mouth = mouths[smile];
  const cheeks = `<circle cx="72" cy="124" r="8" fill="#FF8A8A" opacity=".13"/><circle cx="128" cy="124" r="8" fill="#FF8A8A" opacity=".13"/>`;

  let facial = "";
  if (beard === "full") {
    facial = `<path d="M54 112 C54 150 76 166 100 166 C124 166 146 150 146 112 C140 132 128 140 100 140 C72 140 60 132 54 112 Z" fill="${hair}" opacity=".92"/><path d="M84 134 Q100 128 116 134 Q100 141 84 134 Z" fill="${hairDark}" opacity=".5"/>`;
  } else if (beard === "stubble") {
    facial = `<path d="M56 116 C58 148 78 160 100 160 C122 160 142 148 144 116 C138 134 126 142 100 142 C74 142 62 134 56 116 Z" fill="${hair}" opacity=".28"/>`;
  } else if (beard === "mustache") {
    facial = `<path d="M86 131 C92 126 100 129 100 129 C100 129 108 126 114 131 C108 135 100 132 100 132 C100 132 92 135 86 131 Z" fill="${hair}"/>`;
  }

  let specs = "";
  if (glasses) {
    const frame = "#1B1F27";
    specs =
      glasses === "round"
        ? `<g fill="rgba(255,255,255,.12)" stroke="${frame}" stroke-width="2.6"><circle cx="${100 - ex}" cy="105" r="12"/><circle cx="${100 + ex}" cy="105" r="12"/></g><path d="M${100 - ex + 12} 104 Q100 99 ${100 + ex - 12} 104" stroke="${frame}" stroke-width="2.6" fill="none"/><path d="M${100 - ex - 12} 104 L54 100 M${100 + ex + 12} 104 L146 100" stroke="${frame}" stroke-width="2.4"/>`
        : `<g fill="rgba(255,255,255,.12)" stroke="${frame}" stroke-width="2.8"><rect x="${100 - ex - 12}" y="95" width="24" height="18" rx="5"/><rect x="${100 + ex - 12}" y="95" width="24" height="18" rx="5"/></g><path d="M${100 - ex + 12} 102 H${100 + ex - 12}" stroke="${frame}" stroke-width="2.6"/><path d="M${100 - ex - 12} 102 L54 99 M${100 + ex + 12} 102 L146 99" stroke="${frame}" stroke-width="2.4"/>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200" role="img" aria-label="Profile picture">
<defs>
<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${bg1}"/><stop offset="1" stop-color="${bg2}"/></linearGradient>
<radialGradient id="glow" cx=".3" cy=".25" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<linearGradient id="sk" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${skinLight}"/><stop offset=".55" stop-color="${skin}"/><stop offset="1" stop-color="${skinDark}"/></linearGradient>
<linearGradient id="neck" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(skin, -0.24)}"/><stop offset=".5" stop-color="${shade(skin, -0.12)}"/><stop offset="1" stop-color="${skin}"/></linearGradient>
<clipPath id="c"><circle cx="100" cy="100" r="100"/></clipPath>
</defs>
<g clip-path="url(#c)">
<rect width="200" height="200" fill="url(#bg)"/><rect width="200" height="200" fill="url(#glow)"/>
${back.join("")}
${outfitSvg}
<path d="M84 136 L84 164 C92 172 108 172 116 164 L116 136 Z" fill="url(#neck)"/>
<ellipse cx="51" cy="110" rx="7" ry="11" fill="${skinDark}"/><ellipse cx="149" cy="110" rx="7" ry="11" fill="${skinDark}"/>
<ellipse cx="51.5" cy="110" rx="3.4" ry="6.5" fill="${shade(skin, -0.3)}" opacity=".6"/><ellipse cx="148.5" cy="110" rx="3.4" ry="6.5" fill="${shade(skin, -0.3)}" opacity=".6"/>
<path d="${face}" fill="url(#sk)"/>
<path d="M62 142 C74 160 126 160 138 142" stroke="${skinDark}" stroke-width="5" fill="none" opacity=".25" stroke-linecap="round"/>
${cheeks}
${facial}
${brows}
${eyes}
${nose}
${mouth}
${specs}
${front.join("")}
</g></svg>`;
}

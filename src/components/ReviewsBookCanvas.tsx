import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { GoogleReview } from '../data/clinicData';
import { detectSoftwareGl } from '../utils/webgl';
import { BRAND_LOGO_TRANSPARENT_URL } from './BrandLogo';

interface ReviewsBookCanvasProps {
  reviews: GoogleReview[];
  spreadIndex: number;
  isBookOpen: boolean;
  onToggleOpen?: () => void;
  onNextSpread?: () => void;
  onPrevSpread?: () => void;
}

const BOOK_TEX_W = 768;
const BOOK_TEX_H = 1024;

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

function drawCoverCanvas(
  ctx: CanvasRenderingContext2D,
  logoImage: HTMLImageElement | null
) {
  // Deep obsidian black leather cover gradient
  const grad = ctx.createLinearGradient(0, 0, BOOK_TEX_W, BOOK_TEX_H);
  grad.addColorStop(0, '#1B1B20');
  grad.addColorStop(0.5, '#111115');
  grad.addColorStop(1, '#08080A');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, BOOK_TEX_W, BOOK_TEX_H);

  // Subtle leather grain speckles
  ctx.fillStyle = 'rgba(229, 184, 75, 0.03)';
  for (let i = 0; i < 1600; i++) {
    const x = (i * 197) % BOOK_TEX_W;
    const y = (i * 313) % BOOK_TEX_H;
    ctx.fillRect(x, y, 2, 2);
  }

  // Embossed double metallic gold frame
  ctx.strokeStyle = 'rgba(229, 184, 75, 0.85)';
  ctx.lineWidth = 4;
  ctx.strokeRect(46, 46, BOOK_TEX_W - 92, BOOK_TEX_H - 92);

  ctx.strokeStyle = 'rgba(229, 184, 75, 0.42)';
  ctx.lineWidth = 2;
  ctx.strokeRect(64, 64, BOOK_TEX_W - 128, BOOK_TEX_H - 128);

  const cx = BOOK_TEX_W / 2;
  const cy = 368;

  // Subtle warm gold embossed halo directly on black leather (no white square box)
  const halo = ctx.createRadialGradient(cx, cy, 40, cx, cy, 240);
  halo.addColorStop(0, 'rgba(229, 184, 75, 0.24)');
  halo.addColorStop(0.55, 'rgba(229, 184, 75, 0.08)');
  halo.addColorStop(1, 'rgba(229, 184, 75, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(cx - 250, cy - 250, 500, 500);

  if (logoImage && logoImage.naturalWidth > 0 && logoImage.naturalHeight > 0) {
    const maxW = 400;
    const maxH = 400;
    const aspect = logoImage.naturalWidth / logoImage.naturalHeight;
    let drawW = maxW;
    let drawH = maxW / aspect;
    if (drawH > maxH) {
      drawH = maxH;
      drawW = maxH * aspect;
    }
    const drawX = cx - drawW / 2;
    const drawY = cy - drawH / 2;

    // Crisp circular ivory medallion inside the gold ring so dark tagline stays legible on black leather
    ctx.save();
    ctx.shadowColor = 'rgba(229, 184, 75, 0.42)';
    ctx.shadowBlur = 22;
    ctx.fillStyle = '#FFFDF8';
    ctx.beginPath();
    ctx.ellipse(
      drawX + drawW * 0.5125,
      drawY + drawH * 0.515,
      drawW * 0.398,
      drawH * 0.435,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = 10;
    ctx.drawImage(logoImage, drawX, drawY, drawW, drawH);
    ctx.restore();
  } else {
    ctx.fillStyle = '#F4D57B';
    ctx.textAlign = 'center';
    ctx.font = '700 42px Georgia, serif';
    ctx.fillText('SAVE THE PAWS', cx, cy + 12);
  }

  // Horizontal metallic gold rule
  ctx.strokeStyle = 'rgba(229, 184, 75, 0.65)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cx - 140, 640);
  ctx.lineTo(cx + 140, 640);
  ctx.stroke();

  // Embossed Gold Foil Subtitles
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
  ctx.font = '700 32px Georgia, serif';
  ctx.fillText('VERIFIED GUESTBOOK', cx, 706);
  ctx.fillStyle = '#F4D57B';
  ctx.fillText('VERIFIED GUESTBOOK', cx, 702);

  ctx.fillStyle = 'rgba(229, 184, 75, 0.82)';
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillText('SANTOSHPUR · KOLKATA', cx, 754);
}

function createCoverTexture(maxAnisotropy: number): {
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  redraw: (logoImage: HTMLImageElement | null) => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = BOOK_TEX_W;
  canvas.height = BOOK_TEX_H;
  const ctx = canvas.getContext('2d')!;

  drawCoverCanvas(ctx, null);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;

  const redraw = (logoImage: HTMLImageElement | null) => {
    drawCoverCanvas(ctx, logoImage);
    texture.needsUpdate = true;
  };

  return { canvas, texture, redraw };
}

function createPaperEdgeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#EAE0CE';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(120, 92, 60, 0.16)' : 'rgba(255, 252, 245, 0.35)';
    ctx.fillRect(0, y, 256, 1.5);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createReviewPageTexture(
  review: GoogleReview,
  side: 'left' | 'right',
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = BOOK_TEX_W;
  canvas.height = BOOK_TEX_H;
  const ctx = canvas.getContext('2d')!;

  // Warm parchment paper surface (calibrated for ACESFilmic lighting so ink stays crisp)
  ctx.fillStyle = '#EFE6D6';
  ctx.fillRect(0, 0, BOOK_TEX_W, BOOK_TEX_H);

  // Spine crease vignette (darker along inner edge)
  const gutterGrad =
    side === 'left'
      ? ctx.createLinearGradient(BOOK_TEX_W - 150, 0, BOOK_TEX_W, 0)
      : ctx.createLinearGradient(0, 0, 150, 0);
  if (side === 'left') {
    gutterGrad.addColorStop(0, 'rgba(35, 22, 10, 0)');
    gutterGrad.addColorStop(0.75, 'rgba(35, 22, 10, 0.08)');
    gutterGrad.addColorStop(1, 'rgba(35, 22, 10, 0.24)');
  } else {
    gutterGrad.addColorStop(0, 'rgba(35, 22, 10, 0.24)');
    gutterGrad.addColorStop(0.25, 'rgba(35, 22, 10, 0.08)');
    gutterGrad.addColorStop(1, 'rgba(35, 22, 10, 0)');
  }
  ctx.fillStyle = gutterGrad;
  ctx.fillRect(0, 0, BOOK_TEX_W, BOOK_TEX_H);

  // Outer faint gold border hairline
  ctx.strokeStyle = 'rgba(196, 150, 44, 0.48)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(42, 42, BOOK_TEX_W - 84, BOOK_TEX_H - 84);

  const marginX = side === 'left' ? 76 : 92;
  const contentWidth = BOOK_TEX_W - 168;

  // Top Header Label + NO page numbers (explicit user requirement)
  ctx.fillStyle = '#7D5812';
  ctx.font = '700 21px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('GOOGLE REVIEW', marginX, 108);

  // Subtle horizontal divider below header
  ctx.strokeStyle = 'rgba(196, 150, 44, 0.42)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(marginX, 130);
  ctx.lineTo(marginX + contentWidth, 130);
  ctx.stroke();

  // 5 Stars
  const starY = 182;
  for (let i = 0; i < review.rating; i++) {
    const sx = marginX + 14 + i * 36;
    ctx.fillStyle = '#C98F1B';
    ctx.beginPath();
    for (let p = 0; p < 5; p++) {
      const outerAngle = (p * 2 * Math.PI) / 5 - Math.PI / 2;
      const innerAngle = outerAngle + Math.PI / 5;
      const ox = sx + Math.cos(outerAngle) * 14;
      const oy = starY + Math.sin(outerAngle) * 14;
      const ix = sx + Math.cos(innerAngle) * 6;
      const iy = starY + Math.sin(innerAngle) * 6;
      if (p === 0) ctx.moveTo(ox, oy);
      else ctx.lineTo(ox, oy);
      ctx.lineTo(ix, iy);
    }
    ctx.closePath();
    ctx.fill();
  }

  // Oversized Quote Glyph
  ctx.fillStyle = 'rgba(196, 150, 44, 0.42)';
  ctx.font = '700 108px Georgia, serif';
  ctx.fillText('“', marginX - 6, 286);

  // Verbatim Review Copy
  const cleanLength = review.text.length;
  const fontSize = cleanLength > 130 ? 33 : cleanLength > 75 ? 38 : 44;
  const lineHeight = Math.round(fontSize * 1.46);

  ctx.fillStyle = '#111114';
  ctx.font = `600 ${fontSize}px Georgia, serif`;
  const lines = wrapTextLines(ctx, review.text, contentWidth);

  let textY = 338;
  for (const line of lines.slice(0, 9)) {
    ctx.fillText(line, marginX, textY);
    textY += lineHeight;
  }

  // Bottom Reviewer Footer
  const footerY = 890;
  ctx.strokeStyle = 'rgba(196, 150, 44, 0.34)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(marginX, footerY - 52);
  ctx.lineTo(marginX + contentWidth, footerY - 52);
  ctx.stroke();

  const initials = review.reviewer
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  // Black & gold avatar medallion
  const avX = marginX + 34;
  const avY = footerY + 4;
  ctx.beginPath();
  ctx.arc(avX, avY, 34, 0, Math.PI * 2);
  ctx.fillStyle = '#111115';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#D4AF37';
  ctx.stroke();

  ctx.fillStyle = '#F4D57B';
  ctx.font = '700 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(initials, avX, avY + 1);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#111114';
  ctx.font = '700 25px system-ui, sans-serif';
  ctx.fillText(review.reviewer.toUpperCase(), marginX + 86, footerY - 2);

  ctx.fillStyle = '#7D5812';
  ctx.font = '600 19px system-ui, sans-serif';
  ctx.fillText('Verified Pet Parent · 5★', marginX + 86, footerY + 28);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

function createCurvedPageGeometry(
  width: number,
  height: number,
  side: 'left' | 'right'
): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 18, 4);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i); // -width/2 .. +width/2
    const u = (x + width / 2) / width; // 0..1 across page
    // Left page has spine on right (u=1); Right page has spine on left (u=0)
    const distFromSpine = side === 'left' ? 1 - u : u;
    const arch = Math.sin(distFromSpine * Math.PI) * 0.085;
    pos.setZ(i, arch);
  }
  geo.computeVertexNormals();
  return geo;
}

export const ReviewsBookCanvas: React.FC<ReviewsBookCanvasProps> = ({
  reviews,
  spreadIndex,
  isBookOpen,
  onToggleOpen,
  onNextSpread,
  onPrevSpread,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [stageActivated, setStageActivated] = useState(false);

  const stateRef = useRef({
    spreadIndex,
    isBookOpen,
    onToggleOpen,
    onNextSpread,
    onPrevSpread,
  });

  useEffect(() => {
    stateRef.current = {
      spreadIndex,
      isBookOpen,
      onToggleOpen,
      onNextSpread,
      onPrevSpread,
    };
  }, [spreadIndex, isBookOpen, onToggleOpen, onNextSpread, onPrevSpread]);

  const requestSceneUpdateRef = useRef<((targetSpread: number, open: boolean) => void) | null>(
    null
  );

  useEffect(() => {
    requestSceneUpdateRef.current?.(spreadIndex, isBookOpen);
  }, [spreadIndex, isBookOpen]);

  useEffect(() => {
    if (stageActivated) return;
    const container = mountRef.current;
    if (!container) return;

    const checkNearViewport = () => {
      const rect = container.getBoundingClientRect();
      const vh = window.innerHeight || 900;
      if (rect.top < vh + 300 && rect.bottom > -300) {
        setStageActivated(true);
        return true;
      }
      return false;
    };

    if (checkNearViewport()) return;

    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              if (entries.some((entry) => entry.isIntersecting)) {
                setStageActivated(true);
                observer?.disconnect();
              }
            },
            { rootMargin: '300px 0px', threshold: 0 }
          )
        : null;
    observer?.observe(container);

    const onScroll = () => {
      if (checkNearViewport()) {
        observer?.disconnect();
        window.removeEventListener('scroll', onScroll);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      observer?.disconnect();
      window.removeEventListener('scroll', onScroll);
    };
  }, [stageActivated]);

  useEffect(() => {
    if (!stageActivated) return;
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = container.clientWidth || 720;
    const height = container.clientHeight || 430;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.88;
    renderer.setPixelRatio(isSoftwareGl ? 0.75 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    if (!isSoftwareGl) {
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      scene.environment = pmremGenerator.fromScene(roomEnv, 0.04).texture;
      roomEnv.dispose();
      pmremGenerator.dispose();
    }

    const aspect = width / height;
    const camera = new THREE.PerspectiveCamera(34, aspect, 0.1, 40);
    const camZ =
      aspect < 1.55
        ? Math.max(6.15, Math.min(7.85, 6.45 / Math.max(aspect, 0.78)))
        : 6.15;
    camera.position.set(0, 0.98, camZ);
    camera.lookAt(0, -0.1, 0);

    // Balanced studio lighting so dark leather gleams and parchment ink remains razor-sharp
    const hemi = new THREE.HemisphereLight(0xf6f0e4, 0x3b2a19, 0.55);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 0.82);
    keyLight.position.set(2.8, 5.2, 4.6);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -3;
      keyLight.shadow.camera.right = 3;
      keyLight.shadow.camera.top = 3;
      keyLight.shadow.camera.bottom = -3;
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xe6cfb0, 0.42);
    rimLight.position.set(-3.2, 2.2, -3.5);
    scene.add(rimLight);

    const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);

    // Pre-generate crisp textures for all 10 reviews + cover + paper stack
    const coverAsset = createCoverTexture(maxAnisotropy);
    const coverTexture = coverAsset.texture;
    const paperEdgeTexture = createPaperEdgeTexture(maxAnisotropy);
    const totalSpreads = Math.ceil(reviews.length / 2);
    const leftTextures: THREE.CanvasTexture[] = [];
    const rightTextures: THREE.CanvasTexture[] = [];

    for (let s = 0; s < totalSpreads; s++) {
      const leftRev = reviews[(s * 2) % reviews.length];
      const rightRev = reviews[(s * 2 + 1) % reviews.length];
      leftTextures.push(createReviewPageTexture(leftRev, 'left', maxAnisotropy));
      rightTextures.push(createReviewPageTexture(rightRev, 'right', maxAnisotropy));
    }

    // Root lectern + book stage
    const stageGroup = new THREE.Group();
    scene.add(stageGroup);

    // Lectern Pedestal Stand (Obsidian Black & Metallic Gold)
    const lecternGroup = new THREE.Group();
    stageGroup.add(lecternGroup);

    const standDarkMat = new THREE.MeshStandardMaterial({
      color: 0x121216,
      roughness: 0.36,
      metalness: 0.62,
    });
    const brassMat = new THREE.MeshPhysicalMaterial({
      color: 0xe5b84b,
      roughness: 0.22,
      metalness: 0.9,
      anisotropy: 0.65,
    });
    const leatherMat = new THREE.MeshStandardMaterial({
      color: 0x111115,
      roughness: 0.68,
      metalness: 0.08,
    });
    const paperBlockMat = new THREE.MeshStandardMaterial({
      map: paperEdgeTexture,
      roughness: 0.85,
      metalness: 0.02,
    });

    // Pedestal base disc + metallic gold rim grounded cleanly against #09090B stage
    const floorDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.16, 1.22, 0.035, 48),
      standDarkMat
    );
    floorDisc.position.set(0, -1.56, -0.15);
    lecternGroup.add(floorDisc);

    const floorRim = new THREE.Mesh(
      new THREE.TorusGeometry(1.17, 0.015, 10, 48),
      brassMat
    );
    floorRim.rotation.x = Math.PI / 2;
    floorRim.position.set(0, -1.54, -0.15);
    lecternGroup.add(floorRim);

    const pedestalStem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.16, 1.28, 28),
      standDarkMat
    );
    pedestalStem.position.set(0, -0.92, -0.18);
    lecternGroup.add(pedestalStem);

    const pedestalCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.21, 0.075, 28),
      brassMat
    );
    pedestalCollar.position.set(0, -0.32, -0.18);
    lecternGroup.add(pedestalCollar);

    // Angled Book Cradle Group
    const bookTiltGroup = new THREE.Group();
    bookTiltGroup.position.set(0, 0.28, 0);
    bookTiltGroup.rotation.x = -0.32;
    stageGroup.add(bookTiltGroup);

    // Lectern Shelf Tray + Brass Lip resting just behind/under the book
    const shelfGroup = new THREE.Group();
    bookTiltGroup.add(shelfGroup);

    const shelfBoard = new THREE.Mesh(
      new THREE.BoxGeometry(3.85, 2.38, 0.07),
      standDarkMat
    );
    shelfBoard.position.set(0, -0.02, -0.13);
    shelfGroup.add(shelfBoard);

    const shelfLip = new THREE.Mesh(
      new THREE.BoxGeometry(3.9, 0.09, 0.28),
      standDarkMat
    );
    shelfLip.position.set(0, -1.19, -0.02);
    shelfGroup.add(shelfLip);

    const brassTrim = new THREE.Mesh(
      new THREE.BoxGeometry(3.91, 0.025, 0.29),
      brassMat
    );
    brassTrim.position.set(0, -1.14, -0.02);
    shelfGroup.add(brassTrim);

    // Book Dimensions
    const pageW = 1.66;
    const pageH = 2.12;
    const coverW = 1.74;
    const coverH = 2.22;

    // Right Back Board (stationary base of open book)
    const rightCover = new THREE.Mesh(
      new THREE.BoxGeometry(coverW, coverH, 0.055),
      leatherMat
    );
    rightCover.position.set(coverW / 2 + 0.02, 0, -0.065);
    bookTiltGroup.add(rightCover);

    // Brass corner protectors on Right Cover
    const cornerGeo = new THREE.BoxGeometry(0.14, 0.14, 0.068);
    const rCornerTop = new THREE.Mesh(cornerGeo, brassMat);
    rCornerTop.position.set(coverW + 0.02 - 0.05, coverH / 2 - 0.05, -0.065);
    bookTiltGroup.add(rCornerTop);
    const rCornerBot = new THREE.Mesh(cornerGeo, brassMat);
    rCornerBot.position.set(coverW + 0.02 - 0.05, -coverH / 2 + 0.05, -0.065);
    bookTiltGroup.add(rCornerBot);

    // Right Page Block (thick stacked paper sandwiched cleanly between closed covers)
    const rightStack = new THREE.Mesh(
      new THREE.BoxGeometry(pageW, pageH, 0.06),
      paperBlockMat
    );
    rightStack.position.set(pageW / 2 + 0.02, 0, -0.008);
    bookTiltGroup.add(rightStack);

    // Right Open Page Mesh
    const rightPageGeo = createCurvedPageGeometry(pageW, pageH, 'right');
    const rightPageMat = new THREE.MeshStandardMaterial({
      map: rightTextures[0],
      roughness: 0.88,
      metalness: 0.0,
    });
    const rightPageMesh = new THREE.Mesh(rightPageGeo, rightPageMat);
    rightPageMesh.position.set(pageW / 2 + 0.02, 0, 0.026);
    bookTiltGroup.add(rightPageMesh);

    // Spine Center Bar & Hanging Silk Ribbon Bookmark
    const spineMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, coverH, 16),
      leatherMat
    );
    spineMesh.position.set(0, 0, -0.02);
    bookTiltGroup.add(spineMesh);

    const ribbonGeo = new THREE.PlaneGeometry(0.09, 0.56);
    const ribbonMat = new THREE.MeshStandardMaterial({
      color: 0xe5b84b,
      roughness: 0.4,
      metalness: 0.35,
      side: THREE.DoubleSide,
    });
    const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
    ribbonMesh.position.set(0, -coverH / 2 - 0.18, 0.04);
    ribbonMesh.rotation.z = 0.08;
    bookTiltGroup.add(ribbonMesh);

    // Left Hinged Cover Group (pivots at x=0 from closed cover [0] to open flat [-Math.PI])
    const leftCoverPivot = new THREE.Group();
    leftCoverPivot.position.set(0, 0, -0.01);
    bookTiltGroup.add(leftCoverPivot);

    // Closed-state Front Cover (visible when closed -> faces +Z at rotY=0; swings to -PI to sit on left!)
    const frontCoverMaterials = [
      leatherMat,
      leatherMat,
      leatherMat,
      leatherMat,
      new THREE.MeshStandardMaterial({
        map: coverTexture,
        roughness: 0.55,
        metalness: 0.14,
      }),
      leatherMat,
    ];
    const frontCoverBoard = new THREE.Mesh(
      new THREE.BoxGeometry(coverW, coverH, 0.055),
      frontCoverMaterials
    );
    frontCoverBoard.position.set(coverW / 2 + 0.02, 0, 0.055);
    leftCoverPivot.add(frontCoverBoard);

    // Brass corners on Front Cover
    const fCornerTop = new THREE.Mesh(cornerGeo, brassMat);
    fCornerTop.position.set(coverW + 0.02 - 0.05, coverH / 2 - 0.05, 0.055);
    leftCoverPivot.add(fCornerTop);
    const fCornerBot = new THREE.Mesh(cornerGeo, brassMat);
    fCornerBot.position.set(coverW + 0.02 - 0.05, -coverH / 2 + 0.05, 0.055);
    leftCoverPivot.add(fCornerBot);

    // Left Inner Paper Stack & Left Open Page attached inside leftCoverPivot
    const leftStack = new THREE.Mesh(
      new THREE.BoxGeometry(pageW, pageH, 0.06),
      paperBlockMat
    );
    leftStack.position.set(pageW / 2 + 0.02, 0, 0.002);
    leftCoverPivot.add(leftStack);

    const leftPageGeo = createCurvedPageGeometry(pageW, pageH, 'left');
    const leftPageMat = new THREE.MeshStandardMaterial({
      map: leftTextures[0],
      roughness: 0.88,
      metalness: 0.0,
    });
    const leftPageMesh = new THREE.Mesh(leftPageGeo, leftPageMat);
    // Flip to face viewer when leftCoverPivot rotates -Math.PI
    leftPageMesh.rotation.y = Math.PI;
    leftPageMesh.position.set(pageW / 2 + 0.02, 0, -0.03);
    leftCoverPivot.add(leftPageMesh);

    // Animated Turning Leaf (for smooth curved 3D page turns between spreads)
    const leafGeoBase = new THREE.PlaneGeometry(pageW, pageH, 20, 4);
    const leafBasePos = leafGeoBase.attributes.position.array.slice() as Float32Array;
    const leafFrontMat = new THREE.MeshStandardMaterial({
      map: rightTextures[0],
      roughness: 0.86,
      side: THREE.FrontSide,
    });
    const leafBackMat = new THREE.MeshStandardMaterial({
      map: leftTextures[0],
      roughness: 0.86,
      side: THREE.FrontSide,
    });

    const leafPivot = new THREE.Group();
    leafPivot.position.set(0.01, 0, 0.105);
    leafPivot.visible = false;
    bookTiltGroup.add(leafPivot);

    const leafFrontMesh = new THREE.Mesh(leafGeoBase, leafFrontMat);
    leafFrontMesh.position.set(pageW / 2 + 0.01, 0, 0);
    leafPivot.add(leafFrontMesh);

    const leafBackGeo = leafGeoBase.clone();
    const leafBackMesh = new THREE.Mesh(leafBackGeo, leafBackMat);
    leafBackMesh.position.set(pageW / 2 + 0.01, 0, -0.002);
    leafBackMesh.rotation.y = Math.PI;
    leafPivot.add(leafBackMesh);

    // Animation State
    let openProgress = stateRef.current.isBookOpen ? 1 : 0;
    let targetOpen = stateRef.current.isBookOpen ? 1 : 0;
    let displayedSpread = stateRef.current.spreadIndex % totalSpreads;

    let turning = false;
    let turnProgress = 0;
    let turnDirection: 1 | -1 = 1;
    let pendingSpread = displayedSpread;

    let pointerHoverX = 0;
    let pointerHoverY = 0;

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();
    let disposed = false;

    const applyPageCurl = (progress: number) => {
      const posAttr = leafGeoBase.attributes.position;
      const backPosAttr = leafBackGeo.attributes.position;
      const curlAmp = Math.sin(progress * Math.PI) * 0.24;
      for (let i = 0; i < posAttr.count; i++) {
        const bx = leafBasePos[i * 3];
        const by = leafBasePos[i * 3 + 1];
        const u = (bx + pageW / 2) / pageW;
        const z = Math.sin(u * Math.PI) * (0.085 + curlAmp);
        posAttr.setXYZ(i, bx, by, z);
        backPosAttr.setXYZ(i, bx, by, z);
      }
      posAttr.needsUpdate = true;
      backPosAttr.needsUpdate = true;
    };

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 24);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 32);
      }
    };

    const stepAndRender = () => {
      if (disposed) return;
      renderDirty = false;
      const now = performance.now();
      const maxDt = isSoftwareGl ? 0.22 : 0.05;
      const dt = Math.min((now - lastTime) / 1000, maxDt);
      lastTime = now;

      let needsMore = false;

      // Smoothly open/close cover
      if (Math.abs(targetOpen - openProgress) > 0.002) {
        openProgress = THREE.MathUtils.damp(openProgress, targetOpen, 6.5, dt);
        needsMore = true;
      } else {
        openProgress = targetOpen;
      }

      // Position book and lectern shelf so both closed cover and open spread stay centered on pedestal
      bookTiltGroup.position.x = THREE.MathUtils.lerp(-coverW * 0.5, 0, openProgress);
      leftCoverPivot.rotation.y = -openProgress * Math.PI;
      shelfGroup.position.x = THREE.MathUtils.lerp(coverW * 0.5 + 0.02, 0, openProgress);
      shelfGroup.scale.x = THREE.MathUtils.lerp(0.52, 1, openProgress);
      rightPageMesh.visible = openProgress > 0.16;
      leftStack.visible = openProgress > 0.25;
      leftPageMesh.visible = openProgress > 0.35;

      // Advance active page turn animation
      if (turning) {
        turnProgress += dt * 1.9;
        if (turnProgress >= 1) {
          turning = false;
          turnProgress = 0;
          leafPivot.visible = false;
          displayedSpread = pendingSpread;
          leftPageMat.map = leftTextures[displayedSpread];
          leftPageMat.needsUpdate = true;
          rightPageMat.map = rightTextures[displayedSpread];
          rightPageMat.needsUpdate = true;
        } else {
          const angle =
            turnDirection === 1
              ? -turnProgress * Math.PI
              : -(1 - turnProgress) * Math.PI;
          leafPivot.rotation.y = angle;
          applyPageCurl(turnProgress);
          needsMore = true;
        }
      }

      // Subtle tilt follow
      const targetStageRotY = pointerHoverX * 0.08;
      const targetStageRotX = pointerHoverY * 0.04;
      if (
        Math.abs(stageGroup.rotation.y - targetStageRotY) > 0.001 ||
        Math.abs(stageGroup.rotation.x - targetStageRotX) > 0.001
      ) {
        stageGroup.rotation.y = THREE.MathUtils.damp(stageGroup.rotation.y, targetStageRotY, 7, dt);
        stageGroup.rotation.x = THREE.MathUtils.damp(stageGroup.rotation.x, targetStageRotX, 7, dt);
        needsMore = true;
      }

      renderer.render(scene, camera);

      const finishFrame = () => {
        renderBusy = false;
        if (needsMore || renderDirty) {
          scheduleFrame();
        }
      };

      if (isSoftwareGl && needsMore) {
        afterDraw(finishFrame);
      } else {
        finishFrame();
      }
    };

    const scheduleFrame = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(stepAndRender);
    };

    requestSceneUpdateRef.current = (nextSpread: number, nextOpen: boolean) => {
      const wasIdle =
        !renderBusy &&
        !turning &&
        Math.abs(targetOpen - openProgress) <= 0.002;

      targetOpen = nextOpen ? 1 : 0;
      const wrapped = ((nextSpread % totalSpreads) + totalSpreads) % totalSpreads;

      // Commit any in-flight page turn so rapid clicks/swipes chain forward smoothly
      if (turning) {
        displayedSpread = pendingSpread;
        leftPageMat.map = leftTextures[displayedSpread];
        rightPageMat.map = rightTextures[displayedSpread];
        leftPageMat.needsUpdate = true;
        rightPageMat.needsUpdate = true;
      }

      if (wrapped !== displayedSpread && nextOpen) {
        const diff = (wrapped - displayedSpread + totalSpreads) % totalSpreads;
        turnDirection = diff <= totalSpreads / 2 ? 1 : -1;
        pendingSpread = wrapped;
        turning = true;
        turnProgress = 0;
        leafPivot.visible = true;

        if (turnDirection === 1) {
          // Turning forward: outgoing right page on front, incoming left page on back
          leafFrontMat.map = rightTextures[displayedSpread];
          leafBackMat.map = leftTextures[wrapped];
          rightPageMat.map = rightTextures[wrapped];
          leftPageMat.map = leftTextures[displayedSpread];
        } else {
          // Turning backward: outgoing left page on back, incoming right page on front
          leafBackMat.map = leftTextures[displayedSpread];
          leafFrontMat.map = rightTextures[wrapped];
          leftPageMat.map = leftTextures[wrapped];
          rightPageMat.map = rightTextures[displayedSpread];
        }
        leafFrontMat.needsUpdate = true;
        leafBackMat.needsUpdate = true;
        leftPageMat.needsUpdate = true;
        rightPageMat.needsUpdate = true;
      } else if (wrapped !== displayedSpread) {
        turning = false;
        leafPivot.visible = false;
        displayedSpread = wrapped;
        leftPageMat.map = leftTextures[wrapped];
        rightPageMat.map = rightTextures[wrapped];
        leftPageMat.needsUpdate = true;
        rightPageMat.needsUpdate = true;
      }

      if (wasIdle) {
        lastTime = performance.now();
      }
      scheduleFrame();
    };

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || 720;
      const h = container.clientHeight || 430;
      const aspectNext = w / h;
      camera.aspect = aspectNext;
      camera.position.z =
        aspectNext < 1.55
          ? Math.max(6.15, Math.min(7.85, 6.45 / Math.max(aspectNext, 0.78)))
          : 6.15;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      scheduleFrame();
    };

    let swipeActive = false;
    let swipeStartX = 0;
    let swipeStartY = 0;
    let suppressNextClick = false;

    const handlePointerDown = (e: PointerEvent) => {
      swipeActive = true;
      swipeStartX = e.clientX;
      swipeStartY = e.clientY;
    };

    const handlePointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      pointerHoverX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      pointerHoverY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      scheduleFrame();
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (!swipeActive) return;
      swipeActive = false;
      const dx = e.clientX - swipeStartX;
      const dy = e.clientY - swipeStartY;
      if (Math.abs(dx) >= 28 && Math.abs(dx) > Math.abs(dy) * 0.85) {
        suppressNextClick = true;
        window.setTimeout(() => {
          suppressNextClick = false;
        }, 120);
        const { onPrevSpread: prevFn, onNextSpread: nextFn } = stateRef.current;
        if (dx < 0) {
          nextFn?.();
        } else {
          prevFn?.();
        }
      }
    };

    const handlePointerCancel = () => {
      swipeActive = false;
    };

    const handlePointerLeave = () => {
      pointerHoverX = 0;
      pointerHoverY = 0;
      scheduleFrame();
    };

    const handleClick = (e: MouseEvent) => {
      if (suppressNextClick) {
        suppressNextClick = false;
        return;
      }
      const { isBookOpen: openNow, onToggleOpen: toggleFn, onPrevSpread: prevFn, onNextSpread: nextFn } = stateRef.current;
      if (!openNow) {
        toggleFn?.();
        return;
      }
      const rect = container.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / rect.width;
      if (relX < 0.48) {
        prevFn?.();
      } else {
        nextFn?.();
      }
    };

    window.addEventListener('resize', handleResize);
    container.addEventListener('pointerdown', handlePointerDown);
    container.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);
    container.addEventListener('pointerleave', handlePointerLeave);
    container.addEventListener('click', handleClick);

    // Load transparent Save The Paws business logo onto black embossed cover
    const logoImg = new Image();
    logoImg.onload = () => {
      if (disposed) return;
      coverAsset.redraw(logoImg);
      scheduleFrame();
    };
    logoImg.src = BRAND_LOGO_TRANSPARENT_URL;

    // Initial render synced with current spread/open state
    requestSceneUpdateRef.current(stateRef.current.spreadIndex, stateRef.current.isBookOpen);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      container.removeEventListener('pointerdown', handlePointerDown);
      container.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
      container.removeEventListener('pointerleave', handlePointerLeave);
      container.removeEventListener('click', handleClick);

      coverTexture.dispose();
      paperEdgeTexture.dispose();
      leftTextures.forEach((t) => t.dispose());
      rightTextures.forEach((t) => t.dispose());

      stageGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });

      if (scene.environment) scene.environment.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [stageActivated, reviews]);

  return (
    <div
      ref={mountRef}
      data-testid="reviews-book-canvas"
      data-open={String(isBookOpen)}
      data-spread={String(spreadIndex)}
      aria-label="Interactive 3D Pet Parent Reviews hardcover book on lectern stand — click or swipe left or right to turn pages"
      className="h-[460px] sm:h-[420px] md:h-[430px] w-full max-w-[820px] select-none touch-pan-y cursor-grab active:cursor-grabbing"
    />
  );
};

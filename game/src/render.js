// Scrapyard Tumble — everything the player sees.
//
// Canvas 2D, drawn fresh every frame: a junkyard backdrop (sky gradient,
// crane silhouettes, scrap piles), the ground and platforms, every part with
// a material look (wood-grain beams, riveted crates, rubber wheels), strain
// colouring on beams so a structure about to fail reads at a glance, impact
// particles and dust, floating score text, screen shake, and the always-on
// toolbar and top bar so a screenshot always shows the game is a builder.
import { GROUND_Y, TOOLBAR_WIDTH, VIEW, WALL_LEFT } from './config.js';
import { TOOLS } from './input.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_WIN = 'win';

const SKY_TOP = '#2b3a55';
const SKY_BOTTOM = '#7d90a8';
const TOOLBAR_BG = '#23272e';
const TOOLBAR_EDGE = '#3a4150';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  let shakeMagnitude = 0;
  let shakeX = 0;
  let shakeY = 0;

  function addShake(amount) {
    shakeMagnitude = Math.min(18, shakeMagnitude + amount);
  }

  function strainColor(strain, breakStrain) {
    const ratio = Math.max(0, Math.min(1, strain / (breakStrain * 0.85)));
    if (ratio < 0.5) return '#d9a45b';
    if (ratio < 0.8) return '#e0a13c';
    return '#e05252';
  }

  function drawBackdrop() {
    const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    sky.addColorStop(0, SKY_TOP);
    sky.addColorStop(0.7, SKY_BOTTOM);
    sky.addColorStop(1, '#8d8578');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // Distant crane silhouettes.
    ctx.fillStyle = 'rgba(30, 38, 52, 0.55)';
    ctx.fillRect(180, 180, 14, 380);
    ctx.fillRect(180, 180, 260, 12);
    ctx.fillRect(400, 192, 10, 16);
    ctx.fillRect(980, 150, 12, 420);
    ctx.fillRect(980, 150, 200, 10);
    ctx.beginPath();
    ctx.moveTo(980, 160);
    ctx.lineTo(1050, 260);
    ctx.lineTo(1062, 260);
    ctx.lineTo(992, 160);
    ctx.closePath();
    ctx.fill();
    // Sun and clouds.
    ctx.fillStyle = 'rgba(242, 200, 90, 0.9)';
    ctx.beginPath();
    ctx.arc(1120, 90, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    for (const [x, y, w] of [[300, 110, 150], [700, 80, 190], [950, 200, 130]]) {
      ctx.beginPath();
      ctx.ellipse(x, y, w / 2, 16, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Scrap piles along the floor.
    ctx.fillStyle = 'rgba(52, 48, 44, 0.8)';
    ctx.beginPath();
    ctx.moveTo(130, GROUND_Y);
    ctx.lineTo(180, 600);
    ctx.lineTo(260, 620);
    ctx.lineTo(320, GROUND_Y);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(1180, GROUND_Y);
    ctx.lineTo(1210, 610);
    ctx.lineTo(1250, GROUND_Y);
    ctx.closePath();
    ctx.fill();
  }

  function drawGround(segments) {
    ctx.fillStyle = '#5d5347';
    ctx.fillRect(WALL_LEFT, GROUND_Y, VIEW.width - WALL_LEFT, VIEW.height - GROUND_Y);
    ctx.fillStyle = '#6e6355';
    ctx.fillRect(WALL_LEFT, GROUND_Y, VIEW.width - WALL_LEFT, 6);
    // Floor bolts and cracks.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    for (let x = 160; x < VIEW.width; x += 90) {
      ctx.beginPath();
      ctx.arc(x, GROUND_Y + 34, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const s of segments) {
      ctx.strokeStyle = '#4a4238';
      ctx.lineWidth = s.thickness;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
      ctx.strokeStyle = '#7a6f5e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1 - s.thickness / 2 + 2);
      ctx.lineTo(s.x2, s.y2 - s.thickness / 2 + 2);
      ctx.stroke();
    }
  }

  function drawBeam(link) {
    const { a, b } = link;
    ctx.strokeStyle = strainColor(link.strain, link.breakStrain);
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(90, 60, 20, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    // Bolt heads at both ends.
    ctx.fillStyle = '#3a2c17';
    for (const p of [a, b]) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawRope(link) {
    const { a, b } = link;
    // A rope sags: draw it as a shallow curve.
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2 + Math.hypot(b.x - a.x, b.y - a.y) * 0.06;
    ctx.strokeStyle = '#d8cfc0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo(mx, my, b.x, b.y);
    ctx.stroke();
  }

  function drawBall(p, color) {
    const grad = ctx.createRadialGradient(p.x - 5, p.y - 6, 3, p.x, p.y, p.radius);
    grad.addColorStop(0, '#ff8a7a');
    grad.addColorStop(1, color);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function drawWheel(p) {
    ctx.fillStyle = '#2b2b2b';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8d8d8d';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d8d8d8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + Math.cos(p.x * 0.05) * p.radius, p.y + Math.sin(p.x * 0.05) * p.radius);
    ctx.stroke();
  }

  function drawCrate(part) {
    const pts = part.particles;
    // A crate whose corners have been knocked far apart is wreckage, not a
    // box: draw its corners as debris chunks instead of a stretched quad.
    const size = part.size ?? 44;
    let distorted = false;
    for (let i = 0; i < 4; i += 1) {
      const a = pts[i];
      const b = pts[(i + 1) % 4];
      if (Math.hypot(b.x - a.x, b.y - a.y) > size * 1.5) distorted = true;
    }
    if (distorted) {
      ctx.fillStyle = part.star ? '#f2b705' : '#8a6b46';
      for (const p of pts) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.x * 0.01);
        ctx.fillRect(-7, -7, 14, 14);
        ctx.restore();
      }
      return;
    }
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 4; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = part.star ? '#f2b705' : '#8a6b46';
    ctx.fill();
    ctx.strokeStyle = part.star ? '#8a6500' : '#4a3820';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Cross planks.
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(pts[2].x, pts[2].y);
    ctx.moveTo(pts[1].x, pts[1].y);
    ctx.lineTo(pts[3].x, pts[3].y);
    ctx.stroke();
    if (part.star && !part.scored) {
      const cx = (pts[0].x + pts[2].x) / 2;
      const cy = (pts[0].y + pts[2].y) / 2;
      drawStar(cx, cy, 12, '#fff3c4');
    }
  }

  function drawStar(x, y, radius, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const r = i % 2 === 0 ? radius : radius * 0.45;
      const angle = (i * Math.PI) / 5 - Math.PI / 2;
      const px = x + Math.cos(angle) * r;
      const py = y + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  function drawCart(part) {
    const [a, b, wl, wr] = part.particles;
    ctx.strokeStyle = '#4e9a51';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.strokeStyle = '#2f6b33';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    drawWheel(wl);
    drawWheel(wr);
    // A little flag on the cart so the player can spot their vehicle.
    ctx.strokeStyle = '#333';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(b.x, b.y - 26);
    ctx.stroke();
    ctx.fillStyle = '#e05252';
    ctx.beginPath();
    ctx.moveTo(b.x, b.y - 26);
    ctx.lineTo(b.x + 18, b.y - 20);
    ctx.lineTo(b.x, b.y - 14);
    ctx.closePath();
    ctx.fill();
  }

  function drawWrecking(part) {
    const [anchor, ball] = part.particles;
    const link = part.links[0];
    if (link) drawRope(link);
    // Crane rail, drawn at the anchor's height.
    ctx.fillStyle = '#33383f';
    ctx.fillRect(anchor.x - 60, anchor.y - 6, 120, 8);
    const grad = ctx.createRadialGradient(ball.x - 10, ball.y - 12, 4, ball.x, ball.y, ball.radius);
    grad.addColorStop(0, '#6a6a6a');
    grad.addColorStop(1, '#1c1c1c');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#888';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.radius - 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#c8c8c8';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('W', ball.x, ball.y + 5);
  }

  function drawParts(parts) {
    for (const part of parts) {
      if (part.kind === 'crate') drawCrate(part);
      else if (part.kind === 'cart') drawCart(part);
      else if (part.kind === 'wrecking') drawWrecking(part);
      else if (part.kind === 'ball') drawBall(part.particles[0], part.color);
      else if (part.kind === 'wheel') drawWheel(part.particles[0]);
      else if (part.kind === 'beam') drawBeam(part.links[0]);
      else if (part.kind === 'rope') drawRope(part.links[0]);
    }
    // Pinned joints read as sky-hooks.
    for (const part of parts) {
      for (const p of part.particles) {
        if (!p.pinned) continue;
        ctx.fillStyle = '#e8b23a';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#7a5a00';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }

  function drawParticles(list) {
    for (const pt of list) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawFloaters(list) {
    ctx.textAlign = 'center';
    for (const f of list) {
      ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
      ctx.font = 'bold 22px sans-serif';
      ctx.fillStyle = f.star ? '#ffd94d' : '#ffffff';
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawToolbar(tool, mouse, drag) {
    ctx.fillStyle = TOOLBAR_BG;
    ctx.fillRect(0, 0, TOOLBAR_WIDTH, VIEW.height);
    ctx.fillStyle = TOOLBAR_EDGE;
    ctx.fillRect(TOOLBAR_WIDTH - 2, 0, 2, VIEW.height);
    ctx.fillStyle = '#f2b705';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BUILD', TOOLBAR_WIDTH / 2, 24);
    TOOLS.forEach((t, i) => {
      const y = 44 + i * 74;
      const active = tool === t.id;
      ctx.fillStyle = active ? '#3d5a80' : '#2e333b';
      ctx.strokeStyle = active ? '#f2b705' : TOOLBAR_EDGE;
      ctx.lineWidth = active ? 3 : 1;
      roundRect(8, y, TOOLBAR_WIDTH - 16, 64, 8);
      ctx.fill();
      ctx.stroke();
      drawToolIcon(t.id, TOOLBAR_WIDTH / 2, y + 22);
      ctx.fillStyle = active ? '#ffffff' : '#c8cdd6';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(t.label, TOOLBAR_WIDTH / 2, y + 46);
      ctx.fillStyle = '#8a919e';
      ctx.font = '11px sans-serif';
      ctx.fillText(`[${t.key}]`, TOOLBAR_WIDTH / 2, y + 60);
    });
    // Drag preview: a ghost line from the drag start to the mouse.
    if (drag && (tool === 'beam' || tool === 'rope')) {
      ctx.strokeStyle = tool === 'beam' ? 'rgba(217, 164, 91, 0.8)' : 'rgba(216, 207, 192, 0.8)';
      ctx.lineWidth = tool === 'beam' ? 9 : 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(drag.x, drag.y);
      ctx.lineTo(mouse.x, mouse.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // Footer hints.
    ctx.fillStyle = '#8a919e';
    ctx.font = '11px sans-serif';
    ctx.fillText('W ball', TOOLBAR_WIDTH / 2, VIEW.height - 96);
    ctx.fillText('Q quake', TOOLBAR_WIDTH / 2, VIEW.height - 80);
    ctx.fillText('G gravity', TOOLBAR_WIDTH / 2, VIEW.height - 64);
    ctx.fillText('Space pause', TOOLBAR_WIDTH / 2, VIEW.height - 48);
    ctx.fillText('R reset', TOOLBAR_WIDTH / 2, VIEW.height - 32);
    ctx.fillText('L level', TOOLBAR_WIDTH / 2, VIEW.height - 16);
  }

  function drawToolIcon(id, x, y) {
    ctx.strokeStyle = '#e8e8e8';
    ctx.fillStyle = '#e8e8e8';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    if (id === 'beam') {
      ctx.beginPath();
      ctx.moveTo(x - 16, y + 8);
      ctx.lineTo(x + 16, y - 8);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x - 16, y + 8, 4, 0, Math.PI * 2);
      ctx.arc(x + 16, y - 8, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (id === 'ball' || id === 'wheel') {
      ctx.beginPath();
      ctx.arc(x, y, 12, 0, Math.PI * 2);
      ctx.fill();
      if (id === 'wheel') {
        ctx.fillStyle = '#2e333b';
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (id === 'crate') {
      ctx.strokeRect(x - 12, y - 12, 24, 24);
      ctx.beginPath();
      ctx.moveTo(x - 12, y - 12);
      ctx.lineTo(x + 12, y + 12);
      ctx.moveTo(x + 12, y - 12);
      ctx.lineTo(x - 12, y + 12);
      ctx.stroke();
    } else if (id === 'rope') {
      ctx.beginPath();
      ctx.moveTo(x - 16, y - 8);
      ctx.quadraticCurveTo(x, y + 12, x + 16, y - 8);
      ctx.stroke();
    } else if (id === 'pin') {
      ctx.beginPath();
      ctx.moveTo(x, y - 12);
      ctx.lineTo(x, y + 10);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y - 12, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (id === 'eraser') {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.6);
      ctx.fillRect(-12, -7, 24, 14);
      ctx.restore();
    }
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawTopBar(state) {
    ctx.fillStyle = 'rgba(20, 24, 30, 0.88)';
    ctx.fillRect(TOOLBAR_WIDTH, 0, VIEW.width - TOOLBAR_WIDTH, 44);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f2b705';
    ctx.font = 'bold 19px sans-serif';
    ctx.fillText('SCRAPYARD TUMBLE', TOOLBAR_WIDTH + 16, 29);
    ctx.fillStyle = '#d8dde6';
    ctx.font = '15px sans-serif';
    ctx.fillText(`Level ${state.levelId + 1}: ${state.levelName}`, TOOLBAR_WIDTH + 250, 28);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 17px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`SCORE ${state.score}`, VIEW.width - 260, 29);
    // Star pips.
    for (let i = 0; i < state.starsTotal; i += 1) {
      const x = VIEW.width - 230 + i * 26;
      drawStar(x, 22, 10, i < state.starsLeft ? '#f2b705' : '#5a5347');
    }
    ctx.fillStyle = '#c8cdd6';
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(state.hint, TOOLBAR_WIDTH + 16, 62);
  }

  function drawOverlay(screen, state) {
    if (screen === SCREEN_TITLE) {
      ctx.fillStyle = 'rgba(10, 14, 20, 0.62)';
      ctx.fillRect(TOOLBAR_WIDTH, 0, VIEW.width - TOOLBAR_WIDTH, VIEW.height);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f2b705';
      ctx.font = 'bold 52px sans-serif';
      ctx.fillText('SCRAPYARD TUMBLE', VIEW.width / 2 + 40, 250);
      ctx.fillStyle = '#ffffff';
      ctx.font = '21px sans-serif';
      ctx.fillText('Build it. Drive it. Smash it. Topple every starred crate.', VIEW.width / 2 + 40, 292);
      ctx.fillStyle = '#d8dde6';
      ctx.font = '16px sans-serif';
      ctx.fillText('Pick a tool on the left — beam, ball, wheel, crate, rope, pin, eraser.', VIEW.width / 2 + 40, 330);
      ctx.fillText('W swings the wrecking ball · Q quakes the yard · A / D drive the cart', VIEW.width / 2 + 40, 356);
      ctx.fillStyle = '#f2b705';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('Press Space or click to play', VIEW.width / 2 + 40, 410);
    } else if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(10, 14, 20, 0.55)';
      ctx.fillRect(TOOLBAR_WIDTH, 0, VIEW.width - TOOLBAR_WIDTH, VIEW.height);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 44px sans-serif';
      ctx.fillText('PAUSED', VIEW.width / 2 + 40, 340);
      ctx.font = '17px sans-serif';
      ctx.fillText('Space to resume', VIEW.width / 2 + 40, 380);
    } else if (screen === SCREEN_WIN) {
      ctx.fillStyle = 'rgba(10, 14, 20, 0.5)';
      ctx.fillRect(TOOLBAR_WIDTH, 0, VIEW.width - TOOLBAR_WIDTH, VIEW.height);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f2b705';
      ctx.font = 'bold 46px sans-serif';
      ctx.fillText(state.starsTotal > 0 ? 'TOWER DOWN!' : 'FLAG REACHED!', VIEW.width / 2 + 40, 300);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText(`Score ${state.score}  ·  Best ${state.best}`, VIEW.width / 2 + 40, 348);
      ctx.font = '17px sans-serif';
      ctx.fillText('L for the next level · R to play it again', VIEW.width / 2 + 40, 384);
    }
  }

  function draw(state) {
    shakeMagnitude *= 0.86;
    shakeX = (Math.random() - 0.5) * shakeMagnitude;
    shakeY = (Math.random() - 0.5) * shakeMagnitude;
    ctx.save();
    ctx.translate(shakeX, shakeY);
    drawBackdrop();
    drawGround(state.segments);
    // The flag on level 2.
    if (state.flagX) {
      ctx.strokeStyle = '#333';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(state.flagX, 560);
      ctx.lineTo(state.flagX, 500);
      ctx.stroke();
      ctx.fillStyle = '#e05252';
      ctx.beginPath();
      ctx.moveTo(state.flagX, 500);
      ctx.lineTo(state.flagX + 34, 510);
      ctx.lineTo(state.flagX, 520);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('FLAG', state.flagX + 2, 548);
    }
    drawParts(state.parts);
    drawParticles(state.particles);
    drawFloaters(state.floaters);
    ctx.restore();
    drawToolbar(state.tool, state.mouse, state.drag);
    drawTopBar(state);
    drawOverlay(state.screen, state);
  }

  return { draw, addShake, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_WIN };
}

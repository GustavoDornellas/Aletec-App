'use client';

import { useEffect, useRef } from 'react';

const PROXIMITY_RADIUS = 190;
const PARTICLE_COUNT = 38;

function createParticles(width, height) {
  return Array.from({ length: PARTICLE_COUNT }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    vx: (Math.random() - 0.5) * 0.18,
    vy: (Math.random() - 0.5) * 0.18,
    radius: Math.random() * 1.25 + 0.45,
    baseAlpha: Math.random() * 0.24 + 0.08,
    phase: Math.random() * Math.PI * 2,
    speed: Math.random() * 0.015 + 0.006,
  }));
}

export function MagicBentoStage() {
  const canvasRef = useRef(null);
  const spotlightRef = useRef(null);

  useEffect(() => {
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const coarsePointerQuery = window.matchMedia('(pointer: coarse)');

    if (reducedMotionQuery.matches) {
      return undefined;
    }

    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    let particleRafId = null;
    let pointerRafId = null;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let particles = createParticles(width, height);

    function syncCanvasSize() {
      if (!canvas || !context) {
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    syncCanvasSize();

    let pointerX = -9999;
    let pointerY = -9999;

    function renderParticles() {
      if (context) {
        context.clearRect(0, 0, width, height);

        for (let i = 0; i < particles.length; i += 1) {
          const p = particles[i];
          p.x += p.vx;
          p.y += p.vy;
          p.phase += p.speed;

          if (p.x < -10) p.x = width + 10;
          if (p.x > width + 10) p.x = -10;
          if (p.y < -10) p.y = height + 10;
          if (p.y > height + 10) p.y = -10;

          const distToPointer = Math.hypot(p.x - pointerX, p.y - pointerY);
          const pointerBoost = distToPointer < 220 ? (1 - distToPointer / 220) * 0.35 : 0;
          const twinkle = (Math.sin(p.phase) + 1) * 0.5 * 0.14;
          const alpha = Math.min(0.68, p.baseAlpha + twinkle + pointerBoost);

          context.beginPath();
          context.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          context.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
          context.fill();
        }
      }

      particleRafId = window.requestAnimationFrame(renderParticles);
    }

    particleRafId = window.requestAnimationFrame(renderParticles);

    function updateCardsAndSpotlight() {
      pointerRafId = null;

      if (spotlightRef.current) {
        spotlightRef.current.style.opacity = '1';
        spotlightRef.current.style.transform = `translate3d(${pointerX - 320}px, ${pointerY - 320}px, 0)`;
      }

      const cards = document.querySelectorAll('.magic-bento-card');

      for (let i = 0; i < cards.length; i += 1) {
        const card = cards[i];
        const rect = card.getBoundingClientRect();

        if (
          rect.bottom < -PROXIMITY_RADIUS ||
          rect.top > height + PROXIMITY_RADIUS ||
          rect.width === 0 ||
          rect.height === 0
        ) {
          if (card.style.getPropertyValue('--glow-intensity') !== '0') {
            card.style.setProperty('--glow-intensity', '0');
          }
          continue;
        }

        const clampedX = Math.max(rect.left, Math.min(pointerX, rect.right));
        const clampedY = Math.max(rect.top, Math.min(pointerY, rect.bottom));
        const distance = Math.hypot(pointerX - clampedX, pointerY - clampedY);

        if (distance <= PROXIMITY_RADIUS) {
          const intensity = 1 - distance / PROXIMITY_RADIUS;
          card.style.setProperty('--glow-x', `${(pointerX - rect.left).toFixed(1)}px`);
          card.style.setProperty('--glow-y', `${(pointerY - rect.top).toFixed(1)}px`);
          card.style.setProperty('--glow-intensity', intensity.toFixed(3));
        } else if (card.style.getPropertyValue('--glow-intensity') !== '0') {
          card.style.setProperty('--glow-intensity', '0');
        }
      }
    }

    function clearCardGlows() {
      pointerX = -9999;
      pointerY = -9999;

      if (spotlightRef.current) {
        spotlightRef.current.style.opacity = '0';
      }

      const cards = document.querySelectorAll('.magic-bento-card');
      for (let i = 0; i < cards.length; i += 1) {
        cards[i].style.setProperty('--glow-intensity', '0');
      }
    }

    function handlePointerMove(event) {
      if (coarsePointerQuery.matches) {
        return;
      }

      pointerX = event.clientX;
      pointerY = event.clientY;

      if (pointerRafId === null) {
        pointerRafId = window.requestAnimationFrame(updateCardsAndSpotlight);
      }
    }

    function handleResize() {
      syncCanvasSize();
      particles = createParticles(width, height);
    }

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('mouseleave', clearCardGlows);
    window.addEventListener('blur', clearCardGlows);
    window.addEventListener('resize', handleResize, { passive: true });

    return () => {
      if (particleRafId !== null) {
        window.cancelAnimationFrame(particleRafId);
      }
      if (pointerRafId !== null) {
        window.cancelAnimationFrame(pointerRafId);
      }
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('mouseleave', clearCardGlows);
      window.removeEventListener('blur', clearCardGlows);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* Luz ambiente radial sutil no topo e grade fina de fundo */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: `
            radial-gradient(ellipse 80% 50% at 50% -15%, rgba(255, 255, 255, 0.045), transparent 70%),
            linear-gradient(to right, rgba(255, 255, 255, 0.018) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(255, 255, 255, 0.018) 1px, transparent 1px)
          `,
          backgroundSize: '100% 100%, 48px 48px, 48px 48px',
        }}
      />

      {/* Campo de micro-particulas flutuantes */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      {/* Spotlight global que acompanha o ponteiro */}
      <div
        ref={spotlightRef}
        className="absolute left-0 top-0 h-[640px] w-[640px] rounded-full opacity-0 transition-opacity duration-300 will-change-transform"
        style={{
          background:
            'radial-gradient(circle, rgba(255, 255, 255, 0.06) 0%, rgba(255, 255, 255, 0.02) 36%, transparent 70%)',
        }}
      />
    </div>
  );
}

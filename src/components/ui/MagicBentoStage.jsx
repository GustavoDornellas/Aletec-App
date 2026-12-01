'use client';

import { useEffect, useRef } from 'react';

const PROXIMITY_RADIUS = 240;
const SPOTLIGHT_HALF = 380;
const PARTICLE_COUNT = 48;

function createParticles(width, height) {
  return Array.from({ length: PARTICLE_COUNT }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    vx: (Math.random() - 0.5) * 0.22,
    vy: (Math.random() - 0.5) * 0.22,
    radius: Math.random() * 1.4 + 0.65,
    baseAlpha: Math.random() * 0.3 + 0.18,
    phase: Math.random() * Math.PI * 2,
    speed: Math.random() * 0.018 + 0.007,
  }));
}

export function MagicBentoStage() {
  const canvasRef = useRef(null);
  const spotlightRef = useRef(null);

  useEffect(() => {
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    let particleRafId = null;
    let pointerRafId = null;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let particles = createParticles(width, height);
    let pointerX = -9999;
    let pointerY = -9999;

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

    function drawParticlesFrame(animateMovement) {
      if (!context) {
        return;
      }

      context.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];

        if (animateMovement) {
          p.x += p.vx;
          p.y += p.vy;
          p.phase += p.speed;

          if (p.x < -12) p.x = width + 12;
          if (p.x > width + 12) p.x = -12;
          if (p.y < -12) p.y = height + 12;
          if (p.y > height + 12) p.y = -12;
        }

        const distToPointer = Math.hypot(p.x - pointerX, p.y - pointerY);
        const pointerBoost = distToPointer < 260 ? (1 - distToPointer / 260) * 0.48 : 0;
        const twinkle = animateMovement ? (Math.sin(p.phase) + 1) * 0.5 * 0.16 : 0.08;
        const alpha = Math.min(0.92, p.baseAlpha + twinkle + pointerBoost);

        context.beginPath();
        context.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        context.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
        context.fill();
      }
    }

    syncCanvasSize();

    function renderParticlesLoop() {
      drawParticlesFrame(true);
      particleRafId = window.requestAnimationFrame(renderParticlesLoop);
    }

    if (reducedMotionQuery.matches) {
      drawParticlesFrame(false);
    } else {
      particleRafId = window.requestAnimationFrame(renderParticlesLoop);
    }

    function updateCardsAndSpotlight() {
      pointerRafId = null;

      if (spotlightRef.current) {
        spotlightRef.current.style.opacity = '1';
        spotlightRef.current.style.transform = `translate3d(${(pointerX - SPOTLIGHT_HALF).toFixed(1)}px, ${(pointerY - SPOTLIGHT_HALF).toFixed(1)}px, 0)`;
      }

      if (reducedMotionQuery.matches) {
        drawParticlesFrame(false);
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
      if (event.pointerType === 'touch') {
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
      if (reducedMotionQuery.matches) {
        drawParticlesFrame(false);
      }
    }

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('mousemove', handlePointerMove, { passive: true });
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
      window.removeEventListener('mousemove', handlePointerMove);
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
      {/* Luz ambiente radial no topo e grade arquitetonica de fundo */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: `
            radial-gradient(ellipse 80% 50% at 50% -12%, rgba(255, 255, 255, 0.065), transparent 72%),
            linear-gradient(to right, rgba(255, 255, 255, 0.036) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(255, 255, 255, 0.036) 1px, transparent 1px)
          `,
          backgroundSize: '100% 100%, 48px 48px, 48px 48px',
        }}
      />

      {/* Campo de micro-particulas */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      {/* Spotlight global que acompanha o ponteiro */}
      <div
        ref={spotlightRef}
        className="absolute left-0 top-0 h-[760px] w-[760px] rounded-full opacity-0 transition-opacity duration-200 will-change-transform"
        style={{
          background:
            'radial-gradient(circle, rgb(var(--bento-glow-rgb) / 0.16) 0%, rgb(var(--bento-glow-rgb) / 0.065) 35%, rgb(var(--bento-glow-rgb) / 0.02) 55%, transparent 72%)',
        }}
      />
    </div>
  );
}

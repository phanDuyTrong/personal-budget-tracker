// Shared motion helpers built on anime.js. CSS (index.css) owns enter/exit
// motion; these cover what CSS can't: springs that follow a moving target,
// per-word text reveals, and number tweens.
import React from 'react';
import { animate, createSpring, splitText, stagger } from 'animejs';

export const prefersReducedMotion = () =>
    typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// A soft, slightly springy settle (~350ms) for indicators that slide.
export const SLIDE_SPRING = createSpring({ mass: 1, stiffness: 320, damping: 26 });

/**
 * A highlight that slides between items (tabs, nav links).
 * Render `<span ref={indicatorRef} />` absolutely inside `containerRef`;
 * `selector` finds the active item. `deps` should change when it moves.
 */
export function useSlidingIndicator(containerRef, selector, deps = []) {
    const indicatorRef = React.useRef(null);
    const placed = React.useRef(false);

    const place = React.useCallback((instant) => {
        const container = containerRef.current;
        const indicator = indicatorRef.current;
        if (!container || !indicator) return;
        const active = container.querySelector(selector);
        if (!active) {
            indicator.style.opacity = '0';
            placed.current = false;
            return;
        }
        const box = {
            x: active.offsetLeft,
            y: active.offsetTop,
            width: active.offsetWidth,
            height: active.offsetHeight,
        };
        indicator.style.opacity = '1';
        if (instant || !placed.current || prefersReducedMotion()) {
            indicator.style.transform = `translate(${box.x}px, ${box.y}px)`;
            indicator.style.width = `${box.width}px`;
            indicator.style.height = `${box.height}px`;
            placed.current = true;
            return;
        }
        animate(indicator, {
            translateX: box.x,
            translateY: box.y,
            width: box.width,
            height: box.height,
            ease: SLIDE_SPRING,
        });
    }, [containerRef, selector]);

    React.useLayoutEffect(() => {
        place(false);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, deps);

    React.useEffect(() => {
        const container = containerRef.current;
        if (!container || typeof ResizeObserver === 'undefined') return undefined;
        const observer = new ResizeObserver(() => place(true));
        observer.observe(container);
        return () => observer.disconnect();
    }, [containerRef, place]);

    return indicatorRef;
}

/** Words of a heading rise into place one after another, once per mount. */
export function useWordReveal(ref, text) {
    React.useEffect(() => {
        const node = ref.current;
        if (!node || prefersReducedMotion() || !text) return undefined;
        const split = splitText(node, { words: { wrap: 'clip' } });
        const animation = animate(split.words, {
            translateY: ['100%', '0%'],
            opacity: [0, 1],
            duration: 520,
            delay: stagger(45),
            ease: 'outExpo',
            onComplete: () => split.revert(),
        });
        return () => {
            animation.cancel();
            split.revert();
        };
    }, [ref, text]);
}

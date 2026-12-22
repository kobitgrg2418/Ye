"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring } from "motion/react";
import { cn } from "@/lib/utils";

type Item = { href: string; label: string };

const FAST = { stiffness: 520, damping: 38 };
const SLOW = { stiffness: 210, damping: 26 };
const ITEM = "shrink-0 whitespace-nowrap rounded-pill px-3 py-2 text-[14px] font-medium xl:px-3.5";

/**
 * A liquid highlight that slides to the hovered tab and returns to the active one.
 * The leading edge moves faster than the trailing edge, so the pill stretches.
 * White labels live in a second layer clipped to the pill.
 */
export function FluidNav({ items, pathname, label, className }: { items: readonly Item[]; pathname: string; label: string; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const links = useRef<(HTMLAnchorElement | null)[]>([]);
  const last = useRef<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const activeIndex = items.findIndex((n) => pathname === n.href || pathname.startsWith(`${n.href}/`));
  const target = hover ?? activeIndex;
  const reduced = useReducedMotion();

  const leftTo = useMotionValue(0);
  const rightTo = useMotionValue(0);
  const [edges, setEdges] = useState({ left: SLOW, right: FAST });
  const left = useSpring(leftTo, edges.left);
  const right = useSpring(rightTo, edges.right);
  const opacity = useSpring(0, FAST);
  const clipPath = useMotionTemplate`inset(0px calc(100% - ${right}px) 0px ${left}px round 999px)`;

  const move = useCallback(() => {
    const el = links.current[target];
    if (!el || !box.current || !el.offsetWidth) {
      opacity.set(0);
      return;
    }
    const l = el.offsetLeft;
    const r = l + el.offsetWidth;
    if (last.current === null || reduced) {
      leftTo.jump(l);
      rightTo.jump(r);
      left.jump(l);
      right.jump(r);
    } else {
      const forward = l > last.current;
      if (l !== last.current) setEdges(forward ? { left: SLOW, right: FAST } : { left: FAST, right: SLOW });
      leftTo.set(l);
      rightTo.set(r);
    }
    last.current = l;
    opacity.set(1);
  }, [target, reduced, left, right, leftTo, rightTo, opacity]);

  useLayoutEffect(move, [move]);
  // On narrow screens the tab row scrolls, so bring the current page into view.
  useEffect(() => {
    const el = links.current[activeIndex];
    const scroller = box.current?.parentElement;
    if (el) scroller?.scrollTo?.({ left: el.offsetLeft - (scroller.clientWidth - el.offsetWidth) / 2 });
  }, [activeIndex]);
  useEffect(() => {
    if (!box.current || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(move);
    ro.observe(box.current);
    return () => ro.disconnect();
  }, [move]);

  return (
    <nav aria-label={label} className={className}>
      <div ref={box} className="relative flex w-max gap-0.5 xl:gap-1" onPointerLeave={() => setHover(null)}>
        {items.map((n, i) => (
          <Link
            key={n.href}
            ref={(el) => {
              links.current[i] = el;
            }}
            href={n.href}
            aria-current={i === activeIndex ? "page" : undefined}
            onPointerEnter={(e) => e.pointerType === "mouse" && setHover(i)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(null)}
            className={cn(ITEM, "text-fg-muted")}
          >
            {n.label}
          </Link>
        ))}
        <motion.div aria-hidden style={{ clipPath, opacity }} className="bg-accent pointer-events-none absolute inset-0 flex gap-0.5 text-accent-ink xl:gap-1">
          {items.map((n) => (
            <span key={n.href} className={ITEM}>
              {n.label}
            </span>
          ))}
        </motion.div>
      </div>
    </nav>
  );
}

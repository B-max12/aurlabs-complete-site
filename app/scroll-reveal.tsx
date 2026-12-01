"use client";
import { useEffect } from "react";

/**
 * Gentle y-axis fade-in for cards as they scroll into view.
 * Content is fully visible without JavaScript (bots, crawlers, reduced motion):
 * the hidden start state only applies once `html.reveal-on` is set here.
 */
const TARGETS = [
  ".public-site .product-card",
  ".public-site .article-card",
  ".public-site .pl-feature-card",
  ".public-site .pl-release-card",
  ".public-site .value-item",
  ".public-site .team-card",
  ".public-site .support-uses > div",
  ".public-site .section-heading",
].join(",");

export default function ScrollReveal() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!("IntersectionObserver" in window)) return;
    const root = document.documentElement;
    root.classList.add("reveal-on");

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add("is-revealed");
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
    );

    const scan = () => {
      document.querySelectorAll<HTMLElement>(TARGETS).forEach((el) => {
        if (el.dataset.reveal) return;
        el.dataset.reveal = "1";
        io.observe(el);
      });
    };
    scan();

    let raf = 0;
    const mo = new MutationObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(scan);
    });
    mo.observe(document.body, { childList: true, subtree: true });

    return () => {
      io.disconnect();
      mo.disconnect();
      cancelAnimationFrame(raf);
      root.classList.remove("reveal-on");
    };
  }, []);
  return null;
}

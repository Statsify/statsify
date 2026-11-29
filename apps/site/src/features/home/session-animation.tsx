/**
 * Copyright (c) Statsify
 *
 * This source code is licensed under the GNU AGPL v3 or later license found in the
 * LICENSE file in the root directory of this source tree.
 * https://github.com/Statsify/statsify/blob/main/LICENSE
 */

import { Chevron } from "~/components/icons/chevron";
import {
  type ObjectSegmentWithTransition,
  cubicBezier,
  motion,
  useAnimate,
  useInView,
  useMotionValue,
  useReducedMotion,
} from "motion/react";
import { WoolWarsPreview } from "./previews/woolwars";
import { useEffect, useRef } from "react";

const text = "/session woolgames";
const SPLIT_TEXT = [...text];

export function SessionAnimation({
  uuid,
  prefixName,
}: {
  uuid: string;
  prefixName: string;
}) {
  const [scope, animate] = useAnimate();
  const searchRef = useRef<HTMLDivElement>(null);
  const typingRefs = useRef<HTMLDivElement[]>([]);
  const profileRef = useRef<HTMLDivElement>(null);
  const daysBack = useMotionValue(0);

  const inView = useInView(scope, { amount: "some" });
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (!searchRef.current || !profileRef.current) return;

    // The `motion-reduce:` classes below show this finished state before
    // hydration.
    if (reduceMotion) {
      daysBack.jump(7);
      return;
    }

    if (inView) {
      const controls = animate([
        ...typingRefs.current.map(
          (ref, i) =>
            [
              ref,
              { y: 0, opacity: 1 },
              { delay: i === 0 ? 0.5 : 0, duration: 0.05 },
            ] satisfies ObjectSegmentWithTransition,
        ),
        [searchRef.current, { opacity: 0 }, { duration: 0.2, delay: 0.4 }],
        [
          profileRef.current,
          { opacity: 1, y: 0, filter: "blur(0px)" },
          { duration: 0.2 },
        ],
        [
          daysBack,
          7,
          { duration: 2.5, ease: cubicBezier(0.21, 0.73, 0.63, 0.89) },
        ],
      ]);

      return () => controls.cancel();
    }

    const controls = animate([
      ...typingRefs.current.map(
        (ref) =>
          [
            ref,
            { y: 10, opacity: 0 },
            { duration: 0 },
          ] satisfies ObjectSegmentWithTransition,
      ),
      [
        profileRef.current,
        { opacity: 0, y: 20, filter: "blur(5px)" },
        { duration: 0 },
      ],
      [searchRef.current, { opacity: 1 }, { duration: 0 }],
      [daysBack, 0, { duration: 0 }],
    ]);

    return () => controls.cancel();
  }, [inView, animate, daysBack, reduceMotion]);

  return (
    <div ref={scope} className="relative">
      <motion.div
        ref={searchRef}
        initial={{ opacity: 1 }}
        className="absolute w-full h-16 flex items-center px-4 gap-4 bg-white/30 border-4 border-white/40 backdrop-blur-sm motion-reduce:static motion-reduce:mb-2"
      >
        <div className="w-full text-mc-2 placeholder-mc-darkgray text-white outline-none h-full selection:bg-white/50 flex items-center justify-between">
          <span className="sr-only">{text}</span>
          <div aria-hidden className="flex justify-center">
            {SPLIT_TEXT.map((current, i) => (
              <motion.div
                key={i}
                ref={(el) => {
                  if (el) typingRefs.current[i] = el;
                }}
                initial={{ y: 10, opacity: 0 }}
                className="whitespace-pre motion-reduce:!opacity-100 motion-reduce:![transform:none]"
              >
                {current}
              </motion.div>
            ))}
          </div>
          <Chevron />
        </div>
      </motion.div>
      <motion.div
        ref={profileRef}
        initial={{ opacity: 0, y: 20, filter: "blur(5px)" }}
        className="motion-reduce:!translate-none motion-reduce:!opacity-100 motion-reduce:![filter:none]"
      >
        <WoolWarsPreview
          uuid={uuid}
          prefixName={prefixName}
          daysBack={daysBack}
        />
      </motion.div>
    </div>
  );
}

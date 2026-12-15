export const motionTokens = {
  spring: {
    smooth: { visualDuration: 0.42, bounce: 0.08 },
    morph: { visualDuration: 0.28, bounce: 0.12 },
    snappy: { type: "spring" as const, stiffness: 420, damping: 28 },
  },
  duration: {
    instant: 0.1,
    fast: 0.16,
    considered: 0.36,
  },
  ease: {
    enter: [0.22, 1, 0.36, 1] as const,
    standard: [0.4, 0, 0.2, 1] as const,
  },
  blur: {
    subtle: 3,
    soft: 6,
  },
};

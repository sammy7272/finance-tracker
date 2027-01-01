import NumberFlow from "@number-flow/react";

const TIMING = { duration: 750, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" };

/** An amount whose digits roll to the new value. */
export function Amount({ value, className }: { value: number; className?: string }) {
  const digits = value % 100 === 0 ? 0 : 2;
  return (
    <NumberFlow
      value={value / 100}
      locales="en-PK"
      format={{ minimumFractionDigits: digits, maximumFractionDigits: digits }}
      transformTiming={TIMING}
      spinTiming={TIMING}
      className={className}
    />
  );
}

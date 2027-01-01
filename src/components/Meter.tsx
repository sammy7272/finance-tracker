/** How much of the plan is used. Past the plan, the bar rescales and the part beyond the blue mark is hatched. */
export function Meter({ spent, planned, color }: { spent: number; planned: number; color: string }) {
  const over = planned > 0 && spent > planned;
  const share = planned > 0 ? Math.min(spent / planned, 1) : 0;
  return (
    <span className="meter" aria-hidden="true">
      <i className="pigment" style={{ "--c": color, "--v": share }} />
      {over && <b style={{ insetInlineStart: `${(planned / spent) * 100}%` }} />}
    </span>
  );
}

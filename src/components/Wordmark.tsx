/** The jar with its layers, small enough to be a logo. */
export function Wordmark() {
  return (
    <svg viewBox="0 0 28 32" className="h-8 w-7" aria-hidden="true">
      <clipPath id="mark"><path d="M8 5.5h12c0 2.3 5 3.5 5 8.5v11.5a4.5 4.5 0 0 1-4.5 4.5h-13A4.5 4.5 0 0 1 3 25.5V14c0-5 5-6.2 5-8.5" /></clipPath>
      <g clipPath="url(#mark)">
        <path d="M0 0h28v32H0z" fill="#fffaf6" opacity=".55" />
        <path d="M0 15.5q7-2 14 0t14-.5V32H0z" fill="#d59d97" />
        <path d="M0 19.5q7-2 14-.4t14 .2V32H0z" fill="#cfa75c" />
        <path d="M0 22.5q7 1.6 14 .2t14-.4V32H0z" fill="#7e9775" />
        <path d="M0 26q7-1.5 14 0t14 0v6H0z" fill="#5d4637" />
      </g>
      <path d="M8 5.5c0 2.3-5 3.5-5 8.5v11.5A4.5 4.5 0 0 0 7.5 30h13a4.5 4.5 0 0 0 4.5-4.5V14c0-5-5-6.2-5-8.5M6.5 4.2h15" fill="none" stroke="#2b211d" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M3 12.6h22" stroke="#1f3fae" strokeWidth="1.6" />
    </svg>
  );
}

/** The maker's wordmark, drawn as outlines so it looks the same whatever font the phone uses. */
export function SamsungMark({ className = "" }: { className?: string }) {
  const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 9.4 };
  const s = (x: number) => <path {...stroke} transform={`translate(${x} 0)`} d="M30.5 15.5V14c0-6.3-4.4-9.3-12-9.3S6.3 8 6.3 14c0 12.5 25.2 9.5 25.2 22.3 0 6.2-4.8 9-13 9s-13.2-3-13.2-9.6v-2.2" />;
  return (
    <svg viewBox="0 0 330 50" role="img" aria-label="Samsung" className={className}>
      {s(0)}
      <path fill="currentColor" d="M43 49.5 55.5.5h14L82 49.5H71.3L62.5 11l-8.8 38.5z" />
      <path fill="currentColor" d="M91 49.5V.5h15.3l8.7 32.8L123.7.5H139v49h-9.6V11.5l-10.2 38h-8.4l-10.2-38v38z" />
      {s(146)}
      <path {...stroke} d="M192.7.5v32.8c0 7.8 4.6 12 12.6 12s12.6-4.2 12.6-12V.5" />
      <path fill="currentColor" d="M233 49.5V.5h13.8l15.4 34V.5h9.8v49h-13.8l-15.4-34v34z" />
      <path {...stroke} d="M311.5 16v-1.5c0-6.5-4.8-9.8-12.8-9.8-8.4 0-12.9 3.8-12.9 11v18.6c0 7.2 4.5 11 12.9 11s12.9-3.8 12.9-11v-6.8h-14" />
    </svg>
  );
}

/** 數字滾動微互動（數值變動時以 240ms translateY + opacity 捲入，遵守 prefers-reduced-motion） */
export default function RollingNumber({
  value,
  className = '',
}: {
  value: number;
  className?: string;
}) {
  return (
    <span className={`inline-flex overflow-hidden align-baseline tabular-nums ${className}`}>
      <span key={value} className="num-roll-in">
        {value}
      </span>
    </span>
  );
}

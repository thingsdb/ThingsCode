interface SplitConsoleIconProps {
  size?: number;
}

export default function SplitConsoleIcon({ size = 16 }: SplitConsoleIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <rect
        x="2"
        y="2.5"
        width="12"
        height="11"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.35"
      />
      <line
        x1="9.5"
        y1="2.5"
        x2="9.5"
        y2="13.5"
        stroke="currentColor"
        strokeWidth="1.35"
      />
    </svg>
  );
}
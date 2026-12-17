interface GitBranchIconProps {
  width?: number | string;
  height?: number | string;
  color?: string;
  style?: React.CSSProperties;
}

export default function GitBranchIcon({
  width = 12,
  height = 12,
  color = 'currentColor',
  style,
}: GitBranchIconProps) {
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 16 16"
      fill="none"
      stroke={color}
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={style}
    >
      <circle cx="4.5" cy="3.5" r="1.75" />
      <circle cx="4.5" cy="12.5" r="1.75" />
      <circle cx="11.5" cy="5.5" r="1.75" />
      <line x1="4.5" y1="5.25" x2="4.5" y2="10.75" />
      <path d="M11.5 7.25C11.5 9.5 9 10.5 6.25 11.75" />
    </svg>
  );
}
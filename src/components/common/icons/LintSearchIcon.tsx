export default function LintSearchIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="7.2"
        cy="7.2"
        r="4.7"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path
        d="M10.8 10.8L13.8 13.8"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M5.2 7.3L6.6 8.7L9.3 5.8"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
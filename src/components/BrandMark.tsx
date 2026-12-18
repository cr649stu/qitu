interface BrandMarkProps {
  size?: number
  className?: string
}

/** 启途的品牌标记：一条向前的路径，越过山脊。 */
export function BrandMark({ size = 40, className }: BrandMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      className={className}
      role="img"
      aria-label="启途"
    >
      <rect width="48" height="48" rx="14" fill="#c8a96a" />
      <path
        d="M10.5 32.5L20.4 15.2L26.1 25.8M26.1 25.8L31.2 18.2L38.5 31.3"
        fill="none"
        stroke="#12241c"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M10 35.7H38"
        stroke="#12241c"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.45"
      />
      <circle cx="34.8" cy="11.8" r="2.4" fill="#f8f1e2" />
    </svg>
  )
}

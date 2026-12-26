interface ThoranamLogoProps {
  className?: string;
  accentColor?: string;
  strokeWidth?: number;
}

/**
 * Transparent architectural brand mark inspired by the Kakatiya Kala Thoranam
 * (Warangal Fort Arch). Built as pure vector geometry with no background fill
 * so it sits transparently over the 3D scene and dark surfaces at any scale.
 */
export function ThoranamLogo({
  className = "h-7 w-auto",
  accentColor = "#CCF019",
  strokeWidth = 2.1,
}: ThoranamLogoProps) {
  return (
    <svg
      viewBox="0 0 64 52"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Left & right stepped Kakatiya temple plinth bases */}
      <path
        d="M9 47H23M41 47H55M11 43H21M43 43H53"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="square"
      />

      {/* Paired vertical pillars with recessed inner gateway */}
      <path
        d="M14 43V19M18 43V19M46 43V19M50 43V19"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="square"
      />

      {/* Carved mid-shaft lotus moldings on both pillars */}
      <path
        d="M11.5 31H20.5M43.5 31H52.5M12 24H20M44 24H52"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.88}
        strokeLinecap="square"
      />

      {/* Outward-flaring corbel capitals supporting the main stone beam */}
      <path
        d="M9 19H23M41 19H55M7 15.5H57"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="square"
      />

      {/* Iconic Warangal Fort Thoranam carved upper lintel wings & stepped crown */}
      <path
        d="M4 12.5H11L15 9.5H49L53 12.5H60"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="square"
        strokeLinejoin="miter"
      />

      {/* Sweeping scalloped arch shoulders flanking the central sanctum crest */}
      <path
        d="M16 9.5C18.5 5.2 22.5 5.2 24.5 9.5M48 9.5C45.5 5.2 41.5 5.2 39.5 9.5"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.9}
        strokeLinecap="round"
      />

      {/* Upper tiered pediment framing the central Kalasha diamond */}
      <path
        d="M25.5 9.5L28.5 5.5H35.5L38.5 9.5"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.95}
        strokeLinejoin="miter"
      />

      {/* Inner curved sanctuary soffit echoing the fort gateway */}
      <path
        d="M20.5 19C23.5 15.6 27.5 14.5 32 14.5C36.5 14.5 40.5 15.6 43.5 19"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.82}
        strokeLinecap="round"
      />

      {/* Single subtle #CCF019 volt-lime crest diamond (symbolizing the forged apex) */}
      <path
        d="M32 1.8L34.8 4.6L32 7.4L29.2 4.6L32 1.8Z"
        fill={accentColor}
      />

      {/* Subtle grounded base line spanning beneath the two plinths */}
      <path
        d="M5 49.5H59"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.85}
        strokeOpacity="0.55"
        strokeLinecap="square"
      />
    </svg>
  );
}

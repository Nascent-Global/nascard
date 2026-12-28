import { cn } from "@/lib/utils";

const SIZE = {
  icon: { width: 512, height: 512 },
  horizontal: { width: 511, height: 124 },
};

interface BrandLogoProps {
  variant: keyof typeof SIZE;
  /** Sizing and visibility, applied to the wrapper */
  className?: string;
}

/** Decorative: give the surrounding link or heading the accessible name. */
export default function BrandLogo({ variant, className }: BrandLogoProps) {
  return (
    <span className={cn("block", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/brand/${variant}-light.svg`}
        alt=""
        {...SIZE[variant]}
        className="h-full w-auto dark:hidden"
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/brand/${variant}-dark.svg`}
        alt=""
        {...SIZE[variant]}
        className="hidden h-full w-auto dark:block"
      />
    </span>
  );
}

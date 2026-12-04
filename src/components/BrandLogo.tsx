import React from "react";
import Image from "next/image";

interface BrandLogoProps {
  compact?: boolean;
}

export function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <div className="inline-flex items-center select-none shrink-0">
      <Image
        src="/logo-picadas-la-rioja.png"
        alt="Picadas La Rioja"
        width={1000}
        height={293}
        preload
        className={`w-auto object-contain drop-shadow-[0_1px_2px_rgba(15,23,42,0.12)] ${
          compact ? "h-8 sm:h-10" : "h-9 sm:h-12"
        }`}
      />
    </div>
  );
}

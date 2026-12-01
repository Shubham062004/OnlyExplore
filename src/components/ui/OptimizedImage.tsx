"use client";

import { useState, useCallback, memo, useEffect } from "react";
import Image from "next/image";
import { ImageOff } from "lucide-react";
import {
  BLUR_PLACEHOLDER,
  isBadOrUnverifiedImageUrl,
  optimizeImageUrl,
} from "@/lib/imageUtils";

function isKnownCDN(url: string): boolean {
  return (
    url.includes("images.unsplash.com") ||
    url.includes("images.pexels.com") ||
    url.includes("res.cloudinary.com") ||
    url.includes("upload.wikimedia.org") ||
    url.includes("thumb.wikimedia.org")
  );
}

interface OptimizedImageProps {
  src: string | null | undefined;
  alt: string;
  width?: number;
  height?: number;
  fill?: boolean;
  priority?: boolean;
  className?: string;
  sizes?: string;
  variant?: "hero" | "card" | "thumb";
  showErrorIcon?: boolean;
  onLoad?: () => void;
}

export const OptimizedImage = memo(function OptimizedImage({
  src,
  alt,
  width,
  height,
  fill = false,
  priority = false,
  className = "",
  sizes,
  variant = "card",
  onLoad,
}: OptimizedImageProps) {
  const [hasError, setHasError] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    setHasError(false);
    setIsLoaded(false);
  }, [src]);

  const targetWidth = variant === "hero" ? 1600 : variant === "thumb" ? 400 : 800;
  const isValid = !isBadOrUnverifiedImageUrl(src, alt);
  const optimizedSrc = isValid && src ? optimizeImageUrl(src, targetWidth) : "";

  const handleError = useCallback(() => {
    setHasError(true);
  }, []);

  const handleLoad = useCallback(() => {
    setIsLoaded(true);
    onLoad?.();
  }, [onLoad]);

  // Graceful unavailable state — NEVER substitute unrelated stock photos
  if (!isValid || !optimizedSrc || hasError) {
    return (
      <div
        role="img"
        aria-label={`${alt} image unavailable`}
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-muted via-muted/70 to-primary/10 text-muted-foreground p-4 text-center ${
          fill ? "absolute inset-0 w-full h-full" : ""
        } ${className}`}
        style={!fill && height ? { minHeight: height } : undefined}
      >
        <ImageOff className="w-7 h-7 opacity-40 mb-1.5" />
        <span className="text-[11px] font-medium opacity-70 line-clamp-1 max-w-[90%]">
          Photo unavailable
        </span>
      </div>
    );
  }

  const defaultSizes = fill
    ? sizes || "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
    : sizes;

  if (isKnownCDN(optimizedSrc)) {
    const imgProps: any = {
      src: optimizedSrc,
      alt,
      className: `transition-opacity duration-500 ${
        isLoaded ? "opacity-100" : "opacity-0"
      } ${className}`,
      loading: priority ? "eager" : "lazy",
      onError: handleError,
      onLoad: handleLoad,
      placeholder: "blur" as const,
      blurDataURL: BLUR_PLACEHOLDER,
      quality: 80,
    };

    if (fill) {
      imgProps.fill = true;
      imgProps.sizes = defaultSizes;
    } else {
      imgProps.width = width || targetWidth;
      imgProps.height = height || Math.round((width || targetWidth) * 0.625);
    }

    if (priority) {
      imgProps.priority = true;
    }

    // Avoid runtime Next Image host mismatches for unmapped wikimedia subdomains if any
    if (optimizedSrc.includes("wikimedia.org")) {
      imgProps.unoptimized = true;
    }

    return <Image {...imgProps} />;
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={optimizedSrc}
      alt={alt}
      className={`transition-opacity duration-500 ${
        isLoaded ? "opacity-100" : "opacity-80"
      } ${className}`}
      loading={priority ? "eager" : "lazy"}
      onError={handleError}
      onLoad={handleLoad}
      width={fill ? undefined : width || targetWidth}
      height={fill ? undefined : height || Math.round((width || targetWidth) * 0.625)}
    />
  );
});

export default OptimizedImage;

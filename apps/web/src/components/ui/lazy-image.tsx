"use client";

import React, { useState, type ImgHTMLAttributes } from "react";

interface LazyImageProps extends ImgHTMLAttributes<HTMLImageElement> {
  priority?: boolean;
  fallbackSrc?: string;
}

export function LazyImage({
  src, alt, priority, fallbackSrc, loading, className, style, width, height,
  onLoad, onError, ...rest
}: LazyImageProps) {
  const [loaded, setLoaded] = useState<LazyImageProps["src"]>();
  const [failed, setFailed] = useState<LazyImageProps["src"]>();
  const source = failed === src ? (fallbackSrc || src) : src;
  const pending = source && loaded !== source;
  return (
    <img
      {...rest}
      src={source || undefined}
      alt={alt}
      loading={priority ? "eager" : loading ?? "lazy"}
      decoding="async"
      fetchPriority={priority ? "high" : undefined}
      width={width}
      height={height}
      className={className}
      style={{
        aspectRatio: width && height ? width + " / " + height : "auto 1 / 1",
        ...(pending && { backgroundColor: "rgba(148, 163, 184, 0.15)" }),
        ...style,
      }}
      onLoad={event => { setLoaded(source); onLoad?.(event); }}
      onError={event => {
        setFailed(src);
        if (source === fallbackSrc || !fallbackSrc) setLoaded(source);
        onError?.(event);
      }}
    />
  );
}

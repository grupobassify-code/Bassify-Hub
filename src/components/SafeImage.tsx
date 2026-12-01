import React, { useState, useEffect, useRef } from 'react';
import { getSafeImageUrl, getFallbackImage } from '../utils/images';

interface SafeImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  fallbackTitle?: string;
  itemType?: string;
}

const isHttpOnlyUrl = (u: string): boolean =>
  u.startsWith('http://') && typeof window !== 'undefined' && window.location.protocol === 'https:';

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  fallbackTitle = 'Bassify Hub',
  itemType = 'game',
  className = '',
  onLoad,
  onError,
  ...props
}) => {
  const safeSrc = getSafeImageUrl(src, itemType, fallbackTitle);
  const isInlineData = safeSrc.startsWith('data:') || safeSrc.startsWith('blob:');
  const isExternalHttp = safeSrc.startsWith('http://') || safeSrc.startsWith('https://');
  const initialStage: 0 | 1 | 2 = isHttpOnlyUrl(safeSrc) ? 1 : 0;

  // stage: 0 = direct safeSrc, 1 = server /api/image-proxy (for external http/https), 2 = inline SVG fallback
  const [prevSafeSrc, setPrevSafeSrc] = useState<string>(safeSrc);
  const [stage, setStage] = useState<0 | 1 | 2>(initialStage);
  const [isLoaded, setIsLoaded] = useState<boolean>(isInlineData);
  const imgRef = useRef<HTMLImageElement>(null);

  // Immediately reset stage and loading state on the same render when src changes
  if (prevSafeSrc !== safeSrc) {
    setPrevSafeSrc(safeSrc);
    setStage(initialStage);
    setIsLoaded(isInlineData);
  }

  const activeSrc =
    stage === 0
      ? safeSrc
      : stage === 1 && isExternalHttp
      ? `/api/image-proxy?url=${encodeURIComponent(safeSrc)}`
      : getFallbackImage(fallbackTitle || alt || 'Bassify Hub', itemType);

  const advanceStage = () => {
    if (stage === 0 && isExternalHttp) {
      setStage(1);
    } else if (stage < 2) {
      setStage(2);
      setIsLoaded(true);
    } else {
      setIsLoaded(true);
    }
  };

  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete) {
      if (img.naturalWidth > 0) {
        setIsLoaded(true);
      } else {
        advanceStage();
      }
    }
  }, [activeSrc]);

  const handleLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    setIsLoaded(true);
    onLoad?.(e);
  };

  const handleError = (e: React.SyntheticEvent<HTMLImageElement>) => {
    advanceStage();
    onError?.(e);
  };

  return (
    <img
      ref={imgRef}
      src={activeSrc}
      alt={alt || fallbackTitle}
      className={`${className} ${!isLoaded ? 'animate-pulse bg-[#0c1b36]' : ''}`}
      onLoad={handleLoad}
      onError={handleError}
      loading="eager"
      decoding="async"
      referrerPolicy="no-referrer"
      {...props}
    />
  );
};

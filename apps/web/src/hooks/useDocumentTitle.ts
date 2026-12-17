import { useEffect } from 'react';

export function useDocumentTitle(title: string): void {
  useEffect(() => {
    const prev = document.title;
    document.title = title ? `${title} · AI Game Factory` : 'AI Game Factory — Game Creation Studio';
    return () => {
      document.title = prev;
    };
  }, [title]);
}

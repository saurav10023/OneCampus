import { createContext, useCallback, useContext, useEffect, useRef } from 'react';
import { useLocation } from '@/lib/router';

const ScrollContext = createContext({
  registerScrollRef: () => {},
  scrollToTop: () => {},
});

export const ScrollProvider = ({ children }) => {
  const scrollRef = useRef(null);
  const { pathname } = useLocation();

  const registerScrollRef = useCallback((ref) => {
    scrollRef.current = ref;
  }, []);

  const scrollToTop = useCallback((animated = true) => {
    scrollRef.current?.scrollTo?.({ y: 0, animated });
  }, []);

  useEffect(() => {
    scrollToTop(false);
  }, [pathname, scrollToTop]);

  return (
    <ScrollContext.Provider value={{ registerScrollRef, scrollToTop }}>
      {children}
    </ScrollContext.Provider>
  );
};

export const useScroll = () => useContext(ScrollContext);

export default function ScrollToTop() {
  return null;
}

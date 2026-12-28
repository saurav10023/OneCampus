import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { useLocation } from '@/lib/router';

const ScrollContext = createContext({
  registerScrollRef: () => {},
  scrollToTop: () => {},
  scrollToY: () => {},
  scrollToRef: () => {},
  registerRefreshHandler: () => () => {},
  triggerRefresh: async () => {},
  refreshing: false,
});

export const ScrollProvider = ({ defaultRefresh, children }) => {
  const scrollRef = useRef(null);
  const refreshHandlers = useRef(new Map());
  const defaultRefreshRef = useRef(defaultRefresh);
  defaultRefreshRef.current = defaultRefresh;
  const aliveRef = useRef(true);
  const { pathname } = useLocation();
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const registerScrollRef = useCallback((ref) => {
    scrollRef.current = ref;
  }, []);

  const scrollToY = useCallback((y = 0, animated = true) => {
    try {
      scrollRef.current?.scrollTo?.({ y: Math.max(0, y), animated });
    } catch {
      /* ignore during screen transition/unmount */
    }
  }, []);

  const scrollToRef = useCallback((targetRef, offset = -12, fallbackY = null) => {
    const target = targetRef && 'current' in targetRef ? targetRef.current : targetRef;
    const scroller = scrollRef.current;
    const host = scroller?.getInnerViewRef?.() || scroller?.getInnerViewNode?.() || scroller;
    if (target && host && typeof target.measureLayout === 'function') {
      try {
        target.measureLayout(
          host,
          (_x, y) => scrollToY(y + offset, true),
          () => {
            if (typeof fallbackY === 'number') scrollToY(fallbackY + offset, true);
          },
        );
        return;
      } catch {
        /* fallback below */
      }
    }
    if (typeof fallbackY === 'number') scrollToY(fallbackY + offset, true);
  }, [scrollToY]);

  const scrollToTop = useCallback((animated = true) => {
    scrollToY(0, animated);
  }, [scrollToY]);

  const registerRefreshHandler = useCallback((key, getter) => {
    refreshHandlers.current.set(key, getter);
    return () => {
      refreshHandlers.current.delete(key);
    };
  }, []);

  const triggerRefresh = useCallback(async () => {
    if (!aliveRef.current) return;
    setRefreshing(true);
    try {
      const fns = Array.from(refreshHandlers.current.values())
        .map((getFn) => (typeof getFn === 'function' ? getFn() : null))
        .filter((fn) => typeof fn === 'function');
      if (fns.length > 0) {
        await Promise.allSettled(fns.map((fn) => Promise.resolve(fn())));
      } else if (typeof defaultRefreshRef.current === 'function') {
        await Promise.resolve(defaultRefreshRef.current());
      }
    } finally {
      if (aliveRef.current) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    scrollToTop(false);
  }, [pathname, scrollToTop]);

  return (
    <ScrollContext.Provider
      value={{
        registerScrollRef,
        scrollToTop,
        scrollToY,
        scrollToRef,
        registerRefreshHandler,
        triggerRefresh,
        refreshing,
      }}
    >
      {children}
    </ScrollContext.Provider>
  );
};

export const useScroll = () => useContext(ScrollContext);

/**
 * Registers a pull-to-refresh callback with the enclosing ScrollProvider (Layout).
 * Safe no-op when rendered standalone outside Layout.
 */
export const usePullToRefresh = (handler) => {
  const { registerRefreshHandler } = useScroll();
  const key = useId();
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    return registerRefreshHandler(key, () => handlerRef.current);
  }, [registerRefreshHandler, key]);
};

export default function ScrollToTop() {
  return null;
}

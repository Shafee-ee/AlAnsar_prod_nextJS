export function bindQiblaLifecycle({ documentTarget, windowTarget, addAppListener, stop, resume }) {
  const onVisibility = () => documentTarget.visibilityState === "hidden" ? stop() : resume();
  const onPageHide = () => stop();
  const onPageShow = () => resume();
  documentTarget.addEventListener("visibilitychange", onVisibility);
  windowTarget.addEventListener("pagehide", onPageHide);
  windowTarget.addEventListener("pageshow", onPageShow);

  let disposed = false;
  const appListener = addAppListener?.(({ isActive }) => {
    if (disposed) return;
    return isActive ? resume() : stop();
  });
  return () => {
    disposed = true;
    documentTarget.removeEventListener("visibilitychange", onVisibility);
    windowTarget.removeEventListener("pagehide", onPageHide);
    windowTarget.removeEventListener("pageshow", onPageShow);
    if (appListener) {
      void Promise.resolve(appListener).then((listener) => { if (disposed) void listener.remove(); }).catch(() => {});
    }
  };
}

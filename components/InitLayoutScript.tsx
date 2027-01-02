/**
 * The exported HTML is on screen before the app runs. This applies the saved text size and sidebar
 * first, so that nothing jumps once it does. Reads what `store/appStore.ts` saves.
 */
const SCRIPT = `try {
  const { zoomLevel, sidebarCollapsed } = JSON.parse(localStorage.getItem("nascard-prefs")).state;
  const html = document.documentElement;
  if (zoomLevel) html.style.fontSize = Math.round(zoomLevel * 100) + "%";
  if (sidebarCollapsed) html.dataset.sidebar = "collapsed";
} catch {}`;

export default function InitLayoutScript() {
  return <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />;
}

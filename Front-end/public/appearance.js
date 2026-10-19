// Apply saved colors before the first paint, including the public offline page.
(function () {
  try {
    var saved = JSON.parse(localStorage.getItem("oestegou:appearance") || "null") || {};
    var dark = saved.theme === "dark" || (!["light", "dark"].includes(saved.theme) && matchMedia("(prefers-color-scheme: dark)").matches);
    var root = document.documentElement;
    root.classList.toggle("dark", dark);
    root.classList.toggle("contrast-more", saved.contrast === true);
    root.classList.toggle("reduce-motion", saved.reducedMotion === true);
    root.style.colorScheme = dark ? "dark" : "light";
    root.style.fontSize = ({ normal: "16px", large: "18px", larger: "20px" })[saved.fontSize] || "16px";
    document.querySelector('meta[name="theme-color"]').content = dark ? "#0d1424" : "#172554";
  } catch { /* The system remains usable when browser storage is disabled. */ }
}());

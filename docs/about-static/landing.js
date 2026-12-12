const root = document.documentElement;
const header = document.querySelector(".landing-header");
const languageButton = document.querySelector("#language");
const themeButton = document.querySelector("#theme");

const description = document.querySelector('meta[name="description"]');
const englishDescription = description.content;

function syncControls() {
  const bangla = root.lang === "bn";
  const light = root.dataset.theme === "light";
  description.content = bangla ? description.dataset.bn : englishDescription;
  languageButton.textContent = bangla ? "EN" : "বাংলা";
  languageButton.setAttribute("aria-label", bangla ? "View in English" : "বাংলায় দেখুন");
  themeButton.setAttribute("aria-label", bangla
    ? (light ? "ডার্ক থিম চালু করুন" : "লাইট থিম চালু করুন")
    : (light ? "Switch to dark theme" : "Switch to light theme"));
  themeButton.firstElementChild.textContent = light ? "☾" : "☀";
}
languageButton.addEventListener("click", () => {
  root.lang = root.lang === "en" ? "bn" : "en";
  syncControls();
});
themeButton.addEventListener("click", () => {
  root.dataset.theme = root.dataset.theme === "light" ? "dark" : "light";
  syncControls();
});
let lastY = window.scrollY;
window.addEventListener("scroll", () => {
  const y = Math.max(0, window.scrollY);
  if (y > 1 && Math.abs(y - lastY) < 6) return;
  header.classList.toggle("is-hidden", y > 1 && y < lastY);
  lastY = y;
}, {passive:true});

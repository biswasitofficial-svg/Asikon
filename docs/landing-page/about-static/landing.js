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
  header.classList.toggle("is-hidden", y > 1 && y > lastY);
  lastY = y;
}, {passive:true});

const sectionLinks = [...document.querySelectorAll(".tab-strip a")];
const sections = sectionLinks.map(link => document.querySelector(link.hash));
function highlightSection() {
  const edge = parseFloat(getComputedStyle(root).scrollPaddingTop) + 4;
  let current = 0;
  for (let i = 1; i < sections.length; i++) {
    if (sections[i].getBoundingClientRect().top <= edge) current = i;
  }
  if (window.scrollY > 0 && window.innerHeight + window.scrollY >= root.scrollHeight - 2) current = sections.length - 1;
  const target = sectionLinks[current];
  if (target.hasAttribute("aria-current")) return;
  sectionLinks.forEach(link => link.removeAttribute("aria-current"));
  target.setAttribute("aria-current", "location");
  const strip = target.parentElement;
  const offset = target.getBoundingClientRect().left - strip.getBoundingClientRect().left;
  if (offset < 0 || offset + target.offsetWidth > strip.clientWidth) {
    strip.scrollLeft += offset - (strip.clientWidth - target.offsetWidth) / 2;
  }
}
window.addEventListener("scroll", highlightSection, {passive:true});
window.addEventListener("resize", highlightSection);
window.addEventListener("load", highlightSection);

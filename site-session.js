import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import { auth } from "./firebase-client.js";

const t = value => window.NexoraI18n?.t(value) ?? value;
const chip = document.querySelector("#site-session-chip");
const accountLinks = [...document.querySelectorAll('.route-nav a[href$="/account/"]')];
const welcome = document.querySelector("#site-welcome");
let activeUser = null;

function renderSession() {
  const user = activeUser;
  if (chip) {
    chip.hidden = false;
    chip.textContent = user ? `● ${user.email || t("Аккаунт NEXORA")}` : `○ ${t("Гость")}`;
    chip.title = user ? t("Единый аккаунт активен") : t("Гостевой режим");
    chip.classList.toggle("is-guest", !user);
  }

  for (const link of accountLinks) {
    const base = t("Аккаунт");
    if (user) {
      const label = (user.displayName || user.email || "NEXORA").split("@")[0];
      link.textContent = `${base} · ${label}`;
      link.classList.add("is-authenticated");
      link.setAttribute("aria-label", `${base}: ${user.email || label}`);
    } else {
      link.textContent = base;
      link.classList.remove("is-authenticated");
      link.setAttribute("aria-label", base);
    }
  }

  if (welcome) {
    welcome.hidden = !user;
    if (user) {
      const label = user.displayName || (user.email || "NEXORA").split("@")[0];
      welcome.querySelector("[data-welcome-title]").textContent = `${t("С возвращением")}, ${label}!`;
      welcome.querySelector("[data-welcome-copy]").textContent = t("Аккаунт автоматически синхронизирован с NEXORA для Windows.");
    }
  }
}

onAuthStateChanged(auth, user => {
  activeUser = user;
  renderSession();
});
window.addEventListener("nexora-language-changed", renderSession);

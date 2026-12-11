document.addEventListener("DOMContentLoaded", () => {
  const languageToggle = document.querySelector<HTMLElement>("[data-language-toggle]");
  const languageMenu = document.querySelector<HTMLElement>("[data-language-menu]");

  if (languageToggle && languageMenu) {
    const closeLanguageMenu = () => {
      languageMenu.hidden = true;
      languageToggle.setAttribute("aria-expanded", "false");
    };

    languageToggle.addEventListener("click", (event) => {
      event.stopPropagation();
      const willOpen = languageMenu.hidden;
      languageMenu.hidden = !willOpen;
      languageToggle.setAttribute("aria-expanded", willOpen ? "true" : "false");
    });

    languageMenu.querySelectorAll<HTMLElement>("[data-language-option]").forEach((option) => {
      option.addEventListener("click", () => {
        languageToggle.textContent = `${(option.textContent || "").trim()} ▾`;
        closeLanguageMenu();
      });
    });

    document.addEventListener("click", (event) => {
      const target = event.target as Node;
      if (!languageToggle.contains(target) && !languageMenu.contains(target)) {
        closeLanguageMenu();
      }
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        closeLanguageMenu();
      }
    });
  }
});

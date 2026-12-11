function fallbackCopy(text: string): boolean {
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.append(textarea);
  textarea.select();

  try {
    const legacyDocument = document as unknown as { execCommand(commandId: string): boolean };
    return legacyDocument.execCommand("copy");
  } finally {
    textarea.remove();
  }
}

document.querySelectorAll<HTMLButtonElement>("[data-copy-button]").forEach((button) => {
  button.addEventListener("click", async () => {
    const value = button.dataset.copyValue ?? "";
    const defaultLabel = button.textContent ?? "";
    const successLabel = button.dataset.copySuccessLabel ?? defaultLabel;
    const status = button.parentElement?.querySelector<HTMLElement>("[data-copy-status]");
    let copied = false;

    try {
      await navigator.clipboard.writeText(value);
      copied = true;
    } catch {
      copied = fallbackCopy(value);
    }

    if (!copied) {
      if (status) status.textContent = `コピーできませんでした。コピーする内容は${value}です。`;
      return;
    }

    button.textContent = successLabel;
    button.classList.add("is-copied");
    if (status) status.textContent = `${value}をコピーしました。`;
    window.setTimeout(() => {
      button.textContent = defaultLabel;
      button.classList.remove("is-copied");
    }, 2000);
  });
});

document.querySelectorAll<HTMLElement>("[data-copy-surface]").forEach((surface) => {
  surface.addEventListener("click", (event) => {
    if (!(event.target instanceof Element) || event.target.closest("a, button")) {
      return;
    }
    surface.querySelector<HTMLButtonElement>("[data-copy-button]")?.click();
  });
});

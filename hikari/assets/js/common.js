const menuButton =
  document.getElementById("menuButton");

const globalMenu =
  document.getElementById("globalMenu");

function openMenu() {
  menuButton.classList.add("is-open");
  globalMenu.classList.add("is-open");
  document.body.classList.add("menu-open");

  menuButton.setAttribute(
    "aria-expanded",
    "true"
  );

  globalMenu.setAttribute(
    "aria-hidden",
    "false"
  );

  menuButton.setAttribute(
    "aria-label",
    "メニューを閉じる"
  );
}

function closeMenu() {
  menuButton.classList.remove("is-open");
  globalMenu.classList.remove("is-open");
  document.body.classList.remove("menu-open");

  menuButton.setAttribute(
    "aria-expanded",
    "false"
  );

  globalMenu.setAttribute(
    "aria-hidden",
    "true"
  );

  menuButton.setAttribute(
    "aria-label",
    "メニューを開く"
  );
}

menuButton.addEventListener(
  "click",
  () => {
    const isOpen =
      globalMenu.classList.contains(
        "is-open"
      );

    if (isOpen) {
      closeMenu();
    } else {
      openMenu();
    }
  }
);

/* メニュー項目を押したら閉じる */
globalMenu
  .querySelectorAll("a")
  .forEach((link) => {
    link.addEventListener(
      "click",
      closeMenu
    );
  });

/* Escapeキーで閉じる */
document.addEventListener(
  "keydown",
  (event) => {
    if (event.key === "Escape") {
      closeMenu();
    }
  }
);




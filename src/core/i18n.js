const dictionaries = {
  ru: {
    browserTitle: "Veltor Browser", navigation: "Навигация", newTab: "Новая вкладка",
    back: "Назад", forward: "Вперёд", reload: "Обновить", addressLabel: "Адрес сайта",
    addressPlaceholder: "Введите адрес или поисковый запрос", go: "Перейти",
    addBookmark: "Добавить закладку", history: "История", settings: "Настройки",
    home: "Главная", bookmarks: "Закладки", enginePreview: "Veltor Engine · Preview",
    welcomeEyebrow: "НЕЗАВИСИМЫЙ ПРОЕКТ БРАУЗЕРА", welcomeTitle: "Добро пожаловать в",
    welcomeSubtitle: "Своя архитектура. Свой путь. Свой браузер.",
    searchPlaceholder: "Поиск или адрес сайта", open: "Открыть",
    engineNote: "Демонстрационная оболочка и экспериментальный HTML/CSS-парсер.",
    ready: "Готов к работе", languageTitle: "Выберите язык",
    languageDescription: "Выберите язык интерфейса Veltor. Его можно изменить позже в настройках.",
    languageRussian: "Русский", languageEnglish: "English", continue: "Продолжить",
    loading: "Загрузка…", enterAddress: "Введите адрес сайта или поисковый запрос",
    loadingUrl: "Загрузка: ", unsupportedType: "Этот тип содержимого пока не поддерживается",
    pageProcessed: "Документ обработан экспериментальным движком Veltor",
    pageUnavailable: "Страница недоступна", corsHint: "В этой версии сетевые запросы выполняются через Fetch API и могут блокироваться политикой CORS сайта.",
    loadError: "Ошибка загрузки", addedBookmark: "Добавлено в закладки",
    bookmarkRemoved: "Закладка удалена", closeTab: "Закрыть вкладку",
    closePanel: "Закрыть панель", settingsTitle: "Настройки Veltor",
    version: "Версия: 0.2.0 Preview", engine: "Движок: Veltor Experimental",
    scripts: "JavaScript сайтов: пока не поддерживается",
    network: "Сеть: Fetch API, ограничения CORS",
    privacy: "Приватность: запросы без credentials",
    chooseLanguage: "Язык интерфейса", empty: "Пока здесь пусто",
    clearHistory: "Очистить историю", historyCleared: "История очищена",
    newTabStatus: "Новая вкладка", delete: "Удалить",
    example: "Example", mdn: "MDN Web Docs", github: "GitHub",
    languageChanged: "Язык интерфейса изменён"
  },
  en: {
    browserTitle: "Veltor Browser", navigation: "Navigation", newTab: "New tab",
    back: "Back", forward: "Forward", reload: "Reload", addressLabel: "Website address",
    addressPlaceholder: "Enter an address or search", go: "Go",
    addBookmark: "Add bookmark", history: "History", settings: "Settings",
    home: "Home", bookmarks: "Bookmarks", enginePreview: "Veltor Engine · Preview",
    welcomeEyebrow: "INDEPENDENT BROWSER PROJECT", welcomeTitle: "Welcome to",
    welcomeSubtitle: "Independent architecture. Independent path. Your browser.",
    searchPlaceholder: "Search or enter a website", open: "Open",
    engineNote: "Demo shell and experimental HTML/CSS parser.",
    ready: "Ready", languageTitle: "Choose your language",
    languageDescription: "Choose the Veltor interface language. You can change it later in Settings.",
    languageRussian: "Русский", languageEnglish: "English", continue: "Continue",
    loading: "Loading…", enterAddress: "Enter a website address or search query",
    loadingUrl: "Loading: ", unsupportedType: "This content type is not supported yet",
    pageProcessed: "Document processed by the experimental Veltor engine",
    pageUnavailable: "Page unavailable", corsHint: "Network requests use the Fetch API in this version and may be blocked by a website's CORS policy.",
    loadError: "Loading error", addedBookmark: "Added to bookmarks",
    bookmarkRemoved: "Bookmark removed", closeTab: "Close tab",
    closePanel: "Close panel", settingsTitle: "Veltor Settings",
    version: "Version: 0.2.0 Preview", engine: "Engine: Veltor Experimental",
    scripts: "Website JavaScript: not supported yet",
    network: "Network: Fetch API, CORS limitations",
    privacy: "Privacy: requests omit credentials",
    chooseLanguage: "Interface language", empty: "Nothing here yet",
    clearHistory: "Clear history", historyCleared: "History cleared",
    newTabStatus: "New tab", delete: "Delete",
    example: "Example", mdn: "MDN Web Docs", github: "GitHub",
    languageChanged: "Interface language changed"
  }
};

let activeLanguage = "ru";

export function getLanguage() {
  try { return localStorage.getItem("veltor.language") || null; }
  catch { return null; }
}

export function setLanguage(language) {
  activeLanguage = language === "en" ? "en" : "ru";
  try { localStorage.setItem("veltor.language", activeLanguage); } catch {}
  document.documentElement.lang = activeLanguage;
  applyTranslations();
}

export function t(key) {
  return dictionaries[activeLanguage][key] ?? dictionaries.ru[key] ?? key;
}

export function applyTranslations() {
  document.querySelectorAll("[data-i18n]").forEach((element) => {
    const key = element.dataset.i18n;
    element.textContent = t(key);
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((element) => {
    element.placeholder = t(element.dataset.i18nPlaceholder);
  });
  document.querySelectorAll("[data-i18n-aria]").forEach((element) => {
    element.setAttribute("aria-label", t(element.dataset.i18nAria));
  });
  document.querySelectorAll("[data-i18n-title]").forEach((element) => {
    element.title = t(element.dataset.i18nTitle);
  });
  document.title = t("browserTitle");
}

const dictionaries = {
  ru: {
    browserTitle: "Veltor Browser", navigation: "Навигация", newTab: "Новая вкладка",
    back: "Назад", forward: "Вперёд", reload: "Обновить", addressLabel: "Адрес сайта",
    addressPlaceholder: "Введите адрес или поисковый запрос", go: "Перейти",
    addBookmark: "Добавить закладку", history: "История", settings: "Настройки",
    home: "Главная", bookmarks: "Закладки", tools: "Инструменты", openInSystemBrowser: "Открыть в системном браузере", externalOpenFailed: "Не удалось открыть ссылку.", quickAccess: "Быстрый доступ", quickHint: "Избранные сайты", enginePreview: "Veltor Engine · Preview",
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
    version: "Версия: 0.4.3 Preview", engine: "Движок: Veltor Experimental",
    officialSiteOpened: "Открыт адрес из каталога официальных сайтов: {name}.",
    searchResultsUnverified: "Поиск не подтверждает подлинность сайтов. Проверяйте домен перед вводом данных.",
    securityTitle: "Veltor Guard · проверка страницы",
    securityClear: "Распространённые подозрительные признаки не обнаружены.",
    securityWarning: "Есть признаки, которые стоит проверить:",
    securityDanger: "Обнаружены потенциально опасные признаки:",
    securityLimitations: "Это эвристическая проверка исходного HTML и адреса, а не полноценный антивирус. Отсутствие предупреждений не гарантирует безопасность. Скрипты сайтов в этой версии не исполняются.",
    securityFindingInsecureConnection: "Соединение использует HTTP без шифрования.",
    securityFindingPunycode: "В домене есть Punycode-кодировка; внимательно проверьте написание адреса.",
    securityFindingLookalike: "Домен похож на адрес известного сервиса, но не совпадает с его официальным доменом.",
    securityFindingPasswordForm: "Форма пароля отправляет данные через незашифрованный HTTP.",
    securityFindingExternalScript: "Страница подключает JavaScript с другого домена.",
    securityFindingObfuscatedScript: "Найдено сочетание признаков обфускации и динамического выполнения кода.",
    securityFindingEmbedded: "Обнаружен iframe или встроенный активный объект.",
    securityFindingTruncated: "Проверена только начальная часть большого документа.",
    securityFindingGeneric: "Обнаружен признак, требующий дополнительной проверки.",
    scripts: "JavaScript сайтов: пока не поддерживается",
    network: "Сеть: Fetch API, ограничения CORS",
    privacy: "Приватность: запросы без credentials",
    chooseLanguage: "Язык интерфейса", empty: "Пока здесь пусто",
    clearHistory: "Очистить историю", historyCleared: "История очищена",
    newTabStatus: "Новая вкладка", delete: "Удалить",
    example: "Example", mdn: "MDN Web Docs", github: "GitHub",
    languageChanged: "Язык интерфейса изменён",
    appearance: "Внешний вид",
    theme: "Тема оформления",
    themeHelp: "Цветовая схема интерфейса.",
    themeDark: "Ночная",
    themeLight: "Светлая",
    themeGraphite: "Графитовая",
    fontScale: "Масштаб интерфейса",
    compactUI: "Компактный интерфейс",
    compactUIHelp: "Уменьшает высоту панелей и отступы.",
    performance: "Производительность",
    memoryMode: "Режим ресурсов",
    memoryModeHelp: "Экономный режим: одна вкладка, загрузка страниц до 1 МБ, отключение анимаций и тяжёлых эффектов.",
    memoryLow: "Экономия памяти",
    memoryBalanced: "Сбалансированный",
    memoryHigh: "Больше вкладок",
    privacyProtection: "Приватность и сеть",
    webrtcProtection: "Ограничить WebRTC-утечки",
    webrtcHelp: "Ограничивает прямые UDP/WebRTC-соединения. Не скрывает публичный IP от обычных сайтов.",
    proxyTitle: "Пользовательский прокси",
    proxyHelp: "Прокси применяется только к сетевым запросам Veltor. Используйте только доверенный сервер.",
    proxyPlaceholder: "socks5://127.0.0.1:9050",
    applyProxy: "Применить прокси",
    proxyLoading: "Проверка настроек прокси…",
    proxyActive: "Прокси включён:",
    proxyDisabled: "Прокси выключен. Используются системные настройки сети.",
    proxyError: "Не удалось применить прокси:",
    desktopOnly: "Эта функция доступна в настольной версии Electron.",
    cacheSection: "Кэш и память",
    clearCacheButton: "Очистить HTTP-кэш",
    cacheCleared: "HTTP-кэш очищен",
    readMemory: "Измерить память Veltor",
    memoryUsage: "Примерно {mb} МБ в {count} процессах Veltor (рабочий набор).",
    settingsSaved: "Настройки сохранены",
    runtimeApplyFailed: "Не удалось применить настройку в настольной оболочке.",
    tabLimit: "Достигнут лимит вкладок для выбранного режима: {limit}.",
    keyboardShortcuts: "Клавиатурные сочетания",
    keyboardShortcutsHelp: "Ctrl/⌘ + L — адресная строка · Ctrl/⌘ + T — новая вкладка · Ctrl/⌘ + W — закрыть вкладку · Ctrl/⌘ + R — обновить · Alt + ←/→ — назад/вперёд"
  },
  en: {
    browserTitle: "Veltor Browser", navigation: "Navigation", newTab: "New tab",
    back: "Back", forward: "Forward", reload: "Reload", addressLabel: "Website address",
    addressPlaceholder: "Enter an address or search", go: "Go",
    addBookmark: "Add bookmark", history: "History", settings: "Settings",
    home: "Home", bookmarks: "Bookmarks", tools: "Tools", openInSystemBrowser: "Open in system browser", externalOpenFailed: "Could not open this link.", quickAccess: "Quick access", quickHint: "Favorite websites", enginePreview: "Veltor Engine · Preview",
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
    version: "Version: 0.4.3 Preview", engine: "Engine: Veltor Experimental",
    officialSiteOpened: "Opened the curated official address for {name}.",
    searchResultsUnverified: "Search results are not verified. Check the domain before entering information.",
    securityTitle: "Veltor Guard · page inspection",
    securityClear: "No common suspicious patterns were detected.",
    securityWarning: "Some patterns deserve a closer look:",
    securityDanger: "Potentially dangerous patterns were detected:",
    securityLimitations: "This is a heuristic inspection of page HTML and its address, not a full antivirus. No warning does not guarantee safety. Website scripts are not executed in this version.",
    securityFindingInsecureConnection: "The connection uses unencrypted HTTP.",
    securityFindingPunycode: "The domain uses Punycode; inspect its spelling carefully.",
    securityFindingLookalike: "The domain resembles a known service but does not match its official domain.",
    securityFindingPasswordForm: "A password form submits data over unencrypted HTTP.",
    securityFindingExternalScript: "The page references JavaScript hosted on another domain.",
    securityFindingObfuscatedScript: "A combination of code obfuscation and dynamic execution patterns was detected.",
    securityFindingEmbedded: "An iframe or embedded active object was found.",
    securityFindingTruncated: "Only the beginning of this large document was inspected.",
    securityFindingGeneric: "A pattern requiring further review was detected.",
    scripts: "Website JavaScript: not supported yet",
    network: "Network: Fetch API, CORS limitations",
    privacy: "Privacy: requests omit credentials",
    chooseLanguage: "Interface language", empty: "Nothing here yet",
    clearHistory: "Clear history", historyCleared: "History cleared",
    newTabStatus: "New tab", delete: "Delete",
    example: "Example", mdn: "MDN Web Docs", github: "GitHub",
    languageChanged: "Interface language changed",
    appearance: "Appearance",
    theme: "Theme",
    themeHelp: "Choose the browser interface color scheme.",
    themeDark: "Midnight",
    themeLight: "Light",
    themeGraphite: "Graphite",
    fontScale: "Interface scale",
    compactUI: "Compact interface",
    compactUIHelp: "Reduces toolbar height and spacing.",
    performance: "Performance",
    memoryMode: "Resource mode",
    memoryModeHelp: "Tab limit: 4, 8 or 12. Low-memory mode disables animated images.",
    memoryLow: "Save memory",
    memoryBalanced: "Balanced",
    memoryHigh: "More tabs",
    privacyProtection: "Privacy and network",
    webrtcProtection: "Limit WebRTC IP exposure",
    webrtcHelp: "Restricts direct WebRTC UDP connections. It does not hide your public IP from ordinary websites.",
    proxyTitle: "Custom proxy",
    proxyHelp: "Proxy routing applies only to Veltor network requests. Use a server you trust.",
    proxyPlaceholder: "socks5://127.0.0.1:9050",
    applyProxy: "Apply proxy",
    proxyLoading: "Checking proxy settings…",
    proxyActive: "Proxy enabled:",
    proxyDisabled: "Proxy disabled. System network settings are used.",
    proxyError: "Could not apply proxy:",
    desktopOnly: "This feature is available in the Electron desktop build.",
    cacheSection: "Cache and memory",
    clearCacheButton: "Clear HTTP cache",
    cacheCleared: "HTTP cache cleared",
    readMemory: "Measure Veltor memory",
    memoryUsage: "About {mb} MB across {count} Veltor processes (working set).",
    settingsSaved: "Settings saved",
    runtimeApplyFailed: "The desktop shell could not apply this setting.",
    tabLimit: "The selected resource mode has reached its tab limit: {limit}.",
    keyboardShortcuts: "Keyboard shortcuts",
    keyboardShortcutsHelp: "Ctrl/⌘ + L — address bar · Ctrl/⌘ + T — new tab · Ctrl/⌘ + W — close tab · Ctrl/⌘ + R — reload · Alt + ←/→ — back/forward"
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

# Veltor Browser

**Veltor** — экспериментальный проект независимого браузера. Сейчас это ранний Preview интерфейса и отдельных модулей обработки HTML/CSS, а не полноценная замена Chrome или Firefox.

## Версия 0.2.0 Preview

В проекте есть:
- интерфейс с вкладками, адресной строкой и навигацией;
- локальные история и закладки;
- экспериментальный HTML-парсер и ограниченный CSS-парсер;
- ограниченный набор HTML-элементов при выводе документа;
- базовые автоматические тесты;
- настольная оболочка Electron для запуска интерфейса отдельным приложением;
- конфигурация сборки Windows установщика EXE.

## Запуск веб-версии

Требуется Python 3:
```bash
python -m http.server 8000
```
Откройте http://localhost:8000.

## Запуск настольной версии

Требуется Node.js 22 или новее:
```bash
npm install
npm run desktop
```

## Сборка установщика Windows

На Windows x64 выполните:
```bash
npm install
npm run dist:win
```
Готовый установщик появится в папке release/.

## Тесты

```bash
npm test
```

## Горячие клавиши

- Ctrl+L — адресная строка;
- Ctrl+T — новая вкладка;
- Ctrl+W — закрыть вкладку;
- Escape — закрыть открытую панель.

## Важные ограничения

Настольная оболочка Electron пока служит способом запускать интерфейс как отдельную программу. Она не является собственным движком Veltor. Веб-страницы загружаются через Fetch API и могут блокироваться CORS; JavaScript сайтов не исполняется; поддержка HTML/CSS ограничена. Ссылки из просмотренных страниц открываются во внешнем браузере.

Для настоящего браузерного движка ещё предстоит разработать собственные сетевой стек, DOM, CSS cascade/layout, paint/compositor, JavaScript runtime, изоляцию сайтов и проверки совместимости с веб-стандартами.

## Структура

- index.html — интерфейс;
- src/app.js — приложение и навигация;
- src/core/ — состояние вкладок, URL и хранилище;
- src/engine/ — экспериментальные HTML/CSS-модули;
- src/ui/ — стили;
- desktop/main.cjs — настольная оболочка;
- test/ — тесты;
- .github/workflows/ — CI.


## Interface languages

On the first launch, Veltor asks the user to choose Russian or English. The choice is saved locally and can be changed later in Settings. The language system is modular, so additional translations can be added without rewriting browser navigation.

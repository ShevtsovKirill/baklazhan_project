# Изменения по отзывам (Lab 7)

Пути — относительно `app/frontend` и `app/backend`. Код Lab 5 до изменений лежит в `../lab5-backend`.

| Код | Изменение | Файлы |
| --- | --- | --- |
| P1 | «Нашлось в других режимах» в пустом результате поиска; запрос переносится в выбранный режим | `src/components/catalog/EmptyState.tsx` (переписан), `src/lib/searchHandoff.ts` (новый), `src/context/CatalogFiltersContext.tsx`, `src/components/catalog/ProductCatalog.tsx`, `src/styles/catalog/EmptyState.module.css` |
| P2 | Полоска прогресса до бесплатной доставки, крупнее текст | `src/components/cart/CartSummary.tsx`, `src/styles/cart/CartSummary.module.css` |
| P3 | Кнопка «⚙️ Фильтры» со счётчиком на экранах ≤ 860 px | `src/components/filters/FiltersSidebar.tsx` (стал клиентским), `src/styles/filters/FiltersSidebar.module.css`, `src/styles/layout/ModeLayout.module.css` |
| P4 | Телефон в любом формате на сервере + понятная ошибка; подсказка под полем; «Запомнить мои данные» | бэкенд: `src/lib/schemas.js`, `tests/api.test.js` (новый тест); фронтенд: `src/components/cart/CheckoutForm.tsx`, `src/lib/storage.ts` (`customerStore`), `src/styles/cart/Checkout.module.css` |
| P5 | Страница «Доставка и оплата», рабочие ссылки в подвале (`tel:`, `mailto:`) | `src/app/delivery/page.tsx` (новый), `src/styles/ui/InfoPage.module.css` (новый), `src/components/layout/Footer.tsx`, `src/styles/layout/Footer.module.css` |
| P6 | Кнопка и окно «Оставить отзыв» → `POST /api/feedback` | `src/components/feedback/FeedbackButton.tsx` (новый), `src/styles/feedback/Feedback.module.css` (новый), `src/components/layout/Footer.tsx` |
| P7 | Темнее второстепенный текст (контраст 5.0 → 7.4:1), рамка `:focus-visible` | `src/styles/theme.css`, `src/styles/globals.css` |
| P13 | Название режима рядом с переключателем видно и на телефоне | `src/styles/mode-switch/ModeSwitch.module.css` |
| — | Исправлено при проверке: в админке пустые звёзды «☆» выглядели как заполненные | `src/components/admin/FeedbackTab.tsx`, `src/styles/admin/Admin.module.css` |

Проверка после изменений: `npm run lint`, `npx tsc --noEmit`, `npm run build` — без ошибок;
тесты бэкенда — 25 из 25; тесты безопасности Lab 6 — 51 из 51 (запускались против этой версии).

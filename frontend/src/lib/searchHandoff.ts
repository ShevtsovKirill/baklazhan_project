// Передача поискового запроса при переходе в другой режим.
// Фильтры живут внутри режима и сбрасываются при его смене (см. app/[mode]/layout.tsx),
// поэтому запрос «кола» из «Полезного» кладём сюда, а новый режим забирает его один раз.
// [Lab 7, P1: «поиск ищет только в текущем режиме»]

let pendingSearch: string | null = null;

export function handOffSearch(search: string) {
  pendingSearch = search;
}

export function takeHandedOffSearch(): string {
  const search = pendingSearch ?? "";
  // очищаем чуть позже: в режиме разработки React вызывает инициализатор состояния дважды
  if (pendingSearch !== null) setTimeout(() => (pendingSearch = null), 0);
  return search;
}

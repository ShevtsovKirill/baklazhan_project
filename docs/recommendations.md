# «Подобрали для вас» — как работают рекомендации

Простая система правил **«если купил X — предложи Y»**. Никакого машинного обучения:
список правил в `backend/rules.py` + история покупок в SQLite.

## Схема

```
  Браузер (Next.js, :3000)                Python-бэкенд (FastAPI, :8000)
 ┌─────────────────────────┐             ┌──────────────────────────────────┐
 │ «Оформить заказ»        │ POST        │ /api/orders                      │
 │  корзина + user_id ─────┼─/api/orders─┼─► PurchaseStore (purchases.db)   │
 │                         │             │      user_id │ product_id │ qty  │
 │                         │             │                     │            │
 │ Блок «Подобрали для вас»│ GET         │ /api/recommendations    ▼ история│
 │  mode + корзина ────────┼─/api/recom..┼─► Recommender ◄── RULES          │
 │                         │             │       │       ◄── каталог из     │
 │  карточки товаров  ◄────┼─────────────┼───────┘           src/data/*.ts  │
 └─────────────────────────┘ id товаров  └──────────────────────────────────┘
        (Next.js проксирует /api/* на :8000 — см. next.config.ts)
```

`user_id` — анонимный id, который сайт один раз создаёт и хранит в localStorage.

## Из чего состоит правило

```python
Rule(
    name="kefir_dairy_to_yogurt",
    reason="Вы берёте кефир и молочное — попробуйте йогурты",  # подпись над товарами
    when_all=("kw:кефир",),                                    # ВСЕ условия обязательны
    when_any=("kw:молоко", "kw:творог", "kw:сыр"),             # хотя бы одно
    offer=("kw:йогурт", "kw:скир"),                            # что предложить
    weight=3,                                                  # приоритет
)
```

Селекторы одинаковые для условий и для `offer`:

| Селектор     | Под него подходит                       |
| ------------ | --------------------------------------- |
| `cat:dairy`  | любой товар категории                   |
| `kw:кефир`   | товар, в названии которого есть «кефир» |
| `id:44`      | конкретный товар                        |

## Алгоритм (псевдокод)

```
function recommend(user_id, mode, cart, limit = 4):
    owned = history(user_id) + cart                # {товар: сколько штук}

    # 1. какие правила сработали
    fired = []
    for rule in RULES:
        if every selector in rule.when_all matches something in owned
           and (rule.when_any is empty or any selector matches something in owned):
            evidence = number of owned items that satisfied the conditions
            score = rule.weight * (1 + evidence / (evidence + 3))   # больше покупок → чуть выше, но не больше ×2
            fired.append((score, rule))
    sort fired by score, highest first

    # 2. кандидаты: товары открытого режима, которых ещё нет в истории и корзине
    fresh = [p for p in catalog if p.mode == mode and p not in owned]

    # 3. набираем товары по правилам, начиная с самого сильного
    picked = []
    for rule in fired:
        hits = [p for p in fresh if p matches any selector in rule.offer and p not in picked]
        sort hits by rating, highest first
        picked += hits[: limit - len(picked)]
        if len(picked) == limit: break

    # 4. ни одно правило не дало товаров → показываем хиты режима
    if picked is empty:
        return "Хиты магазина", top-rated fresh products
    return reason of the first rule that gave products, picked
```

## Пример

История: кефир ×2, молоко ×1. Режим «Полезное».

1. Сработали: `kefir_dairy_to_yogurt` (вес 3), `kefir_to_yogurt` (2), `milk_to_oats` (1.5).
2. Самое сильное — `kefir_dairy_to_yogurt`, оно предлагает `kw:йогурт`, `kw:скир`.
3. Результат: йогурт греческий, йогурт манго-маракуйя, йогурт питьевой, скир —
   с подписью «Вы берёте кефир и молочное — попробуйте йогурты».

## Важные детали

- **Только текущий режим.** Правило «сладкое → полезные закуски» сработает на странице «Полезное»,
  а алкоголь никогда не появится в «Полезном».
- **Уже купленное не предлагаем** — блок про «попробуйте новое».
- **Корзина тоже считается**: положил помидоры и моцареллу — предложим капрезе ещё до заказа.
- **Блок обновляется** при смене режима и после заказа, а не на каждый клик «в корзину»,
  чтобы карточки не прыгали под курсором.
- **Нет бэкенда — нет блока**: сайт работает как раньше.

## Как добавить правило

Одна строка в `RULES` в `backend/rules.py`, затем `pytest backend -q` — тест
`test_every_rule_offers_something` проверит, что под `offer` подходит хотя бы один товар.

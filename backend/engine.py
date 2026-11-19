"""История покупок (SQLite) и выбор рекомендаций по правилам из rules.py."""

from __future__ import annotations

import sqlite3
from collections import Counter
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from pathlib import Path

from catalog import Product
from rules import RULES, Rule

DEFAULT_TITLE = "Подобрали для вас"
FALLBACK_REASON = "Хиты магазина — их чаще всего берут"


# ---------------------------------------------------------------- история покупок
class PurchaseStore:
    """Таблица purchases: одна строка = один товар в одном заказе."""

    def __init__(self, path: str | Path = "purchases.db") -> None:
        self._db = sqlite3.connect(path, check_same_thread=False)
        self._db.execute(
            """CREATE TABLE IF NOT EXISTS purchases (
                   user_id    TEXT    NOT NULL,
                   product_id INTEGER NOT NULL,
                   qty        INTEGER NOT NULL,
                   created_at TEXT    NOT NULL DEFAULT CURRENT_TIMESTAMP)"""
        )
        self._db.execute("CREATE INDEX IF NOT EXISTS idx_purchases_user ON purchases(user_id)")
        self._db.commit()

    def add_order(self, user_id: str, items: Mapping[int, int]) -> int:
        rows = [(user_id, pid, qty) for pid, qty in items.items() if qty > 0]
        with self._db:  # транзакция
            self._db.executemany("INSERT INTO purchases (user_id, product_id, qty) VALUES (?, ?, ?)", rows)
        return len(rows)

    def history(self, user_id: str) -> Counter[int]:
        """{id товара: сколько штук куплено за всё время}"""
        cur = self._db.execute(
            "SELECT product_id, SUM(qty) FROM purchases WHERE user_id = ? GROUP BY product_id", (user_id,)
        )
        return Counter(dict(cur.fetchall()))

    def close(self) -> None:
        self._db.close()


# ---------------------------------------------------------------- движок правил
def matches(product: Product, selector: str) -> bool:
    kind, _, value = selector.partition(":")
    if kind == "cat":
        return product.category == value
    if kind == "kw":
        return value.lower() in product.lname
    if kind == "id":
        return product.id == int(value)
    raise ValueError(f"Неизвестный селектор: {selector!r}")


@dataclass(frozen=True, slots=True)
class Recommendation:
    title: str
    reason: str
    rule: str | None  # None — сработал запасной вариант «хиты»
    product_ids: list[int]


class Recommender:
    def __init__(self, catalog: Mapping[int, Product], rules: Iterable[Rule] = RULES) -> None:
        self.catalog = catalog
        self.rules = tuple(rules)
        for rule in self.rules:  # опечатку в селекторе лучше поймать при старте
            for sel in (*rule.offer, *rule.when_all, *rule.when_any):
                matches(next(iter(catalog.values())), sel)

    def _support(self, owned: Counter[int], selector: str) -> int:
        """Сколько штук купленных товаров подходит под селектор (0 — условие не выполнено)."""
        return sum(qty for pid, qty in owned.items() if matches(self.catalog[pid], selector))

    def _score(self, rule: Rule, owned: Counter[int]) -> float:
        """0 — правило не сработало; иначе weight × (1 + доля «подтверждающих» покупок)."""
        all_support = [self._support(owned, s) for s in rule.when_all]
        any_support = [self._support(owned, s) for s in rule.when_any]
        if not all(all_support) or (rule.when_any and not any(any_support)):
            return 0.0
        evidence = sum(all_support) + sum(any_support)
        return rule.weight * (1 + evidence / (evidence + 3))  # растёт с покупками, но не больше ×2

    def recommend(
        self,
        history: Counter[int],
        mode: str,
        cart: Mapping[int, int] | None = None,
        limit: int = 4,
    ) -> Recommendation:
        cart = cart or {}
        owned = Counter({pid: q for pid, q in (history + Counter(cart)).items() if pid in self.catalog})

        scored = sorted(
            ((s, rule) for rule in self.rules if (s := self._score(rule, owned)) > 0),
            key=lambda pair: pair[0],
            reverse=True,
        )

        # предлагаем то, чего человек ещё не брал и чего нет в корзине — только в текущем режиме
        fresh = [p for p in self.catalog.values() if p.mode == mode and p.id not in owned]
        by_rating = lambda p: (p.rating, p.is_special)  # noqa: E731

        picked: list[int] = []
        top_rule: Rule | None = None
        for _, rule in scored:
            hits = sorted((p for p in fresh if p.id not in picked and any(matches(p, s) for s in rule.offer)),
                          key=by_rating, reverse=True)
            if hits and top_rule is None:
                top_rule = rule
            picked += [p.id for p in hits[: limit - len(picked)]]
            if len(picked) >= limit:
                break

        if top_rule is None:  # истории нет или ни одно правило не дало товаров
            hits = sorted(fresh, key=lambda p: (p.is_special, p.rating), reverse=True)
            return Recommendation(DEFAULT_TITLE, FALLBACK_REASON, None, [p.id for p in hits[:limit]])

        return Recommendation(DEFAULT_TITLE, top_rule.reason, top_rule.name, picked)

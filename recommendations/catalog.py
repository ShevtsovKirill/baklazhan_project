"""Каталог товаров для бэкенда.

Единственный источник товаров — файлы фронтенда src/data/products/<режим>.ts.
Каждый товар там записан одной строкой `{ id: 1, category: "...", name: "...", ... }`,
поэтому достаточно простого регулярного выражения: дублировать данные в Python не нужно.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

PRODUCTS_DIR = Path(__file__).resolve().parent.parent / "frontend" / "src" / "data" / "products"
MODES = ("healthy", "junk", "adult")

_FIELD = {
    "id": re.compile(r"\bid:\s*(\d+)"),
    "category": re.compile(r'\bcategory:\s*"([^"]+)"'),
    "name": re.compile(r'\bname:\s*"((?:[^"\\]|\\.)*)"'),
    "price": re.compile(r"\bprice:\s*([\d.]+)"),
    "rating": re.compile(r"\brating:\s*([\d.]+)"),
}
_SPECIAL = re.compile(r"\bisSpecial:\s*true")


@dataclass(frozen=True, slots=True)
class Product:
    id: int
    mode: str
    category: str
    name: str
    price: float
    rating: float
    is_special: bool

    @property
    def lname(self) -> str:
        return self.name.lower()


def _parse_line(line: str, mode: str) -> Product | None:
    found = {key: rx.search(line) for key, rx in _FIELD.items()}
    if not all(found.values()):
        return None
    return Product(
        id=int(found["id"].group(1)),
        mode=mode,
        category=found["category"].group(1),
        name=found["name"].group(1),
        price=float(found["price"].group(1)),
        rating=float(found["rating"].group(1)),
        is_special=bool(_SPECIAL.search(line)),
    )


@lru_cache(maxsize=1)
def load_catalog(products_dir: Path = PRODUCTS_DIR) -> dict[int, Product]:
    """{id: Product} по всем режимам. Читается один раз при старте."""
    catalog: dict[int, Product] = {}
    for mode in MODES:
        for line in (products_dir / f"{mode}.ts").read_text(encoding="utf-8").splitlines():
            if (product := _parse_line(line, mode)) is not None:
                catalog[product.id] = product
    if not catalog:
        raise RuntimeError(f"Не найдено ни одного товара в {products_dir}")
    return catalog

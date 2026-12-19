"""Правила «если купил X — предложи Y».

Как читать правило:
    when_all  — ВСЕ условия должны выполниться (по истории покупок + текущей корзине)
    when_any  — хотя бы одно (если список пустой — не проверяется)
    offer     — какие товары предложить
    weight    — приоритет: при нескольких сработавших правилах выигрывает больший

Селекторы (одинаковы для условий и для offer):
    "cat:dairy"   — любой товар категории (slug из src/data/categories.ts)
    "kw:кефир"    — в названии товара есть подстрока (без учёта регистра)
    "id:44"       — конкретный товар

Добавить правило = добавить одну строку Rule(...) в RULES.
Правило предлагает товары только того режима, который сейчас открыт,
поэтому «сладкое → полезные закуски» сработает на странице «Полезное».
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class Rule:
    name: str
    reason: str
    offer: tuple[str, ...]
    when_all: tuple[str, ...] = ()
    when_any: tuple[str, ...] = ()
    weight: float = 1.0


R = Rule  # короче записывать список

RULES: tuple[Rule, ...] = (
    # ---------- Полезное: молочное ----------
    R("kefir_dairy_to_yogurt", "Вы берёте кефир и молочное — попробуйте йогурты",
      offer=("kw:йогурт", "kw:скир"), when_all=("kw:кефир",), when_any=("kw:молоко", "kw:творог", "kw:сыр"), weight=3),
    R("kefir_to_yogurt", "Любите кефир — вот йогурты и скир",
      offer=("kw:йогурт", "kw:скир"), when_all=("kw:кефир",), weight=2),
    R("yogurt_to_berries", "К йогурту отлично подойдут ягоды и чиа",
      offer=("cat:berries", "kw:чиа", "kw:хлопья"), when_any=("kw:йогурт", "kw:скир"), weight=2),
    R("milk_to_oats", "Есть молоко — будет и овсянка на завтрак",
      offer=("kw:хлопья", "cat:berries", "kw:бананы"), when_all=("kw:молоко",), weight=1.5),
    R("cottage_to_sweet", "К творогу — ягоды и финики",
      offer=("cat:berries", "kw:финики"), when_all=("kw:творог",), weight=1.5),

    # ---------- Полезное: ужин и салаты ----------
    R("fish_to_greens", "К рыбе — зелень, лимон и киноа",
      offer=("cat:greens", "kw:лимон", "kw:киноа"), when_any=("cat:fish",), weight=2),
    R("tomato_mozzarella", "Помидоры и моцарелла уже есть — соберите капрезе",
      offer=("kw:капрезе", "cat:greens"), when_all=("kw:помидор", "kw:моцарелла"), weight=3),
    R("veg_to_greens", "К овощам — свежая зелень и готовые салаты",
      offer=("cat:greens", "cat:salads"), when_any=("cat:vegetables",), weight=1),
    R("avocado_toast", "Авокадо + цельнозерновой хлеб + яйцо = идеальный тост",
      offer=("kw:цельнозерн", "kw:яйцо"), when_all=("kw:авокадо",), weight=2),
    R("fruit_to_exotic", "Любите фрукты — попробуйте экзотику",
      offer=("cat:exotic",), when_any=("cat:fruits", "cat:berries"), weight=1),

    # ---------- Вредное -> Полезное (мягкая замена) ----------
    R("sweets_to_healthy", "Хочется сладкого? Есть варианты без сахара",
      offer=("kw:без сахара", "kw:финики", "kw:чиа"), when_any=("cat:sweets", "cat:desserts"), weight=1.5),
    R("chips_to_healthy", "Вместо чипсов — хумус, хлебцы и орехи",
      offer=("kw:хумус", "kw:хлебцы", "kw:орех"), when_any=("cat:snacks", "kw:чипсы"), weight=1.5),
    R("soda_to_healthy", "Вместо газировки — комбуча, смузи и кокосовая вода",
      offer=("kw:комбуча", "kw:смузи", "kw:кокосовая вода"), when_any=("cat:soda-and-energy",), weight=1.5),

    # ---------- Вредное ----------
    R("fastfood_to_soda", "К бургеру и пицце — холодная газировка",
      offer=("cat:soda-and-energy",), when_any=("cat:fast-food",), weight=2),
    R("fastfood_to_fries", "Какой бургер без картошки фри и наггетсов",
      offer=("kw:фри", "kw:наггетсы"), when_any=("kw:бургер", "kw:хот-дог"), weight=2.5),
    R("snacks_to_soda", "Для киновечера: снеки + газировка",
      offer=("cat:snacks", "kw:кола", "kw:лимонад"), when_any=("kw:попкорн", "kw:начос", "kw:чипсы"), weight=1.5),
    R("dessert_to_icecream", "К десерту — шарик пломбира",
      offer=("kw:мороженое", "kw:крем-брюле"), when_any=("cat:desserts",), weight=1),

    # ---------- 21+ ----------
    R("beer_to_snacks", "К пиву — вобла, кальмар и сухарики",
      offer=("kw:вобла", "kw:кальмар", "kw:сухарики", "kw:арахис", "kw:крылышки"), when_any=("cat:beer-and-cider",), weight=2),
    R("wine_to_cheese", "К вину — сырная тарелка и оливки",
      offer=("kw:сыр", "kw:оливки"), when_any=("cat:wine",), weight=2),
    R("spirits_to_snacks", "К крепкому — соленья и казы",
      offer=("kw:огурчики", "kw:казы", "kw:оливки"), when_any=("cat:spirits",), weight=2),
    R("hookah_to_coal", "Табак есть — не забудьте уголь",
      offer=("kw:уголь",), when_all=("kw:табак для кальяна",), weight=3),
)

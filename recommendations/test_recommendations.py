"""pytest backend -q"""

from collections import Counter

import pytest
from fastapi.testclient import TestClient

from catalog import load_catalog
from engine import PurchaseStore, Recommender, matches
from rules import RULES

CATALOG = load_catalog()
REC = Recommender(CATALOG)
KEFIR, MILK, MOZZARELLA, CHERRY, BURGER, BEER = 44, 23, 24, 2, 171, 101


def test_catalog_parsed_all_modes():
    assert len(CATALOG) == 130
    assert {p.mode for p in CATALOG.values()} == {"healthy", "junk", "adult"}
    assert CATALOG[KEFIR].name == "Кефир 1%" and CATALOG[KEFIR].category == "dairy"


@pytest.mark.parametrize("rule", RULES, ids=lambda r: r.name)
def test_every_rule_offers_something(rule):
    assert any(matches(p, s) for p in CATALOG.values() for s in rule.offer)


def test_kefir_and_dairy_gives_yogurt():
    rec = REC.recommend(Counter({KEFIR: 2, MILK: 1}), "healthy")
    assert rec.rule == "kefir_dairy_to_yogurt"
    assert rec.product_ids and all("йогурт" in CATALOG[i].lname or "скир" in CATALOG[i].lname
                                   for i in rec.product_ids)


def test_bought_and_cart_items_are_not_offered():
    rec = REC.recommend(Counter({KEFIR: 1, 42: 1}), "healthy", cart={43: 1})
    assert not {KEFIR, 42, 43} & set(rec.product_ids)


def test_cart_alone_triggers_rule():
    assert REC.recommend(Counter(), "healthy", cart={CHERRY: 1, MOZZARELLA: 1}).rule == "tomato_mozzarella"


def test_only_current_mode_is_offered():
    rec = REC.recommend(Counter({BEER: 3}), "healthy")
    assert all(CATALOG[i].mode == "healthy" for i in rec.product_ids)
    assert REC.recommend(Counter({BEER: 3}), "adult").rule == "beer_to_snacks"


def test_junk_history_suggests_healthy_swap():
    assert REC.recommend(Counter({212: 1}), "healthy").rule == "chips_to_healthy"
    assert REC.recommend(Counter({BURGER: 1}), "junk").rule == "fastfood_to_fries"


def test_no_history_falls_back_to_hits():
    rec = REC.recommend(Counter(), "junk", limit=3)
    assert rec.rule is None and len(rec.product_ids) == 3


def test_api_roundtrip(tmp_path, monkeypatch):
    monkeypatch.setenv("BAKLAZHAN_DB", str(tmp_path / "t.db"))
    import importlib

    import app as app_module

    client = TestClient(importlib.reload(app_module).app)
    assert client.post("/api/orders", json={"user_id": "u1", "items": {KEFIR: 2, MILK: 1}}).status_code == 201
    assert client.post("/api/orders", json={"user_id": "u1", "items": {99999: 1}}).status_code == 422

    body = client.get("/api/recommendations", params={"user_id": "u1", "mode": "healthy"}).json()
    assert body["title"] == "Подобрали для вас" and body["rule"] == "kefir_dairy_to_yogurt"
    assert client.get("/api/recommendations", params={"user_id": "new"}).json()["rule"] is None


def test_store_sums_history(tmp_path):
    store = PurchaseStore(tmp_path / "s.db")
    store.add_order("u", {KEFIR: 1})
    store.add_order("u", {KEFIR: 2, MILK: 1})
    assert store.history("u") == Counter({KEFIR: 3, MILK: 1})

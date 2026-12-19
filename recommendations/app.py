"""HTTP API рекомендаций «Подобрали для вас».

Запуск (из корня проекта):
    pip install -r backend/requirements.txt
    uvicorn app:app --app-dir backend --reload        # → http://localhost:8000/docs
"""

from __future__ import annotations

import os
from typing import Annotated, Literal

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from catalog import load_catalog
from engine import PurchaseStore, Recommender

catalog = load_catalog()
store = PurchaseStore(os.getenv("BAKLAZHAN_DB", "purchases.db"))
recommender = Recommender(catalog)

app = FastAPI(title="Баклажан — рекомендации")
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("BAKLAZHAN_CORS", "http://localhost:3000").split(","),
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)

UserId = Annotated[str, Field(min_length=1, max_length=64)]


class OrderIn(BaseModel):
    user_id: UserId
    items: dict[int, Annotated[int, Field(gt=0, le=999)]] = Field(min_length=1)  # {id товара: количество}


class RecommendationOut(BaseModel):
    title: str
    reason: str
    rule: str | None
    product_ids: list[int]


@app.get("/api/health")
def health() -> dict[str, int]:
    return {"products": len(catalog), "rules": len(recommender.rules)}


@app.post("/api/orders", status_code=201)
def create_order(order: OrderIn) -> dict[str, int]:
    unknown = sorted(set(order.items) - catalog.keys())
    if unknown:
        raise HTTPException(422, f"Неизвестные товары: {unknown}")
    return {"saved": store.add_order(order.user_id, order.items)}


@app.get("/api/recommendations")
def recommendations(
    user_id: Annotated[str, Query(min_length=1, max_length=64)],
    mode: Literal["healthy", "junk", "adult"] = "healthy",
    cart: Annotated[str, Query(description="id товаров в корзине через запятую: 44,45")] = "",
    limit: Annotated[int, Query(ge=1, le=12)] = 4,
) -> RecommendationOut:
    cart_items = {int(x): 1 for x in cart.split(",") if x.strip().isdigit()}
    rec = recommender.recommend(store.history(user_id), mode, cart_items, limit)
    return RecommendationOut(title=rec.title, reason=rec.reason, rule=rec.rule, product_ids=rec.product_ids)

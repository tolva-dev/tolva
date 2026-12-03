from typing import Optional


def charge(amount: int, currency: str = "USD", *items, note: Optional[str] = None, **meta) -> bool:
    def inner():
        return True

    return inner()


def _private(x):
    return x


class Invoice:
    def __init__(self, number, lines: list[str]):
        self.number = number

    def total(self, /, tax: float, *, rounding=2) -> float:
        return 0.0

    def _hidden(self):
        pass

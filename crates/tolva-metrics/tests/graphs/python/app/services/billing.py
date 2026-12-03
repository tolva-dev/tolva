from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from ..models import Model
else:
    from .. import util


def charge(model: "Model") -> "Model":
    return model

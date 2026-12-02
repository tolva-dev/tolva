class Model:
    def __init__(self):
        self.x = 1

    def value(self):
        return self.x

    @property
    def name(self):
        return "model"


class User(Model, metaclass=type):
    def greet(self):
        if self.value():
            return self.name
        return None

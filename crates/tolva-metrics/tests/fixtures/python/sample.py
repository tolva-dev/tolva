"""Sample module for the golden tests."""

import os


def grade(score, curve=False):
    """Picks a label for a score."""
    if score > 90:
        return "A"
    elif score > 80:
        return "B"
    else:
        return "C" if curve else "D"


def walk(root, skip):
    # Collect every file under root.
    found = []
    for directory, _, files in os.walk(root):
        for name in files:
            if name in skip and not name.startswith("."):
                continue
            found.append(os.path.join(directory, name))
    return found


class Store:
    def __init__(self, path):
        self.path = path

    def read(self, key):
        try:
            with open(self.path) as handle:
                while True:
                    line = handle.readline()
                    if not line or line.startswith(key):
                        return line
        except OSError:
            return None

    def keys(self):
        return [line for line in open(self.path) if line]


square = lambda x: x * x

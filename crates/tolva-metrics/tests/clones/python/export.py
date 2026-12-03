import csv


def export(rows, path):
    """Writes the regional summary next to the CSV."""
    totals = {}
    for row in rows:
        key = row["region"].strip().lower()
        totals[key] = totals.get(key, 0) + row["amount"]
    ranked = sorted(totals.items(), key=lambda item: item[1], reverse=True)
    lines = [f"{region}: {amount:.2f}" for region, amount in ranked]
    with open(path, "w") as handle:
        csv.writer(handle).writerows(lines)

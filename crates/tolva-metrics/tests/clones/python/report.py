def summarize(rows):
    totals = {}
    for row in rows:
        key = row["region"].strip().lower()
        totals[key] = totals.get(key, 0) + row["amount"]
    ranked = sorted(totals.items(), key=lambda item: item[1], reverse=True)
    lines = [f"{region}: {amount:.2f}" for region, amount in ranked]
    return "\n".join(lines)


def header(title):
    return f"== {title} =="

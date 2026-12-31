"""Offline uniqueness audit only. No answer data is provided to the Web solver."""

import csv
import json
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from puzzlekit import solve_url


def classify(item):
    url = item["sourceUrl"].replace("yajilin/v:/", "yajilin/")
    try:
        result = solve_url(url)
        board = result.board
        if (board["width"], board["height"]) != (item["width"], item["height"]):
            raise ValueError("Unexpected board size")
        # cspuz also accepts an empty path if all ordinary cells are isolated.
        # Standard Yajilin requires an actual loop. Guard against schema drift
        # by independently checking the geometry before excluding such a URL.
        if result.status == "unique" and not any(
            mark["item"] == "line" for mark in board["data"]
        ):
            clues = {
                (mark["x"], mark["y"])
                for mark in board["data"]
                if mark["color"] == "black"
            }
            ordinary = {
                (2 * x + 1, 2 * y + 1)
                for x in range(item["width"])
                for y in range(item["height"])
            } - clues
            if any(
                (x + 2, y) in ordinary or (x, y + 2) in ordinary
                for x, y in ordinary
            ):
                raise ValueError("No line returned despite adjacent ordinary cells")
            return "no_loop"
        return result.status
    except Exception as exc:
        return f"error: {exc}"


def main():
    directory = Path("benchmark-results")
    source = json.loads((directory / "yajilin-all.json").read_text())
    items = source["items"]
    unique = []
    counts = Counter()
    with (
        (directory / "yajilin-audit.tsv").open("w", newline="") as out,
        ProcessPoolExecutor(4) as pool,
    ):
        report = csv.writer(out, delimiter="\t")
        report.writerow(["puzzle_id", "status", "source_url"])
        statuses = pool.map(classify, items, chunksize=8)
        for item, status in zip(items, statuses, strict=True):
            report.writerow([item["id"], status, item["sourceUrl"]])
            counts[status] += 1
            if status == "unique":
                unique.append(item)
    print(counts)
    if counts.keys() - {"unique", "multiple", "no_solution", "no_loop"}:
        raise ValueError(
            "Unclassified puzzles. Inspect yajilin-audit.tsv before benchmarking."
        )
    source.update(
        id="yajilin-unique",
        title="Standard Yajilin with a unique solution",
        items=unique,
    )
    (directory / "yajilin-unique.json").write_text(json.dumps(source) + "\n")


if __name__ == "__main__":
    main()

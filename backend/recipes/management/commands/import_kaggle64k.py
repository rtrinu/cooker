import csv
from pathlib import Path

from django.core.management.base import CommandError

from recipes.cuisines import cuisine_for_categories, cuisine_for_title
from recipes.kaggle64k import SOURCE, merge_rows, parse_row
from recipes.management.commands import import_openrecipearchive
from recipes.management.commands.import_usda import positive_int

# Only these columns are read; the CSV also carries several large derived text
# columns that would multiply memory use for nothing.
COLUMNS = (
    "recipe_title",
    "category",
    "subcategory",
    "description",
    "ingredients_raw",
    "directions_raw",
)
SERVINGS_LINES_SHOWN = 20


class Command(import_openrecipearchive.Command):
    help = (
        "Import the Kaggle 'Extended Recipes Dataset: 64K Dishes' CSV "
        "(recipes_extended.csv). Category copies of one recipe are merged."
    )

    source = SOURCE
    corpus_name = "Kaggle 64K"

    def add_arguments(self, parser):
        parser.add_argument(
            "paths",
            nargs="+",
            type=Path,
            help="recipes_extended.csv, or a directory that contains it",
        )
        parser.add_argument(
            "--limit", type=positive_int, help="import at most this many recipes"
        )
        parser.add_argument(
            "--offset",
            type=int,
            default=0,
            help="skip this many merged recipes before importing",
        )
        parser.add_argument(
            "--batch-size",
            type=positive_int,
            default=500,
            help="number of recipes per progress report (not a transaction size)",
        )
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="report actions without writing to the database",
        )
        parser.add_argument(
            "--report",
            type=Path,
            help="write every unmatched ingredient name and its suggestions",
        )
        parser.add_argument(
            "--servings-report",
            type=Path,
            help="write the recipes whose servings could not be determined",
        )
        parser.add_argument(
            "--reset",
            action="store_true",
            help="delete previously imported Kaggle 64K recipes first",
        )

    def _prepare(self, options):
        self.paths = self._expand_csv(options["paths"])

    def _parsed_records(self, options, counts):
        rows = []
        for path in self.paths:
            rows.extend(self._read_rows(path))
        counts["scanned"] = len(rows)
        merged = merge_rows(rows)
        counts["duplicates_merged"] = len(rows) - len(merged)
        self.stdout.write(
            f"rows={len(rows)} distinct recipes={len(merged)} "
            f"category copies merged={counts['duplicates_merged']}"
        )
        for row, categories in merged:
            parsed = parse_row(row, categories)
            if parsed is None:
                counts["skipped"] += 1
                continue
            yield row.get("_location", ""), parsed

    def _values(self, parsed):
        values = super()._values(parsed)
        values["description"] = parsed.description
        # The file's own cuisine column is noise; its category names are not.
        # Failing those, the dish its title names.
        values["cuisine"] = cuisine_for_categories(parsed.tags) or cuisine_for_title(parsed.title)
        return values

    def _print_unknown_servings(self):
        # Most of this corpus states no yield; printing every recipe would bury
        # the summary. The full list is available through --servings-report.
        for parsed in self.unknown_servings[:SERVINGS_LINES_SHOWN]:
            self.stdout.write(self.style.WARNING(self._servings_line(parsed)))
        hidden = len(self.unknown_servings) - SERVINGS_LINES_SHOWN
        if hidden > 0:
            self.stdout.write(
                f"... {hidden} more recipes without servings; "
                "use --servings-report for the complete list"
            )

    @staticmethod
    def _read_rows(path):
        # The limit is a C long, which is 32-bit on Windows.
        csv.field_size_limit(2**31 - 1)
        try:
            handle = path.open(encoding="utf-8", newline="")
        except OSError as exc:
            raise CommandError(f"could not read {path}: {exc}") from exc
        with handle:
            reader = csv.DictReader(handle)
            missing = [
                column for column in COLUMNS if column not in (reader.fieldnames or [])
            ]
            if missing:
                raise CommandError(
                    f"{path}: missing column(s) {', '.join(missing)}"
                )
            for line_number, row in enumerate(reader, start=2):
                kept = {column: row.get(column) or "" for column in COLUMNS}
                kept["_location"] = f"{path}:{line_number}"
                yield kept

    @staticmethod
    def _expand_csv(paths):
        expanded = []
        missing = []
        for path in paths:
            if path.is_dir():
                found = sorted(path.rglob("recipes_extended.csv"))
                if not found:
                    raise CommandError(f"no recipes_extended.csv found in {path}")
                expanded.extend(found)
            elif path.is_file():
                if path.suffix.lower() != ".csv":
                    raise CommandError(f"not a CSV file: {path}")
                expanded.append(path)
            else:
                missing.append(path)
        if missing:
            names = ", ".join(str(path) for path in missing)
            raise CommandError(f"no such file or directory: {names}")
        return list(dict.fromkeys(expanded))
